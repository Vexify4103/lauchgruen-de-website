import { XzairenHudOverlay } from "@/components/obs/xzairen/hud/XzairenHudOverlay";
import { parseHudLayout } from "@/components/obs/xzairen/hud/hud-layout";
import { getStreamerObsSnapshot, type LauchgruenObsResponse } from "@/lib/streamer-obs";

export const dynamic = "force-dynamic";

/**
 * Full-screen 1920 x 1080 browser source with Akali smoke around the HUD and the minimap.
 * Options: ?map=cover|off, ?hud=off, ?hudx= ?hudy= ?hudscale= ?mapsize= to fit the frame, ?always, ?test.
 */
export default async function XzairenHudPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	const params = await searchParams;
	const layout = parseHudLayout(params);
	const preview = params.test !== undefined;
	let initial: LauchgruenObsResponse;
	try {
		initial = await getStreamerObsSnapshot("xzairen", { preview });
	} catch (error) {
		initial = fallbackSnapshot(error);
	}

	return <XzairenHudOverlay initial={initial} endpoint={`/api/obs/xzairen${preview ? "?test=1" : ""}`} layout={layout} forceVisible={preview} />;
}

function fallbackSnapshot(error: unknown): LauchgruenObsResponse {
	return {
		online: false,
		leagueLive: false,
		liveQueueId: null,
		streamTitle: null,
		streamStartedAt: null,
		streamDurationSeconds: 0,
		viewerCount: 0,
		rank: null,
		baselineRank: null,
		lpDelta: 0,
		sessionWins: 0,
		sessionLosses: 0,
		winRate: 0,
		lastGames: [],
		profileIconUrl: null,
		riotId: "Zairen#LeBla",
		twitchLogin: "xzairen",
		updatedAt: new Date().toISOString(),
		message: error instanceof Error ? error.message : "OBS-Daten konnten nicht geladen werden.",
	};
}
