const COMMUNITY_OVERLAY_STYLES = [
	// First generation. No longer offered, but links that streamers already use keep their look.
	"default",
	"compact",
	"session",
	"banner",
	"rail",
	"portrait",
	"floating",
	"freeform",
	"crest",
	"crest-compact",
	"score",
	"strip",
	"overview",
	"mini",
	"wide",
	"billboard",
	"tower",
	"hud",
	"alert",
	"matchup",
	"pool",
	"climb",
	"frame",
] as const;
export const COMMUNITY_OVERLAY_URL_VERSION = 1;
export type CommunityOverlayStyle = (typeof COMMUNITY_OVERLAY_STYLES)[number];

/** Styles built around the rank crest and rotating rank/winrate/goal lines. Older styles ignore their extra options. */
const CREST_STYLES: ReadonlySet<CommunityOverlayStyle> = new Set(["crest", "crest-compact", "score", "strip"]);
/** Cards that show rank, goal, score and games at once. */
const PANEL_STYLES: ReadonlySet<CommunityOverlayStyle> = new Set(["overview", "mini", "wide", "billboard", "tower", "hud"]);
/** One job each: result after a game, teams during a game, champions, LP line and camera frame. */
const SPECIAL_STYLES: ReadonlySet<CommunityOverlayStyle> = new Set(["alert", "matchup", "pool", "climb", "frame"]);
const STYLES_WITHOUT_LIVE_GAME: ReadonlySet<CommunityOverlayStyle> = new Set([
	"banner",
	"rail",
	"portrait",
	"billboard",
	"tower",
	"alert",
	"pool",
	"climb",
	"frame",
	...CREST_STYLES,
]);

export function isCrestStyle(style: CommunityOverlayStyle) {
	return CREST_STYLES.has(style);
}

export function isPanelStyle(style: CommunityOverlayStyle) {
	return PANEL_STYLES.has(style);
}

export function isSpecialStyle(style: CommunityOverlayStyle) {
	return SPECIAL_STYLES.has(style);
}

/** Crest, panel and special styles share their parts, colors, size setting and example data. */
export function isModernStyle(style: CommunityOverlayStyle) {
	return isCrestStyle(style) || isPanelStyle(style) || isSpecialStyle(style);
}

export function supportsLiveGame(style: CommunityOverlayStyle) {
	return !STYLES_WITHOUT_LIVE_GAME.has(style);
}

function supportsLastGameRotation(style: CommunityOverlayStyle) {
	return style !== "freeform" && style !== "portrait" && !isCrestStyle(style) && !isSpecialStyle(style);
}

function supportsStreamers(style: CommunityOverlayStyle) {
	return !isCrestStyle(style) && (!isSpecialStyle(style) || style === "matchup");
}

/** Shape of the camera picture inside the frame. */
export const CAMERA_SIZES = { wide: [640, 360], classic: [640, 480], square: [480, 480] } as const;
export type CameraShape = keyof typeof CAMERA_SIZES;

export const OVERLAY_DISPLAY_MODES = ["rank", "winrate", "goal"] as const;
export type OverlayDisplayMode = (typeof OVERLAY_DISPLAY_MODES)[number];
export const OVERLAY_ROTATION_SECONDS = [5, 10, 15, 20, 30] as const;
export const OVERLAY_SCALES = [1, 1.5, 2, 3] as const;

export const FREEFORM_ELEMENT_TYPES = ["identity", "rank", "session", "goal", "history", "liveGame"] as const;
export type FreeformElementType = (typeof FREEFORM_ELEMENT_TYPES)[number];

export type FreeformOverlayElement = {
	type: FreeformElementType;
	x: number;
	y: number;
	width: number;
	height: number;
	zIndex: number;
	textColor: string;
	accentColor: string;
	backgroundColor: string;
	borderColor: string;
	backgroundOpacity: number;
	showBackground: boolean;
	showBorder: boolean;
};

export const FREEFORM_CANVAS = { width: 1280, height: 720 } as const;

export const DEFAULT_FREEFORM_LAYOUT: FreeformOverlayElement[] = [
	{
		type: "identity",
		x: 44,
		y: 38,
		width: 430,
		height: 92,
		zIndex: 1,
		textColor: "",
		accentColor: "",
		backgroundColor: "",
		borderColor: "",
		backgroundOpacity: 82,
		showBackground: true,
		showBorder: true,
	},
	{
		type: "rank",
		x: 44,
		y: 150,
		width: 360,
		height: 184,
		zIndex: 2,
		textColor: "",
		accentColor: "",
		backgroundColor: "",
		borderColor: "",
		backgroundOpacity: 82,
		showBackground: true,
		showBorder: true,
	},
	{
		type: "goal",
		x: 424,
		y: 150,
		width: 500,
		height: 126,
		zIndex: 3,
		textColor: "",
		accentColor: "",
		backgroundColor: "",
		borderColor: "",
		backgroundOpacity: 82,
		showBackground: true,
		showBorder: true,
	},
	{
		type: "session",
		x: 944,
		y: 38,
		width: 292,
		height: 238,
		zIndex: 4,
		textColor: "",
		accentColor: "",
		backgroundColor: "",
		borderColor: "",
		backgroundOpacity: 82,
		showBackground: true,
		showBorder: true,
	},
	{
		type: "history",
		x: 44,
		y: 362,
		width: 880,
		height: 306,
		zIndex: 5,
		textColor: "",
		accentColor: "",
		backgroundColor: "",
		borderColor: "",
		backgroundOpacity: 72,
		showBackground: true,
		showBorder: true,
	},
	{
		type: "liveGame",
		x: 944,
		y: 304,
		width: 292,
		height: 364,
		zIndex: 6,
		textColor: "",
		accentColor: "",
		backgroundColor: "",
		borderColor: "",
		backgroundOpacity: 72,
		showBackground: true,
		showBorder: true,
	},
];

/** Start layout for the redrawn blocks, which need less room than the first generation. */
export const MODERN_FREEFORM_LAYOUT: FreeformOverlayElement[] = (
	[
		["identity", 40, 40, 420, 84],
		["rank", 40, 140, 420, 116],
		["goal", 40, 272, 420, 96],
		["session", 980, 40, 260, 210],
		["liveGame", 980, 266, 260, 180],
		["history", 40, 580, 700, 100],
	] as const
).map(([type, x, y, width, height], index) => ({
	type,
	x,
	y,
	width,
	height,
	zIndex: index + 1,
	textColor: "",
	accentColor: "",
	backgroundColor: "",
	borderColor: "",
	backgroundOpacity: 86,
	showBackground: true,
	showBorder: true,
}));

export const COMMUNITY_OVERLAY_GOALS = [
	{ value: "auto", label: "Automatisch · nächstes Tier" },
	{ value: "BRONZE", label: "Bronze IV" },
	{ value: "SILVER", label: "Silber IV" },
	{ value: "GOLD", label: "Gold IV" },
	{ value: "PLATINUM", label: "Platin IV" },
	{ value: "EMERALD", label: "Smaragd IV" },
	{ value: "DIAMOND", label: "Diamant IV" },
	{ value: "MASTER", label: "Master" },
	{ value: "GRANDMASTER", label: "Grandmaster" },
	{ value: "CHALLENGER", label: "Challenger" },
	{ value: "RANK_1", label: "Rang 1" },
] as const;
export type CommunityOverlayGoal = (typeof COMMUNITY_OVERLAY_GOALS)[number]["value"];

export const COMMUNITY_OVERLAY_REGIONS = [
	{ value: "euw1", label: "EU West" },
	{ value: "eun1", label: "EU Nordic & East" },
	{ value: "na1", label: "North America" },
	{ value: "kr", label: "Korea" },
	{ value: "br1", label: "Brazil" },
	{ value: "la1", label: "LAN" },
	{ value: "la2", label: "LAS" },
	{ value: "oc1", label: "Oceania" },
	{ value: "jp1", label: "Japan" },
	{ value: "tr1", label: "Türkiye" },
] as const;

export function normalizeTwitchLogin(value: string) {
	const trimmed = value.trim();
	if (!trimmed) return "";

	let login = trimmed.replace(/^@/, "");
	if (/^(?:https?:\/\/)?(?:www\.)?twitch\.tv\//i.test(login)) {
		try {
			const url = new URL(/^https?:\/\//i.test(login) ? login : `https://${login}`);
			login = url.pathname.split("/").filter(Boolean)[0] ?? "";
		} catch {
			return "";
		}
	}

	return /^[a-z\d_]{1,40}$/i.test(login) ? login.toLowerCase() : "";
}

export type CommunityOverlayConfig = {
	streamer: string;
	ingame: string;
	accountId: string;
	region: string;
	style: CommunityOverlayStyle;
	primary: string;
	secondary: string;
	highlight: string;
	text: string;
	background: string;
	border: string;
	backgroundOpacity: number;
	showBackground: boolean;
	showBorder: boolean;
	showRank: boolean;
	showQueue: boolean;
	showWinRate: boolean;
	showGoal: boolean;
	goalTier: CommunityOverlayGoal;
	goalStartScore: number | null;
	goalStartLabel: string;
	goalStartLp: number | null;
	showHistory: boolean;
	sessionOnly: boolean;
	historyRows: 1 | 2 | 3;
	showLp: boolean;
	showBadges: boolean;
	flip: boolean;
	showLiveGame: boolean;
	showStreamerParticipants: boolean;
	hideOutsideLeague: boolean;
	rotateLastGame: boolean;
	freeformLayout: FreeformOverlayElement[];
	/** Only crest styles: lines the overlay rotates through, never empty. */
	displayModes: OverlayDisplayMode[];
	rotationSeconds: number;
	scale: number;
	showTag: boolean;
	showScore: boolean;
	/** Burning wings around the crest. */
	animateCrest: boolean;
	/** Only freeform: redrawn blocks. Links from before stay on the first version. */
	modernBlocks: boolean;
	/** Only the result after a game. */
	showLosses: boolean;
	/** Only the camera frame. */
	camera: CameraShape;
};

export const DEFAULT_COMMUNITY_OVERLAY_CONFIG: CommunityOverlayConfig = {
	streamer: "",
	ingame: "",
	accountId: "",
	region: "euw1",
	style: "default",
	primary: "#b7f36b",
	secondary: "#58e0d2",
	highlight: "#ffd166",
	text: "#f1fff7",
	background: "#07140d",
	border: "#6fa96f",
	backgroundOpacity: 88,
	showBackground: true,
	showBorder: true,
	showRank: true,
	showQueue: true,
	showWinRate: true,
	showGoal: true,
	goalTier: "auto",
	goalStartScore: null,
	goalStartLabel: "",
	goalStartLp: null,
	showHistory: true,
	sessionOnly: true,
	historyRows: 1,
	showLp: true,
	showBadges: true,
	flip: false,
	showLiveGame: false,
	showStreamerParticipants: false,
	hideOutsideLeague: false,
	rotateLastGame: false,
	freeformLayout: DEFAULT_FREEFORM_LAYOUT.map((element) => ({ ...element })),
	displayModes: ["rank", "winrate", "goal"],
	rotationSeconds: 10,
	scale: 1,
	showTag: true,
	showScore: true,
	animateCrest: true,
	modernBlocks: false,
	showLosses: true,
	camera: "wide",
};

/** Neutral colors for the crest and panel styles, so the rank color carries the design. */
export const CREST_STYLE_COLORS = { primary: "#b7f36b", text: "#f4f7f5", background: "#0c1210", border: "#3a4640", backgroundOpacity: 88 } as const;

const HEX = /^#[0-9a-f]{6}$/i;

function color(value: string | null, fallback: string) {
	const normalized = value?.startsWith("#") ? value : value ? `#${value}` : "";
	return HEX.test(normalized) ? normalized.toLowerCase() : fallback;
}

function enabled(value: string | null, fallback: boolean) {
	if (value === null) return fallback;
	return value !== "0" && value !== "false";
}

const FREEFORM_MIN_WIDTH = 150;
const FREEFORM_MIN_HEIGHT = 72;

function boundedInteger(value: unknown, fallback: number, min: number, max: number) {
	const number = Number(value);
	return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.round(number))) : fallback;
}

function optionalColor(value: unknown) {
	return typeof value === "string" && HEX.test(value) ? value.toLowerCase() : "";
}

function parseFreeformLayout(value: string | null) {
	if (!value) return DEFAULT_FREEFORM_LAYOUT.map((element) => ({ ...element }));
	try {
		const parsed = JSON.parse(value) as unknown;
		if (!Array.isArray(parsed)) throw new Error("invalid layout");
		const seen = new Set<FreeformElementType>();
		const layout: FreeformOverlayElement[] = [];
		for (const candidate of parsed.slice(0, FREEFORM_ELEMENT_TYPES.length)) {
			if (!candidate || typeof candidate !== "object") continue;
			const item = candidate as Record<string, unknown>;
			const type = item.t as FreeformElementType;
			if (!FREEFORM_ELEMENT_TYPES.includes(type) || seen.has(type)) continue;
			const fallback = DEFAULT_FREEFORM_LAYOUT.find((element) => element.type === type)!;
			const width = boundedInteger(item.w, fallback.width, FREEFORM_MIN_WIDTH, FREEFORM_CANVAS.width);
			const height = boundedInteger(item.h, fallback.height, FREEFORM_MIN_HEIGHT, FREEFORM_CANVAS.height);
			layout.push({
				type,
				x: boundedInteger(item.x, fallback.x, 0, FREEFORM_CANVAS.width - width),
				y: boundedInteger(item.y, fallback.y, 0, FREEFORM_CANVAS.height - height),
				width,
				height,
				zIndex: boundedInteger(item.z, fallback.zIndex, 1, 20),
				textColor: optionalColor(item.tc),
				accentColor: optionalColor(item.ac),
				backgroundColor: optionalColor(item.bc),
				borderColor: optionalColor(item.rc),
				backgroundOpacity: boundedInteger(item.o, fallback.backgroundOpacity, 0, 100),
				showBackground: item.bg !== 0,
				showBorder: item.br !== 0,
			});
			seen.add(type);
		}
		return layout;
	} catch {
		return DEFAULT_FREEFORM_LAYOUT.map((element) => ({ ...element }));
	}
}

function serializeFreeformLayout(layout: FreeformOverlayElement[]) {
	return JSON.stringify(
		layout.map((element) => ({
			t: element.type,
			x: element.x,
			y: element.y,
			w: element.width,
			h: element.height,
			z: element.zIndex,
			...(element.textColor ? { tc: element.textColor } : {}),
			...(element.accentColor ? { ac: element.accentColor } : {}),
			...(element.backgroundColor ? { bc: element.backgroundColor } : {}),
			...(element.borderColor ? { rc: element.borderColor } : {}),
			o: element.backgroundOpacity,
			bg: element.showBackground ? 1 : 0,
			br: element.showBorder ? 1 : 0,
		}))
	);
}

function parseDisplayModes(value: string | null): OverlayDisplayMode[] {
	const requested = new Set((value ?? "").split(/[ ,]+/));
	const modes = OVERLAY_DISPLAY_MODES.filter((mode) => requested.has(mode));
	return modes.length ? modes : [...DEFAULT_COMMUNITY_OVERLAY_CONFIG.displayModes];
}

function allowedNumber(value: string | null, allowed: readonly number[], fallback: number) {
	return allowed.includes(Number(value)) ? Number(value) : fallback;
}

export function parseCommunityOverlayConfig(params: URLSearchParams): CommunityOverlayConfig {
	const styleValue = params.get("style") as CommunityOverlayStyle | null;
	const style = COMMUNITY_OVERLAY_STYLES.includes(styleValue ?? "default") ? (styleValue ?? "default") : "default";
	const modernStyle = isModernStyle(style);
	const streamer = normalizeTwitchLogin(params.get("streamer") ?? "");
	const goalValue = params.get("goaltier") as CommunityOverlayGoal | null;
	const goalStartParam = params.get("goalstart");
	const goalStartScore = goalStartParam === null ? Number.NaN : Number(goalStartParam);
	const goalStartLpParam = params.get("goalstartlp");
	const goalStartLp = goalStartLpParam === null ? Number.NaN : Number(goalStartLpParam);
	const rows = Number(params.get("rows"));
	const camera = params.get("cam");
	return {
		streamer,
		ingame: (params.get("ingame") ?? "").trim().slice(0, 64),
		// Values longer than 64 characters are legacy raw PUUID links. The API
		// migrates those once to our stable internal account id.
		accountId: /^[a-z\d_-]{12,128}$/i.test((params.get("account") ?? "").trim()) ? (params.get("account") ?? "").trim() : "",
		region: COMMUNITY_OVERLAY_REGIONS.some((region) => region.value === params.get("region")) ? params.get("region")! : "euw1",
		style,
		primary: color(params.get("primary"), DEFAULT_COMMUNITY_OVERLAY_CONFIG.primary),
		secondary: color(params.get("secondary"), DEFAULT_COMMUNITY_OVERLAY_CONFIG.secondary),
		highlight: color(params.get("highlight"), DEFAULT_COMMUNITY_OVERLAY_CONFIG.highlight),
		text: color(params.get("text"), DEFAULT_COMMUNITY_OVERLAY_CONFIG.text),
		background: color(params.get("background"), DEFAULT_COMMUNITY_OVERLAY_CONFIG.background),
		border: color(params.get("border"), DEFAULT_COMMUNITY_OVERLAY_CONFIG.border),
		backgroundOpacity: Math.max(0, Math.min(100, Number(params.get("opacity") ?? DEFAULT_COMMUNITY_OVERLAY_CONFIG.backgroundOpacity) || 0)),
		showBackground: enabled(params.get("showbg"), true),
		showBorder: enabled(params.get("showborder"), true),
		showRank: enabled(params.get("rank"), true),
		showQueue: enabled(params.get("queue"), true),
		showWinRate: enabled(params.get("winrate"), true),
		showGoal: enabled(params.get("goal"), true),
		goalTier: COMMUNITY_OVERLAY_GOALS.some((goal) => goal.value === goalValue) ? goalValue! : "auto",
		goalStartScore: Number.isFinite(goalStartScore) && goalStartScore >= 0 ? goalStartScore : null,
		goalStartLabel: (params.get("goalstartlabel") ?? "").trim().slice(0, 32),
		goalStartLp: Number.isFinite(goalStartLp) ? Math.max(0, Math.min(10_000, Math.round(goalStartLp))) : null,
		showHistory: enabled(params.get("history"), true),
		// Without a Twitch channel there is no session. The newer styles then count recent games instead of staying at 0-0.
		sessionOnly: enabled(params.get("session"), true) && !(modernStyle && !streamer),
		historyRows: rows === 2 || rows === 3 ? rows : 1,
		showLp: enabled(params.get("lp"), true),
		showBadges: enabled(params.get("badges"), true),
		flip: enabled(params.get("flip"), false),
		showLiveGame: style === "matchup" || (supportsLiveGame(style) && enabled(params.get("livegame"), false)),
		showStreamerParticipants: supportsStreamers(style) && enabled(params.get("streamers"), false),
		hideOutsideLeague: Boolean(streamer) && enabled(params.get("leagueonly"), false),
		rotateLastGame: supportsLastGameRotation(style) && enabled(params.get("rotate"), false),
		freeformLayout: parseFreeformLayout(params.get("layout")),
		displayModes: parseDisplayModes(params.get("modes")),
		rotationSeconds: allowedNumber(params.get("interval"), OVERLAY_ROTATION_SECONDS, DEFAULT_COMMUNITY_OVERLAY_CONFIG.rotationSeconds),
		scale: allowedNumber(params.get("scale"), OVERLAY_SCALES, DEFAULT_COMMUNITY_OVERLAY_CONFIG.scale),
		showTag: enabled(params.get("tag"), true),
		showScore: enabled(params.get("score"), true),
		animateCrest: enabled(params.get("fire"), true),
		modernBlocks: style === "freeform" && params.get("blocks") === "2",
		showLosses: enabled(params.get("losses"), true),
		camera: camera && Object.hasOwn(CAMERA_SIZES, camera) ? (camera as CameraShape) : "wide",
	};
}

export function communityOverlayParams(config: CommunityOverlayConfig, preview = false) {
	const freeformTypes = config.style === "freeform" ? new Set(config.freeformLayout.map((element) => element.type)) : null;
	const params = new URLSearchParams({
		v: String(COMMUNITY_OVERLAY_URL_VERSION),
		streamer: config.streamer,
		region: config.region,
		style: config.style,
		primary: config.primary.slice(1),
		secondary: config.secondary.slice(1),
		highlight: config.highlight.slice(1),
		text: config.text.slice(1),
		background: config.background.slice(1),
		border: config.border.slice(1),
		opacity: String(config.backgroundOpacity),
		showbg: config.showBackground ? "1" : "0",
		showborder: config.showBorder ? "1" : "0",
		rank: config.showRank ? "1" : "0",
		queue: config.showQueue ? "1" : "0",
		winrate: config.showWinRate ? "1" : "0",
		goal: config.showGoal || freeformTypes?.has("goal") ? "1" : "0",
		goaltier: config.goalTier,
		history: config.showHistory || freeformTypes?.has("history") ? "1" : "0",
		session: config.sessionOnly ? "1" : "0",
		rows: String(config.historyRows),
		lp: config.showLp ? "1" : "0",
		badges: config.showBadges ? "1" : "0",
		flip: config.flip ? "1" : "0",
		livegame: supportsLiveGame(config.style) && (config.style === "matchup" || config.showLiveGame || freeformTypes?.has("liveGame")) ? "1" : "0",
		streamers: config.showStreamerParticipants && supportsStreamers(config.style) ? "1" : "0",
		leagueonly: config.streamer && config.hideOutsideLeague ? "1" : "0",
		rotate: supportsLastGameRotation(config.style) && config.rotateLastGame ? "1" : "0",
	});
	if (config.accountId) params.set("account", config.accountId);
	else params.set("ingame", config.ingame);
	if (config.style === "freeform" && config.modernBlocks) params.set("blocks", "2");
	if (config.style === "freeform") params.set("layout", serializeFreeformLayout(config.freeformLayout));
	if (isCrestStyle(config.style)) {
		params.set("modes", config.displayModes.join(","));
	}
	if (isCrestStyle(config.style) || isSpecialStyle(config.style)) {
		params.set("interval", String(config.rotationSeconds));
		params.set("score", config.showScore ? "1" : "0");
	}
	if (config.style === "alert") params.set("losses", config.showLosses ? "1" : "0");
	if (config.style === "frame") params.set("cam", config.camera);
	if (isModernStyle(config.style)) {
		params.set("scale", String(config.scale));
		params.set("tag", config.showTag ? "1" : "0");
		params.set("fire", config.animateCrest ? "1" : "0");
	}
	if (config.goalStartScore !== null) params.set("goalstart", String(config.goalStartScore));
	if (config.goalStartLabel) params.set("goalstartlabel", config.goalStartLabel);
	if (config.goalStartLp !== null) params.set("goalstartlp", String(config.goalStartLp));
	if (preview) params.set("preview", "1");
	return params;
}
