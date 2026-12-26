"use client";

/**
 * Win Challenge OBS overlays: team tracker (`main`, 420 x 900), slim bar (`bar`, 1920 x 80) and the leaderboard (560 x 600).
 * Transparent background, timer runs locally on the server clock. Polls every 2 s (leaderboard 4 s) during the race, slower before and after.
 * Query options: ?scale=1.2 ?align=left|right ?hideList=1 ?pot=1 ?limit=5 (visible rows) ?bg=55 (panel opacity in %, 0 = no panel)
 * ?team=slug (highlight in the leaderboard) ?demo=1 (made-up run to place the source in OBS)
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
	DEMO_STEP_MS,
	demoLeaderboard,
	demoTeamFeed,
	formatCountdown,
	hasStarted,
	leaderboardSlots,
	MOMENT_MS,
	pollDelay,
	raceText,
	teamMoments,
	type TeamFeed,
	type WinMoment,
} from "@/lib/winchallenge/overlay";
import { formatElapsed } from "@/lib/winchallenge/timer";
import type { WinGame } from "@/lib/winchallenge/types";
import type { PublicChallenge, PublicTeam } from "@/lib/winchallenge/view";
import { WIN_OVERLAY_CSS } from "./win-overlay-css";

export type WinOverlayOptions = {
	scale: number;
	align: "left" | "right";
	hideList: boolean;
	showPot: boolean;
	limit: number;
	bg: number;
	team: string;
	demo: boolean;
};

const ACTIVE_MS = 2000;
const BOARD_MS = 4000;
const RETRY_MS = 5000;
const PAGE_MS = 10_000;
const ROW_HEIGHT = 58;
const MAX_SLOTS = 12;

type FeedConfig<T> = { delay: (data: T) => number; demo: (data: T, tick: number) => T; moments?: (before: T, after: T) => WinMoment[] };

// Module constants, so the polling effect only restarts when the address changes.
const TEAM_FEED: FeedConfig<TeamFeed> = {
	delay: (data) => pollDelay({ serverNow: data.serverNow, status: data.challenge.status, startAt: data.challenge.startAt, teamStatus: data.team.status }, ACTIVE_MS),
	demo: demoTeamFeed,
	moments: teamMoments,
};
const BOARD_FEED: FeedConfig<PublicChallenge> = {
	delay: (data) => (data.challenge ? pollDelay({ serverNow: data.serverNow, status: data.challenge.status, startAt: data.challenge.startAt }, BOARD_MS) : 60_000),
	demo: demoLeaderboard,
};

function useFeed<T extends { serverNow: number }>(url: string, config: FeedConfig<T>, demo: boolean) {
	const [state, setState] = useState<{ data: T; received: number } | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [queue, setQueue] = useState<(WinMoment & { key: number })[]>([]);

	useEffect(() => {
		if (!url) return;
		let stopped = false;
		let timer = 0;
		let previous: T | null = null;
		let key = 0;
		function show(data: T) {
			const fresh = previous && config.moments ? config.moments(previous, data) : [];
			previous = data;
			setState({ data, received: Date.now() });
			setError(null);
			if (fresh.length) setQueue((current) => [...current, ...fresh.map((moment) => ({ ...moment, key: ++key }))].slice(-4));
		}
		async function poll() {
			let wait = RETRY_MS;
			try {
				const response = await fetch(url, { cache: "no-store" });
				const body = await response.json();
				if (stopped) return;
				if (!response.ok) setError(body?.message ?? "Nicht gefunden");
				else if (demo) {
					// One request is enough, the rest is made up.
					let tick = 0;
					const step = () => {
						show(config.demo(body, tick++));
						timer = window.setTimeout(step, DEMO_STEP_MS);
					};
					step();
					return;
				} else {
					show(body);
					wait = config.delay(body);
				}
			} catch {
				// Keep the last state on network hiccups.
			}
			if (!stopped) timer = window.setTimeout(poll, wait);
		}
		void poll();
		return () => {
			stopped = true;
			window.clearTimeout(timer);
		};
	}, [url, config, demo]);

	const moment = queue[0] ?? null;
	useEffect(() => {
		if (!moment) return;
		const timer = window.setTimeout(() => setQueue((current) => current.slice(1)), demo ? Math.min(MOMENT_MS[moment.kind], DEMO_STEP_MS - 800) : MOMENT_MS[moment.kind]);
		return () => window.clearTimeout(timer);
	}, [moment, demo]);

	return { data: state?.data ?? null, received: state?.received ?? 0, error, moment };
}

/** Milliseconds since the last answer. Only the clocks re-render with it. */
function useSince(received: number) {
	const [now, setNow] = useState(received);
	useEffect(() => {
		const timer = window.setInterval(() => setNow(Date.now()), 250);
		return () => window.clearInterval(timer);
	}, []);
	return Math.max(0, now - received);
}

function Frame({ options, children }: { options: WinOverlayOptions; children: ReactNode }) {
	const right = options.align === "right";
	return (
		<div style={{ display: "flex", justifyContent: right ? "flex-end" : "flex-start", padding: 8 }}>
			<style>{WIN_OVERLAY_CSS}</style>
			<div
				className="wco"
				style={{ transform: `scale(${options.scale})`, transformOrigin: right ? "top right" : "top left", ["--bg" as string]: `rgba(7, 17, 12, ${options.bg / 100})` }}
			>
				{children}
			</div>
		</div>
	);
}

function TeamClock({ feed, received }: { feed: TeamFeed; received: number }) {
	const since = useSince(received);
	const { team, challenge } = feed;
	const untilStart = Date.parse(challenge.startAt) - feed.serverNow - since;
	if (!hasStarted(team) && team.status !== "gave-up" && untilStart > 0) {
		const text = formatCountdown(untilStart);
		return <div className={`wco-num wco-time${text.includes(" ") ? " is-days" : ""}`}>{text}</div>;
	}
	const tone = team.status === "finished" ? " is-finished" : team.running ? "" : " is-still";
	return <div className={`wco-num wco-time${tone}`}>{formatElapsed(team.elapsedMs + (team.running ? since : 0))}</div>;
}

function RaceClock({ view, received }: { view: PublicChallenge; received: number }) {
	const since = useSince(received);
	if (!view.challenge) return null;
	const end = view.challenge.endedAt ? Date.parse(view.challenge.endedAt) : view.serverNow + since;
	const elapsed = end - Date.parse(view.challenge.startAt);
	return (
		<div>
			{elapsed < 0 ? "Start in" : "Seit Start"}
			<b className="wco-num">{elapsed < 0 ? formatCountdown(-elapsed) : formatElapsed(elapsed)}</b>
		</div>
	);
}

/** Status under the clock: what the time means, or where the team stands. */
function statusLine(feed: TeamFeed): string {
	const { status } = feed.team;
	if (status === "finished") return `Im Ziel, Platz ${feed.team.rank} von ${feed.teamCount}`;
	if (status === "gave-up") return "Aufgegeben";
	if (!hasStarted(feed.team)) return Date.parse(feed.challenge.startAt) > feed.serverNow ? "bis zum Start" : "Wartet auf den Start";
	return raceText(feed) || "Seit dem offiziellen Start";
}

function Slots({ count, target }: { count: number; target: number }) {
	if (target > MAX_SLOTS)
		return (
			<b className="wco-num">
				{count} / {target}
			</b>
		);
	return (
		<span className="wco-slots">
			{Array.from({ length: target }, (_, index) => (
				<i key={index} className={`wco-slot${index < count ? " is-won" : ""}`} />
			))}
		</span>
	);
}

function gameState(team: PublicTeam, id: string) {
	return team.games.find((game) => game.id === id);
}

function GameStrip({ team, games }: { team: PublicTeam; games: WinGame[] }) {
	return (
		<div className="wco-strip">
			{games.map((game) => {
				const state = gameState(team, game.id);
				const current = game.id === team.currentGameId;
				const part = game.type === "counter" ? Math.round(((state?.count ?? 0) / Math.max(1, game.target ?? 1)) * 100) : 0;
				return <i key={game.id} className={state?.doneAt ? "is-done" : current ? "is-current" : ""} style={{ "--part": `${part}%` } as CSSProperties} />;
			})}
		</div>
	);
}

/** Current game with its win slots. A moment takes its place for a few seconds. */
function Focus({ feed, moment, className }: { feed: TeamFeed; moment: (WinMoment & { key: number }) | null; className: string }) {
	const { team, challenge } = feed;
	if (moment) {
		return (
			<div key={moment.key} className={`${className} wco-moment is-${moment.kind}`}>
				<p className="wco-focus-title wco-cut">{moment.title}</p>
				<p className="wco-focus-goal wco-cut">{moment.sub}</p>
				{moment.slots ? (
					<div className="wco-focus-foot">
						<Slots {...moment.slots} />
					</div>
				) : null}
			</div>
		);
	}
	const current = challenge.games.find((game) => game.id === team.currentGameId);
	if (!current) return null;
	const state = gameState(team, current.id);
	const attempt = (state?.tries ?? 0) + 1;
	return (
		<div className={className}>
			<p className="wco-focus-title wco-cut">{current.title}</p>
			<p className="wco-focus-goal">{current.goal}</p>
			{current.type === "counter" ? (
				<div className="wco-focus-foot">
					<Slots count={state?.count ?? 0} target={Math.max(1, current.target ?? 1)} />
					{attempt > 1 ? <span>Versuch {attempt}</span> : null}
				</div>
			) : null}
		</div>
	);
}

/* eslint-disable @next/next/no-img-element -- Twitch pictures in an OBS source, the optimizer has no use here. */
function Faces({ team }: { team: PublicTeam }) {
	return (
		<div className="wco-faces">
			{team.members.map((member) => (
				<span key={member.twitch} className={`wco-face${member.live ? " is-live" : ""}`}>
					{member.avatar ? <img src={member.avatar} alt="" width={44} height={44} /> : null}
				</span>
			))}
		</div>
	);
}

function Place({ team, teamCount }: { team: PublicTeam; teamCount: number }) {
	// Places only mean something once a team has started; before that the order is just alphabetical.
	if (!hasStarted(team)) return null;
	return (
		<div className="wco-place">
			<b className="wco-num">{team.rank}.</b>
			von {teamCount}
		</div>
	);
}

function Tracker({ feed, received, moment, options }: { feed: TeamFeed; received: number; moment: (WinMoment & { key: number }) | null; options: WinOverlayOptions }) {
	const { team, challenge } = feed;
	const open = challenge.games.filter((game) => !gameState(team, game.id)?.doneAt && game.id !== team.currentGameId);
	const playing = Boolean(moment || team.currentGameId);
	return (
		<div className="wco-panel wco-tracker">
			<div className="wco-head">
				<Faces team={team} />
				<div className="wco-names">
					<h1 className="wco-cut">{team.name}</h1>
					<p className="wco-cut">{team.members.map((member) => member.name).join(" + ")}</p>
				</div>
				<Place team={team} teamCount={feed.teamCount} />
			</div>
			<TeamClock feed={feed} received={received} />
			<div className="wco-line">
				{team.status === "paused" ? <span className="wco-tag">Pause</span> : null}
				<span className="wco-cut">{statusLine(feed)}</span>
			</div>
			<Focus feed={feed} moment={moment} className="wco-focus" />
			<div className="wco-progress">
				<div>
					<span>
						<b>
							{team.done} von {team.total}
						</b>{" "}
						Spielen geschafft
					</span>
				</div>
				<GameStrip team={team} games={challenge.games} />
				{playing && open.length && !options.hideList ? (
					<p className="wco-next wco-cut">
						Danach:{" "}
						{open
							.slice(0, 2)
							.map((game) => game.title)
							.join(", ")}
					</p>
				) : null}
			</div>
			{!playing && !options.hideList && team.status !== "finished" ? (
				<ul className="wco-games">
					{challenge.games.map((game) => (
						<li key={game.id} className={gameState(team, game.id)?.doneAt ? "is-done" : ""}>
							<span className="wco-cut">{game.title}</span>
							<span>
								{gameState(team, game.id)?.doneAt
									? "geschafft"
									: game.type === "counter"
										? `${gameState(team, game.id)?.count ?? 0} von ${Math.max(1, game.target ?? 1)}`
										: ""}
							</span>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}

function Bar({ feed, received, moment }: { feed: TeamFeed; received: number; moment: (WinMoment & { key: number }) | null }) {
	const { team, challenge } = feed;
	const started = hasStarted(team);
	const line = statusLine(feed);
	return (
		<div className="wco-panel wco-bar">
			<TeamClock feed={feed} received={received} />
			{team.status === "paused" ? <span className="wco-tag">Pause</span> : null}
			{moment || team.currentGameId ? (
				<BarFocus feed={feed} moment={moment} />
			) : (
				<div>
					<p className="wco-focus-title" style={{ fontSize: 21 }}>
						{team.name}
					</p>
					{started ? null : <p style={{ color: "var(--muted)", fontSize: 15 }}>{line}</p>}
				</div>
			)}
			<div className="wco-bar-games">
				<span>
					<b>
						{team.done} von {team.total}
					</b>{" "}
					geschafft
				</span>
				<GameStrip team={team} games={challenge.games} />
			</div>
			{started ? (
				<div className="wco-bar-place">
					<b className="wco-num">{team.rank}.</b>
					<span className="wco-cut">{line}</span>
				</div>
			) : null}
		</div>
	);
}

function BarFocus({ feed, moment }: { feed: TeamFeed; moment: (WinMoment & { key: number }) | null }) {
	const current = feed.challenge.games.find((game) => game.id === feed.team.currentGameId);
	if (moment || !current) return <Focus feed={feed} moment={moment} className="wco-bar-main" />;
	const state = gameState(feed.team, current.id);
	const attempt = (state?.tries ?? 0) + 1;
	return (
		<div className="wco-bar-main">
			<p className="wco-focus-title wco-cut">{current.title}</p>
			<div className="wco-focus-foot">
				{current.type === "counter" ? <Slots count={state?.count ?? 0} target={Math.max(1, current.target ?? 1)} /> : <span className="wco-cut">{current.goal}</span>}
				{current.type === "counter" && attempt > 1 ? <span>Versuch {attempt}</span> : null}
			</div>
		</div>
	);
}

export function WinTeamOverlay({ slug, mode, options }: { slug: string; mode: "main" | "bar"; options: WinOverlayOptions }) {
	const { data, error, received, moment } = useFeed(`/api/obs/winchallenge/${encodeURIComponent(slug)}${options.demo ? "?demo=1" : ""}`, TEAM_FEED, options.demo);
	const pot = useFeed(options.showPot && mode === "main" ? "/api/obs/winchallenge/leaderboard?limit=1" : "", BOARD_FEED, false);
	if (!data) {
		return error ? (
			<Frame options={options}>
				<div className="wco-panel" style={{ padding: 16 }}>
					Win Challenge: {error}
				</div>
			</Frame>
		) : null;
	}
	return (
		<Frame options={options}>
			{mode === "bar" ? <Bar feed={data} received={received} moment={moment} /> : <Tracker feed={data} received={received} moment={moment} options={options} />}
			{pot.data ? (
				<div className="wco-panel" style={{ marginTop: 8, padding: "10px 20px" }}>
					Im Pot: {pot.data.pot} Subs
				</div>
			) : null}
		</Frame>
	);
}

function rowNote(team: PublicTeam, games: WinGame[]): string {
	if (team.status === "gave-up") return "aufgegeben";
	if (team.status === "finished") return "im Ziel";
	if (!hasStarted(team)) return team.members.map((member) => member.name).join(" + ");
	const title = team.currentGameId ? (team.gameRules[team.currentGameId]?.title ?? games.find((game) => game.id === team.currentGameId)?.title) : undefined;
	return [team.status === "paused" ? "Pause" : "", title ?? ""].filter(Boolean).join(", ") || team.members.map((member) => member.name).join(" + ");
}

export function WinLeaderboardOverlay({ options }: { options: WinOverlayOptions }) {
	const { data, received } = useFeed("/api/obs/winchallenge/leaderboard?limit=50", BOARD_FEED, options.demo);
	const [page, setPage] = useState(0);
	useEffect(() => {
		const timer = window.setInterval(() => setPage((current) => current + 1), PAGE_MS);
		return () => window.clearInterval(timer);
	}, []);
	if (!data?.challenge) return null;
	const { games } = data.challenge;
	// Half teams cannot play, so they stay off the stream.
	const teams = data.teams.filter((team) => team.status !== "forming");
	const slots = leaderboardSlots(teams.length, options.limit, page);
	// Fixed DOM order: rows move with a transform, so a place change slides instead of jumping.
	const rows = teams.map((team, index) => ({ team, ...slots[index] })).sort((a, b) => a.team.slug.localeCompare(b.team.slug));
	return (
		<Frame options={options}>
			<div className="wco-panel wco-board">
				<div className="wco-board-head">
					<img src="/tournament-bear-mark.png" alt="" width={38} height={38} />
					<h1 className="wco-cut">{data.challenge.name}</h1>
					<RaceClock view={data} received={received} />
				</div>
				{teams.length === 0 ? <p className="wco-foot">Noch keine Teams</p> : null}
				<ol className="wco-rows" style={{ height: Math.min(teams.length, options.limit) * ROW_HEIGHT }}>
					{rows.map(({ team, slot, visible }) => (
						<li
							key={team.slug}
							aria-hidden={!visible}
							className={`wco-row${visible ? " is-visible" : ""}${team.slug === options.team ? " is-own" : ""}${team.status === "gave-up" ? " is-out" : ""}`}
							style={{ transform: `translateY(${slot * ROW_HEIGHT}px)` }}
						>
							<span className={`wco-num wco-row-place${team.rank === 1 ? " is-first" : ""}`}>{hasStarted(team) ? team.rank : "–"}</span>
							<div style={{ minWidth: 0 }}>
								<p className="wco-row-name wco-cut">
									{team.members.some((member) => member.live) ? <i className="wco-dot" /> : null}
									{team.name}
								</p>
								<p className="wco-row-sub wco-cut">{rowNote(team, games)}</p>
							</div>
							<GameStrip team={team} games={games} />
							{team.status === "finished" ? (
								<span className="wco-num wco-row-end is-time">{formatElapsed(team.elapsedMs)}</span>
							) : (
								<span className="wco-num wco-row-end">
									{team.done}/{team.total}
								</span>
							)}
						</li>
					))}
				</ol>
				{options.showPot ? <p className="wco-foot">Im Pot: {data.pot} Subs</p> : null}
			</div>
		</Frame>
	);
}
