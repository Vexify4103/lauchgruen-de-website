import {
	CAMERA_SIZES,
	CREST_STYLE_COLORS,
	DEFAULT_COMMUNITY_OVERLAY_CONFIG,
	DEFAULT_FREEFORM_LAYOUT,
	communityOverlayParams,
	MODERN_FREEFORM_LAYOUT,
	isCrestStyle,
	isModernStyle,
	isPanelStyle,
	isSpecialStyle,
	parseCommunityOverlayConfig,
	supportsLiveGame,
	type CommunityOverlayConfig,
	type CommunityOverlayStyle,
} from "@/lib/community-overlay-config";
import { DEMO_OVERLAY_SNAPSHOT } from "@/lib/community-overlay-demo";
import { championPool } from "@/lib/obs-session";
import type { CommunityObsSnapshot } from "@/lib/community-obs";

type StyleMeta = { label: string; description: string; width: number; height: number };

export const STYLE_META: Record<CommunityOverlayStyle, StyleMeta> = {
	crest: { label: "Wappen", description: "Rang-Wappen, Bilanz und letzte Spiele", width: 620, height: 180 },
	"crest-compact": { label: "Wappen hoch", description: "Schmal, passt neben die Facecam", width: 240, height: 310 },
	score: { label: "Session-Karte", description: "Bilanz und LP des Streams", width: 340, height: 210 },
	strip: { label: "Leiste", description: "Eine Zeile für oben oder unten", width: 960, height: 70 },
	alert: { label: "Nach dem Spiel", description: "Blendet Sieg, LP und Aufstieg ein", width: 460, height: 320 },
	matchup: { label: "Live-Spiel", description: "Beide Teams, nur während des Spiels", width: 484, height: 330 },
	pool: { label: "Champion-Pool", description: "Deine Champions mit Bilanz", width: 384, height: 104 },
	climb: { label: "LP-Verlauf", description: "Kurve seit Streamstart", width: 390, height: 230 },
	frame: { label: "Kamera-Rahmen", description: "Rahmen in deiner Rangfarbe", width: 648, height: 442 },
	overview: { label: "Standard", description: "Alles in einer Karte", width: 620, height: 168 },
	mini: { label: "Kompakt", description: "Rang, Ziel und Spiele, klein", width: 450, height: 108 },
	wide: { label: "Session breit", description: "Große Bilanz, Spiele darunter", width: 780, height: 120 },
	billboard: { label: "Banner", description: "Volle Breite, alles in einer Reihe", width: 1200, height: 110 },
	tower: { label: "Rank Rail", description: "Hoch, für den Bildrand", width: 300, height: 365 },
	hud: { label: "Freies HUD", description: "Ohne Hintergrund und Rand", width: 460, height: 170 },
	// Only reached through links from before December 2026.
	default: { label: "Standard (alt)", description: "", width: 800, height: 520 },
	compact: { label: "Kompakt (alt)", description: "", width: 540, height: 400 },
	session: { label: "Session breit (alt)", description: "", width: 860, height: 420 },
	banner: { label: "Banner (alt)", description: "", width: 1220, height: 220 },
	rail: { label: "Rank Rail (alt)", description: "", width: 360, height: 760 },
	portrait: { label: "Rank-Porträt (alt)", description: "", width: 340, height: 400 },
	floating: { label: "Freies HUD (alt)", description: "", width: 640, height: 420 },
	freeform: { label: "Eigenes Layout", description: "Bausteine selbst anordnen", width: 1280, height: 720 },
};

export const FEATURED_STYLES: CommunityOverlayStyle[] = ["crest", "crest-compact", "score", "strip"];
export const SPECIAL_STYLES: CommunityOverlayStyle[] = ["alert", "matchup", "pool", "climb", "frame"];
export const MORE_STYLES: CommunityOverlayStyle[] = ["overview", "mini", "wide", "billboard", "tower", "hud", "freeform"];

/** 15 games are loaded, so wide rows are full after two. */
export function maxHistoryRows(style: CommunityOverlayStyle): 2 | 3 {
	return ["crest", "overview", "mini", "wide"].includes(style) ? 2 : 3;
}

/** Browser source size for OBS, large enough for the longest names and all chosen rows. */
export function overlaySize(config: CommunityOverlayConfig) {
	const { width, height } = STYLE_META[config.style];
	if (!isModernStyle(config.style)) return { width, height };
	if (isSpecialStyle(config.style)) {
		const [cameraWidth, cameraHeight] = CAMERA_SIZES[config.camera];
		const size =
			config.style === "frame"
				? { width: cameraWidth + 8, height: cameraHeight + 82 }
				: { width, height: height + (config.style === "pool" ? (config.historyRows + 2) * 52 : 0) };
		return { width: Math.ceil(size.width * config.scale), height: Math.ceil(size.height * config.scale) };
	}
	const rows = config.showHistory ? Math.min(config.historyRows, maxHistoryRows(config.style)) : 0;
	const extra = isPanelStyle(config.style) ? panelExtraHeight(config, rows) : config.style === "strip" ? 0 : Math.max(0, rows - 1) * 40;
	return { width: Math.ceil(width * config.scale), height: Math.ceil((height + extra) * config.scale) };
}

/** Room for the optional parts on top of the base height in STYLE_META. */
function panelExtraHeight(config: CommunityOverlayConfig, rows: number) {
	if (config.style === "billboard") return 0;
	if (config.style === "tower") return Math.max(rows * 5 * 45, config.showGoal ? 150 : 0) + (config.showStreamerParticipants ? 80 : 0);
	const parts = { overview: [48, 100], mini: [46, 54], wide: [0, 106], hud: [44, 60] }[config.style as "overview"];
	const live = config.showLiveGame ? 100 : 0;
	const streamers = config.showStreamerParticipants ? 44 : 0;
	return (config.showGoal ? parts[0] : 0) + rows * parts[1] + live + streamers;
}

type OverlayColors = Pick<CommunityOverlayConfig, "primary" | "secondary" | "highlight" | "text" | "background" | "border" | "backgroundOpacity">;

export function styleColors(style: CommunityOverlayStyle): OverlayColors {
	const { primary, secondary, highlight, text, background, border, backgroundOpacity } = DEFAULT_COMMUNITY_OVERLAY_CONFIG;
	const colors = { primary, secondary, highlight, text, background, border, backgroundOpacity };
	return isModernStyle(style) || style === "freeform" ? { ...colors, ...CREST_STYLE_COLORS } : colors;
}

/** Switches the design. Own colors stay, untouched default colors follow the new design. */
export function withStyle(config: CommunityOverlayConfig, style: CommunityOverlayStyle): CommunityOverlayConfig {
	const previous = styleColors(config.style);
	const untouched = (Object.keys(previous) as Array<keyof OverlayColors>).every((key) => previous[key] === config[key]);
	return {
		...config,
		...(untouched ? styleColors(style) : {}),
		style,
		...(style === "freeform" ? modernFreeform(config) : { modernBlocks: false }),
		...(style === "freeform" || isCrestStyle(style) || isSpecialStyle(style) ? { rotateLastGame: false } : {}),
		...(style === "matchup" ? { showLiveGame: true } : supportsLiveGame(style) && config.style !== "matchup" ? {} : { showLiveGame: false }),
		// Rank Rail is centered and has no mirrored version.
		...(style === "tower" ? { flip: false } : {}),
		...(isCrestStyle(style) || (isSpecialStyle(style) && style !== "matchup") ? { showStreamerParticipants: false } : {}),
	};
}

/** The redrawn blocks need other sizes, so an untouched old start layout is swapped as well. */
function modernFreeform(config: CommunityOverlayConfig): Partial<CommunityOverlayConfig> {
	const untouched = JSON.stringify(config.freeformLayout) === JSON.stringify(DEFAULT_FREEFORM_LAYOUT);
	return { modernBlocks: true, ...(untouched ? { freeformLayout: MODERN_FREEFORM_LAYOUT } : {}) };
}

export function galleryConfig(style: CommunityOverlayStyle): CommunityOverlayConfig {
	return {
		...withStyle({ ...DEFAULT_COMMUNITY_OVERLAY_CONFIG, streamer: "lauchgruen", freeformLayout: DEFAULT_FREEFORM_LAYOUT }, style),
		goalStartLp: 500,
		// The strip is long and flat. Without the games its picture stays readable.
		showHistory: style !== "strip",
	};
}

/** The builder loads one full data set per player. This cuts it down to what the design would get in OBS. */
export function previewData(data: CommunityObsSnapshot, config: CommunityOverlayConfig, example: boolean): CommunityObsSnapshot {
	const wantsLiveGame =
		config.showLiveGame || config.showStreamerParticipants || (config.style === "freeform" && config.freeformLayout.some((element) => element.type === "liveGame"));
	const liveGame =
		data.liveGame && wantsLiveGame
			? { ...data.liveGame, participants: data.liveGame.participants.map((entry) => (config.showStreamerParticipants ? entry : { ...entry, streamer: null })) }
			: null;
	if (config.style === "climb" && !example) {
		// A real line only grows during a stream. The example line is moved, so it ends at the player's rank.
		const { lpHistory, lpDelta } = DEMO_OVERLAY_SNAPSHOT;
		const shift = (data.rank?.score ?? 0) - lpHistory.at(-1)!;
		return { ...data, liveGame, lpHistory: data.rank ? lpHistory.map((score) => score + shift) : [], lpDelta, lpDeltaAvailable: Boolean(data.rank) };
	}
	if (example) return { ...data, liveGame };
	const games = data.games.slice(0, isModernStyle(config.style) || config.modernBlocks ? 15 : config.historyRows * 5);
	const sessionWins = games.filter((game) => game.win).length;
	return { ...data, liveGame, games, champions: championPool(games), sessionWins, sessionLosses: games.length - sessionWins };
}

/** Canonical form, so a loaded design can be compared with the edited one. */
export function overlayQuery(config: CommunityOverlayConfig) {
	return communityOverlayParams(parseCommunityOverlayConfig(communityOverlayParams(config))).toString();
}
