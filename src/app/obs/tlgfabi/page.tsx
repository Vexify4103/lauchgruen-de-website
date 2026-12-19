import { ONI_DEMOS, type OniDemo } from "@/components/obs/akuma/oni/oni-tracker";
import { StarForgerOverlay } from "@/components/obs/tlgfabi/star-forger/StarForgerOverlay";
import { getStreamerObsSnapshot, type LauchgruenObsResponse } from "@/lib/streamer-obs";

export const dynamic = "force-dynamic";

/**
 * TLG Fabi's rank overlay (Divine Architect Porcelain Aurelion Sol theme, browser source 780 x 264). His A-Z overlay is at /obs/tlgfabi-az.
 * Test helpers with ?test, same as Akuma's: &ingame, &mode=full|compact, &streak=0-5, &demo=win|loss|rankup|rankdown|demon|all.
 */
export default async function TlgFabiObsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	const params = await searchParams;
	const preview = firstParam(params[""])?.toLowerCase() === "test" || params.test !== undefined;
	let initial: LauchgruenObsResponse;
	try {
		initial = await getStreamerObsSnapshot("tlgfabi", { preview });
	} catch (error) {
		initial = fallbackSnapshot(error);
	}

	const mode = firstParam(params.mode);
	const demo = firstParam(params.demo) as OniDemo | "all" | undefined;
	const streak = Number(firstParam(params.streak) || Number.NaN);
	return (
		<StarForgerOverlay
			initial={initial}
			endpoint={`/api/obs/tlgfabi${preview ? "?test=1" : ""}`}
			mode={mode === "full" || mode === "compact" ? mode : "auto"}
			forceVisible={preview}
			demo={preview && demo && (demo === "all" || ONI_DEMOS.includes(demo)) ? demo : null}
			demoStreak={preview && Number.isInteger(streak) ? streak : null}
			ingame={preview && params.ingame !== undefined}
		/>
	);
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
		riotId: "TLG Fabi#7466",
		twitchLogin: "tlgfabi",
		updatedAt: new Date().toISOString(),
		message: error instanceof Error ? error.message : "OBS-Daten konnten nicht geladen werden.",
	};
}

function firstParam(value: string | string[] | undefined): string | undefined {
	return Array.isArray(value) ? value[0] : value;
}
