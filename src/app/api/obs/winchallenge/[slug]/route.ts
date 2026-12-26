/** GET /api/obs/winchallenge/[slug]: one team for the stream overlay (public, no login). */
import { after } from "next/server";
import { markOverlaySeen } from "@/lib/winchallenge/extras";
import { handleWinError, winError, winJson } from "@/lib/winchallenge/http";
import { rivalsOf, type TeamFeed } from "@/lib/winchallenge/overlay";
import { sharedPublicChallenge } from "@/lib/winchallenge/public-cache";
import { isStreamingSoftware } from "@/lib/winchallenge/readiness";
import { teamGames } from "@/lib/winchallenge/team-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
	const { slug } = await params;
	try {
		const view = await sharedPublicChallenge();
		if (!view.challenge) return winError(404, "Aktuell gibt es keine Challenge.");
		const team = view.teams.find((entry) => entry.slug === slug);
		if (!team) return winError(404, "Team nicht gefunden.");
		// Ready check "Overlay geöffnet": counts only inside OBS and similar programs, and not for the preview.
		if (isStreamingSoftware(request.headers.get("user-agent")) && !new URL(request.url).searchParams.has("demo")) {
			const challengeSlug = view.challenge.slug;
			after(() => markOverlaySeen(challengeSlug, slug).catch((error) => console.error("[winchallenge] overlay check failed:", error)));
		}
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
