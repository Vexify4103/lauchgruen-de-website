import type { DiscordGuildMemberSummary } from "@/lib/discord";
import type { DiscordOperation } from "@/lib/discord-job-queue";

/** Team channels and roles stay this long after a tournament. */
export const DISCORD_CLEANUP_DAYS = 14;
export const DISCORD_DELETE_CONFIRMATION = "TEAMS LÖSCHEN";

export type DiscordCleanupMode = "archive" | "delete";
export type DiscordCleanupTeam = { key: string; name: string; roleId?: string; textChannelId?: string; voiceChannelId?: string };
export type DiscordCleanupPlayer = { discordId: string; riotId: string };

/** What the admin sees. `archived`: only the text channels are left. */
export type DiscordCleanupSummary = {
	tournamentId: string;
	title: string;
	status: "waiting" | "archived";
	endedAt: string;
	availableAt: string;
	available: boolean;
	teams: number;
	textChannels: number;
	voiceChannels: number;
	roles: number;
};

type StoredTeam = {
	name: string;
	roleId?: string;
	textChannelId?: string;
	voiceChannelId?: string;
	players?: Array<{ discordId?: string; riotId?: string }>;
	meta?: { captain?: { discordId?: string } };
};
export type StoredTeams = Record<string, StoredTeam>;

export function collectCleanupTeams(teams: StoredTeams): { teams: DiscordCleanupTeam[]; players: DiscordCleanupPlayer[] } {
	return {
		teams: Object.entries(teams).map(([key, { name, roleId, textChannelId, voiceChannelId }]) => ({
			key,
			name,
			...(roleId ? { roleId } : {}),
			...(textChannelId ? { textChannelId } : {}),
			...(voiceChannelId ? { voiceChannelId } : {}),
		})),
		players: Object.values(teams).flatMap((team) =>
			(team.players ?? []).flatMap((player) => (player.discordId && player.riotId ? [{ discordId: player.discordId, riotId: player.riotId }] : []))
		),
	};
}

/** The last planned day that already started; without dates the tournament ends now. */
export function tournamentEndedAt(structure: { startAt?: string | null; dayTwoStartAt?: string | null }, now = new Date()): string {
	const past = [structure.dayTwoStartAt, structure.startAt].flatMap((value) => {
		const time = value ? new Date(value).getTime() : Number.NaN;
		return time <= now.getTime() ? [time] : [];
	});
	return new Date(past.length ? Math.max(...past) : now.getTime()).toISOString();
}

export function cleanupAvailableAt(endedAt: string): string {
	return new Date(new Date(endedAt).getTime() + DISCORD_CLEANUP_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Removes everything a tournament left on the server. `archive` keeps the text channels: without the
 * team role only staff can still read them. Works on the current member list, so people who left are
 * never touched, and leaves everything alone that the current roster uses.
 */
export function buildDiscordCleanupOperations(input: {
	teams: DiscordCleanupTeam[];
	players: DiscordCleanupPlayer[];
	mode: DiscordCleanupMode;
	members: DiscordGuildMemberSummary[];
	currentTeams: StoredTeams;
	tournamentRoleId?: string;
	captainRoleId?: string;
}): DiscordOperation[] {
	const current = Object.values(input.currentTeams);
	const usedIds = new Set(current.flatMap((team) => [team.roleId, team.textChannelId, team.voiceChannelId]).filter(Boolean));
	const unused = (id?: string) => (id && !usedIds.has(id) ? id : undefined);
	const currentPlayers = new Set(current.flatMap((team) => (team.players ?? []).map((player) => player.discordId)));
	const currentCaptains = new Set(current.map((team) => team.meta?.captain?.discordId));
	const operations: DiscordOperation[] = [];

	for (const team of input.teams) {
		const roleId = unused(team.roleId);
		const voiceChannelId = unused(team.voiceChannelId);
		const textChannelId = input.mode === "delete" ? unused(team.textChannelId) : undefined;
		if (!roleId && !voiceChannelId && !textChannelId) continue;
		operations.push({ kind: "team-delete", teamKey: team.key, roleId, voiceChannelId, textChannelId, label: `${team.name}: Discord aufräumen` });
	}

	const riotIds = new Map(input.players.map((player) => [player.discordId, player.riotId]));
	for (const member of input.members) {
		if (input.captainRoleId && member.roles.includes(input.captainRoleId) && !currentCaptains.has(member.id))
			operations.push({ kind: "role", discordId: member.id, roleId: input.captainRoleId, enabled: false, label: `${member.id}: Captain-Rolle entfernen` });
		if (currentPlayers.has(member.id)) continue;
		if (input.tournamentRoleId && member.roles.includes(input.tournamentRoleId))
			operations.push({ kind: "role", discordId: member.id, roleId: input.tournamentRoleId, enabled: false, label: `${member.id}: Turnierrolle entfernen` });
		// Only the nickname this site set; a name the player chose afterwards stays.
		const riotId = riotIds.get(member.id);
		if (riotId && member.nick?.endsWith(` | ${riotId}`)) operations.push({ kind: "nickname-clear", discordId: member.id, label: `${riotId}: Nickname entfernen` });
	}
	return operations;
}
