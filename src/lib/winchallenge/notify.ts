/**
 * Win Challenge messages on Discord: progress posts in one channel and reminders by DM. Both are off until an admin
 * turns them on. Everything goes through the existing Discord job queue, each message at most once.
 */
import { enqueueDiscordJob, type DiscordOperation } from "@/lib/discord-job-queue";
import { getDb } from "@/lib/mongo";
import { gamesDone } from "@/lib/winchallenge/actions";
import { canReceiveSubs, channelTypes, fallbackChannel } from "@/lib/winchallenge/affiliate";
import { claimNotice, getNotifySettings, releaseNotice, teamsWithOverlay } from "@/lib/winchallenge/extras";
import { twitchIdentities } from "@/lib/winchallenge/live";
import { dueReminders, progressPost, startReminder, subReminder, type Reminder } from "@/lib/winchallenge/notify-text";
import { rankTeams } from "@/lib/winchallenge/ranking";
import { readyChecks, type ReadyCheck } from "@/lib/winchallenge/readiness";
import { getVisibleChallenge, listParticipants, listPayouts, listTeams } from "@/lib/winchallenge/store";
import { listSubChannels } from "@/lib/winchallenge/subcheck";
import { receivingChannels, subChannelOf } from "@/lib/winchallenge/subs";
import { teamGames } from "@/lib/winchallenge/team-rules";
import type { WinChallenge, WinParticipant, WinTeam } from "@/lib/winchallenge/types";
import { listTwitchLinksForDiscordIds } from "@/lib/tournament-storage";

const LIME = 0xb7ee58;
const TICK_MS = 60_000;

/**
 * Local previews use the production database, so they must never message real people. Only the Linux server in a
 * production build sends. "dry-run" (local test database only) stores the messages instead.
 */
export function sendMode(): "send" | "dry-run" | "off" {
	if (process.env.NODE_ENV !== "production") return process.env.WINCHALLENGE_NOTIFY_DRY_RUN === "1" ? "dry-run" : "off";
	return process.platform === "win32" ? "off" : "send";
}

/** Claims the key first, so two server processes or two quick presses never send twice. */
async function sendOnce(key: string, title: string, operations: DiscordOperation[]): Promise<void> {
	const mode = sendMode();
	if (mode === "off" || operations.length === 0 || !(await claimNotice(key))) return;
	try {
		if (mode === "dry-run") await (await getDb()).collection("winchallenge_outbox").insertOne({ key, title, operations });
		else await enqueueDiscordJob({ type: "winchallenge", title, operations, actorLabel: "Win Challenge" });
	} catch (error) {
		await releaseNotice(key).catch(() => undefined);
		throw error;
	}
}

/** Posts a finished game (or the finish) of a team. Never throws: a Discord problem must not break a button press. */
export async function announceProgress(input: { challenge: WinChallenge; team: WinTeam; gameId: string }): Promise<void> {
	const { challenge, team, gameId } = input;
	try {
		if (sendMode() === "off") return;
		const settings = await getNotifySettings(challenge.id);
		if (!settings.posts || !settings.channelId) return;
		const finished = team.status === "finished";
		const place = finished ? (rankTeams(await listTeams(challenge.id), challenge.games, Date.now(), challenge).find((row) => row.team.id === team.id)?.rank ?? 1) : 0;
		const post = progressPost({
			team: team.name,
			slug: team.slug,
			game: teamGames(challenge.games, team.gameRules).find((game) => game.id === gameId)?.title ?? "ein Spiel",
			done: gamesDone(team, challenge.games),
			total: challenge.games.length,
			finalMs: finished ? (team.finalMs ?? null) : null,
			place,
		});
		const key = finished ? `${challenge.id}:finished:${team.id}` : `${challenge.id}:done:${team.id}:${gameId}`;
		await sendOnce(key, post.title, [
			{
				kind: "channel-message",
				channelId: settings.channelId,
				payload: {
					embeds: [{ title: post.title, description: post.description, color: LIME }],
					components: [{ type: 1, components: [{ type: 2, style: 5, label: "Zum Team", url: post.url }] }],
				},
				dedupeKey: `winchallenge:${key}`,
				label: post.title,
			},
		]);
	} catch (error) {
		console.error("[winchallenge] Discord post failed:", error);
	}
}

/** Ready checks per participant id. */
export async function readinessOf(challenge: WinChallenge, teams: WinTeam[], participants: WinParticipant[]): Promise<Map<string, ReadyCheck[]>> {
	const fallback = fallbackChannel();
	const channels = new Map(participants.map((participant) => [participant.id, subChannelOf(participant, participants, fallback)]));
	const receiving = receivingChannels(participants, fallback);
	const [types, links, overlays, connected] = await Promise.all([
		channelTypes([...receiving]).catch(() => null),
		listTwitchLinksForDiscordIds(participants.map((participant) => participant.discordId)),
		teamsWithOverlay(challenge.slug, teams),
		listSubChannels([...receiving]).catch(() => []),
	]);
	const linked = new Map(links.map((link) => [link.discordId, link.login.toLowerCase()]));
	const tracked = new Set(connected.filter((info) => !info.lastError).map((info) => info.login));
	const byId = new Map(teams.map((team) => [team.id, team]));
	return new Map(
		participants.map((participant) => {
			const team = participant.teamId ? byId.get(participant.teamId) : undefined;
			const subChannel = channels.get(participant.id)!;
			const own = linked.get(participant.discordId) ?? participant.twitchLogin.toLowerCase();
			const receives = receiving.has(own) && (!types || canReceiveSubs(types.get(own)));
			return [
				participant.id,
				readyChecks({
					hasPartner: team?.memberIds.length === 2,
					twitchLinked: linked.has(participant.discordId),
					subOk: types ? canReceiveSubs(types.get(subChannel)) : null,
					subChannel,
					fallbackChannel: fallback,
					tracking: receives ? { channel: own, on: tracked.has(own) } : null,
					overlaySeen: Boolean(team && overlays.has(team.id)),
				}),
			];
		})
	);
}

async function reminderMessages(challenge: WinChallenge, reminder: Reminder): Promise<DiscordOperation[]> {
	const participants = await listParticipants(challenge.id);
	const byId = new Map(participants.map((participant) => [participant.id, participant]));
	const { names } = await twitchIdentities(participants);
	const direct = (participant: WinParticipant, message: string): DiscordOperation => ({
		kind: "direct-message",
		discordId: participant.discordId,
		message,
		dedupeKey: `winchallenge:${reminder.key}:${participant.discordId}`,
		label: participant.discordName,
	});
	if (reminder.kind === "subs") {
		return (await listPayouts(challenge.id)).flatMap((payout) => {
			const payer = byId.get(payout.payerId);
			if (!payer || payout.status !== "open") return [];
			return [direct(payer, subReminder({ challenge, recipient: names.get(payout.recipientId) ?? "den Gewinner", channel: payout.channel }))];
		});
	}
	const kind = reminder.kind;
	const teams = await listTeams(challenge.id);
	const readiness = await readinessOf(challenge, teams, participants);
	return participants.map((participant) => {
		const team = teams.find((entry) => entry.id === participant.teamId);
		const partnerId = team?.memberIds.find((id) => id !== participant.id);
		return direct(
			participant,
			startReminder({ kind, challenge, team: team?.name ?? null, partner: partnerId ? (names.get(partnerId) ?? null) : null, checks: readiness.get(participant.id) ?? [] })
		);
	});
}

/** One look at the clock: sends every reminder that is due. */
export async function sendDueReminders(now = Date.now()): Promise<void> {
	if (sendMode() === "off") return;
	const challenge = await getVisibleChallenge();
	const due = challenge ? dueReminders(challenge, now) : [];
	if (!challenge || due.length === 0 || !(await getNotifySettings(challenge.id)).dms) return;
	for (const reminder of due) {
		await sendOnce(reminder.key, reminder.kind === "subs" ? "Win Challenge: offene Subs" : "Win Challenge: Erinnerung", await reminderMessages(challenge, reminder));
	}
}

const g = globalThis as unknown as { __winReminders?: ReturnType<typeof setInterval> };

/** Started once per server process from `instrumentation.ts`. */
export function startReminderClock(): void {
	if (g.__winReminders || sendMode() !== "send") return;
	g.__winReminders = setInterval(() => {
		sendDueReminders().catch((error) => console.error("[winchallenge] reminders failed:", error));
	}, TICK_MS);
	g.__winReminders.unref();
}
