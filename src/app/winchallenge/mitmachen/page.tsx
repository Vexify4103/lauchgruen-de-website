import type { Metadata } from "next";
import { DiscordSignInButton } from "@/app/tournament/DiscordSignInButton";
import { currentUser } from "@/lib/winchallenge/http";
import { getVisibleChallenge } from "@/lib/winchallenge/store";
import { formatEventDay, formatEventTime, SubpageHeader } from "../parts";
import { MitmachenClient } from "./MitmachenClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mitmachen", description: "Für die Win Challenge anmelden und ein Zweierteam bilden." };

export default async function MitmachenPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	const [user, params, challenge] = await Promise.all([currentUser(), searchParams, getVisibleChallenge().catch(() => null)]);
	const twitchStatus = typeof params.twitch === "string" ? params.twitch : null;
	return (
		<div className="stage wc">
			<SubpageHeader title="Mitmachen">Anmelden, Twitch verknüpfen und mit einem Partner ein Team bilden.</SubpageHeader>
			<div className="wc-sub-split">
				{user ? (
					<MitmachenClient twitchStatus={twitchStatus} />
				) : (
					<section className="wc-card">
						<h2>Zuerst mit Discord anmelden</h2>
						<p>Wir nutzen deinen Discord-Account, damit dein Team nur von euch beiden gesteuert werden kann.</p>
						<DiscordSignInButton redirectTo="/winchallenge/mitmachen" returnToCurrentPage className="button primary">
							Mit Discord anmelden
						</DiscordSignInButton>
					</section>
				)}
				{challenge ? (
					<aside className="wc-aside">
						<h2>{formatEventDay(challenge.startAt)}</h2>
						<p>
							{formatEventTime(challenge.startAt)}, {challenge.games.length} Spiele, Reihenfolge egal
						</p>
						<ul>
							{challenge.games.map((game) => (
								<li key={game.id}>
									<strong>{game.title}</strong>
									<span>{game.goal}</span>
								</li>
							))}
						</ul>
					</aside>
				) : null}
			</div>
		</div>
	);
}
