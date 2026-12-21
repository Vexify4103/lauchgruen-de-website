import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { SiteShell } from "@/components/site/SiteShell";
import { normalizeTwitchLogin } from "@/lib/community-overlay-config";
import { getSiteUrls } from "@/lib/site-urls";
import type { TournamentKind } from "@/lib/tournament-kind";
import { formatTournamentDay } from "@/lib/tournament-presentation";
import { getTournamentSettings } from "@/lib/tournament-settings";
import { getStream } from "@/lib/twitch";
import { buildPublicChallenge } from "@/lib/winchallenge/view";
import { ChallengeStage } from "./ChallengeStage";
import { HomeHero } from "./HomeHero";
import { RecentClips } from "./RecentClips";

const TOURNAMENT_TEASERS: Record<TournamentKind, string> = {
	fearless: "Jeder Champion zählt nur einmal. Zwei Abende, an denen euer Champion-Pool mit jeder Runde kleiner wird.",
	"ultimate-bravery": "Zufällige Champions, zufällige Builds und zwei Abende, an denen ein guter Plan vermutlich trotzdem nicht schadet.",
	az: "Ein Buchstabe, ein Champion-Pool und sehr viel Chaos.",
};

const TWITCH_LOGIN = "lauchgruen";
const QUIZ_ENABLED = process.env.QUIZ_ENABLED !== "false";
/** How long a finished Win Challenge stays on the start page. */
const RESULT_DAYS = 14;

export const metadata: Metadata = {
	title: { absolute: "Lauchgruen · Stream, Turniere und Shows" },
	description: "Der Stream-Hub für Lauchgruen: Twitch, Community-Turniere, Quizshows und kostenlose OBS-Tools.",
};

export default async function LandingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	const [requestHeaders, rawSearchParams, settings, winChallenge] = await Promise.all([
		headers(),
		searchParams,
		getTournamentSettings(),
		buildPublicChallenge().catch(() => null),
	]);
	const requestedPreview = Array.isArray(rawSearchParams.previewTwitch) ? rawSearchParams.previewTwitch[0] : rawSearchParams.previewTwitch;
	const previewLogin = process.env.NODE_ENV === "development" ? normalizeTwitchLogin(requestedPreview ?? "") : "";
	const login = previewLogin || TWITCH_LOGIN;
	const stream = await getStream(login).catch(() => null);
	const siteUrls = getSiteUrls(requestHeaders.get("host"));

	const challenge = winChallenge?.challenge;
	const showChallenge =
		challenge && (challenge.status === "open" || Boolean(challenge.endedAt && winChallenge.serverNow - new Date(challenge.endedAt).getTime() < RESULT_DAYS * 86_400_000));

	const tournament = settings.activeTournament;
	const days = [formatTournamentDay(settings.structure.startAt, false), formatTournamentDay(settings.structure.dayTwoStartAt, false)].filter(Boolean);
	const tournamentState =
		tournament.mode === "live"
			? "Läuft gerade"
			: tournament.mode === "registration"
				? "Anmeldung offen"
				: tournament.mode === "finished"
					? "Ergebnisse"
					: days.length
						? days.join(" & ")
						: "Termin folgt";

	return (
		<SiteShell apexUrl={siteUrls.apex} tournamentUrl={siteUrls.tournament} brand="stream">
			<div className="stage">
				<div className="stage-first">
					<HomeHero login={login} initialStream={stream} tournamentUrl={siteUrls.tournament} />
					{showChallenge ? (
						<div className="stage-wrap">
							<ChallengeStage initial={winChallenge} />
						</div>
					) : null}
				</div>

				<section id="clips" className="stage-wrap stage-section">
					<div className="stage-heading">
						<h2>Was der Chat behalten wollte</h2>
						<Link href="/clips">Alle Clips</Link>
					</div>
					<Suspense fallback={<div className="stage-clips" aria-busy="true" data-loading="" />}>
						<RecentClips login={TWITCH_LOGIN} />
					</Suspense>
				</section>

				<section id="projekte" className="stage-wrap stage-section">
					<div className="stage-heading">
						<h2>Mitmachen statt nur zuschauen</h2>
					</div>
					<ul className="stage-list">
						<li>
							<Link href={siteUrls.tournament}>
								<strong>{tournament.name}</strong>
								<span className="line-clamp-2">{tournament.description?.trim() || TOURNAMENT_TEASERS[tournament.kind]}</span>
								<em>{tournamentState}</em>
							</Link>
						</li>
						<li>
							<Link href="/overlay">
								<strong>Dein League HUD</strong>
								<span>Rang, Session und Matchhistorie als Browserquelle für deinen eigenen Stream.</span>
								<em>Kostenlos</em>
							</Link>
						</li>
						<li>
							{QUIZ_ENABLED ? (
								<Link href={siteUrls.quiz}>
									<strong>Quizshow</strong>
									<span>Die nächste Runde Wissen, Halbwissen und sehr schnelle Buzzer.</span>
									<em>Buzzer an</em>
								</Link>
							) : (
								<div>
									<strong>Quizshow</strong>
									<span>Die nächste Show wird hier wieder freigeschaltet.</span>
									<em>Pausiert</em>
								</div>
							)}
						</li>
					</ul>
				</section>
			</div>
		</SiteShell>
	);
}
