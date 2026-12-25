import type { CommunityObsSnapshot } from "./community-obs";
import type { CommunityOverlayConfig } from "./community-overlay-config";

const GOAL_TIER_ORDER = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"] as const;
const GOAL_TIER_LABELS: Record<(typeof GOAL_TIER_ORDER)[number], string> = {
	IRON: "Eisen",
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

function tierGoalLabel(tier: (typeof GOAL_TIER_ORDER)[number]) {
	return GOAL_TIER_ORDER.indexOf(tier) >= GOAL_TIER_ORDER.indexOf("MASTER") ? GOAL_TIER_LABELS[tier] : `${GOAL_TIER_LABELS[tier]} IV · 0 LP`;
}

/** Progress from the start of the current tier (or the captured apex LP) to the configured goal. */
export function goalProgress(rank: NonNullable<CommunityObsSnapshot["rank"]>, config: CommunityOverlayConfig, apexGoals: CommunityObsSnapshot["apexGoals"]) {
	const currentTierIndex = Math.max(0, GOAL_TIER_ORDER.indexOf(rank.tier.toUpperCase() as (typeof GOAL_TIER_ORDER)[number]));
	const currentTier = GOAL_TIER_ORDER[currentTierIndex];
	const masterTierIndex = GOAL_TIER_ORDER.indexOf("MASTER");
	const masterScore = masterTierIndex * 400;
	const isApexRank = currentTierIndex >= masterTierIndex;
	const legacyStartLp = config.goalStartScore === null ? rank.leaguePoints : Math.max(0, Math.round(config.goalStartScore - masterScore));
	const startLp = Math.max(0, Math.min(10_000, Math.round(config.goalStartLp ?? legacyStartLp)));

	// Divisions below Master always measure the complete current tier, e.g.
	// Emerald IV 0 LP -> Diamond IV 0 LP. Apex ranks share one LP ladder and
	// therefore use the configurable LP value captured at session start.
	const startScore = isApexRank ? masterScore + startLp : currentTierIndex * 400;
	const startLabel = isApexRank ? `Start · ${startLp} LP` : tierGoalLabel(currentTier);
	const targetForTier = (tier: (typeof GOAL_TIER_ORDER)[number]) => {
		if (tier === "GRANDMASTER") return apexGoals?.grandmasterScore ?? masterScore + 500;
		if (tier === "CHALLENGER") return apexGoals?.challengerScore ?? masterScore + 800;
		return GOAL_TIER_ORDER.indexOf(tier) * 400;
	};
	const progressTo = (targetScore: number, targetTierIndex: number) => {
		if (targetScore <= startScore) return currentTierIndex < targetTierIndex ? 99 : 100;
		const raw = ((rank.score - startScore) / (targetScore - startScore)) * 100;
		return Math.max(1, Math.min(currentTierIndex < targetTierIndex ? 99 : 100, raw));
	};

	if (config.goalTier === "auto") {
		if (currentTierIndex === GOAL_TIER_ORDER.indexOf("CHALLENGER")) {
			const targetScore = apexGoals?.rankOneScore ?? Math.max(rank.score + 1, masterScore + 1200);
			const percent = targetScore <= startScore ? 100 : Math.max(1, Math.min(100, ((rank.score - startScore) / (targetScore - startScore)) * 100));
			return { startLabel, targetLabel: "Rang 1", percent };
		}
		const targetIndex = Math.min(GOAL_TIER_ORDER.length - 1, currentTierIndex + 1);
		const targetTier = GOAL_TIER_ORDER[targetIndex];
		const targetScore = targetForTier(targetTier);
		const percent = progressTo(targetScore, targetIndex);
		const targetLabel = tierGoalLabel(targetTier);
		return { startLabel, targetLabel, percent };
	}
	if (config.goalTier === "RANK_1") {
		const targetScore = apexGoals?.rankOneScore ?? Math.max(rank.score + 1, masterScore + 1200);
		const percent = targetScore <= startScore ? 100 : Math.max(1, Math.min(100, ((rank.score - startScore) / (targetScore - startScore)) * 100));
		return { startLabel, targetLabel: "Rang 1", percent };
	}
	const targetIndex = GOAL_TIER_ORDER.indexOf(config.goalTier);
	const targetScore = targetForTier(config.goalTier);
	const percent = progressTo(targetScore, targetIndex);
	const targetLabel = tierGoalLabel(config.goalTier);
	return { startLabel, targetLabel, percent };
}
