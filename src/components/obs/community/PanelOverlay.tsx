"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { CommunityObsGame, CommunityObsSnapshot } from "@/lib/community-obs";
import type { FreeformElementType } from "@/lib/community-overlay-config";
import { goalProgress } from "@/lib/community-overlay-goal";
import { Emblem, Games, Icon, LpChange, Name, OverlayStyles, RankText, Score, overlayStyle, rankTier, scoreLabel, type PartProps } from "./parts";
import { duration, formatSeconds, liveGameDuration } from "./time";

type PanelProps = PartProps & { clock: number };

/** Standard, Kompakt, Session breit, Banner, Rank Rail and Freies HUD: everything visible at once, no rotating line. */
export function PanelOverlay({ data, config, clock, still = false }: PanelProps & { still?: boolean }) {
	const game = data.games[0];
	const showsLastGame = useLastGameTurn(config.rotateLastGame && Boolean(game) && !still);
	const className = `cro panel-${config.style}`;
	const Layout = { overview: Overview, mini: Mini, wide: Wide, billboard: Billboard, tower: Tower, hud: Hud }[config.style as "overview"];
	const plain = config.style === "hud" || !config.showBackground || config.backgroundOpacity < 40;

	return (
		<>
			<OverlayStyles />
			<div className={className} data-flip={config.flip} data-plain={plain} style={overlayStyle(data, config)}>
				{config.rotateLastGame && game && !still ? (
					<div className="cro-scenes">
						<div data-on={!showsLastGame} aria-hidden={showsLastGame}>
							<Layout data={data} config={config} clock={clock} />
						</div>
						<div data-on={showsLastGame} aria-hidden={!showsLastGame}>
							<LastGame game={game} />
						</div>
					</div>
				) : (
					<Layout data={data} config={config} clock={clock} />
				)}
			</div>
		</>
	);
}

function useLastGameTurn(active: boolean) {
	const [turn, setTurn] = useState(false);
	useEffect(() => {
		if (!active) return;
		const interval = window.setInterval(() => setTurn((current) => !current), 30_000);
		return () => window.clearInterval(interval);
	}, [active]);
	return active && turn;
}

function Overview({ data, config, clock }: PanelProps) {
	return (
		<div className="cro-panel">
			<div className="panel-head">
				<Emblem data={data} tier={rankTier(data)} animate={config.animateCrest} />
				<Identity data={data} config={config} clock={clock} />
				<Stats data={data} config={config} clock={clock} />
			</div>
			<Goal data={data} config={config} clock={clock} />
			{config.showHistory ? <GameCards data={data} config={config} perRow={8} size={62} /> : null}
			<LiveGame data={data} config={config} clock={clock} />
		</div>
	);
}

function Mini({ data, config, clock }: PanelProps) {
	return (
		<div className="cro-panel">
			<div className="panel-head">
				<Icon data={data} size={52} ring />
				<Identity data={data} config={config} clock={clock} />
				<div className="panel-score">
					<Score data={data} />
					{config.showLp && data.lpDeltaAvailable ? <LpChange data={data} config={config} /> : <small>{scoreLabel(data, config)}</small>}
				</div>
			</div>
			<Goal data={data} config={config} clock={clock} />
			{config.showHistory ? <Games data={data} config={config} perRow={9} size={40} /> : null}
			<LiveGame data={data} config={config} clock={clock} />
		</div>
	);
}

function Wide({ data, config, clock }: PanelProps) {
	return (
		<div className="cro-panel">
			<div className="panel-head">
				<div className="panel-big">
					<Score data={data} />
					<small>{scoreLabel(data, config)}</small>
				</div>
				<Stats data={data} config={config} clock={clock} withScore={false} />
				<Identity data={data} config={config} clock={clock} />
				<Icon data={data} size={56} ring />
			</div>
			{config.showHistory ? <GameCards data={data} config={config} perRow={10} size={65} /> : null}
			<LiveGame data={data} config={config} clock={clock} />
		</div>
	);
}

function Billboard({ data, config, clock }: PanelProps) {
	// One row only, so streamer names take the place of two games.
	const crowded = config.showStreamerParticipants && data.liveGame?.participants.some((participant) => participant.streamer);
	return (
		<div className="cro-panel">
			<Icon data={data} size={58} ring />
			<Identity data={data} config={config} clock={clock} />
			<Goal data={data} config={config} clock={clock} />
			<Stats data={data} config={config} clock={clock} />
			{config.showHistory ? <Games data={data} config={config} perRow={crowded ? 3 : 5} size={46} maxRows={1} /> : null}
			<Streamers data={data} config={config} clock={clock} />
		</div>
	);
}

function Tower({ data, config, clock }: PanelProps) {
	const goal = config.showGoal && data.rank ? goalProgress(data.rank, config, data.apexGoals) : null;
	const games = config.showHistory ? data.games.slice(0, config.historyRows * 5) : [];
	return (
		<>
			<Emblem data={data} tier={rankTier(data)} animate={config.animateCrest} />
			<div className="cro-panel">
				<Identity data={data} config={config} clock={clock} />
				<Stats data={data} config={config} clock={clock} />
				<div className="tower-body">
					{goal ? (
						<div className="tower-goal">
							<small>{shortGoal(goal.targetLabel)}</small>
							<div>
								<i style={{ height: `${goal.percent}%` }} />
							</div>
							<small>{Math.round(goal.percent)} %</small>
						</div>
					) : null}
					{games.length ? (
						<ul>
							{games.map((game) => (
								<li key={game.matchId} data-win={game.win}>
									<Champion game={game} />
									<span>
										<b>{game.championName}</b>
										<small>{game.kda}</small>
									</span>
									{config.showBadges && game.badge ? <em>{game.badge}</em> : null}
								</li>
							))}
						</ul>
					) : null}
				</div>
				<Streamers data={data} config={config} clock={clock} />
			</div>
		</>
	);
}

function Hud({ data, config, clock }: PanelProps) {
	return (
		<div className="hud">
			<Name data={data} config={config} />
			{config.showRank ? (
				<div className="hud-rank">
					<RankText rank={data.rank} />
				</div>
			) : null}
			{config.showQueue ? <small>{queueLabel(data)}</small> : null}
			<div className="hud-line">
				<Score data={data} />
				<LpChange data={data} config={config} />
				{config.showWinRate && data.rank ? <span className="cro-num">{data.rank.winRate} %</span> : null}
				{data.leagueLive ? <span className="cro-num cro-soft">{streamTime(data, clock)}</span> : null}
			</div>
			<Goal data={data} config={config} clock={clock} />
			{config.showHistory ? <Games data={data} config={config} perRow={6} size={52} /> : null}
			<LiveGame data={data} config={config} clock={clock} />
		</div>
	);
}

function Identity({ data, config }: PanelProps) {
	return (
		<div className="panel-id">
			<Name data={data} config={config} />
			{config.showRank ? (
				<div className="panel-rank">
					<RankText rank={data.rank} />
				</div>
			) : null}
			{config.showQueue ? <small>{queueLabel(data)}</small> : null}
		</div>
	);
}

function Stats({ data, config, clock, withScore = true }: PanelProps & { withScore?: boolean }) {
	return (
		<dl className="panel-stats">
			{withScore ? (
				<Stat label={scoreLabel(data, config)}>
					{data.sessionWins}W – {data.sessionLosses}L
				</Stat>
			) : null}
			{config.showLp && data.lpDeltaAvailable ? (
				<Stat label="Gewonnen" tone={data.lpDelta}>
					{data.lpDelta > 0 ? "+" : data.lpDelta < 0 ? "−" : "±"}
					{Math.abs(data.lpDelta)} LP
				</Stat>
			) : null}
			{config.showWinRate && data.rank ? <Stat label="Winrate">{data.rank.winRate} %</Stat> : null}
			{data.leagueLive ? <Stat label="Live">{streamTime(data, clock)}</Stat> : null}
		</dl>
	);
}

function Stat({ label, tone = 0, children }: { label: string; tone?: number; children: ReactNode }) {
	return (
		<div data-tone={tone > 0 ? "up" : tone < 0 ? "down" : undefined}>
			<dt>{label === "Gewonnen" && tone < 0 ? "Verloren" : label}</dt>
			<dd className="cro-num">{children}</dd>
		</div>
	);
}

function Goal({ data, config }: PanelProps) {
	if (!config.showGoal || !data.rank) return null;
	const goal = goalProgress(data.rank, config, data.apexGoals);
	return (
		<div className="panel-goal">
			<span className="cro-goal">
				<i style={{ width: `${goal.percent}%` }} />
			</span>
			<div>
				<small>{shortGoal(goal.startLabel)}</small>
				<small>{shortGoal(goal.targetLabel)}</small>
			</div>
		</div>
	);
}

function Champion({ game }: { game: CommunityObsGame }) {
	return (
		<span className="cro-game" data-win={game.win}>
			{/* eslint-disable-next-line @next/next/no-img-element */}
			<img src={game.championIconUrl} alt={`${game.championName}, ${game.win ? "Sieg" : "Niederlage"}`} />
		</span>
	);
}

/** Champion pictures with the score below. */
function GameCards({ data, config, perRow, size }: PartProps & { perRow: number; size: number }) {
	const games = data.games.slice(0, config.historyRows * perRow);
	if (!games.length) return null;
	return (
		<div className="panel-games" style={{ "--g": `${size}px`, gridTemplateColumns: `repeat(${perRow}, ${size}px)` } as CSSProperties}>
			{games.map((game) => (
				<div key={game.matchId}>
					<Champion game={game} />
					<small data-badge={config.showBadges && Boolean(game.badge)}>{config.showBadges && game.badge ? game.badge : game.kda}</small>
				</div>
			))}
		</div>
	);
}

function LiveGame({ data, config, clock }: PanelProps) {
	if (!data.liveGame) return null;
	if (!config.showLiveGame) return <Streamers data={data} config={config} clock={clock} />;
	return (
		<div className="panel-live">
			<LiveTeams game={data.liveGame} clock={clock} queue={config.showQueue} />
			<Streamers data={data} config={config} clock={clock} />
		</div>
	);
}

function LiveTeams({ game, clock, queue, size = 42 }: { game: NonNullable<CommunityObsSnapshot["liveGame"]>; clock: number; queue: boolean; size?: number }) {
	return (
		<>
			<div className="live-head">
				<b>
					Im Spiel <span className="cro-num">{liveGameDuration(game, clock)}</span>
				</b>
				{queue ? <small>{shortQueue(game.queueLabel)}</small> : null}
			</div>
			<div className="live-teams" style={{ "--g": `${size}px` } as CSSProperties}>
				{[100, 200].map((teamId) => (
					<div key={teamId} data-team={teamId}>
						{game.participants
							.filter((participant) => participant.teamId === teamId)
							.map((participant, index) => (
								<span key={index} className="live-player" data-self={participant.isTrackedPlayer} data-streamer={Boolean(participant.streamer)}>
									{/* eslint-disable-next-line @next/next/no-img-element */}
									<img src={participant.championIconUrl} alt={participant.name} />
								</span>
							))}
					</div>
				))}
			</div>
		</>
	);
}

/** Streamers in the same game who allowed this in their profile. */
function Streamers({ data, config }: PanelProps) {
	const streamers = config.showStreamerParticipants ? (data.liveGame?.participants.filter((participant) => participant.streamer) ?? []) : [];
	if (!streamers.length) return null;
	return (
		<div className="panel-streamers">
			{streamers.map((participant) => (
				<span key={participant.streamer!.login}>
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img src={participant.championIconUrl} alt="" />
					{participant.streamer!.displayName}
				</span>
			))}
		</div>
	);
}

function LastGame({ game }: { game: CommunityObsGame }) {
	return (
		<div className="cro-panel last-game" data-win={game.win}>
			<Champion game={game} />
			<div>
				<small>Letztes Spiel</small>
				<strong>
					{game.win ? "Sieg" : "Niederlage"} mit {game.championName}
				</strong>
				<p className="cro-num">
					{game.kda} <span>{game.creepScore} CS</span> <span>{formatSeconds(game.durationSeconds)}</span>
				</p>
				{game.items.length ? (
					<div className="last-items">
						{game.items.map((item, index) => (
							// eslint-disable-next-line @next/next/no-img-element
							<img key={`${item.id}-${index}`} src={item.iconUrl} alt="" />
						))}
					</div>
				) : null}
			</div>
		</div>
	);
}

/** One block of "Eigenes Layout". The block is as large as the user drew it, so pictures are sized to fit. */
export function ModernBlock({ type, data, config, clock, width, height }: PanelProps & { type: FreeformElementType; width: number; height: number }) {
	const style = {
		"--cro-text": "var(--overlay-text)",
		"--cro-accent": "var(--overlay-primary)",
		"--cro-border": "var(--overlay-border)",
		"--cro-rank": (overlayStyle(data, config) as Record<string, string>)["--cro-rank"],
	} as CSSProperties;
	return (
		<>
			<OverlayStyles />
			<div className="cro cro-block" data-block={type} data-plain={!config.showBackground} style={style}>
				<BlockContent type={type} data={data} config={config} clock={clock} width={width} height={height} />
			</div>
		</>
	);
}

function BlockContent({ type, data, config, clock, width, height }: PanelProps & { type: FreeformElementType; width: number; height: number }) {
	if (type === "identity")
		return (
			<div className="panel-head">
				<Icon data={data} size={Math.max(36, Math.min(72, height - 32))} ring />
				<Name data={data} config={config} />
				{data.leagueLive ? <span className="cro-num cro-soft">{streamTime(data, clock)}</span> : null}
			</div>
		);
	if (type === "rank")
		return (
			<>
				<div className="panel-rank">
					<RankText rank={data.rank} />
				</div>
				<small>{queueLabel(data)}</small>
			</>
		);
	if (type === "session")
		return (
			<>
				<div className="panel-big">
					<Score data={data} />
					<small>{scoreLabel(data, config)}</small>
				</div>
				<Stats data={data} config={{ ...config, showLp: true, showWinRate: true }} clock={clock} withScore={false} />
			</>
		);
	if (type === "goal") return data.rank ? <Goal data={data} config={{ ...config, showGoal: true }} clock={clock} /> : <small>Noch kein Rang</small>;
	if (type === "history") {
		const rows = config.historyRows;
		const size = Math.max(28, Math.min(84, Math.floor((height - 32 - (rows - 1) * 5) / rows)));
		const perRow = Math.max(1, Math.floor((width - 32 + 5) / (size + 5)));
		return data.games.length ? <Games data={data} config={config} perRow={perRow} size={size} /> : <small>Noch keine Spiele</small>;
	}
	if (!data.liveGame) return <small>Gerade in keinem Spiel</small>;
	const size = Math.max(24, Math.min(64, Math.floor((width - 32 - 20) / 5), Math.floor((height - 32 - 34 - 12) / 2)));
	return (
		<div className="panel-live" data-stacked="true">
			<LiveTeams game={data.liveGame} clock={clock} queue={config.showQueue} size={size} />
		</div>
	);
}

function shortQueue(label: string) {
	return label.replace(/^Ranked /, "");
}

function queueLabel(data: CommunityObsSnapshot) {
	return data.rank?.queueLabel ?? "Ranked";
}

function shortGoal(label: string) {
	return label.replace(" · 0 LP", "").replace("Start · ", "");
}

/** Hours and minutes. Seconds would only make the overlay flicker. */
function streamTime(data: CommunityObsSnapshot, clock: number) {
	const parts = duration(data.streamStartedAt, clock).split(":").map(Number);
	const [hours, minutes] = parts.length === 3 ? parts : [0, parts[0]];
	return hours ? `${hours} h ${String(minutes).padStart(2, "0")}` : `${minutes} min`;
}
