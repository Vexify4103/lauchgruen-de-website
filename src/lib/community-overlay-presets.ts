import { getDb } from "@/lib/mongo";
import { parseCommunityOverlayConfig } from "@/lib/community-overlay-config";

export const OVERLAY_PRESET_COLLECTION = "community_overlay_presets";

export type OverlayPresetDoc = {
	_id: string;
	discordId: string;
	name: string;
	query: string;
	createdAt: string;
	updatedAt: string;
};

export function isOverlayLinkId(value: string | null | undefined): value is string {
	return typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

/** Design behind a short OBS link. Public by id, so it never returns the owner or the saved name. */
export async function getLinkedOverlay(id: string) {
	const doc = await (await getDb()).collection<OverlayPresetDoc>(OVERLAY_PRESET_COLLECTION).findOne({ _id: id.toLowerCase() }, { projection: { query: 1 } });
	return doc ? { query: doc.query, config: parseCommunityOverlayConfig(new URLSearchParams(doc.query)) } : null;
}
