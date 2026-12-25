"use client";

import type { CSSProperties } from "react";
import type { CommunityObsSnapshot, LiveGameRole } from "@/lib/community-obs";
import { CAMERA_SIZES } from "@/lib/community-overlay-config";
import { DEMO_OVERLAY_SNAPSHOT } from "@/lib/community-overlay-demo";
import { sampleAlert, type GameAlert } from "@/lib/overlay-alert";
import { Emblem, Icon, LpChange, Name, OverlayStyles, RankText, Score, overlayStyle, rankTier, scoreLabel, type PartProps } from "./parts";
import { liveGameDuration } from "./time";

/** `leaving` plays the way out before the alert is removed. */
export type ShownAlert = GameAlert & { leaving?: boolean };
type SpecialProps = PartProps & { clock: number; alert?: ShownAlert };

/** Nach dem Spiel, Live-Spiel, Champion-Pool, LP-Verlauf and Kamera-Rahmen. */
export function SpecialOverlay({ data, config, clock, alert }: SpecialProps) {
	const Layout = { alert: Result, matchup: Matchup, pool: Pool, climb: Climb, frame: Frame }[config.style as "alert"];
	return (
		<>
			<OverlayStyles />
			<div className={`cro special-${config.style}`} data-plain={!config.showBackground || config.backgroundOpacity < 40} style={overlayStyle(data, config)}>
				<Layout data={data} config={config} clock={clock} alert={alert} />
			</div>
		</>
	);
}

function Result({ data, config, alert }: SpecialProps) {
	const { game, lp, promoted, leaving }: ShownAlert = alert ?? sampleAlert(data.games, DEMO_OVERLAY_SNAPSHOT.games[0], "win");
	return (
		<div className="result" data-win={game.win} data-promoted={promoted} data-leaving={leaving}>
			{promoted ? <Emblem data={data} tier={rankTier(data)} animate={config.animateCrest} /> : null}
			<div className="cro-panel">
				{promoted ? (
					<div className="result-up">
						<strong>Aufstieg!</strong>
						<RankText rank={data.rank} />
					</div>
				) : null}
				<div className="result-main">
					<span className="cro-game" data-win={game.win}>
						{/* eslint-disable-next-line @next/next/no-img-element */}
						<img src={game.championIconUrl} alt="" />
					</span>
					<div>
						<strong>{game.win ? "Sieg" : "Niederlage"}</strong>
						<p>
							{game.championName} <span className="cro-num">{game.kda}</span>
							{config.showBadges && game.badge ? <em>{game.badge}</em> : null}
						</p>
						{config.showRank && !promoted ? (
							<p className="result-rank">
								<RankText rank={data.rank} />
							</p>
						) : null}
					</div>
					{config.showLp && lp !== null ? (
						<span className="cro-num result-lp">
							{lp > 0 ? "+" : lp < 0 ? "−" : "±"}
							{Math.abs(lp)} <small>LP</small>
						</span>
					) : null}
				</div>
			</div>
		</div>
	);
}

const ROLES: Array<{ role: LiveGameRole; label: string; path: string }> = [
	{ role: "TOP", label: "Top", path: "M3 3h14v3H6v11H3V3Z" },
	{ role: "JUNGLE", label: "Jungle", path: "M10 17c-1-4-3-6-7-8 4 0 6 1 7 3 1-4 3-7 7-9-1 5-3 9-7 14Z" },
	{ role: "MIDDLE", label: "Mid", path: "m3 14 11-11 3 3L6 17H3v-3Z" },
	{ role: "BOTTOM", label: "Bot", path: "M14 3h3v14H3v-3h11V3Z" },
	{ role: "UTILITY", label: "Support", path: "M10 2 7.8 7.2 2 10l5.8 2.8L10 18l2.2-5.2L18 10l-5.8-2.8L10 2Z" },
];

/** Only games with two full teams can be shown lane by lane. Arena, for example, cannot. */
export function hasMatchup(data: CommunityObsSnapshot) {
	const players = data.liveGame?.participants ?? [];
	return players.length === 10 && players.filter((player) => player.teamId === 100).length === 5;
}

function Matchup({ data, config, clock }: SpecialProps) {
	const live = hasMatchup(data);
	const game = live ? data.liveGame! : DEMO_OVERLAY_SNAPSHOT.liveGame!;
	const player = (teamId: number, role: LiveGameRole) => {
		const entry = game.participants.find((candidate) => candidate.teamId === teamId && candidate.role === role);
		if (!entry) return <div />;
		// Other players stay anonymous. Only the streamer and streamers who agreed to it are named.
		const name = entry.isTrackedPlayer ? data.riotId.split("#")[0] : config.showStreamerParticipants ? entry.streamer?.displayName : undefined;
		return (
			<div className="lane-player" data-team={teamId} data-self={entry.isTrackedPlayer} data-streamer={Boolean(name) && !entry.isTrackedPlayer}>
				<span className="live-player">
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img src={entry.championIconUrl} alt="" />
				</span>
				<span className="lane-text">
					<b>{entry.championName}</b>
					{name ? <small>{name}</small> : null}
				</span>
			</div>
		);
	};
	return (
		<div className="cro-panel">
			<div className="live-head">
				<b>
					Im Spiel <span className="cro-num">{liveGameDuration(game, live ? clock : new Date(game.observedAt).getTime())}</span>
				</b>
				{config.showQueue ? <small>{game.queueLabel}</small> : null}
			</div>
			{ROLES.map(({ role, label, path }) => (
				<div key={role} className="lane">
					{player(100, role)}
					<svg viewBox="0 0 20 20" role="img" aria-label={label}>
						<path d={path} fill="currentColor" />
					</svg>
					{player(200, role)}
				</div>
			))}
		</div>
	);
}

function Pool({ data, config }: SpecialProps) {
	const champions = data.champions.slice(0, config.historyRows + 2);
	return (
		<div className="cro-panel">
			<div className="pool-head">
				<Name data={data} config={config} />
				<div>
					<small>{scoreLabel(data, config)}</small>
					<Score data={data} />
				</div>
			</div>
			{champions.length ? (
				<ul>
					{champions.map((entry) => (
						<li key={entry.championName}>
							<span className="cro-game">
								{/* eslint-disable-next-line @next/next/no-img-element */}
								<img src={entry.championIconUrl} alt="" />
							</span>
							<b>{entry.championName}</b>
							<span className="cro-num">
								{entry.wins}W – {entry.losses}L
							</span>
							<small>{entry.deaths ? ((entry.kills + entry.assists) / entry.deaths).toFixed(1).replace(".", ",") : "Perfekte"} KDA</small>
						</li>
					))}
				</ul>
			) : (
				<small>Noch keine Spiele</small>
			)}
		</div>
	);
}

const CHART = { width: 340, height: 96, inset: 8 };

function Climb({ data, config }: SpecialProps) {
	const scores = data.lpHistory.length ? data.lpHistory : data.rank ? [data.rank.score] : [];
	const low = Math.min(...scores);
	// At least 40 LP high, so a single small change does not look like a cliff.
	const span = Math.max(40, Math.max(...scores) - low);
	const x = (index: number) => CHART.inset + (scores.length > 1 ? (index / (scores.length - 1)) * (CHART.width - CHART.inset * 2) : 0);
	const y = (score: number) => CHART.height - CHART.inset - ((score - low) / span) * (CHART.height - CHART.inset * 2);
	const line = scores.map((score, index) => `${x(index).toFixed(1)},${y(score).toFixed(1)}`).join(" ");
	const games = scores.length - 1;
	return (
		<div className="cro-panel">
			<div className="climb-head">
				<div>
					<Name data={data} config={config} />
					<div className="panel-rank">
						<RankText rank={data.rank} />
					</div>
				</div>
				<LpChange data={data} config={config} />
			</div>
			{scores.length ? (
				<svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} role="img" aria-label="LP-Verlauf in diesem Stream">
					<line x1="0" x2={CHART.width} y1={y(scores[0])} y2={y(scores[0])} className="start" />
					<polyline points={line} />
					{scores.map((score, index) => (
						<circle
							key={index}
							cx={x(index)}
							cy={y(score)}
							r={index === games ? 5.5 : 3.5}
							data-tone={index === 0 ? "start" : score > scores[index - 1] ? "up" : score < scores[index - 1] ? "down" : "start"}
						/>
					))}
				</svg>
			) : null}
			<small>
				{games > 0
					? `${data.lpDeltaAvailable ? "Seit Streamstart" : "Seit Start des Overlays"}, ${games} ${games === 1 ? "Spiel" : "Spiele"}`
					: "Startet mit dem ersten Spiel im Stream"}
			</small>
		</div>
	);
}

function Frame({ data, config }: SpecialProps) {
	const [width, height] = CAMERA_SIZES[config.camera];
	return (
		<div className="frame" data-camera={config.camera} style={{ width: width + 8 } as CSSProperties}>
			<div className="frame-hole" style={{ height: height + 4 }} />
			<div className="frame-bar">
				<div>
					<Name data={data} config={config} />
					{config.showRank ? (
						<div className="panel-rank">
							<RankText rank={data.rank} />
						</div>
					) : null}
				</div>
				<div>
					{config.showScore ? (
						<>
							<Score data={data} />
							{config.showLp && data.lpDeltaAvailable ? <LpChange data={data} config={config} /> : <small>{scoreLabel(data, config)}</small>}
						</>
					) : null}
				</div>
			</div>
			{data.rank ? <Emblem data={data} tier={rankTier(data)} animate={config.animateCrest} /> : <Icon data={data} ring />}
		</div>
	);
}
