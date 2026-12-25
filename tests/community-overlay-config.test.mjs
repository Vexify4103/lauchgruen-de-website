import assert from "node:assert/strict";
import test from "node:test";
import {
	COMMUNITY_OVERLAY_URL_VERSION,
	DEFAULT_COMMUNITY_OVERLAY_CONFIG,
	communityOverlayParams,
	normalizeTwitchLogin,
	parseCommunityOverlayConfig,
} from "../src/lib/community-overlay-config.ts";

test("normalizes Twitch channel names and URLs", () => {
	assert.equal(normalizeTwitchLogin("@Vexi_Fy"), "vexi_fy");
	assert.equal(normalizeTwitchLogin("https://www.twitch.tv/Lauchgruen/"), "lauchgruen");
	assert.equal(normalizeTwitchLogin("not a channel"), "");
});

test("serializes versioned overlay URLs and preserves the public configuration", () => {
	const input = {
		...DEFAULT_COMMUNITY_OVERLAY_CONFIG,
		streamer: "lauchgruen",
		ingame: "LauchgruenTV#EUW",
		style: "freeform",
		historyRows: 3,
		showLiveGame: true,
		showStreamerParticipants: true,
	};
	const params = communityOverlayParams(input);

	assert.equal(params.get("v"), String(COMMUNITY_OVERLAY_URL_VERSION));
	assert.equal(params.has("preview"), false);
	assert.deepEqual(parseCommunityOverlayConfig(params), input);
});

test("preview is explicit and malformed values fall back safely", () => {
	const params = communityOverlayParams(DEFAULT_COMMUNITY_OVERLAY_CONFIG, true);
	assert.equal(params.get("preview"), "1");

	const parsed = parseCommunityOverlayConfig(new URLSearchParams("style=unknown&rows=99&primary=oops&livegame=1"));
	assert.equal(parsed.style, "default");
	assert.equal(parsed.historyRows, 1);
	assert.equal(parsed.primary, DEFAULT_COMMUNITY_OVERLAY_CONFIG.primary);
});

test("styles without participant space disable the live-game panel", () => {
	for (const style of ["banner", "rail", "portrait"]) {
		const parsed = parseCommunityOverlayConfig(new URLSearchParams(`style=${style}&livegame=1`));
		assert.equal(parsed.showLiveGame, false);
	}
});

test("crest styles keep their own options in the URL", () => {
	const input = {
		...DEFAULT_COMMUNITY_OVERLAY_CONFIG,
		streamer: "lauchgruen",
		ingame: "LauchgruenTV#EUW",
		style: "crest",
		displayModes: ["rank", "goal"],
		rotationSeconds: 5,
		scale: 1.5,
		showTag: false,
		showScore: false,
		animateCrest: false,
	};
	assert.deepEqual(parseCommunityOverlayConfig(communityOverlayParams(input)), input);
});

test("links from before the crest styles keep their meaning and format", () => {
	const legacy = parseCommunityOverlayConfig(new URLSearchParams("v=1&streamer=lauchgruen&ingame=A%23B&goal=1&history=1&session=1"));
	assert.equal(legacy.style, "default");
	assert.equal(legacy.sessionOnly, true);
	assert.equal(legacy.background, "#07140d");
	const params = communityOverlayParams(legacy);
	for (const key of ["modes", "interval", "scale", "tag", "score", "fire"]) assert.equal(params.has(key), false);
	assert.equal(parseCommunityOverlayConfig(new URLSearchParams("style=compact&session=1")).sessionOnly, true);
});

test("crest styles fall back safely and only count a session with a Twitch channel", () => {
	const parsed = parseCommunityOverlayConfig(new URLSearchParams("style=strip&modes=foo&interval=1&scale=99&livegame=1&streamers=1&rotate=1&session=1"));
	assert.deepEqual(parsed.displayModes, ["rank", "winrate", "goal"]);
	assert.equal(parsed.rotationSeconds, 10);
	assert.equal(parsed.scale, 1);
	assert.equal(parsed.showLiveGame || parsed.showStreamerParticipants || parsed.rotateLastGame, false);
	assert.equal(parsed.sessionOnly, false);
	assert.equal(parseCommunityOverlayConfig(new URLSearchParams("style=strip&streamer=lauchgruen")).sessionOnly, true);
});
