import {
	cleanupAvailableAt,
	collectCleanupTeams,
	tournamentEndedAt,
	type DiscordCleanupMode,
	type DiscordCleanupPlayer,
	type DiscordCleanupSummary,
	type DiscordCleanupTeam,
	type StoredTeams,
} from "@/lib/discord-cleanup-shared";
import { getDb } from "@/lib/mongo";
import type { TournamentSettings } from "@/lib/tournament-settings";

type CleanupStatus = "waiting" | "archived" | "deleted";
type CleanupDoc = {
	/** Tournament id. */
	_id: string;
	title: string;
	endedAt: string;
	availableAt: string;
	status: CleanupStatus;
	teams: DiscordCleanupTeam[];
	players: DiscordCleanupPlayer[];
	changedAt?: string;
	changedBy?: string;
};
type BotStateDoc = { _id: string; teams?: StoredTeams };
type Ended = Pick<TournamentSettings, "activeTournament" | "structure">;

async function cleanupCollection() {
	return (await getDb()).collection<CleanupDoc>("discord_team_cleanups");
}

export async function readCurrentTeams(): Promise<StoredTeams> {
	return (await (await getDb()).collection<BotStateDoc>("bot_state").findOne({ _id: "default" }))?.teams ?? {};
}

/**
 * Remembers the channel and role ids of a finished tournament. Archiving clears the roster, and without
 * this copy nobody could delete the channels from the website any more. Never replaces an older copy.
 */
export async function rememberDiscordCleanup(settings: Ended, teams: StoredTeams): Promise<void> {
	if (Object.keys(teams).length === 0) return;
	const { id, name } = settings.activeTournament;
	const endedAt = tournamentEndedAt(settings.structure);
	await (
		await cleanupCollection()
	).updateOne(
		{ _id: id },
		{ $setOnInsert: { title: name, endedAt, availableAt: cleanupAvailableAt(endedAt), status: "waiting", ...collectCleanupTeams(teams) } },
		{ upsert: true }
	);
}

function summary(doc: CleanupDoc & { status: "waiting" | "archived" }): DiscordCleanupSummary {
	const archived = doc.status === "archived";
	const count = (field: "roleId" | "textChannelId" | "voiceChannelId") => doc.teams.filter((team) => team[field]).length;
	return {
		tournamentId: doc._id,
		title: doc.title,
		status: doc.status,
		endedAt: doc.endedAt,
		availableAt: doc.availableAt,
		available: new Date(doc.availableAt).getTime() <= Date.now(),
		teams: doc.teams.length,
		textChannels: count("textChannelId"),
		voiceChannels: archived ? 0 : count("voiceChannelId"),
		roles: archived ? 0 : count("roleId"),
	};
}

/** Every tournament that still has something on the server, including a finished one that is not archived yet. */
export async function listDiscordCleanups(settings: Ended, currentTeams: StoredTeams): Promise<DiscordCleanupSummary[]> {
	const docs = await (await cleanupCollection()).find({}).sort({ endedAt: -1 }).toArray();
	const open = docs.flatMap((doc) => (doc.status === "deleted" ? [] : [summary({ ...doc, status: doc.status })]));
	const active = settings.activeTournament;
	if (active.mode !== "finished" || Object.keys(currentTeams).length === 0 || docs.some((doc) => doc._id === active.id)) return open;
	const endedAt = tournamentEndedAt(settings.structure);
	return [summary({ _id: active.id, title: active.name, endedAt, availableAt: cleanupAvailableAt(endedAt), status: "waiting", ...collectCleanupTeams(currentTeams) }), ...open];
}

/** Claims the cleanup, so a double click or a second admin cannot start it twice. */
export async function claimDiscordCleanup(input: { tournamentId: string; mode: DiscordCleanupMode; actorLabel: string }) {
	const now = new Date().toISOString();
	const from: CleanupStatus[] = input.mode === "archive" ? ["waiting"] : ["waiting", "archived"];
	return (await cleanupCollection()).findOneAndUpdate(
		{ _id: input.tournamentId, status: { $in: from }, availableAt: { $lte: now } },
		{ $set: { status: input.mode === "archive" ? "archived" : "deleted", changedAt: now, changedBy: input.actorLabel } },
		{ returnDocument: "before" }
	);
}

export async function releaseDiscordCleanup(tournamentId: string, status: CleanupStatus): Promise<void> {
	await (await cleanupCollection()).updateOne({ _id: tournamentId }, { $set: { status } });
}

/** Player ids are only needed to find nicknames, so they go once everything is deleted. */
export async function forgetCleanupPlayers(tournamentId: string): Promise<void> {
	await (await cleanupCollection()).updateOne({ _id: tournamentId }, { $set: { players: [] } });
}

/** The roster of a finished tournament stays on the site, but no longer points to deleted channels and roles. */
export async function detachCurrentTeams(teams: StoredTeams): Promise<void> {
	const fields = Object.keys(teams).flatMap((key) => ["roleId", "textChannelId", "voiceChannelId"].map((field) => [`teams.${key}.${field}`, ""] as const));
	if (fields.length) await (await getDb()).collection<BotStateDoc>("bot_state").updateOne({ _id: "default" }, { $unset: Object.fromEntries(fields) });
}
