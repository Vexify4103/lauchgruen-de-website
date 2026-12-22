"use client";

import { teamGames } from "@/lib/winchallenge/team-rules";
import { formatElapsed } from "@/lib/winchallenge/timer";
import type { PublicChallenge } from "@/lib/winchallenge/view";
import { BackLink, DuoAvatars, SubpageHeader, TeamRuleNote } from "../../parts";
import { formatDateTime } from "../../win-api";
import { TEAM_STATUS_LABEL, usePublicChallenge } from "../../usePublicChallenge";

export function TeamClient({ slug, initial }: { slug: string; initial: PublicChallenge }) {
	const { data, elapsed, playTime } = usePublicChallenge(initial);
	const team = data?.teams.find((entry) => entry.slug === slug);
	const challenge = data?.challenge;
	if (!data || !challenge || !team) {
		return (
			<div className="stage wc">
				<SubpageHeader title="Team nicht gefunden">Dieses Team gibt es nicht mehr.</SubpageHeader>
			</div>
		);
	}
	const states = new Map(team.games.map((game) => [game.id, game]));
	const waiting = team.status === "forming" || team.status === "ready";
	const streams = team.members.flatMap((member) => (member.stream ? [{ member, stream: member.stream }] : []));

	return (
		<div className="stage wc">
			<BackLink />
			<header className="wc-control">
				<div className="wc-control-team">
					<DuoAvatars members={team.members} size={96} />
					<div className="min-w-0">
						<h1>{team.name}</h1>
						<ul className="wc-members">
							{team.members.map((member) => (
								<li key={member.twitch || member.name}>
									<a href={`https://twitch.tv/${member.twitch}`} target="_blank" rel="noreferrer">
										{member.name}
									</a>
									{member.live ? (
										<span className="wc-live">
											<i aria-hidden="true" /> live
										</span>
									) : null}
								</li>
							))}
							{team.members.length < 2 ? <li>sucht noch einen Partner</li> : null}
						</ul>
					</div>
				</div>
				<div className="wc-control-clock">
					<b suppressHydrationWarning>{formatElapsed(elapsed(team))}</b>
					<small>
						{waiting ? "" : `Platz ${team.rank}, `}
						{TEAM_STATUS_LABEL[team.status]}, {team.done} von {team.total} geschafft
					</small>
					{team.finishedAt ? <small>Fertig am {formatDateTime(team.finishedAt)}</small> : null}
				</div>
			</header>

			<div className="wc-team-split" data-live={streams.length ? "" : undefined}>
				{streams.length ? (
					<section className="wc-block" aria-label="Live auf Twitch">
						<ul className="wc-streams">
							{streams.map(({ member, stream }) => (
								<li key={member.twitch}>
									<a href={`https://twitch.tv/${member.twitch}`} target="_blank" rel="noreferrer">
										{/* eslint-disable-next-line @next/next/no-img-element */}
										<img src={stream.thumbnailUrl.replace("640x360", "1280x720")} alt="" width={1280} height={720} />
										<strong>
											{member.name} <span className="wc-live">live</span>
										</strong>
										<small>{stream.game}</small>
									</a>
								</li>
							))}
						</ul>
					</section>
				) : null}

				<section className="wc-block">
					<h2 className="wc-block-title">Spiele</h2>
					<ul className="wc-tasks">
						{teamGames(challenge.games, team.gameRules).map((game) => {
							const state = states.get(game.id);
							const done = Boolean(state?.doneAt);
							const current = !done && !team.finishedAt && team.currentGameId === game.id;
							return (
								<li key={game.id} data-state={done ? "done" : current ? "current" : "open"}>
									<span className="wc-task-mark" aria-hidden="true">
										{done ? "✓" : ""}
									</span>
									<div className="wc-task-text">
										<strong>{game.title}</strong>
										<span>
											{game.goal}
											{game.type === "counter" && !done && !waiting
												? `, ${state?.count ?? 0} von ${Math.max(1, game.target ?? 1)}, Versuch ${(state?.tries ?? 0) + 1}`
												: ""}
										</span>
										{game.ruleReason ? <TeamRuleNote reason={game.ruleReason} /> : null}
									</div>
									<div className="wc-task-time">
										<span>{done ? `geschafft ${formatDateTime(state?.doneAt)}` : current ? "spielen sie gerade" : "offen"}</span>
										{state && (state.playMs > 0 || state.playing) ? (
											<span title="Zeit, in der das Spiel bei laufendem Timer als aktuelles Spiel markiert war">
												<time suppressHydrationWarning>{formatElapsed(playTime(state))}</time> gespielt
											</span>
										) : null}
									</div>
								</li>
							);
						})}
					</ul>
				</section>
			</div>
		</div>
	);
}
