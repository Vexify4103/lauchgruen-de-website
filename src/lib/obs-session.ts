export function summarizeObsSession<T extends { win: boolean }>(games: T[], visibleLimit = 5) {
	const wins = games.reduce((count, game) => count + (game.win ? 1 : 0), 0);
	const losses = games.length - wins;

	return {
		wins,
		losses,
		winRate: games.length ? Math.round((wins / games.length) * 100) : 0,
		visibleGames: games.slice(0, visibleLimit),
	};
}

export type ChampionPoolEntry = { championName: string; championIconUrl: string; wins: number; losses: number; kills: number; deaths: number; assists: number };

/** Adds up all games per champion, most played first. */
export function championPool(games: Array<{ championName: string; championIconUrl: string; win: boolean; kda: string }>): ChampionPoolEntry[] {
	const pool = new Map<string, ChampionPoolEntry>();
	for (const game of games) {
		const entry = pool.get(game.championName) ?? {
			championName: game.championName,
			championIconUrl: game.championIconUrl,
			wins: 0,
			losses: 0,
			kills: 0,
			deaths: 0,
			assists: 0,
		};
		const [kills = 0, deaths = 0, assists = 0] = game.kda.split("/").map(Number);
		entry.wins += game.win ? 1 : 0;
		entry.losses += game.win ? 0 : 1;
		entry.kills += kills;
		entry.deaths += deaths;
		entry.assists += assists;
		pool.set(game.championName, entry);
	}
	return [...pool.values()].sort((a, b) => b.wins + b.losses - (a.wins + a.losses) || b.wins - a.wins);
}

export type LpPoint = { games: number; score: number };

/** The next point of the LP line, or null while no further game has been counted. */
export function nextLpPoint(points: LpPoint[], baseline: { wins: number; losses: number }, rank: { wins: number; losses: number; score: number }): LpPoint | null {
	const games = rank.wins + rank.losses;
	const last = points.at(-1)?.games ?? baseline.wins + baseline.losses;
	return games > last ? { games, score: rank.score } : null;
}
