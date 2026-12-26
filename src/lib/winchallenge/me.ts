/** The logged-in player's own view: sign-up state, team incl. join code, partner, Twitch link. */
import { getTwitchLink } from "@/lib/tournament-storage";
import { deckKeyInfos, teamsWithOverlay, type DeckKeyInfo } from "@/lib/winchallenge/extras";
import { readyChecks, type ReadyCheck } from "@/lib/winchallenge/readiness";
import { gamesDone } from "@/lib/winchallenge/actions";
import { skipLiveCheck, teamLiveState, twitchIdentities, type LiveState } from "@/lib/winchallenge/live";
import { getVisibleChallenge, getParticipantByDiscord, getTeam, listParticipants, listPayouts, syncParticipantTwitch } from "@/lib/winchallenge/store";
import { canReceiveSubs, channelTypes, fallbackChannel } from "@/lib/winchallenge/affiliate";
import { listSubChannels, type SubChannelInfo } from "@/lib/winchallenge/subcheck";
import { receivingChannels, subChannelOf, subTargetOf } from "@/lib/winchallenge/subs";
import { elapsedMs, clockRunning } from "@/lib/winchallenge/timer";
import type { WinChallenge, WinParticipant, WinPayout, WinSubTarget, WinTeam } from "@/lib/winchallenge/types";

/** `channelConnected`: the channel owner connected the automatic Twitch check. */
export type MyPayout = WinPayout & { otherName: string; otherTwitch: string; otherAvatar: string | null; channelConnected: boolean };

export type MyState = {
	serverNow: number;
	challenge: WinChallenge | null;
	twitch: { login: string; displayName: string; profileImageUrl: string } | null;
	participant:
		| (Pick<WinParticipant, "id" | "discordName" | "twitchLogin" | "createdAt" | "subChannelLogin"> & {
				subTarget: WinSubTarget;
				/** Channel this player's subs go to if they win; `receivesSubs` null when Twitch did not answer. */
				subDestination: { login: string; receivesSubs: boolean | null; fallback: string };
		  })
		| null;
	team:
		| (Pick<WinTeam, "id" | "slug" | "name" | "joinCode" | "status" | "progress" | "gameRules" | "currentGameId" | "finishedAt" | "finalMs" | "version"> & {
				elapsedMs: number;
				running: boolean;
				done: number;
				members: { id: string; name: string; twitch: string; avatar: string | null }[];
				live: LiveState;
		  })
		| null;
	payouts: { give: MyPayout[]; receive: MyPayout[] };
	/** Set when subs are (or after the end may be) gifted on this player's own channel: whether the site can read them. */
	subChannel: { login: string; connected: SubChannelInfo | null } | null;
	/** "Bin ich bereit?" list; empty without a sign-up. */
	readiness: ReadyCheck[];
	/** Stream Deck key of this player, never the key itself. */
	deckKey: DeckKeyInfo | null;
};

export async function loadMyState(discordId: string): Promise<{ state: MyState; participant: WinParticipant | null; team: WinTeam | null }> {
	const serverNow = Date.now();
	const [challenge, link] = await Promise.all([getVisibleChallenge(), getTwitchLink(discordId).catch(() => null)]);
	const twitch = link ? { login: link.login, displayName: link.displayName, profileImageUrl: link.profileImageUrl ?? "" } : null;
	const empty: MyState = { serverNow, challenge, twitch, participant: null, team: null, payouts: { give: [], receive: [] }, subChannel: null, readiness: [], deckKey: null };
	if (!challenge) return { state: empty, participant: null, team: null };

	const participant = await getParticipantByDiscord(challenge.id, discordId);
	if (!participant) return { state: empty, participant: null, team: null };
	if (link && (link.twitchUserId !== participant.twitchId || link.login !== participant.twitchLogin)) {
		await syncParticipantTwitch(participant.id, link.twitchUserId, link.login);
	}

	const [team, all, payouts] = await Promise.all([
		participant.teamId ? getTeam(participant.teamId) : Promise.resolve(null),
		listParticipants(challenge.id),
		listPayouts(challenge.id),
	]);
	const byId = new Map(all.map((entry) => [entry.id, entry]));
	// Players are shown by their Twitch name everywhere outside admin.
	const { names, avatars } = await twitchIdentities(all);
	const nameOf = (id: string) => names.get(id) ?? byId.get(id)?.twitchLogin ?? "?";
	const members = team ? team.memberIds.map((id) => byId.get(id)).filter((entry): entry is WinParticipant => Boolean(entry)) : [];
	const ownLogin = (link?.login || participant.twitchLogin).toLowerCase();
	const ownChannelNeeded =
		challenge.status === "open"
			? receivingChannels(all, fallbackChannel()).has(ownLogin) && (await receivesSubs(ownLogin)) !== false
			: payouts.some((payout) => payout.channel.toLowerCase() === ownLogin);
	const mine = payouts.filter((payout) => payout.payerId === participant.id || payout.recipientId === participant.id);
	const channelInfos = await listSubChannels([...new Set([...mine.map((payout) => payout.channel), ...(ownChannelNeeded ? [ownLogin] : [])])]).catch(() => []);
	const connectedLogins = new Set(channelInfos.map((info) => info.login));
	const connected = channelInfos.find((info) => info.login === ownLogin) ?? null;
	const [subDestination, overlays, deckKeys] = await Promise.all([
		subDestinationOf(participant, all),
		team ? teamsWithOverlay(challenge.slug, [team]) : new Set<string>(),
		deckKeyInfos([discordId]),
	]);
	const named = (payout: WinPayout, otherId: string): MyPayout => ({
		...payout,
		otherName: nameOf(otherId),
		otherTwitch: byId.get(otherId)?.twitchLogin ?? "",
		otherAvatar: avatars.get(otherId) ?? null,
		channelConnected: connectedLogins.has(payout.channel.toLowerCase()),
	});

	return {
		participant,
		team,
		state: {
			serverNow,
			challenge,
			twitch,
			participant: {
				id: participant.id,
				discordName: participant.discordName,
				twitchLogin: participant.twitchLogin,
				subTarget: subTargetOf(participant, all),
				subChannelLogin: participant.subChannelLogin,
				subDestination,
				createdAt: participant.createdAt,
			},
			team: team
				? {
						id: team.id,
						slug: team.slug,
						name: team.name,
						joinCode: team.joinCode,
						status: team.status,
						progress: team.progress,
						gameRules: team.gameRules,
						currentGameId: team.currentGameId,
						finishedAt: team.finishedAt,
						finalMs: team.finalMs,
						version: team.version,
						elapsedMs: elapsedMs(team, serverNow, challenge),
						running: clockRunning(team, challenge),
						done: gamesDone(team, challenge.games),
						members: members.map((member) => ({ id: member.id, name: nameOf(member.id), twitch: member.twitchLogin, avatar: avatars.get(member.id) ?? null })),
						live: skipLiveCheck() ? "live" : await teamLiveState(members).catch(() => "twitch-down" as const),
					}
				: null,
			payouts: {
				give: payouts.filter((payout) => payout.payerId === participant.id).map((payout) => named(payout, payout.recipientId)),
				receive: payouts.filter((payout) => payout.recipientId === participant.id).map((payout) => named(payout, payout.payerId)),
			},
			subChannel: ownChannelNeeded ? { login: ownLogin, connected } : null,
			readiness: readyChecks({
				hasPartner: team?.memberIds.length === 2,
				twitchLinked: Boolean(link),
				subOk: subDestination.receivesSubs,
				subChannel: subDestination.login,
				fallbackChannel: subDestination.fallback,
				tracking: ownChannelNeeded ? { channel: ownLogin, on: Boolean(connected && !connected.lastError) } : null,
				overlaySeen: Boolean(team && overlays.has(team.id)),
			}),
			deckKey: deckKeys.get(discordId) ?? null,
		},
	};
}

async function subDestinationOf(participant: WinParticipant, all: WinParticipant[]): Promise<{ login: string; receivesSubs: boolean | null; fallback: string }> {
	const fallback = fallbackChannel();
	const login = subChannelOf(participant, all, fallback);
	return { login, receivesSubs: await receivesSubs(login), fallback };
}

/** null when Twitch did not answer. */
async function receivesSubs(login: string): Promise<boolean | null> {
	const types = await channelTypes([login]).catch(() => null);
	return types ? canReceiveSubs(types.get(login)) : null;
}
