/** Viewer guesses: winning team plus its time. Pure and tested. */
export type WinTip = { challengeId: string; discordId: string; name: string; teamId: string; guessMs: number; at: string };

export type TipRank = { rank: number; name: string; team: string; correct: boolean; diffMs: number };

export type PublicTips = { total: number; /** Guesses per team slug. */ byTeam: Record<string, number>; /** Only after the end, best first. */ ranking: TipRank[] };

export const TIP_MIN_MS = 60_000;
export const TIP_MAX_MS = 999 * 3_600_000;
const SHOWN = 10;

type TipTeam = { id: string; slug: string; name: string };

/** Right team first, then the closest time, then the earlier guess. `winners` is empty while nobody won. */
export function publicTips(tips: WinTip[], teams: TipTeam[], winners: { ids: string[]; elapsedMs: number } | null): PublicTips {
	const byId = new Map(teams.map((team) => [team.id, team]));
	const valid = tips.filter((tip) => byId.has(tip.teamId));
	const byTeam: Record<string, number> = {};
	for (const tip of valid) {
		const slug = byId.get(tip.teamId)!.slug;
		byTeam[slug] = (byTeam[slug] ?? 0) + 1;
	}
	if (!winners?.ids.length) return { total: valid.length, byTeam, ranking: [] };
	const rows = valid
		.map((tip) => ({ tip, correct: winners.ids.includes(tip.teamId), diffMs: Math.abs(tip.guessMs - winners.elapsedMs) }))
		.sort((a, b) => Number(b.correct) - Number(a.correct) || a.diffMs - b.diffMs || a.tip.at.localeCompare(b.tip.at));
	return {
		total: valid.length,
		byTeam,
		ranking: rows
			.slice(0, SHOWN)
			.map((row, index) => ({ rank: index + 1, name: row.tip.name, team: byId.get(row.tip.teamId)!.name, correct: row.correct, diffMs: row.diffMs })),
	};
}
