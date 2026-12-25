import assert from "node:assert/strict";
import test from "node:test";
import { checkForAlert } from "../src/lib/overlay-alert.ts";

const NOW = Date.UTC(2026, 11, 25, 20, 0, 0);
const game = (minutesAgo, win = true) => ({ endedAt: new Date(NOW - minutesAgo * 60_000).toISOString(), win });
const rank = (wins, score, over = {}) => ({ queueId: 420, tier: "GOLD", division: "II", wins, losses: 10, score, ...over });
const seen = (data) => checkForAlert(null, data, NOW).memory;

test("nothing is announced when the overlay starts", () => {
	assert.equal(checkForAlert(null, { games: [game(2)], rank: rank(10, 1250) }, NOW).alert, null);
});

test("a finished game is announced once, with its LP", () => {
	const memory = seen({ games: [game(50)], rank: rank(10, 1250) });
	const data = { games: [game(2), game(50)], rank: rank(11, 1271) };
	const first = checkForAlert(memory, data, NOW);
	assert.equal(first.alert.lp, 21);
	assert.equal(first.alert.promoted, false);
	assert.equal(checkForAlert(first.memory, data, NOW).alert, null);
});

test("the first game of a stream is announced", () => {
	const memory = seen({ games: [], rank: rank(10, 1250) });
	assert.equal(checkForAlert(memory, { games: [game(1, false)], rank: rank(10, 1232, { losses: 11 }) }, NOW).alert.lp, -18);
});

test("a promotion is recognised for divisions and tiers, a demotion is not", () => {
	const memory = seen({ games: [], rank: rank(10, 1290) });
	const after = (next, win = true) => checkForAlert(memory, { games: [game(1, win)], rank: next }, NOW).alert.promoted;
	assert.equal(after(rank(11, 1310, { division: "I" })), true);
	assert.equal(after(rank(11, 1610, { tier: "PLATINUM", division: "IV" })), true);
	assert.equal(after(rank(10, 1190, { division: "III", losses: 11 }), false), false);
});

test("it waits one refresh for late LP and then announces without them", () => {
	const memory = seen({ games: [], rank: rank(10, 1250) });
	const late = { games: [game(1)], rank: rank(10, 1250) };
	const first = checkForAlert(memory, late, NOW);
	assert.equal(first.alert, null);
	assert.equal(checkForAlert(first.memory, { games: [game(1)], rank: rank(11, 1270) }, NOW).alert.lp, 20);
	assert.equal(checkForAlert(first.memory, late, NOW).alert.lp, null);
});

test("old results, several games at once and another queue show no wrong LP", () => {
	const memory = seen({ games: [game(200)], rank: rank(10, 1250) });
	assert.equal(checkForAlert(memory, { games: [game(40), game(200)], rank: rank(11, 1270) }, NOW).alert, null);
	assert.equal(checkForAlert(memory, { games: [game(1), game(40), game(200)], rank: rank(12, 1290) }, NOW).alert.lp, null);
	assert.equal(checkForAlert(memory, { games: [game(1), game(200)], rank: rank(11, 1270, { queueId: 440 }) }, NOW).alert.lp, null);
});
