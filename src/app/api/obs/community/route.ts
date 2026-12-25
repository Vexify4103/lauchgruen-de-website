import { NextResponse } from "next/server";
import { getCommunityObsSnapshot } from "@/lib/community-obs";
import { isCrestStyle, isModernStyle, isSpecialStyle, parseCommunityOverlayConfig } from "@/lib/community-overlay-config";
import { getLinkedOverlay, isOverlayLinkId } from "@/lib/community-overlay-presets";
import { RiotApiError } from "@/lib/riot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
	const url = new URL(request.url);
	const linkId = url.searchParams.get("id");
	let linked: Awaited<ReturnType<typeof getLinkedOverlay>> = null;
	if (linkId !== null) {
		try {
			linked = isOverlayLinkId(linkId) ? await getLinkedOverlay(linkId) : null;
		} catch {
			return NextResponse.json({ message: "Overlay konnte nicht geladen werden." }, { status: 503 });
		}
		if (!linked) return NextResponse.json({ message: "Dieses Overlay gibt es nicht mehr." }, { status: 404 });
	}
	const config = linked?.config ?? parseCommunityOverlayConfig(url.searchParams);
	const preview = !linked && url.searchParams.has("preview");
	const crestStyle = isCrestStyle(config.style);
	const modern = isModernStyle(config.style) || config.modernBlocks;
	const showsGoal = crestStyle ? config.displayModes.includes("goal") : config.showGoal && !isSpecialStyle(config.style);
	if (!config.accountId && !config.ingame.includes("#")) {
		return NextResponse.json({ message: "Die Riot-ID muss im Format Name#Tag angegeben werden." }, { status: 400 });
	}

	try {
		const snapshot = await getCommunityObsSnapshot({
			streamer: config.streamer,
			ingame: config.ingame,
			accountId: config.accountId,
			region: config.region,
			// The session score is counted from these games, so they are needed even when the history is hidden.
			historyCount: modern ? 15 : config.historyRows * 5,
			sessionOnly: config.sessionOnly,
			includeLiveGame: config.showLiveGame || config.showStreamerParticipants,
			includeStreamerParticipants: config.showStreamerParticipants,
			detectLiveQueue: config.showQueue,
			includeProfileIcon: config.style === "portrait" || modern || preview,
			previewLiveGame: (config.showLiveGame || config.showStreamerParticipants) && preview,
			includeApexGoals: showsGoal && ["auto", "GRANDMASTER", "CHALLENGER", "RANK_1"].includes(config.goalTier),
			preview,
		});
		// A linked overlay must show a saved change on its next refresh, so no shared cache may keep it.
		if (linked) return NextResponse.json({ ...snapshot, query: linked.query }, { headers: { "Cache-Control": "no-store" } });
		return NextResponse.json(snapshot, { headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=120" } });
	} catch (error) {
		const status = error instanceof RiotApiError && error.status >= 400 && error.status <= 599 ? error.status : 500;
		return NextResponse.json(
			{
				message: error instanceof Error ? error.message : "Overlay-Daten konnten nicht geladen werden.",
				updatedAt: new Date().toISOString(),
			},
			{ status }
		);
	}
}
