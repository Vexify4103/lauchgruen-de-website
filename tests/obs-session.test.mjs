import assert from "node:assert/strict";
import test from "node:test";
import { championPool, nextLpPoint, summarizeObsSession } from "../src/lib/obs-session.ts";

test("counts the full stream session while only exposing five recent games", () => {
	const games = [false, true, false, false, false, true, true].map((win, index) => ({ id: index, win }));
	const summary = summarizeObsSession(games);

	assert.equal(summary.wins, 3);
	assert.equal(summary.losses, 4);
	assert.equal(summary.winRate, 43);
	assert.deepEqual(
		summary.visibleGames.map((game) => game.id),
		[0, 1, 2, 3, 4]
	);
});

test("handles an empty session", () => {
	assert.deepEqual(summarizeObsSession([]), {
		wins: 0,
		losses: 0,
		winRate: 0,
		visibleGames: [],
	});
});

test("adds up games per champion, most played first", () => {
	const game = (championName, win, kda) => ({ championName, championIconUrl: "", win, kda });
	const pool = championPool([game("Zoe", true, "1/2/3"), game("Ahri", false, "4/5/6"), game("Ahri", true, "10/0/1")]);
	assert.deepEqual(
		pool.map((entry) => [entry.championName, entry.wins, entry.losses, entry.kills, entry.deaths, entry.assists]),
		[
			["Ahri", 1, 1, 14, 5, 7],
			["Zoe", 1, 0, 1, 2, 3],
		]
	);
});

test("the LP line only gets a point when another game was counted", () => {
	const baseline = { wins: 10, losses: 5 };
	assert.equal(nextLpPoint([], baseline, { wins: 10, losses: 5, score: 100 }), null);
	assert.deepEqual(nextLpPoint([], baseline, { wins: 11, losses: 5, score: 120 }), { games: 16, score: 120 });
	assert.equal(nextLpPoint([{ games: 16, score: 120 }], baseline, { wins: 11, losses: 5, score: 90 }), null);
});
