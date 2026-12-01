import assert from "node:assert/strict";
import test from "node:test";
import { advanceOniTracker, demoOniReactions, divisionProgress, startOniTracker, winStreak } from "../src/components/obs/akuma/oni/oni-tracker.ts";

const NOW = Date.parse("2026-12-01T20:00:00Z");
const game = (matchId, win, overrides = {}) => ({ matchId, win, queueId: 420, endedAt: "2026-12-01T19:59:00Z", ...overrides });
const rank = (tier, division, leaguePoints, score, queueType = "RANKED_SOLO_5x5") => ({ queueType, tier, rank: division, leaguePoints, score });
const snapshot = (overrides = {}) => ({
	leagueLive: true,
	streamStartedAt: "2026-12-01T18:00:00Z",
	riotId: "Aoi Akuma#EUW",
	rank: rank("PLATINUM", "III", 40, 1740),
	lastGames: [],
	...overrides,
});
const kinds = (result) => result.reactions.map((reaction) => reaction.kind);

test("a finished game is announced once with its LP change", () => {
	const next = snapshot({ lastGames: [game("a", true)], rank: rank("PLATINUM", "III", 61, 1761) });
	const first = advanceOniTracker(startOniTracker(snapshot()), next, NOW);
	assert.deepEqual(kinds(first), ["result"]);
	assert.equal(first.reactions[0].lpChange, 21);
	assert.deepEqual(kinds(advanceOniTracker(first.tracker, next, NOW + 20_000)), []);
});

test("games that were there on load are not announced", () => {
	const loaded = snapshot({ lastGames: [game("a", true)] });
	assert.deepEqual(kinds(advanceOniTracker(startOniTracker(loaded), loaded, NOW)), []);
});

test("waits for the rank update, then gives up without LP", () => {
	const stale = snapshot({ lastGames: [game("a", false)] });
	const waiting = advanceOniTracker(startOniTracker(snapshot()), stale, NOW);
	assert.deepEqual(kinds(waiting), []);
	const settled = advanceOniTracker(waiting.tracker, { ...stale, rank: rank("PLATINUM", "III", 22, 1722) }, NOW + 40_000);
	assert.equal(settled.reactions[0].lpChange, -18);
	const gaveUp = advanceOniTracker(waiting.tracker, stale, NOW + 95_000);
	assert.equal(gaveUp.reactions[0].lpChange, null);
});

test("promotion and demotion follow the result", () => {
	const start = startOniTracker(snapshot({ rank: rank("PLATINUM", "III", 90, 1790) }));
	const up = advanceOniTracker(start, snapshot({ lastGames: [game("a", true)], rank: rank("PLATINUM", "II", 11, 1811) }), NOW);
	assert.deepEqual(kinds(up), ["result", "rankUp"]);
	const down = advanceOniTracker(up.tracker, snapshot({ lastGames: [game("b", false), game("a", true)], rank: rank("PLATINUM", "III", 75, 1775) }), NOW);
	assert.deepEqual(kinds(down), ["result", "rankDown"]);
});

test("demon mode starts on the third win and a loss ends it", () => {
	const wins = (...ids) => ids.map((id) => game(id, true));
	const third = advanceOniTracker(
		startOniTracker(snapshot({ lastGames: wins("b", "a") })),
		snapshot({ lastGames: wins("c", "b", "a"), rank: rank("PLATINUM", "III", 60, 1760) }),
		NOW
	);
	assert.deepEqual(kinds(third), ["result", "demon"]);
	const fourth = advanceOniTracker(third.tracker, snapshot({ lastGames: wins("d", "c", "b", "a"), rank: rank("PLATINUM", "III", 80, 1780) }), NOW);
	assert.deepEqual(kinds(fourth), ["result"]);
	const lost = advanceOniTracker(fourth.tracker, snapshot({ lastGames: [game("e", false), ...wins("d", "c", "b", "a")], rank: rank("PLATINUM", "III", 62, 1762) }), NOW);
	assert.equal(lost.reactions[0].endedStreak, 4);
});

test("account or queue switches never produce a wrong LP change", () => {
	const start = startOniTracker(snapshot());
	const smurf = advanceOniTracker(start, snapshot({ riotId: "DarkinAkuma#420", rank: rank("GOLD", "I", 10, 1510), lastGames: [game("a", true)] }), NOW);
	assert.deepEqual(kinds(smurf), ["result"]);
	assert.equal(smurf.reactions[0].lpChange, null);
	const switched = advanceOniTracker(start, snapshot({ rank: rank("GOLD", "II", 5, 1405, "RANKED_FLEX_SR") }), NOW);
	const flex = advanceOniTracker(switched.tracker, snapshot({ rank: rank("GOLD", "II", 25, 1425, "RANKED_FLEX_SR"), lastGames: [game("f", true, { queueId: 440 })] }), NOW);
	assert.equal(flex.reactions[0].lpChange, 20);
});

test("a short trip to another category keeps the known games", () => {
	const loaded = snapshot({ lastGames: [game("a", true)] });
	const away = advanceOniTracker(startOniTracker(loaded), snapshot({ leagueLive: false }), NOW);
	assert.deepEqual(kinds(advanceOniTracker(away.tracker, loaded, NOW)), []);
});

test("old games that load late stay silent and two games share no LP", () => {
	const start = startOniTracker(snapshot());
	const late = snapshot({ lastGames: [game("a", true, { endedAt: "2026-12-01T18:30:00Z" })] });
	assert.deepEqual(kinds(advanceOniTracker(start, late, NOW)), []);
	const both = advanceOniTracker(start, snapshot({ lastGames: [game("b", true), game("a", true)], rank: rank("PLATINUM", "III", 80, 1780) }), NOW);
	assert.deepEqual(kinds(both), ["result"]);
	assert.equal(both.reactions[0].lpChange, null);
});

test("division progress and streak helpers", () => {
	assert.deepEqual(divisionProgress(rank("PLATINUM", "III", 40, 0)), { tier: "PLATINUM", division: "II", percent: 40 });
	assert.deepEqual(divisionProgress(rank("PLATINUM", "I", 70, 0)), { tier: "EMERALD", division: "IV", percent: 70 });
	assert.deepEqual(divisionProgress(rank("DIAMOND", "I", 99, 0)), { tier: "MASTER", division: "", percent: 99 });
	assert.equal(divisionProgress(rank("MASTER", "I", 120, 0)), null);
	assert.equal(divisionProgress(null), null);
	assert.equal(winStreak([{ win: true }, { win: true }, { win: false }]), 2);
	assert.equal(winStreak([]), 0);
});

test("the all demo covers every reaction", () => {
	const demo = demoOniReactions(snapshot({ lastGames: [game("a", true)] }), "all", 1);
	assert.deepEqual(
		demo.map((reaction) => reaction.kind),
		["result", "result", "rankUp", "rankDown", "demon"]
	);
});
