import type { CSSProperties } from "react";
import type { CommunityObsSnapshot } from "@/lib/community-obs";
import type { CommunityOverlayConfig } from "@/lib/community-overlay-config";
import { RANK_LABELS, RANK_PALETTES, isApexTier, rankCrestUrl, rankCrestVideoUrl } from "@/components/obs/shared/rank-visuals";
import { withOpacity } from "./color";
import { CREST_OVERLAY_CSS } from "./crest-overlay-css";

export type PartProps = { data: CommunityObsSnapshot; config: CommunityOverlayConfig };

export function Emblem({ data, tier, animate }: { data: CommunityObsSnapshot; tier: string; animate: boolean }) {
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

export function Icon({ data, size, ring }: { data: CommunityObsSnapshot; size?: number; ring: boolean }) {
	return (
		<div className="cro-icon" data-ring={ring} style={size ? ({ "--i": `${size}px`, flex: "none" } as CSSProperties) : undefined}>
			{/* eslint-disable-next-line @next/next/no-img-element */}
			{data.profileIconUrl ? <img src={data.profileIconUrl} alt="" /> : data.riotId.charAt(0).toUpperCase()}
		</div>
	);
}

export function Name({ data, config }: PartProps) {
	const [gameName, tag] = data.riotId.split("#");
	return (
		<div className="cro-name">
			<b>{gameName}</b>
			{config.showTag && tag ? <span>#{tag}</span> : null}
		</div>
	);
}

export function Score({ data }: { data: CommunityObsSnapshot }) {
	return (
		<span className="cro-num">
			{data.sessionWins}W – {data.sessionLosses}L
		</span>
	);
}

export function LpChange({ data, config }: PartProps) {
	if (!config.showLp || !data.lpDeltaAvailable) return null;
	const tone = data.lpDelta > 0 ? "up" : data.lpDelta < 0 ? "down" : "even";
	return (
		<span className="cro-num cro-lp" data-tone={tone}>
			{data.lpDelta > 0 ? "+" : data.lpDelta < 0 ? "−" : "±"}
			{Math.abs(data.lpDelta)} LP
		</span>
	);
}

export function RankText({ rank }: { rank: NonNullable<CommunityObsSnapshot["rank"]> | null }) {
	if (!rank) return <span className="cro-num tier">Unranked</span>;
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

/** Colors and size shared by all newer overlays. */
export function overlayStyle(data: CommunityObsSnapshot, config: CommunityOverlayConfig) {
	return {
		"--cro-text": config.text,
		"--cro-accent": config.primary,
		"--cro-background": config.showBackground ? withOpacity(config.background, config.backgroundOpacity) : "transparent",
		"--cro-border": config.showBorder ? config.border : "transparent",
		"--cro-rank": (RANK_PALETTES[rankTier(data)] ?? RANK_PALETTES.UNRANKED).primary,
		zoom: config.scale === 1 ? undefined : config.scale,
	} as CSSProperties;
}

export function rankTier(data: CommunityObsSnapshot) {
	return data.rank?.tier.toUpperCase() ?? "UNRANKED";
}

export function OverlayStyles() {
	return (
		<style href="crest-overlay" precedence="default">
			{CREST_OVERLAY_CSS}
		</style>
	);
}

export function scoreLabel(data: CommunityObsSnapshot, config: CommunityOverlayConfig) {
	const games = data.sessionWins + data.sessionLosses;
	if (config.sessionOnly && config.streamer) return "Session";
	return games === 1 ? "Letztes Spiel" : `Letzte ${games} Spiele`;
}

export function Games({ data, config, perRow, size, maxRows = 3 }: PartProps & { perRow: number; size: number; maxRows?: number }) {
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
