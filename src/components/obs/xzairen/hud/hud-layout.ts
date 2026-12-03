/**
 * Positions of xZairen's League HUD on a 1920 x 1080 stream, measured from his
 * stream. The ability bar sits left of the screen center on his capture.
 */
export const STAGE = { width: 1920, height: 1080 } as const;

/** Default minimap edge length, frame included. */
export const MAP_SIZE = 345;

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
	/** Show the frames whenever the stream is in the League category, not only during a game. */
	always: boolean;
};

/** Outline that runs just outside the top edge of the HUD: stats, portrait, abilities, items, buttons. */
export const HUD_OUTLINE = [
	[517, 1080],
	[517, 981],
	[524, 973],
	[662, 973],
	[694, 966],
	[1228, 966],
	[1234, 972],
	[1234, 989],
	[1281, 989],
	[1281, 1080],
] as const;

/** His elo overlay in the bottom left corner. Smoke never drifts over it. */
export const ELO_PANEL = [
	[0, 890],
	[516, 890],
	[516, 1080],
	[0, 1080],
] as const;

/** Point where the HUD is scaled from: the bottom center of the measured HUD. */
export const HUD_ANCHOR = { x: 899, y: 1080 } as const;

export function mapBox(size: number) {
	return { left: STAGE.width - size, top: STAGE.height - size, size };
}

export function hudPoints(layout: Pick<HudLayout, "hudX" | "hudY" | "hudScale">): Array<[number, number]> {
	return HUD_OUTLINE.map(([x, y]) => [
		HUD_ANCHOR.x + (x - HUD_ANCHOR.x) * layout.hudScale + layout.hudX,
		HUD_ANCHOR.y + (y - HUD_ANCHOR.y) * layout.hudScale + layout.hudY,
	]);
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
		always: params.always !== undefined,
	};
}

function clampNumber(raw: string | undefined, fallback: number, min: number, max: number) {
	const parsed = raw === undefined || raw === "" ? Number.NaN : Number(raw);
	return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function round(value: number) {
	return Math.round(value * 10) / 10;
}
