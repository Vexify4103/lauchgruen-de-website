import {
	CREST_STYLE_COLORS,
	DEFAULT_COMMUNITY_OVERLAY_CONFIG,
	DEFAULT_FREEFORM_LAYOUT,
	communityOverlayParams,
	isCrestStyle,
	parseCommunityOverlayConfig,
	type CommunityOverlayConfig,
	type CommunityOverlayStyle,
} from "@/lib/community-overlay-config";
import type { CommunityObsSnapshot } from "@/lib/community-obs";

type StyleMeta = { label: string; description: string; width: number; height: number };

export const STYLE_META: Record<CommunityOverlayStyle, StyleMeta> = {
	crest: { label: "Wappen", description: "Rang-Wappen, Bilanz und letzte Spiele", width: 620, height: 180 },
	"crest-compact": { label: "Wappen hoch", description: "Schmal, passt neben die Facecam", width: 240, height: 310 },
	score: { label: "Session-Karte", description: "Bilanz und LP des Streams", width: 340, height: 210 },
	strip: { label: "Leiste", description: "Eine Zeile für oben oder unten", width: 960, height: 70 },
	default: { label: "Standard", description: "Alle Werte in einer Karte", width: 800, height: 520 },
	compact: { label: "Kompakt", description: "Rang und Werte, klein", width: 540, height: 240 },
	session: { label: "Session breit", description: "Session-Werte nebeneinander", width: 860, height: 420 },
	banner: { label: "Banner", description: "Breit, mit Spielen darunter", width: 1220, height: 220 },
	rail: { label: "Rank Rail", description: "Hoch, für den Bildrand", width: 360, height: 760 },
	portrait: { label: "Rank-Porträt", description: "Animierter Rahmen in Rangfarbe", width: 340, height: 400 },
	floating: { label: "Freies HUD", description: "Ohne Hintergrund und Rand", width: 640, height: 420 },
	freeform: { label: "Eigenes Layout", description: "Bausteine selbst anordnen", width: 1280, height: 720 },
};

export const FEATURED_STYLES: CommunityOverlayStyle[] = ["crest", "crest-compact", "score", "strip"];
export const MORE_STYLES: CommunityOverlayStyle[] = ["default", "compact", "session", "banner", "rail", "portrait", "floating", "freeform"];

/** Browser source size for OBS, large enough for the longest names and all chosen rows. */
export function overlaySize(config: CommunityOverlayConfig) {
	const { width, height } = STYLE_META[config.style];
	if (!isCrestStyle(config.style)) return { width, height };
	const extraRows = config.showHistory && config.style !== "strip" ? config.historyRows - 1 : 0;
	return { width: Math.ceil(width * config.scale), height: Math.ceil((height + extraRows * 40) * config.scale) };
}

type OverlayColors = Pick<CommunityOverlayConfig, "primary" | "secondary" | "highlight" | "text" | "background" | "border" | "backgroundOpacity">;

export function styleColors(style: CommunityOverlayStyle): OverlayColors {
	const { primary, secondary, highlight, text, background, border, backgroundOpacity } = DEFAULT_COMMUNITY_OVERLAY_CONFIG;
	const colors = { primary, secondary, highlight, text, background, border, backgroundOpacity };
	return isCrestStyle(style) ? { ...colors, ...CREST_STYLE_COLORS } : colors;
}

/** Switches the design. Own colors stay, untouched default colors follow the new design. */
export function withStyle(config: CommunityOverlayConfig, style: CommunityOverlayStyle): CommunityOverlayConfig {
	const previous = styleColors(config.style);
	const untouched = (Object.keys(previous) as Array<keyof OverlayColors>).every((key) => previous[key] === config[key]);
	return {
		...config,
		...(untouched ? styleColors(style) : {}),
		style,
		...(style === "freeform" || style === "portrait" || isCrestStyle(style) ? { rotateLastGame: false } : {}),
		...(style === "banner" || style === "rail" || style === "portrait" || isCrestStyle(style) ? { showLiveGame: false } : {}),
		...(isCrestStyle(style) ? { showStreamerParticipants: false } : {}),
	};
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
	if (example) return { ...data, liveGame };
	const games = data.games.slice(0, isCrestStyle(config.style) ? 15 : config.historyRows * 5);
	const sessionWins = games.filter((game) => game.win).length;
	return { ...data, liveGame, games, sessionWins, sessionLosses: games.length - sessionWins };
}

/** Canonical form, so a loaded design can be compared with the edited one. */
export function overlayQuery(config: CommunityOverlayConfig) {
	return communityOverlayParams(parseCommunityOverlayConfig(communityOverlayParams(config))).toString();
}
