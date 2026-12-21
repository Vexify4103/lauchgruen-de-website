import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import * as shared from "../src/lib/discord-cleanup-shared.ts";
import * as discord from "../src/lib/discord.ts";

const require = createRequire(import.meta.url);
function compile(path, modules, globals = {}) {
	const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
	const output = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
	const exports = {};
	new Function("require", "exports", ...Object.keys(globals), output)((name) => modules[name] ?? require(name), exports, ...Object.values(globals));
	return exports;
}

const teams = {
	alpha: {
		name: "Alpha",
		roleId: "r-a",
		textChannelId: "t-a",
		voiceChannelId: "v-a",
		players: [
			{ discordId: "p1", riotId: "One#EUW" },
			{ discordId: "gone", riotId: "Gone#EUW" },
		],
	},
};
const members = [
	{ id: "p1", roles: ["turnier", "captain", "r-a"], nick: "Eins | One#EUW" },
	{ id: "fan", roles: ["turnier"], nick: "Fan" },
];
const build = (extra) =>
	shared.buildDiscordCleanupOperations({
		...shared.collectCleanupTeams(teams),
		mode: "delete",
		members,
		currentTeams: {},
		tournamentRoleId: "turnier",
		captainRoleId: "captain",
		...extra,
	});

test("deleting removes every channel and role and never touches people who left", () => {
	const operations = build();
	assert.deepEqual(operations[0], { kind: "team-delete", teamKey: "alpha", roleId: "r-a", voiceChannelId: "v-a", textChannelId: "t-a", label: "Alpha: Discord aufräumen" });
	assert.deepEqual(
		operations.slice(1).map((entry) => [entry.kind, entry.discordId, entry.roleId]),
		[
			["role", "p1", "captain"],
			["role", "p1", "turnier"],
			["nickname-clear", "p1", undefined],
			["role", "fan", "turnier"],
		]
	);
});

test("archiving keeps the text channel", () => {
	const [team] = build({ mode: "archive" });
	assert.equal(team.textChannelId, undefined);
	assert.deepEqual([team.roleId, team.voiceChannelId], ["r-a", "v-a"]);
});

test("the current roster keeps its channels, roles and nicknames", () => {
	const current = { alpha: { ...teams.alpha, meta: { captain: { discordId: "p1" } } } };
	assert.deepEqual(
		build({ currentTeams: current }).map((entry) => entry.discordId),
		["fan"]
	);
});

test("a nickname the player chose later stays", () => {
	assert.ok(!build({ members: [{ id: "p1", roles: [], nick: "Neuer Name" }] }).some((entry) => entry.kind === "nickname-clear"));
});

test("the 14 days start on the last tournament day", () => {
	const ended = shared.tournamentEndedAt({ startAt: "2026-11-14T13:00:00.000Z", dayTwoStartAt: "2026-11-15T15:00:00.000Z" }, new Date("2026-12-16T13:00:00Z"));
	assert.equal(ended, "2026-11-15T15:00:00.000Z");
	assert.equal(shared.cleanupAvailableAt(ended), "2026-11-29T15:00:00.000Z");
	assert.equal(shared.tournamentEndedAt({ startAt: null, dayTwoStartAt: "2027-01-01T00:00:00Z" }, new Date("2026-12-16T13:00:00.000Z")), "2026-12-16T13:00:00.000Z");
});

/** Real cleanup store and route with an in-memory collection. */
function routeHarness({ activeMode = "teaser", activeId = "next", daysAgo = 20, botTeams = {} } = {}) {
	const docs = {};
	const state = { jobs: [], docs, unset: null, queueFails: false };
	const settings = { activeTournament: { id: activeId, name: "Cup", mode: activeMode }, structure: { startAt: new Date(Date.now() - daysAgo * 86400000).toISOString() } };
	const matches = (filter, doc) => doc && (!filter.status || filter.status.$in.includes(doc.status)) && (!filter.availableAt || doc.availableAt <= filter.availableAt.$lte);
	const collection = (name) =>
		name === "bot_state"
			? { findOne: async () => ({ teams: botTeams }), updateOne: async (_filter, update) => (state.unset = Object.keys(update.$unset)) }
			: {
					find: () => ({ sort: () => ({ toArray: async () => Object.values(docs) }) }),
					updateOne: async (filter, update) => {
						if (update.$setOnInsert && !docs[filter._id]) docs[filter._id] = { _id: filter._id, ...update.$setOnInsert };
						if (update.$set) Object.assign(docs[filter._id], update.$set);
					},
					findOneAndUpdate: async (filter, update) => {
						const doc = docs[filter._id];
						if (!matches(filter, doc)) return null;
						const before = { ...doc };
						Object.assign(doc, update.$set);
						return before;
					},
				};
	const store = compile("src/lib/discord-cleanup.ts", { "@/lib/mongo": { getDb: async () => ({ collection }) }, "@/lib/discord-cleanup-shared": shared });
	const route = compile("src/app/api/tournament/discord-cleanup/route.ts", {
		"next/server": { NextResponse: Response },
		"@/lib/auth": { auth: async () => ({ user: { discordId: "owner" } }) },
		"@/lib/discord": { listDiscordGuildMembers: async () => ({ ok: true, members }) },
		"@/lib/discord-cleanup": store,
		"@/lib/discord-cleanup-shared": shared,
		"@/lib/discord-job-queue": {
			enqueueDiscordJob: async (job) => {
				if (state.queueFails) throw new Error("down");
				state.jobs.push(job);
				return { id: "job" };
			},
		},
		"@/lib/tournament-audit": { writeAuditLog: async () => {} },
		"@/lib/tournament-settings": { getTournamentSettings: async () => settings },
		"@/lib/tournament-storage": { TOURNAMENT_OWNER_DISCORD_IDS: new Set(["owner"]) },
	});
	const post = async (mode, tournamentId = "old") =>
		(
			await route.POST(
				new Request("http://local/", {
					method: "POST",
					body: JSON.stringify({ tournamentId, mode, confirmation: mode === "delete" ? shared.DISCORD_DELETE_CONFIRMATION : undefined }),
				})
			)
		).status;
	return { state, store, settings, post, remember: () => store.rememberDiscordCleanup({ ...settings, activeTournament: { id: "old", name: "Alt", mode: "finished" } }, teams) };
}

test("an archived tournament can be archived on Discord first and deleted later, each only once", async () => {
	const { state, store, settings, post, remember } = routeHarness();
	await remember();
	const [entry] = await store.listDiscordCleanups(settings, {});
	assert.deepEqual([entry.available, entry.textChannels, entry.roles], [true, 1, 1]);
	assert.equal(await post("archive"), 200);
	assert.equal(await post("archive"), 409);
	assert.equal((await store.listDiscordCleanups(settings, {}))[0].status, "archived");
	assert.equal(await post("delete"), 200);
	assert.equal(await post("delete"), 409);
	assert.equal(state.jobs.length, 2);
	assert.deepEqual(state.docs.old.players, []);
	assert.deepEqual(await store.listDiscordCleanups(settings, {}), []);
});

test("nothing can be removed during the first 14 days", async () => {
	const { state, post, remember } = routeHarness({ daysAgo: 13 });
	await remember();
	assert.equal(await post("delete"), 409);
	assert.equal(state.jobs.length, 0);
});

test("a finished tournament works before it is archived, a running one is refused", async () => {
	const done = routeHarness({ activeMode: "finished", activeId: "cup", botTeams: teams });
	assert.equal((await done.store.listDiscordCleanups(done.settings, teams))[0].tournamentId, "cup");
	assert.equal(await done.post("delete", "cup"), 200);
	assert.equal(done.state.jobs[0].operations[0].textChannelId, "t-a");
	assert.deepEqual(done.state.unset, ["teams.alpha.roleId", "teams.alpha.textChannelId", "teams.alpha.voiceChannelId"]);
	const running = routeHarness({ activeMode: "live", activeId: "cup", botTeams: teams });
	assert.equal(await running.post("delete", "cup"), 409);
	assert.equal(running.state.jobs.length, 0);
});

test("a failed start can be repeated", async (t) => {
	t.mock.method(console, "error", () => {});
	const { state, post, remember } = routeHarness();
	await remember();
	state.queueFails = true;
	assert.equal(await post("delete"), 502);
	state.queueFails = false;
	assert.equal(await post("delete"), 200);
});

test("people who left the server are skipped, real errors stay errors", async (t) => {
	const env = { DISCORD_TOKEN: process.env.DISCORD_TOKEN, DISCORD_GUILD_ID: process.env.DISCORD_GUILD_ID };
	Object.assign(process.env, { DISCORD_TOKEN: "test", DISCORD_GUILD_ID: "guild" });
	t.after(() => {
		for (const [key, value] of Object.entries(env))
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
	});
	let roleError = 10007;
	t.mock.method(globalThis, "fetch", async (url, init) => {
		if (String(url).endsWith("/users/@me/channels")) return Response.json({ id: "dm" });
		if (String(url).includes("/channels/dm/")) return Response.json({ code: 50278 }, { status: 403 });
		if (String(url).includes("/roles/")) return Response.json({ code: roleError }, { status: roleError === 50013 ? 403 : 404 });
		assert.ok(init.signal, "every request has a time limit");
		return Response.json({ code: 10007 }, { status: 404 });
	});
	const role = (enabled) => discord.setDiscordMemberRole({ discordId: "gone", roleId: "r", enabled });
	const skipped = { ok: true, skipped: discord.LEFT_SERVER };
	assert.deepEqual(await role(true), skipped);
	assert.deepEqual(await role(false), skipped);
	assert.equal((await discord.setDiscordNickname({ discordId: "gone", displayName: "A", riotId: "A#1" })).skipped, discord.LEFT_SERVER);
	assert.equal((await discord.clearDiscordNickname("gone")).skipped, discord.LEFT_SERVER);
	assert.deepEqual(await discord.sendDiscordDirectMessage({ discordId: "gone", message: "Hi" }), skipped);
	roleError = 10011;
	assert.equal((await role(false)).ok, true);
	assert.equal((await role(true)).ok, false);
	roleError = 50013;
	assert.equal((await role(false)).ok, false);
});

test("a crashing operation does not stop the job, skipped people are no errors", async () => {
	let job = null;
	const jobs = {
		createIndex: async () => {},
		deleteMany: async () => {},
		updateMany: async () => {},
		find: () => ({ toArray: async () => [] }),
		insertOne: async (doc) => (job = doc),
		findOneAndUpdate: async () => (job?.status === "queued" ? Object.assign(job, { status: "running" }) : null),
		updateOne: async (_filter, update) => Object.assign(job, update.$set),
	};
	const locks = { updateOne: async () => ({ matchedCount: 1 }), deleteOne: async () => {} };
	const queue = compile("src/lib/discord-job-queue.ts", {
		"@/lib/mongo": { getDb: async () => ({ collection: (name) => (name === "discord_job_locks" ? locks : jobs) }) },
		"@/lib/discord": {
			setDiscordMemberRole: async ({ discordId }) => {
				if (discordId === "crash") throw new Error("boom");
				return discordId === "gone" ? { ok: true, skipped: "nicht mehr auf dem Server" } : { ok: true };
			},
		},
		"@/lib/discord-team-resources": {},
	});
	const role = (discordId) => ({ kind: "role", discordId, roleId: "r", enabled: false });
	await queue.enqueueDiscordJob({ type: "t", title: "T", operations: ["crash", "gone", "ok"].map(role) });
	for (let i = 0; i < 100 && !job.finishedAt; i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
	assert.deepEqual([job.status, job.completed, job.failed, job.skipped], ["failed", 3, 1, 1]);
	assert.deepEqual(
		job.failedOperations.map((operation) => operation.discordId),
		["crash"]
	);
});
