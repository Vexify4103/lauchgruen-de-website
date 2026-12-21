"use client";

import Link from "next/link";
import { formatElapsed } from "@/lib/winchallenge/timer";
import type { PublicChallenge } from "@/lib/winchallenge/view";
import { Countdown, DuoAvatars, formatEventDay, formatEventTime, GameTrack, memberNames } from "../winchallenge/parts";
import { usePublicChallenge } from "../winchallenge/usePublicChallenge";

/** Win Challenge on the start page: countdown before, top three during, winner after. */
export function ChallengeStage({ initial }: { initial: PublicChallenge }) {
	const { data, elapsed, serverTime } = usePublicChallenge(initial, 30_000);
	const challenge = data?.challenge;
	if (!data || !challenge) return null;

	const ended = challenge.status !== "open";
	const started = new Date(challenge.startAt).getTime() <= serverTime;
	const live = data.teams.flatMap((team) => team.members).filter((member) => member.live).length;
	const winner = ended ? data.teams.find((team) => team.finishedAt) : undefined;

	return (
		<section className="stage-event" aria-labelledby="event-title">
			<div className="stage-event-main">
				<div className="stage-event-copy">
					<h2 id="event-title">{challenge.name}</h2>
					<p>
						{ended
							? winner
								? `${winner.name} hat gewonnen.`
								: "Die Challenge ist beendet."
							: started
								? "Die Teams spielen gerade. Wer zuerst alle Spiele schafft, gewinnt."
								: `${formatEventDay(challenge.startAt)}, ${formatEventTime(challenge.startAt)}. Zweierteams, ${challenge.games.length} Spiele, wer zuerst fertig ist, gewinnt.`}
					</p>
				</div>
				{!started && !ended ? <Countdown target={challenge.startAt} now={serverTime} /> : null}
				<div className="stage-actions">
					{!ended && !started && challenge.signupOpen ? (
						<Link href="/winchallenge/mitmachen" className="button primary">
							Mitmachen
						</Link>
					) : null}
					<Link href="/winchallenge" className={started || ended || !challenge.signupOpen ? "button primary" : "button ghost"}>
						{ended ? "Ergebnis ansehen" : started ? "Rennen ansehen" : "Alle Teams"}
					</Link>
				</div>
			</div>
			{started || ended ? (
				<ol className="stage-top">
					{data.teams.slice(0, 3).map((team) => (
						<li key={team.slug}>
							<b>{team.rank}</b>
							<DuoAvatars members={team.members} size={36} />
							<span>
								<Link href={`/winchallenge/team/${team.slug}`}>{team.name}</Link>
								<small>{memberNames(team)}</small>
							</span>
							<GameTrack team={team} />
							<time>{formatElapsed(elapsed(team))}</time>
						</li>
					))}
				</ol>
			) : (
				<div className="stage-event-facts">
					<span className="stage-faces">
						{data.teams.map((team) => (
							<DuoAvatars key={team.slug} members={team.members} size={36} />
						))}
					</span>
					<p>
						{data.teams.length} Teams, {data.pot} Subs im Pot
						{live ? `, ${live} Spieler gerade live` : ""}
					</p>
				</div>
			)}
		</section>
	);
}
