"use client";

import { useEffect, useRef, useState } from "react";
import type { LauchgruenObsResponse } from "@/lib/streamer-obs";
import { advanceOniTracker, demoOniReactions, startOniTracker, winStreak, type OniDemo, type OniReaction } from "@/components/obs/akuma/oni/oni-tracker";

const POLL_MS = 15_000;
const SESSION_MS = 30_000;
const LAST_GAME_MS = 15_000;
const REACTION_MS = { result: 9_000, rankUp: 8_000, rankDown: 8_000, demon: 7_000 } as const;
const DEMO_REPEAT_MS = 50_000;
const MAX_QUEUED = 4;
const FRAME_TIERS = new Set(["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"]);

export type ReactiveOverlayOptions = {
	initial: LauchgruenObsResponse;
	endpoint: string;
	mode: "auto" | "full" | "compact";
	forceVisible: boolean;
	demo: OniDemo | "all" | null;
	/** `?test&streak=`: pretend the last n games were wins. */
	demoStreak: number | null;
	/** `?test&ingame`: pretend a game is running. */
	ingame: boolean;
};

/**
 * Behavior of the reacting rank overlays (Akuma, TLG Fabi): polls the snapshot, queues reactions after
 * games, alternates session and last game, and tells when the small in-game bar is due.
 */
export function useReactiveOverlay({ initial, endpoint, mode, demo, demoStreak, ingame }: Omit<ReactiveOverlayOptions, "forceVisible">) {
	const [data, setData] = useState(initial);
	const [queue, setQueue] = useState<OniReaction[]>(() => (demo ? demoOniReactions(initial, demo, 0) : []));
	const [showLastGame, setShowLastGame] = useState(false);
	const tracker = useRef(startOniTracker(initial));

	useEffect(() => {
		let cancelled = false;
		const refresh = async () => {
			try {
				const response = await fetch(endpoint, { cache: "no-store" });
				if (!response.ok) return;
				const next = (await response.json()) as LauchgruenObsResponse;
				if (cancelled || !Array.isArray(next.lastGames)) return;
				const step = advanceOniTracker(tracker.current, next, Date.now());
				tracker.current = step.tracker;
				if (step.reactions.length) setQueue((current) => [...current, ...step.reactions].slice(-MAX_QUEUED));
				setData(next);
			} catch {
				// OBS keeps polling; transient API errors must not flash the source.
			}
		};
		const timer = window.setInterval(refresh, POLL_MS);
		return () => {
			cancelled = true;
			window.clearInterval(timer);
		};
	}, [endpoint]);

	useEffect(() => {
		if (!demo) return;
		let round = 0;
		const timer = window.setInterval(() => {
			round += 1;
			setQueue((current) => (current.length ? current : demoOniReactions(initial, demo, round)));
		}, DEMO_REPEAT_MS);
		return () => window.clearInterval(timer);
	}, [demo, initial]);

	const reaction = queue[0] ?? null;
	const reactionId = reaction?.id;
	const reactionMs = reaction ? REACTION_MS[reaction.kind] : 0;
	useEffect(() => {
		if (!reactionId) return;
		const timer = window.setTimeout(() => setQueue((current) => current.filter((entry) => entry.id !== reactionId)), reactionMs);
		return () => window.clearTimeout(timer);
	}, [reactionId, reactionMs]);

	const games = (demoStreak === null ? data.lastGames : data.lastGames.map((game, index) => ({ ...game, win: index < demoStreak }))).slice(0, 5);
	const lastGame = games[0];
	const hasLastGame = Boolean(lastGame);
	const reacting = reaction !== null;
	useEffect(() => {
		if (!hasLastGame || reacting) return;
		const timer = window.setTimeout(() => setShowLastGame((current) => !current), showLastGame ? LAST_GAME_MS : SESSION_MS);
		return () => window.clearTimeout(timer);
	}, [hasLastGame, reacting, showLastGame]);

	const tier = data.rank?.tier.toUpperCase();
	const lost = reaction?.kind === "result" && !reaction.game.win;
	const championId = data.liveChampionId ?? (ingame ? lastGame?.championId : null);
	return {
		data,
		games,
		reaction,
		lastGame: lastGame && showLastGame ? lastGame : null,
		sceneKey: reaction ? reaction.id : lastGame && showLastGame ? `last-${lastGame.matchId}` : "session",
		/** 0 to 3 from the win streak; a loss sets it to 0 and the streak reaction to 3. */
		heat: reaction?.kind === "demon" ? 3 : lost ? 0 : Math.min(3, winStreak(games)),
		/** True while a loss or demotion is announced. */
		out: reaction?.kind === "rankDown" || lost,
		compact: !reaction && (mode === "compact" || (mode === "auto" && (ingame || data.liveQueueId !== null))),
		rankFrameUrl: tier && FRAME_TIERS.has(tier) ? `/overlay/small/${tier.toLowerCase()}.webp` : null,
		championIconUrl: championId ? championIcon(championId) : null,
	};
}

function championIcon(championId: number) {
	return `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${championId}.png`;
}
