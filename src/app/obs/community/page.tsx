import { CommunityPerformanceOverlay } from "@/components/obs/CommunityPerformanceOverlay";
import { parseCommunityOverlayConfig } from "@/lib/community-overlay-config";
import { getLinkedOverlay, isOverlayLinkId } from "@/lib/community-overlay-presets";

export const dynamic = "force-dynamic";

export default async function CommunityObsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	const raw = await searchParams;
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(raw)) {
		if (Array.isArray(value)) value.forEach((entry) => params.append(key, entry));
		else if (value !== undefined) params.set(key, value);
	}
	const linkId = params.get("id");
	if (linkId !== null) {
		if (!isOverlayLinkId(linkId)) return null;
		// If the database is briefly away, the overlay stays empty and gets its design with the next refresh.
		const linked = await getLinkedOverlay(linkId).catch(() => null);
		return <CommunityPerformanceOverlay config={linked?.config ?? null} linkId={linkId} test={params.has("test")} />;
	}
	const preview = params.has("preview") || params.has("test") || params.getAll("").some((value) => value.toLowerCase() === "test");
	return <CommunityPerformanceOverlay config={parseCommunityOverlayConfig(params)} preview={preview} demo={params.has("demo")} test={params.has("test")} />;
}
