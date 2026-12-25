type RankPalette = {
	primary: string;
	secondary: string;
	highlight: string;
	shadow: string;
};

export const RANK_PALETTES: Record<string, RankPalette> = {
	UNRANKED: { primary: "#98a59f", secondary: "#44534d", highlight: "#d7e2dc", shadow: "rgba(152,165,159,.48)" },
	IRON: { primary: "#9d8d83", secondary: "#4f4642", highlight: "#ddd0c8", shadow: "rgba(157,141,131,.55)" },
	BRONZE: { primary: "#cf8355", secondary: "#6f3928", highlight: "#ffd0a8", shadow: "rgba(207,131,85,.58)" },
	SILVER: { primary: "#b8d0da", secondary: "#607c8d", highlight: "#effcff", shadow: "rgba(184,208,218,.62)" },
	GOLD: { primary: "#f4c451", secondary: "#9a651d", highlight: "#fff1a8", shadow: "rgba(244,196,81,.66)" },
	PLATINUM: { primary: "#62ded1", secondary: "#277f7b", highlight: "#c9fff7", shadow: "rgba(98,222,209,.62)" },
	EMERALD: { primary: "#42e895", secondary: "#147b52", highlight: "#c6ffe0", shadow: "rgba(66,232,149,.64)" },
	DIAMOND: { primary: "#7bd9ff", secondary: "#676ee8", highlight: "#f0d5ff", shadow: "rgba(123,217,255,.68)" },
	MASTER: { primary: "#d17cff", secondary: "#7b34c8", highlight: "#ffb1dc", shadow: "rgba(209,124,255,.7)" },
	GRANDMASTER: { primary: "#ff665f", secondary: "#a92345", highlight: "#ffc36f", shadow: "rgba(255,102,95,.72)" },
	CHALLENGER: { primary: "#67d9ff", secondary: "#2b6cd4", highlight: "#f4d46b", shadow: "rgba(103,217,255,.74)" },
};

export const RANK_LABELS: Record<string, string> = {
	IRON: "Iron",
	BRONZE: "Bronze",
	SILVER: "Silber",
	GOLD: "Gold",
	PLATINUM: "Platin",
	EMERALD: "Smaragd",
	DIAMOND: "Diamant",
	MASTER: "Master",
	GRANDMASTER: "Grandmaster",
	CHALLENGER: "Challenger",
};

const RANK_CRESTS: Record<string, { folder: string; base: string }> = {
	IRON: { folder: "01_iron", base: "01_iron_base.png" },
	BRONZE: { folder: "02_bronze", base: "02_bronze_base.png" },
	SILVER: { folder: "03_silver", base: "03_silver_base.png" },
	GOLD: { folder: "04_gold", base: "04_gold_base.png" },
	PLATINUM: { folder: "05_platinum", base: "05_platinum_base_new.png" },
	EMERALD: { folder: "emerald", base: "emerald_base.png" },
	DIAMOND: { folder: "06_diamond", base: "06_diamond_base.png" },
	MASTER: { folder: "07_master", base: "07_master_base.png" },
	GRANDMASTER: { folder: "08_grandmaster", base: "08_grandmaster_base.png" },
	CHALLENGER: { folder: "09_challenger", base: "09_challenger_base.png" },
};

const CREST_ROOT = "https://raw.communitydragon.org/latest/game/assets/loadouts/regalia/crests/ranked";

export function rankCrestUrl(tier: string) {
	const crest = RANK_CRESTS[tier];
	return crest ? `${CREST_ROOT}/${crest.folder}/${crest.base}` : null;
}

/**
 * Burning wings for every rank. Riot's own animation from the League client, except Iron, which has none there and was made by us.
 * Hosted here, because the Content-Security-Policy only allows our own videos.
 */
export function rankCrestVideoUrl(tier: string) {
	return RANK_CRESTS[tier] ? `/obs/crest/${tier.toLowerCase()}.webm` : null;
}

export function isApexTier(tier: string) {
	return tier === "MASTER" || tier === "GRANDMASTER" || tier === "CHALLENGER";
}
