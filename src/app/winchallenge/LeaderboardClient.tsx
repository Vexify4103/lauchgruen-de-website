"use client";

import Link from "next/link";
import { winStats } from "@/lib/winchallenge/stats";
import { teamGames } from "@/lib/winchallenge/team-rules";
import { formatElapsed } from "@/lib/winchallenge/timer";
import type { PublicChallenge, PublicDebt, PublicMember, PublicTeam } from "@/lib/winchallenge/view";
import { Countdown, DuoAvatars, formatEventDay, formatEventTime, memberNames } from "./parts";
import { TipPanel, TipRanking } from "./TipPanel";
import { formatDateTime } from "./win-api";
import { TEAM_STATUS_LABEL, usePublicChallenge } from "./usePublicChallenge";

type Games = NonNullable<PublicChallenge["challenge"]>["games"];

export function LeaderboardClient({ initial }: { initial: PublicChallenge | null }) {
	const { data, elapsed, serverTime } = usePublicChallenge(initial);
	const challenge = data?.challenge;

	if (!data || !challenge) {
		return (
			<section className="stage wc-empty">
				<h1>Win Challenge</h1>
				<p>Zweierteams spielen eine feste Liste an Spielen durch. Wer zuerst alles geschafft hat, gewinnt. Die nächste Runde ist noch nicht angekündigt.</p>
			</section>
		);
	}

	const startMs = new Date(challenge.startAt).getTime();
	const ended = challenge.status !== "open";
	const started = startMs <= serverTime;
	const phase = ended ? "after" : started ? "during" : "before";
	const podium = ended ? data.teams.filter((team) => team.finishedAt).slice(0, 3) : [];
	const rest = data.teams.filter((team) => !podium.includes(team));

	return (
		<div className="stage wc">
			<header className="wc-hero" data-phase={phase}>
				<div className="wc-hero-copy">
					<h1>{challenge.name}</h1>
					<p>
						{phase === "before"
							? `${formatEventDay(challenge.startAt)}, ${formatEventTime(challenge.startAt)}. Zweierteams spielen ${challenge.games.length} Spiele durch, wer zuerst alles geschafft hat, gewinnt.`
							: phase === "during"
								? "Alle Teams spielen dieselben Spiele, die Reihenfolge ist egal. Wer zuerst alles geschafft hat, gewinnt."
								: `Beendet am ${formatDateTime(challenge.endedAt)}.`}
					</p>
					<div className="stage-actions">
						{!ended && challenge.signupOpen ? (
							<Link href="/winchallenge/mitmachen" className="button primary">
								Mitmachen
							</Link>
						) : null}
						{ended ? (
							<Link href="/winchallenge/einsatz" className="button primary">
								Mein Einsatz
							</Link>
						) : (
							<Link href="/winchallenge/control" className="button ghost">
								Steuerung
							</Link>
						)}
					</div>
				</div>
				<div className="wc-hero-side">
					{phase === "before" ? <Countdown target={challenge.startAt} now={serverTime} /> : null}
					{phase === "during" ? (
						<p className="wc-clock">
							<b suppressHydrationWarning>{formatElapsed(serverTime - startMs)}</b>
							<small>seit dem Start</small>
						</p>
					) : null}
					<dl className="wc-facts">
						<div>
							<dt>Teams</dt>
							<dd>{data.teams.length}</dd>
						</div>
						<div>
							<dt>Spieler</dt>
							<dd>{data.participants}</dd>
						</div>
						<div>
							<dt>Subs im Pot</dt>
							<dd>{data.pot}</dd>
						</div>
						{ended && data.payouts.total ? (
							<div>
								<dt>Verschenkt</dt>
								<dd>
									{data.payouts.done}/{data.payouts.total}
								</dd>
							</div>
						) : null}
					</dl>
				</div>
			</header>

			{podium.length ? <Podium teams={podium} elapsed={elapsed} /> : null}
			{phase === "during" ? <LiveStreams teams={data.teams} games={challenge.games} /> : null}

			{phase === "before" ? (
				<>
					<GameList games={challenge.games} />
					<TeamRules teams={data.teams} games={challenge.games} />
					<TipPanel teams={data.teams} tips={data.tips} open={challenge.status === "open"} />
					<TeamGrid teams={data.teams} />
				</>
			) : (
				<>
					{rest.length || !podium.length ? (
						<Race teams={rest} games={challenge.games} elapsed={elapsed} ended={ended} title={podium.length ? "Alle weiteren Teams" : "Das Rennen"} />
					) : null}
					{ended ? (
						<>
							<Stats view={data} />
							<TipRanking tips={data.tips} />
						</>
					) : (
						<TipPanel teams={data.teams} tips={data.tips} open={false} />
					)}
					<TeamRules teams={data.teams} games={challenge.games} />
					{ended && data.payouts.total ? <DebtList debts={data.debts} /> : null}
					<div className="wc-split">
						<GameList games={challenge.games} />
						<Feed feed={data.feed} />
					</div>
				</>
			)}
		</div>
	);
}

function GameList({ games }: { games: Games }) {
	return (
		<section className="wc-block">
			<div className="stage-heading">
				<h2>{games.length} Spiele, Reihenfolge egal</h2>
			</div>
			<ul
				className="wc-games"
				style={{ "--wide": games.length <= 7 ? games.length : Math.ceil(games.length / 2), "--middle": games.length % 4 === 1 ? 3 : 4 } as React.CSSProperties}
			>
				{games.map((game) => (
					<li key={game.id}>
						<strong>{game.title}</strong>
						<span>{game.goal}</span>
						{game.note ? <small>{game.note}</small> : null}
					</li>
				))}
			</ul>
		</section>
	);
}

/** Teams that play a game under their own rule, with the reason. Nothing when every team plays the same. */
function TeamRules({ teams, games }: { teams: PublicTeam[]; games: Games }) {
	const rules = teams.flatMap((team) => teamGames(games, team.gameRules).flatMap((game) => (game.ruleReason ? [{ team, game, reason: game.ruleReason }] : [])));
	if (rules.length === 0) return null;
	return (
		<section className="wc-block">
			<h2 className="wc-block-title">Eigene Regeln</h2>
			<ul className="wc-rules">
				{rules.map(({ team, game, reason }) => (
					<li key={`${team.slug}-${game.id}`}>
						<Link href={`/winchallenge/team/${team.slug}`}>{team.name}</Link>
						<span>
							{game.title}: {game.goal}
						</span>
						<small>
							Statt {games.find((entry) => entry.id === game.id)?.title}. {reason}
						</small>
					</li>
				))}
			</ul>
		</section>
	);
}

function LiveLinks({ members }: { members: PublicMember[] }) {
	const live = members.filter((member) => member.live);
	return live.map((member) => (
		<a key={member.twitch} href={`https://twitch.tv/${member.twitch}`} target="_blank" rel="noreferrer" className="wc-live" aria-label={`${member.name} ist live auf Twitch`}>
			<i aria-hidden="true" /> live
		</a>
	));
}

/** Before the start there is no ranking yet, so teams get no places. */
function TeamGrid({ teams }: { teams: PublicTeam[] }) {
	return (
		<section className="wc-block">
			<div className="stage-heading">
				<h2>Die Teams</h2>
			</div>
			{teams.length === 0 ? <p className="text-[var(--muted)]">Noch keine Teams. Sei das erste Team.</p> : null}
			<ul className="wc-teams">
				{teams.map((team) => (
					<li key={team.slug}>
						<DuoAvatars members={team.members} size={56} />
						<span className="wc-team-name">
							<Link href={`/winchallenge/team/${team.slug}`}>{team.name}</Link>
							<small>{team.status === "forming" ? `${memberNames(team)} sucht noch einen Partner` : memberNames(team)}</small>
						</span>
						<LiveLinks members={team.members} />
					</li>
				))}
			</ul>
		</section>
	);
}

/** One card per live team, leaders first. When both members stream, the picture comes from the bigger stream and both are linked. */
function LiveStreams({ teams, games }: { teams: PublicTeam[]; games: Games }) {
	const live = teams.flatMap((team) => {
		const streams = team.members.flatMap((member) => (member.stream ? [{ member, stream: member.stream }] : [])).sort((a, b) => b.stream.viewers - a.stream.viewers);
		return streams.length ? [{ team, streams }] : [];
	});
	if (live.length === 0) return null;
	return (
		<section className="wc-block" aria-label="Live auf Twitch">
			<ul className="wc-streams" data-many={live.length > 4 ? "" : undefined}>
				{live.map(({ team, streams: [main, ...others] }) => (
					<li key={team.slug}>
						<a href={`https://twitch.tv/${main.member.twitch}`} target="_blank" rel="noreferrer">
							{/* eslint-disable-next-line @next/next/no-img-element */}
							<img src={main.stream.thumbnailUrl} alt="" width={640} height={360} />
							<strong>
								{main.member.name} <span className="wc-live">live</span>
							</strong>
						</a>
						{others.map(({ member }) => (
							<a key={member.twitch} href={`https://twitch.tv/${member.twitch}`} target="_blank" rel="noreferrer" className="wc-stream-partner">
								{member.name} <span className="wc-live">live</span>
							</a>
						))}
						<small>
							{team.name}, {currentTitle(team, games) || main.stream.game}
						</small>
					</li>
				))}
			</ul>
		</section>
	);
}

function currentTitle(team: PublicTeam, games: Games) {
	return teamGames(games, team.gameRules).find((game) => game.id === team.currentGameId)?.title;
}

/** One column per game, so everybody sees who is stuck where. Phones get the track without column titles. */
function Race({ teams, games, elapsed, ended, title }: { teams: PublicTeam[]; games: Games; elapsed: (team: PublicTeam) => number; ended: boolean; title: string }) {
	return (
		<section className="wc-block">
			<div className="stage-heading">
				<h2>{title}</h2>
			</div>
			<div className="wc-race" style={{ "--games": games.length } as React.CSSProperties}>
				<div className="wc-race-head" aria-hidden="true">
					<span className="wc-race-games">
						{games.map((game) => (
							<span key={game.id}>{game.title}</span>
						))}
					</span>
				</div>
				<ol>
					{teams.map((team) => {
						const current = !ended && !team.finishedAt ? currentTitle(team, games) : null;
						return (
							<li key={team.slug} data-status={team.status} data-leader={team.rank === 1 && team.done > 0 ? "" : undefined}>
								<b>{team.status === "ready" || team.status === "forming" ? "–" : team.rank}</b>
								<DuoAvatars members={team.members} size={40} />
								<span className="wc-team-name">
									<Link href={`/winchallenge/team/${team.slug}`}>{team.name}</Link>
									<small>
										{ended
											? `${team.done} von ${team.total} geschafft`
											: team.status === "running" && current
												? `spielt ${current}`
												: TEAM_STATUS_LABEL[team.status]}
										{ended ? null : <LiveLinks members={team.members} />}
									</small>
								</span>
								<span className="wc-race-games" role="img" aria-label={`${team.done} von ${team.total} Spielen geschafft`}>
									{teamGames(games, team.gameRules).map((game) => {
										const state = team.games.find((entry) => entry.id === game.id);
										const playing = !ended && !state?.doneAt && !team.finishedAt && team.currentGameId === game.id;
										return (
											<i
												key={game.id}
												data-state={state?.doneAt ? "done" : playing ? "current" : "open"}
												title={game.ruleReason ? `${game.title}, eigene Regel` : game.title}
											>
												{state?.doneAt ? "✓" : game.type === "counter" && state?.count ? `${state.count}/${Math.max(1, game.target ?? 1)}` : ""}
											</i>
										);
									})}
								</span>
								<time>{team.status === "gave-up" ? "–" : formatElapsed(elapsed(team))}</time>
							</li>
						);
					})}
				</ol>
			</div>
		</section>
	);
}

function Podium({ teams, elapsed }: { teams: PublicTeam[]; elapsed: (team: PublicTeam) => number }) {
	return (
		<section className="wc-block">
			<h2 className="sr-only">Die ersten drei</h2>
			<ol className="wc-podium">
				{teams.map((team, index) => (
					<li key={team.slug} data-place={index + 1}>
						<DuoAvatars members={team.members} size={index === 0 ? 96 : 72} />
						<Link href={`/winchallenge/team/${team.slug}`}>{team.name}</Link>
						<small>{memberNames(team)}</small>
						<div>
							<b>{index + 1}</b>
							<time>{formatElapsed(elapsed(team))}</time>
						</div>
					</li>
				))}
			</ol>
		</section>
	);
}

/** Fun facts from the recorded times and attempts. */
function Stats({ view }: { view: PublicChallenge }) {
	const { fastest, mostTries, closest } = winStats(view);
	if (!fastest.length && !mostTries && !closest) return null;
	return (
		<section className="wc-block">
			<div className="stage-heading">
				<h2>Zahlen der Runde</h2>
			</div>
			<ul className="wc-stats">
				{closest ? (
					<li>
						<span>Knappster Zieleinlauf</span>
						<b>{formatElapsed(closest.gapMs)}</b>
						<small>
							{closest.first.name} vor {closest.second.name}
						</small>
					</li>
				) : null}
				{mostTries ? (
					<li>
						<span>Meiste Versuche</span>
						<b>{mostTries.tries}</b>
						<small>
							{mostTries.team.name} bei {mostTries.title}
							{mostTries.done ? "" : ", nicht geschafft"}
						</small>
					</li>
				) : null}
				{fastest.map((row) => (
					<li key={row.gameId}>
						<span>Schnellstes Team: {row.title}</span>
						<b>{formatElapsed(row.playMs)}</b>
						<small>{row.team.name}</small>
					</li>
				))}
			</ul>
			{fastest.length ? <p className="wc-stats-note">Gespielte Zeit ohne Pausen. Teams mit eigener Regel zählen bei dem Spiel nicht mit.</p> : null}
		</section>
	);
}

function Feed({ feed }: { feed: PublicChallenge["feed"] }) {
	return (
		<section className="wc-block">
			<div className="stage-heading">
				<h2>Zuletzt passiert</h2>
			</div>
			{feed.length === 0 ? <p className="text-[var(--muted)]">Noch nichts passiert.</p> : null}
			<ul className="wc-feed">
				{feed.slice(0, 10).map((entry, index) => (
					<li key={`${entry.at}-${index}`}>
						<span>
							<strong>{entry.team}</strong> {entry.text}
						</span>
						<time>{formatDateTime(entry.at)}</time>
					</li>
				))}
			</ul>
		</section>
	);
}

/** Public list of subs that are not confirmed yet. Not paying gets you banned from the next round. */
function DebtList({ debts }: { debts: PublicDebt[] }) {
	return (
		<section className="wc-block">
			<h2 className="wc-block-title">Offene Subs</h2>
			{debts.length === 0 ? (
				<p className="mt-2 text-sm text-[var(--muted)]">Alle Subs sind angekommen. Danke an alle.</p>
			) : (
				<>
					<p className="mt-1 text-sm text-[var(--muted)]">Wer seinen Sub nicht verschenkt, ist bei der nächsten Win Challenge gesperrt.</p>
					<ul className="mt-4 grid gap-1">
						{debts.map((debt, index) => (
							<li
								key={`${debt.payer}-${index}`}
								className="grid grid-cols-[1fr_auto] gap-x-3 rounded-lg px-3 py-2 text-sm odd:bg-[var(--bg)] sm:grid-cols-[1fr_1fr_auto]"
							>
								<span className="font-semibold text-[var(--text)]">{debt.payer}</span>
								<span className="col-start-1 text-[var(--muted)] sm:col-start-auto">
									an {debt.recipient} auf {debt.channel}
								</span>
								<span
									className={`row-span-2 row-start-1 col-start-2 self-center text-xs sm:row-span-1 sm:col-start-3 ${debt.status === "open" ? "text-[var(--danger)]" : "text-[var(--muted)]"}`}
								>
									{debt.status === "open" ? "offen" : "verschenkt, nicht bestätigt"}
								</span>
							</li>
						))}
					</ul>
				</>
			)}
		</section>
	);
}
