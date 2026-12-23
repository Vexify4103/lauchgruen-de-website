import assert from "node:assert/strict";
import test from "node:test";
import { applyTeamAction } from "../src/lib/winchallenge/actions.ts";
import { teamGames, withTeamRule } from "../src/lib/winchallenge/team-rules.ts";

const games = [
	{ id: "lol", title: "LoL Duo Queue", goal: "3 Siege in Folge", type: "counter", target: 3, note: "Ranked Solo/Duo" },
	{ id: "mc", title: "Minecraft", goal: "Durchspielen", type: "check" },
];
const rule = { title: "LoL Ranked Flex", goal: "3 Siege in Folge, ohne Urgot", reason: "Ränge zu weit auseinander" };
const team = { id: "t", status: "running", segments: [{ start: "2027-01-02T14:00:00.000Z" }], adjustMs: 0, progress: {}, memberIds: ["a", "b"], version: 1 };

test("a team rule changes only the text of that game", () => {
	const [lol, mc] = teamGames(games, { lol: rule });
	assert.deepEqual({ ...lol }, { ...games[0], title: rule.title, goal: rule.goal, note: undefined, ruleReason: rule.reason });
	assert.equal(mc, games[1]);
	assert.deepEqual(teamGames(games, undefined), games);
	assert.deepEqual(teamGames(games, { gone: rule }), games);
});

test("a team rule survives progress and can be removed again", () => {
	const ruled = withTeamRule(team, "lol", rule);
	assert.equal(team.gameRules, undefined);
	const played = applyTeamAction(ruled, { action: "plus", gameId: "lol" }, { games, startAt: "2027-01-02T14:00:00.000Z", now: new Date("2027-01-02T15:00:00.000Z") });
	assert.equal(played.progress.lol.count, 1);
	assert.deepEqual(played.gameRules, { lol: rule });
	const cleared = withTeamRule(played, "lol", null);
	assert.equal("gameRules" in cleared, false);
	assert.equal(cleared.progress.lol.count, 1);
});

test("a team rule can raise the counter target", () => {
	const own = { ...rule, target: 4 };
	assert.equal(teamGames(games, { lol: own })[0].target, 4);
	assert.equal(teamGames(games, { mc: own })[1].target, undefined);
	const ctx = { games, startAt: "2027-01-02T14:00:00.000Z", now: new Date("2027-01-02T15:00:00.000Z") };
	const press = (from, times) => Array.from({ length: times }).reduce((current) => applyTeamAction(current, { action: "plus", gameId: "lol" }, ctx), from);
	const three = press(withTeamRule(team, "lol", own), 3);
	assert.equal(three.progress.lol.count, 3);
	assert.equal(three.progress.lol.doneAt, undefined);
	const four = press(three, 1);
	assert.equal(four.progress.lol.count, 4);
	assert.ok(four.progress.lol.doneAt);
	const undone = applyTeamAction(four, { action: "undo", gameId: "lol" }, ctx);
	assert.equal(undone.progress.lol.count, 3);
	assert.equal(undone.progress.lol.doneAt, undefined);
	assert.ok(press(team, 3).progress.lol.doneAt, "teams without a rule still need three");
});
