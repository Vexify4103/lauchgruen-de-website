"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { CommunityObsSnapshot } from "@/lib/community-obs";
import { goalProgress } from "@/lib/community-overlay-goal";
import type { CommunityOverlayConfig, OverlayDisplayMode } from "@/lib/community-overlay-config";
import { RANK_LABELS, RANK_PALETTES, isApexTier, rankCrestUrl, rankCrestVideoUrl } from "@/components/obs/shared/rank-visuals";
import { withOpacity } from "./color";
import { CREST_OVERLAY_CSS } from "./crest-overlay-css";

type Props = { data: CommunityObsSnapshot; config: CommunityOverlayConfig };

/** Wappen, Wappen kompakt, Session-Karte and Leiste: one set of parts in four arrangements. */
export function CrestOverlay({ data, config, still = false }: Props & { still?: boolean }) {
	const tier = data.rank?.tier.toUpperCase() ?? "UNRANKED";
	const className = { crest: "crest-card", "crest-compact": "crest-stack", score: "crest-session", strip: "crest-strip" }[config.style as "crest"];
	const style = {
		"--cro-text": config.text,
		"--cro-accent": config.primary,
		"--cro-background": config.showBackground ? withOpacity(config.background, config.backgroundOpacity) : "transparent",
		"--cro-border": config.showBorder ? config.border : "transparent",
		"--cro-rank": (RANK_PALETTES[tier] ?? RANK_PALETTES.UNRANKED).primary,
		zoom: config.scale === 1 ? undefined : config.scale,
	} as CSSProperties;
	const modes = <Modes data={data} config={config} still={still} />;

	return (
		<>
			<style href="crest-overlay" precedence="default">
				{CREST_OVERLAY_CSS}
			</style>
			<div className={`cro ${className}`} data-flip={config.flip} data-plain={!config.showBackground || config.backgroundOpacity < 40} style={style}>
				{config.style === "crest" ? (
					<>
						<Emblem data={data} tier={tier} animate={config.animateCrest && !still} />
						<div className="cro-main">
							<div className="cro-bar cro-panel">
								<div className="cro-id">
									<Name data={data} config={config} />
									{modes}
								</div>
								{config.showScore ? (
									<div className="cro-score">
										<Score data={data} />
										<ScoreNote data={data} config={config} />
									</div>
								) : null}
							</div>
							{config.showHistory ? <Games data={data} config={config} perRow={8} size={34} /> : null}
						</div>
					</>
				) : config.style === "crest-compact" ? (
					<>
						<Emblem data={data} tier={tier} animate={config.animateCrest && !still} />
						<div className="cro-panel">
							<Name data={data} config={config} />
							{modes}
							{config.showScore ? (
								<div className="cro-score">
									<Score data={data} />
									<ScoreNote data={data} config={config} />
								</div>
							) : null}
							{config.showHistory ? <Games data={data} config={config} perRow={5} size={34} /> : null}
						</div>
					</>
				) : config.style === "score" ? (
					<div className="cro-panel">
						<div className="cro-top">
							<Score data={data} />
							<LpChange data={data} config={config} />
						</div>
						<div className="cro-label cro-soft">{scoreLabel(data, config)}</div>
						<div className="cro-foot">
							<Name data={data} config={config} />
							{modes}
							{config.showHistory ? <Games data={data} config={config} perRow={5} size={34} /> : null}
						</div>
					</div>
				) : (
					<div className="cro-panel">
						<Icon data={data} size={38} ring />
						<Name data={data} config={config} />
						{modes}
						{config.showScore ? (
							<div className="cro-score">
								<Score data={data} />
								<LpChange data={data} config={config} />
							</div>
						) : null}
						{config.showHistory ? <Games data={data} config={config} perRow={5} size={32} maxRows={1} /> : null}
					</div>
				)}
			</div>
		</>
	);
}

function Emblem({ data, tier, animate }: { data: CommunityObsSnapshot; tier: string; animate: boolean }) {
	const crest = rankCrestUrl(tier);
	const video = animate ? rankCrestVideoUrl(tier) : null;
	return (
		<div className="cro-emblem">
			<Icon data={data} ring={!crest} />
			{/* OBS loads Riot images directly from the CDN. */}
			{/* eslint-disable-next-line @next/next/no-img-element */}
			{crest ? <img src={crest} alt="" className="crest" /> : null}
			{video ? <video key={video} src={video} className="fire" autoPlay loop muted playsInline disablePictureInPicture aria-hidden="true" tabIndex={-1} /> : null}
		</div>
	);
}

function Icon({ data, size, ring }: { data: CommunityObsSnapshot; size?: number; ring: boolean }) {
	return (
		<div className="cro-icon" data-ring={ring} style={size ? ({ "--i": `${size}px`, flex: "none" } as CSSProperties) : undefined}>
			{/* eslint-disable-next-line @next/next/no-img-element */}
			{data.profileIconUrl ? <img src={data.profileIconUrl} alt="" /> : data.riotId.charAt(0).toUpperCase()}
		</div>
	);
}

function Name({ data, config }: Props) {
	const [gameName, tag] = data.riotId.split("#");
	return (
		<div className="cro-name">
			<b>{gameName}</b>
			{config.showTag && tag ? <span>#{tag}</span> : null}
		</div>
	);
}

function Modes({ data, config, still }: Props & { still: boolean }) {
	const [step, setStep] = useState(0);
	const modes = data.rank ? config.displayModes : (["rank"] as OverlayDisplayMode[]);
	const rotates = !still && modes.length > 1;

	useEffect(() => {
		if (!rotates) return;
		const interval = window.setInterval(() => setStep((current) => current + 1), config.rotationSeconds * 1000);
		return () => window.clearInterval(interval);
	}, [config.rotationSeconds, rotates]);

	const active = rotates ? step % modes.length : 0;
	return (
		<div className="cro-modes">
			{modes.map((mode, index) => (
				<div key={mode} data-on={index === active} aria-hidden={index !== active}>
					<ModeLine mode={mode} data={data} config={config} />
				</div>
			))}
		</div>
	);
}

function ModeLine({ mode, data, config }: Props & { mode: OverlayDisplayMode }): ReactNode {
	const { rank } = data;
	if (!rank) return <span className="cro-num tier">Unranked</span>;
	if (mode === "winrate")
		return (
			<>
				<span className="cro-num">{rank.winRate} %</span>
				<span className="cro-goal-label cro-soft">
					{rank.wins}W {rank.losses}L
				</span>
			</>
		);
	if (mode === "goal") {
		const goal = goalProgress(rank, config, data.apexGoals);
		return (
			<>
				<span className="cro-goal">
					<i style={{ width: `${goal.percent}%` }} />
				</span>
				<span className="cro-goal-label">{goal.targetLabel.replace(" · 0 LP", "")}</span>
			</>
		);
	}
	const tier = rank.tier.toUpperCase();
	return (
		<>
			<span className="cro-num tier">
				{RANK_LABELS[tier] ?? rank.tier}
				{isApexTier(tier) ? "" : ` ${rank.division}`}
			</span>
			<span className="cro-num">{rank.leaguePoints} LP</span>
		</>
	);
}

function Score({ data }: { data: CommunityObsSnapshot }) {
	return (
		<span className="cro-num">
			{data.sessionWins}W – {data.sessionLosses}L
		</span>
	);
}

/** One small line under the score: the LP change when it is known, otherwise what the score counts. */
function ScoreNote({ data, config }: Props) {
	return config.showLp && data.lpDeltaAvailable ? <LpChange data={data} config={config} /> : <span className="cro-label cro-soft">{scoreLabel(data, config)}</span>;
}

function LpChange({ data, config }: Props) {
	if (!config.showLp || !data.lpDeltaAvailable) return null;
	const tone = data.lpDelta > 0 ? "up" : data.lpDelta < 0 ? "down" : "even";
	return (
		<span className="cro-num cro-lp" data-tone={tone}>
			{data.lpDelta > 0 ? "+" : data.lpDelta < 0 ? "−" : "±"}
			{Math.abs(data.lpDelta)} LP
		</span>
	);
}

function scoreLabel(data: CommunityObsSnapshot, config: CommunityOverlayConfig) {
	const games = data.sessionWins + data.sessionLosses;
	if (config.sessionOnly && config.streamer) return "Session";
	return games === 1 ? "Letztes Spiel" : `Letzte ${games} Spiele`;
}

function Games({ data, config, perRow, size, maxRows = 3 }: Props & { perRow: number; size: number; maxRows?: number }) {
	const games = data.games.slice(0, Math.min(config.historyRows, maxRows) * perRow);
	if (!games.length) return null;
	return (
		<div className="cro-games" style={{ "--g": `${size}px`, gridTemplateColumns: `repeat(${Math.min(perRow, games.length)}, ${size}px)` } as CSSProperties}>
			{games.map((game) => (
				<div key={game.matchId} className="cro-game" data-win={game.win}>
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img src={game.championIconUrl} alt={`${game.championName}, ${game.win ? "Sieg" : "Niederlage"}`} />
					{config.showBadges && game.badge ? <span>{game.badge}</span> : null}
				</div>
			))}
		</div>
	);
}
