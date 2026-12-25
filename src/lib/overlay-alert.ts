import type { CommunityObsGame, CommunityObsSnapshot } from "./community-obs";

const TIERS = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"];
/** Older results are not news anymore, for example after OBS was closed for a while. */
const FRESH_MS = 15 * 60_000;

type SeenRank = { queueId: number; games: number; score: number; tier: string; division: string };
/** What the overlay already knows. Kept in the browser, so a scene change does not lose a result. */
export type AlertMemory = { endedAt: string; rank: SeenRank | null; waited: boolean };
export type GameAlert = { game: CommunityObsGame; lp: number | null; promoted: boolean };

function seenRank(rank: CommunityObsSnapshot["rank"]): SeenRank | null {
	return rank ? { queueId: rank.queueId, games: rank.wins + rank.losses, score: rank.score, tier: rank.tier.toUpperCase(), division: rank.division } : null;
}

/** Compares fresh data with what was seen before and decides whether a finished game should be announced. */
export function checkForAlert(memory: AlertMemory | null, data: Pick<CommunityObsSnapshot, "games" | "rank">, now: number): { memory: AlertMemory; alert: GameAlert | null } {
	const rank = seenRank(data.rank);
	const game = data.games[0];
	if (!memory) return { memory: { endedAt: game?.endedAt ?? "", rank, waited: false }, alert: null };
	if (!game || game.endedAt <= memory.endedAt) return { memory: { ...memory, rank: memory.rank ?? rank }, alert: null };

	const next: AlertMemory = { endedAt: game.endedAt, rank, waited: false };
	if (now - new Date(game.endedAt).getTime() > FRESH_MS) return { memory: next, alert: null };

	const before = memory.rank;
	const sameQueue = before !== null && rank !== null && before.queueId === rank.queueId;
	// Riot sometimes lists the game before the new LP. One more refresh usually brings both.
	if (sameQueue && rank.games === before.games && !memory.waited) return { memory: { ...memory, waited: true }, alert: null };

	const newGames = data.games.filter((entry) => entry.endedAt > memory.endedAt).length;
	const lp = sameQueue && newGames === 1 && rank.games === before.games + 1 ? rank.score - before.score : null;
	const higherTier = sameQueue && TIERS.indexOf(rank.tier) > TIERS.indexOf(before.tier);
	const higherDivision = sameQueue && rank.tier === before.tier && rank.division !== before.division && rank.score > before.score;
	return { memory: next, alert: { game, lp, promoted: game.win && lp !== null && (higherTier || higherDivision) } };
}

export type AlertSample = "win" | "loss" | "promotion";

/** Example for the builder and for placing the overlay in OBS. */
export function sampleAlert(games: CommunityObsGame[], fallback: CommunityObsGame, kind: AlertSample): GameAlert {
	const win = kind !== "loss";
	const game = games.find((entry) => entry.win === win) ?? { ...(games[0] ?? fallback), win, badge: null };
	return { game, lp: win ? 21 : -18, promoted: kind === "promotion" };
}
