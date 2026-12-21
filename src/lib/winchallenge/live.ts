/**
 * Stream rule (plan §4): one team member must be live on Twitch to start, resume or count progress.
 * The current Twitch link is read at check time, so a relink with a new login keeps working.
 */
import { getStreamsChecked, type TwitchStream } from "@/lib/twitch";
import { listTwitchLinksForDiscordIds } from "@/lib/tournament-storage";
import type { WinParticipant } from "@/lib/winchallenge/types";

export type LiveState = "live" | "offline" | "twitch-down";

/** Current Twitch login per participant id (falls back to the login stored at sign-up). */
export async function currentTwitchLogins(participants: WinParticipant[]): Promise<Map<string, string>> {
	return (await twitchIdentities(participants)).logins;
}

/** Current Twitch login (lowercase), display name and profile picture per participant id, from the linked account. */
export async function twitchIdentities(participants: WinParticipant[]): Promise<{ logins: Map<string, string>; names: Map<string, string>; avatars: Map<string, string> }> {
	const links = await listTwitchLinksForDiscordIds(participants.map((participant) => participant.discordId)).catch(() => []);
	const byDiscord = new Map(links.map((link) => [link.discordId, link]));
	const logins = new Map<string, string>();
	const names = new Map<string, string>();
	const avatars = new Map<string, string>();
	for (const participant of participants) {
		const link = byDiscord.get(participant.discordId);
		const login = link?.login || participant.twitchLogin;
		logins.set(participant.id, login.toLowerCase());
		names.set(participant.id, link?.displayName || login);
		if (link?.profileImageUrl) avatars.set(participant.id, link.profileImageUrl);
	}
	return { logins, names, avatars };
}

/** Live logins among the given participants, and whether Twitch answered at all. */
export async function liveStatus(participants: WinParticipant[]): Promise<{
	live: Set<string>;
	logins: Map<string, string>;
	names: Map<string, string>;
	avatars: Map<string, string>;
	/** Running stream per participant id. */
	streams: Map<string, TwitchStream>;
	ok: boolean;
}> {
	const { logins, names, avatars } = await twitchIdentities(participants);
	const { streams, ok } = await getStreamsChecked([...logins.values()]);
	const byId = new Map([...logins.entries()].flatMap(([id, login]) => (streams.has(login) ? [[id, streams.get(login)!] as const] : [])));
	return { live: new Set(byId.keys()), logins, names, avatars, streams: byId, ok };
}

/** "live" when a member streams, "twitch-down" when Twitch did not answer (the action is then allowed). */
export async function teamLiveState(members: WinParticipant[]): Promise<LiveState> {
	if (members.length === 0) return "offline";
	const { live, ok } = await liveStatus(members);
	if (live.size > 0) return "live";
	return ok ? "offline" : "twitch-down";
}

/** Local test runs only: nobody is live there. Never honoured in production builds. */
export function skipLiveCheck(): boolean {
	return process.env.NODE_ENV !== "production" && process.env.WINCHALLENGE_SKIP_LIVE_CHECK === "1";
}
