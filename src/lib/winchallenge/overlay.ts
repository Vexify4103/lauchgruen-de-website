/** Pure logic of the Win Challenge stream overlays: polling pace, race position, moments, paging and the demo run. */
import type { WinGame } from "@/lib/winchallenge/types";
import type { PublicChallenge, PublicTeam } from "@/lib/winchallenge/view";

type Rival = Pick<PublicTeam, "name" | "done" | "rank" | "status">;

export type TeamFeed = {
	serverNow: number;
	challenge: { name: string; status: string; startAt: string; games: WinGame[] };
	team: PublicTeam;
	teamCount: number;
	ahead: Rival | null;
	behind: Rival | null;
};

export type WinMoment = {
	kind: "win" | "reset" | "done" | "up" | "down" | "finish";
	title: string;
	sub: string;
	/** Win slots to show, only for "win". */ slots?: { count: number; target: number };
};

/** How long each moment stays on screen. */
export const MOMENT_MS: Record<WinMoment["kind"], number> = { win: 3500, reset: 4000, done: 7000, up: 5000, down: 4000, finish: 14_000 };

const MINUTE = 60_000;

/** Moves the clocks of an older view to `now`. */
export function advanceView(view: PublicChallenge, now: number): PublicChallenge {
	const age = Math.max(0, now - view.serverNow);
	if (age === 0) return view;
	return {
		...view,
		serverNow: view.serverNow + age,
		teams: view.teams.map((team) => ({
			...team,
			elapsedMs: team.running ? team.elapsedMs + age : team.elapsedMs,
			games: team.games.map((game) => (game.playing ? { ...game, playMs: game.playMs + age } : game)),
		})),
	};
}

/** Time until the next request. Fast only while something can change on stream. */
export function pollDelay(state: { serverNow: number; status: string; startAt: string; teamStatus?: string }, activeMs: number): number {
	if (state.status !== "open") return MINUTE;
	if (Date.parse(state.startAt) - state.serverNow > 10 * MINUTE) return MINUTE / 2;
	if (state.teamStatus === "finished" || state.teamStatus === "gave-up") return MINUTE / 4;
	return activeMs;
}

export function hasStarted(team: Pick<PublicTeam, "status">): boolean {
	return team.status === "running" || team.status === "paused" || team.status === "finished";
}

/** The started teams directly before and after this one. `teams` is in ranking order. */
export function rivalsOf(teams: PublicTeam[], slug: string): Pick<TeamFeed, "ahead" | "behind"> {
	const started = teams.filter(hasStarted);
	const index = started.findIndex((team) => team.slug === slug);
	const rival = (team: PublicTeam | undefined): Rival | null => (team ? { name: team.name, done: team.done, rank: team.rank, status: team.status } : null);
	return index < 0 ? { ahead: null, behind: null } : { ahead: rival(started[index - 1]), behind: rival(started[index + 1]) };
}

const gamesText = (count: number) => (count === 1 ? "1 Spiel" : `${count} Spiele`);
const gamesTextDative = (count: number) => (count === 1 ? "1 Spiel" : `${count} Spielen`);

/** One line about the race: who is next, and how far away. */
export function raceText({ team, ahead, behind }: Pick<TeamFeed, "team" | "ahead" | "behind">): string {
	if (!hasStarted(team) || team.status === "finished") return "";
	if (ahead && ahead.rank === team.rank) return `Gleichauf mit ${ahead.name}`;
	if (ahead) {
		if (ahead.status === "finished") return `${ahead.name} ist schon im Ziel`;
		const gap = ahead.done - team.done;
		return gap > 0 ? `${gamesText(gap)} hinter ${ahead.name}` : `Knapp hinter ${ahead.name}`;
	}
	if (!behind) return "";
	if (behind.rank === team.rank) return `Gleichauf mit ${behind.name}`;
	const lead = team.done - behind.done;
	return lead > 0 ? `Führt mit ${gamesTextDative(lead)}` : `Knapp vor ${behind.name}`;
}

/** What happened between two answers. Corrections (minus, undo) stay silent. */
export function teamMoments(before: TeamFeed, after: TeamFeed): WinMoment[] {
	if (before.team.slug !== after.team.slug) return [];
	if (after.team.status === "finished") {
		return before.team.status === "finished" ? [] : [{ kind: "finish", title: "Im Ziel!", sub: `Alle ${after.team.total} Spiele geschafft, Platz ${after.team.rank}` }];
	}
	const moments: WinMoment[] = [];
	const previous = new Map(before.team.games.map((game) => [game.id, game]));
	for (const game of after.challenge.games) {
		const was = previous.get(game.id);
		const is = after.team.games.find((entry) => entry.id === game.id);
		if (!was || !is) continue;
		const target = Math.max(1, game.target ?? 1);
		if (is.doneAt && !was.doneAt) moments.push({ kind: "done", title: `${game.title} geschafft`, sub: `${after.team.done} von ${after.team.total} Spielen` });
		else if (is.tries > was.tries) moments.push({ kind: "reset", title: "Von vorn", sub: `${game.title}, Versuch ${is.tries + 1}` });
		else if (!is.doneAt && !was.doneAt && is.count > was.count)
			moments.push({ kind: "win", title: `${is.count} von ${target}`, sub: game.title, slots: { count: is.count, target } });
	}
	if (hasStarted(before.team) && hasStarted(after.team) && before.team.rank !== after.team.rank) {
		const up = after.team.rank < before.team.rank;
		moments.push({
			kind: up ? "up" : "down",
			title: `Platz ${after.team.rank}`,
			sub: up ? "Aufgeholt!" : after.ahead ? `${after.ahead.name} hat euch überholt` : "Zurückgefallen",
		});
	}
	return moments;
}

/**
 * Which rows of the leaderboard are visible. With more teams than rows, the first three stay and the rest takes turns.
 * The last page is filled up with teams from the page before. Hidden teams wait at the first or last turning row.
 */
export function leaderboardSlots(count: number, rows: number, page: number): { slot: number; visible: boolean }[] {
	const pinned = rows >= 5 && count > rows ? 3 : 0;
	const perPage = Math.max(1, rows - pinned);
	const pages = Math.max(1, Math.ceil((count - pinned) / perPage));
	return Array.from({ length: count }, (_, index) => {
		if (index < pinned) return { slot: index, visible: true };
		const position = index - pinned;
		const start = Math.max(0, Math.min((page % pages) * perPage, count - pinned - perPage));
		const row = position - start;
		return { slot: pinned + Math.max(0, Math.min(perPage - 1, row)), visible: row >= 0 && row < perPage };
	});
}

/** "8 Tage 03:12:44" until the start. */
export function formatCountdown(ms: number): string {
	const seconds = Math.ceil(Math.max(0, ms) / 1000);
	const days = Math.floor(seconds / 86_400);
	const clock = [Math.floor((seconds % 86_400) / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((part) => String(part).padStart(2, "0")).join(":");
	return days ? `${days} ${days === 1 ? "Tag" : "Tage"} ${clock}` : clock;
}

/* ------------------------------------------------------------------ demo */

export const DEMO_STEP_MS = 5000;
const DEMO_STEPS = 9;
const DEMO_ELAPSED = 5 * 3_600_000 + 1_234_000;

/** Demo progress: walks through a win, a lost streak, a finished game, a new place and the finish, then starts over. */
export function demoTeamFeed(feed: TeamFeed, tick: number): TeamFeed {
	const step = tick % DEMO_STEPS;
	const { games } = feed.challenge;
	const main = Math.max(
		0,
		games.findIndex((game) => game.type === "counter")
	);
	const target = Math.max(1, games[main]?.target ?? 1);
	const finished = step === 8;
	const mainDone = step >= 6;
	const count = mainDone ? target : [0, 1, 2, 0, 1, target - 1][step];
	const otherDone = games
		.map((_, index) => index)
		.filter((index) => index !== main)
		.slice(0, 2);
	const done = finished ? games.length : 2 + (mainDone ? 1 : 0);
	const next = games.findIndex((_, index) => index !== main && !otherDone.includes(index));
	const elapsedMs = DEMO_ELAPSED + step * DEMO_STEP_MS;
	return {
		...feed,
		challenge: { ...feed.challenge, status: "open", startAt: new Date(feed.serverNow - elapsedMs).toISOString() },
		team: {
			...feed.team,
			status: finished ? "finished" : "running",
			running: !finished,
			elapsedMs,
			done,
			rank: finished ? 1 : step >= 7 ? 2 : 3,
			currentGameId: finished ? null : (games[mainDone ? next : main]?.id ?? null),
			games: games.map((game, index) => {
				const isDone = finished || otherDone.includes(index) || (index === main && mainDone);
				const gameTarget = Math.max(1, game.target ?? 1);
				return {
					id: game.id,
					count: isDone ? gameTarget : index === main ? Math.min(count, target) : 0,
					tries: index === main && step >= 3 ? 2 : 1,
					doneAt: isDone ? new Date(feed.serverNow).toISOString() : null,
					playMs: 0,
					playing: false,
				};
			}),
		},
		ahead: finished ? null : { name: "Team Beispiel", done: step >= 7 ? 4 : 3, rank: step >= 7 ? 1 : 2, status: "running" },
		behind: { name: "Team Vier", done: 1, rank: 4, status: "running" },
	};
}

/** Demo leaderboard: real team names with made-up progress; two teams swap places again and again. */
export function demoLeaderboard(view: PublicChallenge, tick: number): PublicChallenge {
	if (!view.challenge) return view;
	const { games } = view.challenge;
	const elapsed = DEMO_ELAPSED + tick * DEMO_STEP_MS;
	const teams = view.teams
		.filter((team) => team.status !== "forming")
		.map((team, index) => {
			const boost = tick % 2 === 1 && index === 3 ? 2.5 : 0;
			return { team, score: Math.max(0, games.length - index + boost) };
		})
		.sort((a, b) => b.score - a.score)
		.map(({ team, score }, index): PublicTeam => {
			const done = Math.min(games.length, Math.floor(score));
			const finished = done === games.length;
			return {
				...team,
				status: finished ? "finished" : index % 5 === 4 ? "paused" : "running",
				running: !finished,
				rank: index + 1,
				done,
				total: games.length,
				elapsedMs: finished ? DEMO_ELAPSED - 600_000 : elapsed,
				currentGameId: finished ? null : (games[done]?.id ?? null),
				games: games.map((game, position) => ({
					id: game.id,
					count: 0,
					tries: 0,
					doneAt: position < done ? new Date(view.serverNow).toISOString() : null,
					playMs: 0,
					playing: false,
				})),
			};
		});
	return { ...view, teams, challenge: { ...view.challenge, status: "open", startAt: new Date(view.serverNow - elapsed).toISOString() } };
}
