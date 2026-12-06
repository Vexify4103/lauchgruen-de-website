"use client";

import { useEffect, useRef, useState } from "react";
import type { LauchgruenObsResponse } from "@/lib/streamer-obs";
import { OniPanel, OniPortrait, OniScroll } from "@/components/obs/akuma/oni/OniArt";
import { CompactBar, LastGameScene, ReactionScene, SessionScene } from "@/components/obs/akuma/oni/OniScenes";
import { ONI_CSS } from "@/components/obs/akuma/oni/oni-css";
import { narrow } from "@/components/obs/akuma/oni/oni-fonts";
import { advanceOniTracker, demoOniReactions, startOniTracker, winStreak, type OniDemo, type OniReaction } from "@/components/obs/akuma/oni/oni-tracker";
import { hiddenOutsideLeague } from "@/components/obs/shared/visibility";

const POLL_MS = 15_000;
const SESSION_MS = 30_000;
const LAST_GAME_MS = 15_000;
const REACTION_MS = { result: 9_000, rankUp: 8_000, rankDown: 8_000, demon: 7_000 } as const;
const DEMO_REPEAT_MS = 50_000;
const MAX_QUEUED = 4;
const FRAME_TIERS = new Set(["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"]);

type OniMode = "auto" | "full" | "compact";

/** Akuma's oni overlay: session and last game in turn, reactions after games, small bar in game. */
export function OniOverlay({
	initial,
	endpoint,
	mode,
	forceVisible,
	demo,
	demoStreak,
	ingame,
}: {
	initial: LauchgruenObsResponse;
	endpoint: string;
	mode: OniMode;
	forceVisible: boolean;
	demo: OniDemo | "all" | null;
	/** `?test&streak=`: pretend the last n games were wins. */
	demoStreak: number | null;
	/** `?test&ingame`: pretend a game is running. */
	ingame: boolean;
}) {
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

	if (!forceVisible && hiddenOutsideLeague(data)) return null;

	const gameName = data.riotId.split("#")[0]?.trim() || "Aoi Akuma";
	const tier = data.rank?.tier.toUpperCase();
	const rankFrameUrl = tier && FRAME_TIERS.has(tier) ? `/overlay/small/${tier.toLowerCase()}.webp` : null;
	const streakHeat = Math.min(3, winStreak(games));
	const heat = reaction?.kind === "demon" ? 3 : reaction?.kind === "result" && !reaction.game.win ? 0 : streakHeat;
	const flamesOut = reaction?.kind === "rankDown" || (reaction?.kind === "result" && !reaction.game.win);
	const gameRunning = ingame || data.liveQueueId !== null;
	const compact = !reaction && (mode === "compact" || (mode === "auto" && gameRunning));
	const championId = data.liveChampionId ?? (ingame ? lastGame?.championId : null);
	const sceneKey = reaction ? reaction.id : lastGame && showLastGame ? `last-${lastGame.matchId}` : "session";
	const className = `oni-hud${heat === 3 ? " is-demon" : ""}${flamesOut ? " is-out" : ""}`;
	const font = { fontFamily: narrow.style.fontFamily, fontWeight: 600 };

	return (
		<div className="pointer-events-none min-h-screen overflow-hidden bg-transparent p-4">
			{compact ? (
				<section key="compact" className={className} style={font}>
					<CompactBar
						data={data}
						games={games}
						gameName={gameName}
						championIconUrl={championId ? championIcon(championId) : null}
						rankFrameUrl={rankFrameUrl}
						heat={heat}
					/>
				</section>
			) : (
				<section key="full" className={`${className} relative h-[232px] w-[748px]`} style={font}>
					<OniScroll />
					<div className="absolute left-[216px] top-[10px] h-[212px] w-[532px]">
						<OniPanel />
						<div className="absolute inset-0 overflow-hidden">
							<div key={sceneKey} className="oni-scene absolute inset-0 flex flex-col justify-center pl-9 pr-[58px]">
								{reaction ? (
									<ReactionScene reaction={reaction} />
								) : lastGame && showLastGame ? (
									<LastGameScene game={lastGame} />
								) : (
									<SessionScene data={data} gameName={gameName} games={games} />
								)}
							</div>
						</div>
					</div>
					<div className="absolute left-[16px] top-0">
						<OniPortrait name={gameName} imageUrl={data.profileIconUrl} rankFrameUrl={rankFrameUrl} heat={heat} flamesOut={flamesOut} />
					</div>
				</section>
			)}
			<style>{ONI_CSS}</style>
		</div>
	);
}

function championIcon(championId: number) {
	return `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${championId}.png`;
}
