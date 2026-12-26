import assert from "node:assert/strict";
import test from "node:test";
import { applyTeamAction } from "../src/lib/winchallenge/actions.ts";
import { deckAction, deckState, lastDoneGame } from "../src/lib/winchallenge/deck.ts";
import { dueReminders, progressPost, startReminder } from "../src/lib/winchallenge/notify-text.ts";
import { isStreamingSoftware, missingChecks, readyChecks } from "../src/lib/winchallenge/readiness.ts";
import { winStats } from "../src/lib/winchallenge/stats.ts";
import { correctedFinalMs } from "../src/lib/winchallenge/timer.ts";
import { publicTips } from "../src/lib/winchallenge/tips.ts";

const startAt = "2027-01-02T14:00:00.000Z";
const games = [
	{ id: "lol", title: "LoL Duo", goal: "3 Siege", type: "counter", target: 3 },
	{ id: "mc", title: "Minecraft", goal: "Drache", type: "check" },
];
const challenge = { id: "c", name: "Win Challenge", status: "open", startAt, games };
const HOUR = 3_600_000;
const team = (overrides = {}) => ({
	id: "t",
	name: "Team",
	slug: "team",
	status: "running",
	segments: [{ start: startAt }],
	adjustMs: 0,
	progress: {},
	memberIds: ["a", "b"],
	...overrides,
});
const press = (value, input) => deckAction(deckState(value, challenge), input, lastDoneGame(value));
const code = (expected) => (error) => error.code === expected;

test("deck keys follow the current game and the game type", () => {
	assert.deepEqual(press(team({ currentGameId: "lol" }), { action: "plus" }), { action: "plus", gameId: "lol" });
	assert.deepEqual(press(team({ currentGameId: "mc" }), { action: "plus" }), { action: "done", gameId: "mc" });
	assert.deepEqual(press(team(), { action: "reset", gameId: "lol" }), { action: "reset", gameId: "lol" });
	assert.throws(() => press(team({ currentGameId: "mc" }), { action: "reset" }), code("wrong-type"));
	assert.throws(() => press(team(), { action: "plus" }), code("no-game"));
	assert.throws(() => press(team(), { action: "plus", gameId: "weg" }), code("unknown-game"));
});

test("deck minus takes back the win that just finished a game", () => {
	const now = new Date(Date.parse(startAt) + HOUR);
	const won = applyTeamAction(team({ currentGameId: "mc" }), { action: "done", gameId: "mc" }, { games, startAt, now });
	assert.equal(won.currentGameId, undefined);
	assert.throws(() => press(won, { action: "plus", gameId: "mc" }), code("already-done"));
	assert.deepEqual(press(won, { action: "minus" }), { action: "undo", gameId: "mc" });
});

test("deck timer key starts, pauses and resumes; game key walks through open games", () => {
	assert.deepEqual(press(team({ status: "ready" }), { action: "timer" }), { action: "start" });
	assert.deepEqual(press(team(), { action: "timer" }), { action: "pause" });
	assert.deepEqual(press(team({ status: "paused" }), { action: "timer" }), { action: "resume" });
	assert.throws(() => press(team({ status: "finished" }), { action: "timer" }), code("finished"));
	assert.deepEqual(press(team(), { action: "current" }), { action: "current", gameId: "lol" });
	assert.deepEqual(press(team({ currentGameId: "lol" }), { action: "current" }), { action: "current", gameId: "mc" });
	assert.deepEqual(press(team({ currentGameId: "mc" }), { action: "current" }), { action: "current", gameId: "lol" });
});

test("deck uses the team's own target", () => {
	const state = deckState(team({ gameRules: { lol: { title: "Flex", goal: "4", reason: "x", target: 4 } } }), challenge);
	assert.equal(state.games[0].target, 4);
	assert.equal(state.games[0].title, "Flex");
});

test("reminders have a window and a key per start time", () => {
	const at = (hours) => dueReminders(challenge, Date.parse(startAt) - hours * HOUR).map((entry) => entry.kind);
	assert.deepEqual(at(25), []);
	assert.deepEqual(at(24), ["day"]);
	assert.deepEqual(at(19), []);
	assert.deepEqual(at(1), ["hour"]);
	assert.deepEqual(at(0.2), []);
	assert.deepEqual(at(-1), []);
	const [first] = dueReminders(challenge, Date.parse(startAt) - HOUR);
	const moved = "2027-01-03T14:00:00.000Z";
	const [second] = dueReminders({ ...challenge, startAt: moved }, Date.parse(moved) - HOUR);
	assert.notEqual(first.key, second.key);
	const ended = { ...challenge, status: "ended", endedAt: startAt };
	const after = (days) => dueReminders(ended, Date.parse(startAt) + days * 24 * HOUR).map((entry) => entry.key);
	assert.deepEqual([after(1), after(2.5), after(4), after(7.5), after(9)], [[], ["c:subs:2"], [], ["c:subs:7"], []]);
});

test("reminder names the start in German time and only what is missing", () => {
	const checks = readyChecks({ hasPartner: true, twitchLinked: true, subOk: false, subChannel: "col", fallbackChannel: "lauchgruen", tracking: null, overlaySeen: false });
	assert.deepEqual(
		missingChecks(checks).map((check) => check.id),
		["sub"]
	);
	const text = startReminder({ kind: "day", challenge, team: "A_B", partner: "Col", checks });
	assert.match(text, /Samstag, 2\. Januar, 15:00 Uhr/);
	assert.match(text, /A\\_B/);
	assert.match(text, /Auf col kann niemand Subs verschenken/);
	assert.doesNotMatch(text, /Overlay/);
	assert.ok(text.length < 2000);
	assert.equal(missingChecks(readyChecks({ hasPartner: true, twitchLinked: true, subOk: null, subChannel: "x", fallbackChannel: "y", tracking: null, overlaySeen: false })).length, 0);
});

test("posts name progress or the finish", () => {
	const base = { team: "T", slug: "t", game: "LoL", done: 1, total: 2, place: 0 };
	assert.equal(progressPost({ ...base, finalMs: null }).title, "T hat LoL geschafft");
	assert.match(progressPost({ ...base, finalMs: HOUR, place: 1 }).title, /als erstes Team/);
	assert.match(progressPost({ ...base, finalMs: HOUR, place: 3 }).description, /Platz 3/);
});

test("only streaming software counts as opened overlay", () => {
	assert.ok(isStreamingSoftware("Mozilla/5.0 Chrome/127.0.0.0 Safari/537.36 OBS/31.0.1"));
	assert.ok(!isStreamingSoftware("Mozilla/5.0 (Windows NT 10.0) Chrome/140.0.0.0 Safari/537.36"));
	assert.ok(!isStreamingSoftware(null));
});

test("guesses rank by team, then time, then who was first", () => {
	const teams = [
		{ id: "1", slug: "eins", name: "Eins" },
		{ id: "2", slug: "zwei", name: "Zwei" },
	];
	const tip = (name, teamId, hours, at = "1") => ({ challengeId: "c", discordId: name, name, teamId, guessMs: hours * HOUR, at });
	const tips = [tip("knapp-falsch", "2", 10), tip("spät", "1", 12, "3"), tip("früh", "1", 8, "2"), tip("weit", "1", 30), tip("weg", "geloescht", 10)];
	const open = publicTips(tips, teams, null);
	assert.deepEqual([open.total, open.byTeam, open.ranking.length], [4, { zwei: 1, eins: 3 }, 0]);
	const done = publicTips(tips, teams, { ids: ["1"], elapsedMs: 10 * HOUR });
	assert.deepEqual(
		done.ranking.map((row) => row.name),
		["früh", "spät", "weit", "knapp-falsch"]
	);
	assert.ok(!JSON.stringify(done).includes("discordId"));
});

test("stats skip untracked times and own rules", () => {
	const row = (slug, elapsedMs, playMs, overrides = {}) => ({
		slug,
		name: slug,
		elapsedMs,
		finishedAt: startAt,
		gameRules: {},
		games: [
			{ id: "lol", count: 3, tries: 2, doneAt: startAt, playMs, playing: false },
			{ id: "mc", count: 1, tries: 0, doneAt: startAt, playMs: 0, playing: false },
		],
		...overrides,
	});
	const view = { challenge: { games }, teams: [row("a", 100, 50), row("b", 130, 40), row("c", 500, 10, { gameRules: { lol: {} } })] };
	const stats = winStats(view);
	assert.deepEqual(
		stats.fastest.map((entry) => [entry.gameId, entry.team.slug]),
		[["lol", "b"]]
	);
	assert.equal(stats.mostTries.tries, 3);
	assert.deepEqual([stats.closest.first.slug, stats.closest.second.slug, stats.closest.gapMs], ["a", "b", 30]);
	assert.deepEqual(winStats({ challenge: null, teams: [] }), { fastest: [], mostTries: null, closest: null });
});

test("correcting a finished team keeps pauses and a late start in its time", () => {
	const finishedAt = new Date(Date.parse(startAt) + 10 * HOUR).toISOString();
	// Started 2 h late and paused 3 h: segments add up to 5 h, the clock still says 10 h.
	assert.equal(correctedFinalMs({ finishedAt, finalMs: 10 * HOUR, adjustMs: -HOUR }, startAt), 9 * HOUR);
});

test("sub detection is offered to channel owners, optional and named in the reminder", () => {
	const input = { hasPartner: true, twitchLinked: true, subOk: true, subChannel: "col", fallbackChannel: "lauchgruen", overlaySeen: false };
	const off = readyChecks({ ...input, tracking: { channel: "col", on: false } });
	assert.equal(missingChecks(off).length, 0);
	const text = (checks) => startReminder({ kind: "day", challenge, team: "A", partner: "Col", checks });
	assert.match(text(off), /Sub-Erkennung/);
	assert.doesNotMatch(text(readyChecks({ ...input, tracking: { channel: "col", on: true } })), /Sub-Erkennung/);
	assert.ok(!readyChecks({ ...input, tracking: null }).some((check) => check.id === "tracking"));
});
