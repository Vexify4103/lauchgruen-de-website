/**
 * Positions of xZairen's League HUD on a 1920 x 1080 stream, measured from his
 * stream after he made the HUD and minimap smaller (2026-12-05). The ability bar
 * sits left of the screen center on his capture.
 */
export const STAGE = { width: 1920, height: 1080 } as const;

/** Default minimap edge length, frame included. */
export const MAP_SIZE = 283;

export type MapMode = "frame" | "cover" | "off";

export type HudLayout = {
	showHud: boolean;
	map: MapMode;
	/** Shift of the HUD frame in px, for a slightly different capture. */
	hudX: number;
	hudY: number;
	/** In-game HUD scale relative to the measured one. */
	hudScale: number;
	mapSize: number;
	/** Continue the outline around his elo overlay in the bottom left corner. */
	elo: boolean;
};

/** Outline that runs just outside the top edge of the HUD: stats, portrait, abilities, items, buttons. */
export const HUD_OUTLINE = [
	[536, 1080],
	[536, 987],
	[543, 980],
	[668, 980],
	[698, 970],
	[1213, 970],
	[1219, 976],
	[1219, 992],
	[1266, 992],
	[1266, 1080],
] as const;

/**
 * Outline around his elo overlay, a separate browser source that stays where it is:
 * up the slanted left edge, along the top and down the right edge. `framePoints` joins it to the HUD.
 */
export const ELO_OUTLINE = [
	[131, 1072],
	[153, 907],
	[521, 907],
] as const;

/** His elo overlay in the bottom left corner. Smoke never drifts over it. */
export const ELO_PANEL = [
	[0, 909],
	[516, 909],
	[516, 1080],
	[0, 1080],
] as const;

/**
 * Champion portraits above the minimap (team and enemy heads with death timers).
 * The minimap frame and its smoke stay below this area.
 */
export const PORTRAIT_TOP = 630;
export const PORTRAIT_LEFT = 1575;

/** Point where the HUD is scaled from: the bottom center of the measured HUD. */
export const HUD_ANCHOR = { x: 901, y: 1080 } as const;

export function mapBox(size: number) {
	return { left: STAGE.width - size, top: STAGE.height - size, size };
}

export function hudPoints(layout: Pick<HudLayout, "hudX" | "hudY" | "hudScale">): Array<[number, number]> {
	return HUD_OUTLINE.map(([x, y]) => [
		HUD_ANCHOR.x + (x - HUD_ANCHOR.x) * layout.hudScale + layout.hudX,
		HUD_ANCHOR.y + (y - HUD_ANCHOR.y) * layout.hudScale + layout.hudY,
	]);
}

/** The drawn line: around the elo overlay into the HUD, or starting at the HUD stats panel. */
export function framePoints(hud: Array<[number, number]>, elo: boolean): Array<[number, number]> {
	const [cornerX, cornerY] = hud[2];
	const lead: Array<[number, number]> = elo
		? [...ELO_OUTLINE.map(([x, y]): [number, number] => [x, y]), [521, cornerY - 7], [528, cornerY]]
		: [[cornerX + 10, cornerY]];
	return [...lead, ...hud.slice(3)];
}

export function pointsToPath(points: Array<[number, number]>) {
	return points.map(([x, y], index) => `${index ? "L" : "M"}${round(x)} ${round(y)}`).join(" ");
}

type Params = Record<string, string | string[] | undefined>;

export function parseHudLayout(params: Params): HudLayout {
	const value = (key: string) => {
		const raw = params[key];
		return (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase();
	};
	const map = value("map");
	return {
		showHud: value("hud") !== "off",
		map: map === "cover" || map === "off" ? map : "frame",
		hudX: clampNumber(value("hudx"), 0, -300, 300),
		hudY: clampNumber(value("hudy"), 0, -300, 300),
		hudScale: clampNumber(value("hudscale"), 1, 0.5, 1.6),
		mapSize: clampNumber(value("mapsize"), MAP_SIZE, 200, 600),
		elo: value("elo") !== "off",
	};
}

function clampNumber(raw: string | undefined, fallback: number, min: number, max: number) {
	const parsed = raw === undefined || raw === "" ? Number.NaN : Number(raw);
	return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function round(value: number) {
	return Math.round(value * 10) / 10;
}
