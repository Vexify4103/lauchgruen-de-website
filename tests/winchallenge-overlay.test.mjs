import assert from "node:assert/strict";
import test from "node:test";
import { advanceView, demoLeaderboard, demoTeamFeed, formatCountdown, leaderboardSlots, pollDelay, raceText, rivalsOf, teamMoments } from "../src/lib/winchallenge/overlay.ts";

const games = [
	{ id: "lol", title: "LoL", goal: "4 Siege", type: "counter", target: 4 },
	{ id: "mc", title: "Minecraft", goal: "Durchspielen", type: "check" },
	{ id: "fg", title: "Fall Guys", goal: "Gewinnen", type: "check" },
	{ id: "fn", title: "Fortnite", goal: "2 Siege", type: "counter", target: 2 },
];
const state = (id, over = {}) => ({ id, count: 0, tries: 0, doneAt: null, playMs: 0, playing: false, ...over });
const team = (slug, over = {}) => ({
	slug,
	name: slug.toUpperCase(),
	status: "running",
	rank: 1,
	done: 0,
	total: 4,
	elapsedMs: 1000,
	running: true,
	finishedAt: null,
	members: [],
	currentGameId: "lol",
	gameRules: {},
	games: games.map((game) => state(game.id)),
	...over,
});
const feed = (over = {}, rest = {}) => ({
	serverNow: 1_000_000,
	challenge: { name: "WC", status: "open", startAt: new Date(0).toISOString(), games },
	team: team("a", over),
	teamCount: 3,
	ahead: null,
	behind: null,
	...rest,
});
const withLol = (over) => ({ games: [state("lol", over), ...games.slice(1).map((game) => state(game.id))] });
const kinds = (before, after) => teamMoments(before, after).map((moment) => moment.kind);

test("a cached view moves running clocks only", () => {
	const view = { serverNow: 1000, challenge: null, teams: [team("a", { games: [state("lol", { playing: true, playMs: 5 })] }), team("b", { running: false })] };
	const later = advanceView(view, 2200);
	assert.equal(later.serverNow, 2200);
	assert.deepEqual(
		later.teams.map((entry) => entry.elapsedMs),
		[2200, 1000]
	);
	assert.equal(later.teams[0].games[0].playMs, 1205);
	assert.equal(view.teams[0].elapsedMs, 1000);
});

test("polling is fast only around the race", () => {
	const start = Date.parse("2027-01-02T14:00:00Z");
	const at = (serverNow, over = {}) => pollDelay({ serverNow, status: "open", startAt: new Date(start).toISOString(), ...over }, 2000);
	assert.equal(at(start - 3_600_000), 30_000);
	assert.equal(at(start - 60_000), 2000);
	assert.equal(at(start + 1, { teamStatus: "running" }), 2000);
	assert.equal(at(start + 1, { teamStatus: "finished" }), 15_000);
	assert.equal(at(start + 1, { status: "ended" }), 60_000);
});

test("race text names the next rival", () => {
	const teams = [team("a", { rank: 1, done: 3 }), team("b", { rank: 2, done: 1 }), team("c", { rank: 3, done: 1 }), team("d", { status: "ready", rank: 4 })];
	const text = (index) => raceText({ team: teams[index], ...rivalsOf(teams, teams[index].slug) });
	assert.deepEqual([0, 1, 2, 3].map(text), ["Führt mit 2 Spielen", "2 Spiele hinter A", "Knapp hinter B", ""]);
	const tied = [team("a"), team("b")];
	assert.equal(raceText({ team: tied[0], ...rivalsOf(tied, "a") }), "Gleichauf mit B");
	assert.equal(raceText({ team: tied[1], ...rivalsOf(tied, "b") }), "Gleichauf mit A");
});

test("moments: win, lost streak, game done, place, finish", () => {
	assert.deepEqual(kinds(feed(), feed(withLol({ count: 1 }))), ["win"]);
	assert.equal(teamMoments(feed(), feed(withLol({ count: 1 })))[0].title, "1 von 4");
	assert.deepEqual(kinds(feed(withLol({ count: 2 })), feed(withLol({ count: 0, tries: 1 }))), ["reset"]);
	assert.deepEqual(kinds(feed({ ...withLol({ count: 3 }), rank: 2 }), feed({ ...withLol({ count: 4, doneAt: "x" }), rank: 1, done: 1 })), ["done", "up"]);
	assert.deepEqual(kinds(feed({ rank: 1 }), feed({ rank: 2 }, { ahead: { name: "B", done: 1, rank: 1, status: "running" } })), ["down"]);
	assert.deepEqual(kinds(feed(withLol({ count: 3 })), feed({ ...withLol({ count: 4, doneAt: "x" }), status: "finished" })), ["finish"]);
});

test("corrections and the start stay silent", () => {
	assert.deepEqual(kinds(feed(withLol({ count: 2 })), feed(withLol({ count: 1 }))), []);
	assert.deepEqual(kinds(feed(withLol({ count: 4, doneAt: "x" })), feed(withLol({ count: 3 }))), []);
	assert.deepEqual(kinds(feed({ status: "ready", rank: 9 }), feed({ rank: 1 })), []);
	assert.deepEqual(kinds(feed({ status: "finished" }), feed({ status: "finished" })), []);
});

test("leaderboard pages keep the podium and show every team", () => {
	const visible = (count, rows, page) => leaderboardSlots(count, rows, page).flatMap((entry, index) => (entry.visible ? [index] : []));
	assert.deepEqual(visible(5, 8, 3), [0, 1, 2, 3, 4]);
	assert.deepEqual(visible(11, 8, 0), [0, 1, 2, 3, 4, 5, 6, 7]);
	assert.deepEqual(visible(11, 8, 1), [0, 1, 2, 6, 7, 8, 9, 10]);
	assert.deepEqual(visible(11, 8, 2), visible(11, 8, 0));
	assert.ok(leaderboardSlots(11, 8, 0).every((entry) => entry.slot < 8));
	assert.deepEqual(visible(4, 2, 1), [2, 3]);
});

test("countdown and demo run", () => {
	assert.equal(formatCountdown(8 * 86_400_000 + 3 * 3_600_000 + 1000), "8 Tage 03:00:01");
	assert.equal(formatCountdown(65_000), "00:01:05");
	const run = Array.from({ length: 9 }, (_, tick) => demoTeamFeed(feed(), tick));
	const seen = run.slice(1).flatMap((next, index) => kinds(run[index], next));
	assert.deepEqual([...new Set(seen)].sort(), ["done", "finish", "reset", "up", "win"]);
	const board = demoLeaderboard({ serverNow: 1_000_000, challenge: { startAt: "x", games }, teams: ["a", "b", "c", "d", "e"].map((slug) => team(slug)) }, 1);
	assert.deepEqual(
		board.teams.map((entry) => entry.rank),
		[1, 2, 3, 4, 5]
	);
});
