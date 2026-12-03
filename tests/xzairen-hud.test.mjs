import assert from "node:assert/strict";
import test from "node:test";
import { ELO_OUTLINE, HUD_OUTLINE, MAP_SIZE, framePoints, hudPoints, mapBox, parseHudLayout, pointsToPath } from "../src/components/obs/xzairen/hud/hud-layout.ts";

test("defaults frame the HUD and the minimap", () => {
	const layout = parseHudLayout({});
	assert.deepEqual(layout, { showHud: true, map: "frame", hudX: 0, hudY: 0, hudScale: 1, mapSize: MAP_SIZE, elo: true });
	assert.deepEqual(hudPoints(layout), HUD_OUTLINE.map(([x, y]) => [x, y]));
	assert.deepEqual(mapBox(345), { left: 1575, top: 735, size: 345 });
});

test("options parse and stay in range", () => {
	const layout = parseHudLayout({ map: "COVER", hud: "off", hudx: "12", hudy: "-8", hudscale: "9", mapsize: "abc", elo: "off" });
	assert.deepEqual(layout, { showHud: false, map: "cover", hudX: 12, hudY: -8, hudScale: 1.6, mapSize: MAP_SIZE, elo: false });
	assert.equal(parseHudLayout({ map: "weird" }).map, "frame");
	assert.equal(parseHudLayout({ mapsize: ["300", "400"] }).mapSize, 300);
});

test("scale grows the HUD from its bottom center and shifts move it", () => {
	const [, top] = hudPoints({ hudX: 10, hudY: -5, hudScale: 1.2 });
	assert.deepEqual(top, [899 + (517 - 899) * 1.2 + 10, 1080 + (981 - 1080) * 1.2 - 5]);
	assert.equal(pointsToPath([[1, 2.04], [3.15, 4]]), "M1 2 L3.2 4");
});

test("the line runs around the elo overlay into the HUD, or starts at the stats panel", () => {
	const hud = hudPoints({ hudX: 0, hudY: 0, hudScale: 1 });
	const joined = framePoints(hud, true);
	assert.deepEqual(joined.slice(0, ELO_OUTLINE.length), ELO_OUTLINE.map(([x, y]) => [x, y]));
	assert.deepEqual(joined.slice(ELO_OUTLINE.length), hud.slice(3));
	assert.deepEqual(framePoints(hud, false), [[534, 973], ...hud.slice(3)]);
});
