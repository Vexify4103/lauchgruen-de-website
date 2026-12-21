import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import * as shared from "../src/lib/tournament-cast-shared.ts";

const require = createRequire(import.meta.url);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const compile = (path, modules) => {
	const output = ts.transpileModule(read(path), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
	const compiled = { exports: {} };
	new Function("require", "exports", output)((name) => modules[name] ?? require(name), compiled.exports);
	return compiled.exports;
};

const STREAMER = shared.MAIN_STREAMER_DISCORD_ID;

/** Route and store run for real; only the database, Discord queue and login are replaced. */
function harness() {
	const state = { actor: "admin", mode: "live", jobs: [], audit: [], queueFails: false, castDoc: null, stored: {} };
	const matches = [
		{ id: "m1", teamAName: "Alpha", teamBName: "Bravo", round: "Runde 1", status: "Pending" },
		{ id: "m2", teamAName: "Charlie", teamBName: "Delta", round: "Runde 1", status: "Scheduled" },
		{ id: "open", teamAName: "Alpha", teamBName: null, round: "Finale", status: "Locked" },
		{ id: "done", teamAName: "Echo", teamBName: "Foxtrot", round: "Runde 1", status: "Finished" },
	];
	const settings = async () => ({ activeTournament: { id: "cup", mode: state.mode } });
	const store = compile("src/lib/tournament-cast.ts", {
		"@/lib/tournament-cast-shared": shared,
		"@/lib/tournament-settings": { getTournamentSettings: settings },
		"@/lib/tournament-storage": {
			readStoredMatch: async (id) => state.stored[id] ?? null,
			setCastedMatch: async (match) => {
				for (const entry of Object.values(state.stored)) if (entry.status !== "Finished") entry.isCasted = false;
				if (match) state.stored[match.id] = { ...state.stored[match.id], id: match.id, isCasted: true };
			},
		},
		"@/lib/mongo": {
			getDb: async () => ({
				collection: () => ({
					findOne: async ({ _id }) => (state.castDoc?._id === _id ? { ...state.castDoc } : null),
					updateOne: async (filter, update, options) => {
						const hit = state.castDoc?._id === filter._id && (!filter.revision || filter.revision === state.castDoc.revision);
						if (hit || options?.upsert) state.castDoc = { ...state.castDoc, _id: filter._id, ...update.$set };
						return { matchedCount: hit ? 1 : 0 };
					},
				}),
			}),
		},
	});
	const route = compile("src/app/api/tournament/cast/route.ts", {
		"next/server": { NextResponse: Response },
		"@/lib/auth": { auth: async () => (state.actor ? { user: { discordId: state.actor, discordHandle: state.actor } } : null) },
		"@/lib/discord-job-queue": {
			enqueueDiscordJob: async (job) => {
				if (state.queueFails) throw new Error("queue down");
				state.jobs.push(job);
			},
		},
		"@/lib/match-control": { getMatchControlContext: async () => ({ matches }) },
		"@/lib/tournament-audit": { writeAuditLog: async (entry) => state.audit.push(entry) },
		"@/lib/tournament-events": { writeTournamentEvent: async () => {} },
		"@/lib/tournament-cast": store,
		"@/lib/tournament-cast-shared": shared,
		"@/lib/tournament-kind": { usesUltimateBravery: () => false },
		"@/lib/tournament-settings": { getTournamentSettings: settings },
		"@/lib/tournament-storage": { TOURNAMENT_OWNER_DISCORD_IDS: new Set(["admin", STREAMER]) },
	});
	const post = async (body) => {
		const response = await route.POST(new Request("http://local/", { method: "POST", body: JSON.stringify(body) }));
		return { status: response.status, body: await response.json() };
	};
	return { state, post, get: async () => (await route.GET()).json(), set: (matchId) => post({ action: "set", matchId }) };
}

test("an admin sets the cast, the streamer gets one DM and confirms it", async (t) => {
	const { state, post, set, get } = harness();
	t.mock.method(console, "error", () => {});
	const first = await set("m1");
	assert.equal(first.status, 200);
	assert.equal(first.body.cast.teamA, "Alpha");
	assert.equal(first.body.cast.seenAt, null);
	assert.equal(state.jobs.length, 1);
	assert.equal(state.jobs[0].operations[0].discordId, STREAMER);
	await set("m1");
	assert.equal(state.jobs.length, 1, "a double click sends nothing");

	assert.equal((await post({ action: "seen", revision: first.body.cast.revision })).status, 403, "only the streamer can confirm");
	state.actor = STREAMER;
	const seen = await post({ action: "seen", revision: first.body.cast.revision });
	assert.equal(seen.status, 200);
	assert.ok(seen.body.cast.seenAt);
	state.actor = "admin";
	assert.ok((await get()).cast.seenAt, "the admin sees the confirmation");
});

test("switching back and forth keeps one cast and sends a new message each time", async () => {
	const { state, post, set } = harness();
	const old = (await set("m1")).body.cast.revision;
	await set("m2");
	await set("m1");
	assert.equal(new Set(state.jobs.map((job) => job.operations[0].dedupeKey)).size, 3);
	assert.deepEqual([state.stored.m1.isCasted, state.stored.m2.isCasted], [true, false]);
	state.actor = STREAMER;
	const late = await post({ action: "seen", revision: old });
	assert.equal(late.status, 409);
	assert.equal(late.body.cast.seenAt, null, "an old click does not confirm the new cast");
});

test("the streamer's own choice needs no DM and counts as seen", async () => {
	const { state, set } = harness();
	state.actor = STREAMER;
	assert.ok((await set("m1")).body.cast.seenAt);
	assert.equal(state.jobs.length, 0);
});

test("a finished or reset match is no longer the main cast", async () => {
	const { state, set, get } = harness();
	await set("m1");
	state.stored.m1.status = "Finished";
	assert.equal((await get()).cast, null);
	state.stored = {};
	assert.equal((await get()).cast, null);
});

test("removing the cast informs the streamer", async () => {
	const { state, set } = harness();
	await set("m1");
	assert.equal((await set(null)).body.cast, null);
	assert.equal(state.jobs[1].operations[0].payload.embeds[0].title, "Main Cast entfernt");
});

test("rejects strangers, unknown, finished and undecided matches", async () => {
	const { state, set } = harness();
	assert.equal((await set("nope")).status, 404);
	assert.equal((await set("done")).status, 409);
	assert.equal((await set("open")).status, 409);
	state.actor = "stranger";
	assert.equal((await set("m1")).status, 403);
	assert.equal(state.castDoc, null);
});

test("a broken Discord queue still saves the cast", async (t) => {
	const { state, set } = harness();
	t.mock.method(console, "error", () => {});
	state.queueFails = true;
	const result = await set("m1");
	assert.equal(result.body.cast.matchId, "m1");
	assert.match(result.body.message, /Discord-DM/);
});

test("saving a result cannot change the cast", () => {
	assert.doesNotMatch(read("src/app/api/tournament/matches/route.ts"), /isCasted/);
});
