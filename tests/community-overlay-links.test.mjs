import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import * as overlayConfig from "../src/lib/community-overlay-config.ts";
import { FEATURED_STYLES, MORE_STYLES, SPECIAL_STYLES, previewData, overlaySize, withStyle, galleryConfig } from "../src/app/overlay/builder/style-meta.ts";
import { RANK_LABELS, rankCrestVideoUrl } from "../src/components/obs/shared/rank-visuals.ts";
import { DEMO_OVERLAY_SNAPSHOT } from "../src/lib/community-overlay-demo.ts";

const require = createRequire(import.meta.url);
const ID = "11111111-2222-4333-8444-555555555555";

function load(file, modules) {
	const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
	const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
	const compiled = { exports: {} };
	new Function("require", "exports", output)((name) => modules[name] ?? require(name), compiled.exports);
	return compiled.exports;
}

function harness({ actor = "owner", docs = [] } = {}) {
	const matches = (doc, filter) => Object.entries(filter).every(([key, value]) => doc[key] === value);
	const collection = {
		findOne: async (filter) => docs.find((doc) => matches(doc, filter)) ?? null,
		countDocuments: async (filter) => docs.filter((doc) => matches(doc, filter)).length,
		insertOne: async (doc) => void docs.push(doc),
		findOneAndUpdate: async (filter, { $set }) => {
			const doc = docs.find((entry) => matches(entry, filter));
			return doc ? Object.assign(doc, $set) : null;
		},
	};
	const requests = [];
	const modules = {
		"next/server": { NextResponse: Response },
		"@/lib/auth": { auth: async () => (actor ? { user: { discordId: actor } } : null) },
		"@/lib/mongo": { getDb: async () => ({ collection: () => collection }) },
		"@/lib/community-overlay-config": overlayConfig,
		"@/lib/riot": { RiotApiError: class extends Error {} },
		"@/lib/community-obs": {
			getCommunityObsSnapshot: async (input) => {
				requests.push(input);
				return { riotId: "A#B" };
			},
		},
	};
	modules["@/lib/community-overlay-presets"] = load("lib/community-overlay-presets.ts", modules);
	const presets = load("app/api/overlay/presets/route.ts", modules);
	const obs = load("app/api/obs/community/route.ts", modules);
	return {
		docs,
		requests,
		save: (body) => presets.POST(new Request("https://x.test/api/overlay/presets", { method: "POST", body: JSON.stringify(body) })),
		view: (query) => obs.GET(new Request(`https://x.test/api/obs/community?${query}`)),
	};
}

const saved = (over = {}) => ({ _id: ID, discordId: "owner", name: "Geheimer Name", query: "style=crest&account=abcdefabcdefabcd", createdAt: "", updatedAt: "", ...over });

test("a saved overlay keeps its id when its owner changes it", async () => {
	const app = harness({ docs: [saved()] });
	const response = await app.save({ id: ID, name: "Neu", query: "style=strip&account=abcdefabcdefabcd" });
	assert.equal(response.status, 200);
	assert.equal(app.docs.length, 1);
	assert.match(app.docs[0].query, /style=strip/);
});

test("nobody else can change an overlay or create one under a chosen id", async () => {
	const app = harness({ actor: "stranger", docs: [saved()] });
	assert.equal((await app.save({ id: ID, name: "Neu", query: "style=strip&account=abcdefabcdefabcd" })).status, 404);
	assert.equal(app.docs.length, 1);
	assert.match(app.docs[0].query, /style=crest/);
	assert.equal((await harness({ actor: null }).save({ name: "Neu", query: "x=1" })).status, 401);
});

test("the thirteenth overlay is refused", async () => {
	const app = harness({ docs: Array.from({ length: 12 }, (_, index) => saved({ _id: String(index) })) });
	assert.equal((await app.save({ name: "Neu", query: "style=strip&account=abcdefabcdefabcd" })).status, 409);
});

test("a short link returns the design without owner or name and is never cached", async () => {
	const app = harness({ docs: [saved()] });
	const response = await app.view(`id=${ID}&preview=1`);
	assert.equal(response.headers.get("cache-control"), "no-store");
	const body = await response.text();
	assert.match(body, /style=crest/);
	assert.doesNotMatch(body, /owner|Geheimer/);
	assert.equal(app.requests[0].preview, false);
	assert.equal(app.requests[0].includeProfileIcon, true);
	assert.equal((await app.view("id=unknown")).status, 404);
});

test("the score is still counted when the game history is hidden", async () => {
	const app = harness();
	await app.view("ingame=A%23B&style=compact&history=0");
	assert.equal(app.requests[0].historyCount, 5);
});

test("every rank has a crest video and unranked has none", () => {
	for (const tier of Object.keys(RANK_LABELS)) assert.ok(existsSync(new URL(`../public${rankCrestVideoUrl(tier)}`, import.meta.url)), tier);
	assert.equal(rankCrestVideoUrl("UNRANKED"), null);
});

test("first generation designs are no longer offered, but their links keep working", () => {
	const offered = [...FEATURED_STYLES, ...SPECIAL_STYLES, ...MORE_STYLES];
	for (const style of ["default", "compact", "session", "banner", "rail", "portrait", "floating"]) {
		assert.ok(!offered.includes(style), style);
		assert.equal(overlayConfig.parseCommunityOverlayConfig(new URLSearchParams({ style })).style, style);
	}
	assert.equal(overlayConfig.parseCommunityOverlayConfig(new URLSearchParams()).style, "default");
});

test("own layouts from old links keep the old blocks, new ones get the redrawn blocks", () => {
	const parse = overlayConfig.parseCommunityOverlayConfig;
	assert.equal(parse(new URLSearchParams("style=freeform")).modernBlocks, false);
	const picked = withStyle(parse(new URLSearchParams("style=crest")), "freeform");
	const loaded = parse(overlayConfig.communityOverlayParams(picked));
	assert.equal(loaded.modernBlocks, true);
	assert.deepEqual(loaded.freeformLayout, overlayConfig.MODERN_FREEFORM_LAYOUT);
});

test("every offered design survives the way through its link", () => {
	for (const style of [...FEATURED_STYLES, ...SPECIAL_STYLES, ...MORE_STYLES]) {
		const config = { ...galleryConfig(style), scale: style === "freeform" ? 1 : 1.5, flip: !["freeform", "tower"].includes(style), showTag: style === "freeform" };
		const loaded = overlayConfig.parseCommunityOverlayConfig(overlayConfig.communityOverlayParams(config));
		assert.equal(loaded.style, style);
		for (const key of ["scale", "flip", "showTag", "background"]) assert.equal(loaded[key], config[key], `${style} ${key}`);
	}
});

test("special designs keep their own options and only load what they show", async () => {
	const base = { ...galleryConfig("frame"), ingame: "A#B", streamer: "", camera: "square", showScore: false };
	const frame = overlayConfig.parseCommunityOverlayConfig(overlayConfig.communityOverlayParams(base));
	assert.equal(frame.camera, "square");
	assert.equal(frame.showScore, false);
	assert.equal(overlayConfig.parseCommunityOverlayConfig(new URLSearchParams("style=frame&cam=toString")).camera, "wide");
	const alert = { ...withStyle(base, "alert"), showLosses: false, rotationSeconds: 20 };
	const loaded = overlayConfig.parseCommunityOverlayConfig(overlayConfig.communityOverlayParams(alert));
	assert.deepEqual([loaded.showLosses, loaded.rotationSeconds, loaded.showLiveGame], [false, 20, false]);
	const app = harness();
	await app.view("ingame=A%23B&style=matchup&streamers=1");
	await app.view("ingame=A%23B&style=pool&livegame=1&streamers=1");
	assert.deepEqual(
		app.requests.map((entry) => [entry.includeLiveGame, entry.includeStreamerParticipants, entry.includeApexGoals]),
		[
			[true, true, false],
			[false, false, false],
		]
	);
	assert.equal(withStyle(withStyle(base, "matchup"), "overview").showLiveGame, false);
});

test("design changes keep own colors and reset options the design cannot show", () => {
	const base = { ...overlayConfig.DEFAULT_COMMUNITY_OVERLAY_CONFIG, showLiveGame: true, rotateLastGame: true };
	const crest = withStyle(base, "crest");
	assert.equal(crest.background, overlayConfig.CREST_STYLE_COLORS.background);
	assert.equal(crest.showLiveGame || crest.rotateLastGame, false);
	assert.equal(withStyle(crest, "default").background, base.background);
	assert.equal(withStyle({ ...base, text: "#ff0000" }, "crest").text, "#ff0000");
	assert.deepEqual(overlaySize({ ...crest, historyRows: 2, scale: 2 }), { width: 1240, height: 440 });
});

test("the preview hides live players unless the design shows them", () => {
	assert.equal(previewData(DEMO_OVERLAY_SNAPSHOT, galleryConfig("crest"), true).liveGame, null);
	const compact = previewData(DEMO_OVERLAY_SNAPSHOT, galleryConfig("compact"), false);
	assert.equal(compact.sessionWins + compact.sessionLosses, 5);
});
