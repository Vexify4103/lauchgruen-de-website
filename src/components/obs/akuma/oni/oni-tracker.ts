import type { LauchgruenObsResponse } from "@/lib/streamer-obs";

export type OniGame = LauchgruenObsResponse["lastGames"][number];
export type OniRank = LauchgruenObsResponse["rank"];

export type OniReaction = { id: string } & (
	| { kind: "result"; game: OniGame; lpChange: number | null; endedStreak: number }
	| { kind: "rankUp" | "rankDown"; rank: NonNullable<OniRank> }
	| { kind: "demon"; streak: number }
);

export type OniTracker = {
	streamStartedAt: string | null;
	riotId: string;
	seen: string[];
	/** Rank after the last game that was announced. */
	settledRank: OniRank;
	/** Finished games that wait for Riot to update the rank. */
	pending: { games: OniGame[]; since: number } | null;
};

/** Wins in a row that start demon mode. */
export const DEMON_STREAK = 3;
/** The rank is cached longer than the match list, so it can arrive later. */
const RANK_WAIT_MS = 90_000;
/** Older games are history that loaded late, not something that just happened. */
const FRESH_GAME_MS = 20 * 60_000;
const QUEUE_TYPES: Record<number, string> = { 420: "RANKED_SOLO_5x5", 440: "RANKED_FLEX_SR" };
const DIVISIONS = ["IV", "III", "II", "I"];
const TIERS = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER"];

export function winStreak(games: Array<Pick<OniGame, "win">>): number {
	const firstLoss = games.findIndex((game) => !game.win);
	return firstLoss === -1 ? games.length : firstLoss;
}

/** Division above the current one and how far the LP bar is. Null from Master on. */
export function divisionProgress(rank: OniRank): { tier: string; division: string; percent: number } | null {
	if (!rank) return null;
	const tierIndex = TIERS.indexOf(rank.tier.toUpperCase());
	const divisionIndex = DIVISIONS.indexOf(rank.rank);
	if (tierIndex === -1 || divisionIndex === -1 || rank.tier.toUpperCase() === "MASTER") return null;
	const percent = Math.max(0, Math.min(100, rank.leaguePoints));
	if (divisionIndex < DIVISIONS.length - 1) return { tier: rank.tier, division: DIVISIONS[divisionIndex + 1], percent };
	const nextTier = TIERS[tierIndex + 1];
	return { tier: nextTier, division: nextTier === "MASTER" ? "" : "IV", percent };
}

export function startOniTracker(snapshot: LauchgruenObsResponse): OniTracker {
	return {
		streamStartedAt: snapshot.streamStartedAt,
		riotId: snapshot.riotId,
		seen: snapshot.lastGames.map((game) => game.matchId),
		settledRank: snapshot.rank,
		pending: null,
	};
}

/** Compares a new snapshot with what was already shown and returns what to announce. */
export function advanceOniTracker(tracker: OniTracker, next: LauchgruenObsResponse, now: number): { tracker: OniTracker; reactions: OniReaction[] } {
	// Outside the League category the API sends no games. Keep what is known.
	if (!next.leagueLive) return { tracker, reactions: [] };
	if (tracker.streamStartedAt !== next.streamStartedAt) return { tracker: startOniTracker(next), reactions: [] };

	const unseen = next.lastGames.filter((game) => !tracker.seen.includes(game.matchId));
	const fresh = unseen.filter((game) => now - new Date(game.endedAt).getTime() < FRESH_GAME_MS);
	const updated: OniTracker = {
		...tracker,
		riotId: next.riotId,
		seen: [...tracker.seen, ...unseen.map((game) => game.matchId)],
		pending: fresh.length ? { games: [...fresh, ...(tracker.pending?.games ?? [])], since: now } : tracker.pending,
	};
	const sameLadder = Boolean(tracker.riotId === next.riotId && tracker.settledRank && next.rank && tracker.settledRank.queueType === next.rank.queueType);

	if (!updated.pending) {
		// After an account or queue switch the old rank says nothing about LP.
		return { tracker: sameLadder ? updated : { ...updated, settledRank: next.rank }, reactions: [] };
	}

	const { games, since } = updated.pending;
	const game = games[0];
	const change = sameLadder && tracker.settledRank && next.rank ? next.rank.score - tracker.settledRank.score : 0;
	const changeFits = change !== 0 && change > 0 === game.win;
	const countsHere = sameLadder && next.rank?.queueType === QUEUE_TYPES[game.queueId];
	if (countsHere && !changeFits && now - since < RANK_WAIT_MS) return { tracker: updated, reactions: [] };

	const streak = winStreak(next.lastGames);
	const reactions: OniReaction[] = [
		{
			id: `result-${game.matchId}`,
			kind: "result",
			game,
			// Only the newest of several games is announced; the LP change cannot be split between them.
			lpChange: countsHere && changeFits && games.length === 1 ? change : null,
			endedStreak: game.win ? 0 : winStreak(next.lastGames.slice(1)),
		},
	];
	if (countsHere && changeFits && next.rank && divisionKey(next.rank) !== divisionKey(tracker.settledRank)) {
		reactions.push({ id: `rank-${game.matchId}`, kind: game.win ? "rankUp" : "rankDown", rank: next.rank });
	}
	if (game.win && streak >= DEMON_STREAK && streak - games.length < DEMON_STREAK) {
		reactions.push({ id: `demon-${game.matchId}`, kind: "demon", streak });
	}
	return { tracker: { ...updated, settledRank: next.rank, pending: null }, reactions };
}

export const ONI_DEMOS = ["win", "loss", "rankup", "rankdown", "demon"] as const;
export type OniDemo = (typeof ONI_DEMOS)[number];

/** Reactions for `?test&demo=`, built from the real last games. */
export function demoOniReactions(snapshot: LauchgruenObsResponse, demo: OniDemo | "all", round: number): OniReaction[] {
	const game = snapshot.lastGames[0];
	const rank = snapshot.rank;
	if (!game) return [];
	const kinds = demo === "all" ? ONI_DEMOS : [demo];
	return kinds.flatMap((kind): OniReaction[] => {
		const id = `demo-${kind}-${round}`;
		if (kind === "win") return [{ id, kind: "result", game: { ...game, win: true }, lpChange: 21, endedStreak: 0 }];
		if (kind === "loss") return [{ id, kind: "result", game: { ...game, win: false }, lpChange: -18, endedStreak: DEMON_STREAK }];
		if (kind === "demon") return [{ id, kind: "demon", streak: DEMON_STREAK }];
		return rank ? [{ id, kind: kind === "rankup" ? "rankUp" : "rankDown", rank }] : [];
	});
}

function divisionKey(rank: OniRank) {
	return rank ? `${rank.tier} ${rank.rank}` : "";
}
