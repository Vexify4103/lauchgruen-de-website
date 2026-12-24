/** GET /api/obs/winchallenge/[slug]: one team for the stream overlay (public, no login). */
import { handleWinError, winError, winJson } from "@/lib/winchallenge/http";
import { rivalsOf, type TeamFeed } from "@/lib/winchallenge/overlay";
import { sharedPublicChallenge } from "@/lib/winchallenge/public-cache";
import { teamGames } from "@/lib/winchallenge/team-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
	const { slug } = await params;
	try {
		const view = await sharedPublicChallenge();
		if (!view.challenge) return winError(404, "Aktuell gibt es keine Challenge.");
		const team = view.teams.find((entry) => entry.slug === slug);
		if (!team) return winError(404, "Team nicht gefunden.");
		const { name, status, startAt, games } = view.challenge;
		const feed: TeamFeed = {
			serverNow: view.serverNow,
			challenge: { name, status, startAt, games: teamGames(games, team.gameRules) },
			team,
			teamCount: view.teams.length,
			...rivalsOf(view.teams, slug),
		};
		return winJson(feed);
	} catch (error) {
		return handleWinError(error, "Overlay-Daten konnten nicht geladen werden.");
	}
}
