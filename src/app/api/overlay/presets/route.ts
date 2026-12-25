import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { communityOverlayParams, parseCommunityOverlayConfig } from "@/lib/community-overlay-config";
import { OVERLAY_PRESET_COLLECTION, type OverlayPresetDoc } from "@/lib/community-overlay-presets";
import { getDb } from "@/lib/mongo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const presetSchema = z.object({
	id: z.string().uuid().optional(),
	name: z.string().trim().min(1).max(48),
	query: z.string().min(1).max(12_000),
});

async function currentDiscordId() {
	return (await auth())?.user?.discordId ?? null;
}

function publicPreset(doc: OverlayPresetDoc) {
	return { id: doc._id, name: doc.name, query: doc.query, updatedAt: doc.updatedAt };
}

export async function GET() {
	const discordId = await currentDiscordId();
	if (!discordId) return NextResponse.json({ presets: [], signedIn: false });
	const presets = await (await getDb()).collection<OverlayPresetDoc>(OVERLAY_PRESET_COLLECTION).find({ discordId }).sort({ updatedAt: -1 }).limit(12).toArray();
	return NextResponse.json({ presets: presets.map(publicPreset), signedIn: true });
}

export async function POST(request: Request) {
	const discordId = await currentDiscordId();
	if (!discordId) return NextResponse.json({ message: "Bitte zuerst mit Discord anmelden." }, { status: 401 });
	const parsed = presetSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ message: "Das Overlay ist ungültig." }, { status: 400 });

	const normalizedConfig = parseCommunityOverlayConfig(new URLSearchParams(parsed.data.query));
	if (!normalizedConfig.accountId && !normalizedConfig.ingame.includes("#")) {
		return NextResponse.json({ message: "Das Overlay benötigt einen Riot-Account." }, { status: 400 });
	}
	const query = communityOverlayParams(normalizedConfig).toString();
	const now = new Date().toISOString();
	const collection = (await getDb()).collection<OverlayPresetDoc>(OVERLAY_PRESET_COLLECTION);
	if (parsed.data.id) {
		// Updating keeps the id, so the OBS link of this overlay shows the new design. Only the owner matches.
		const preset = await collection.findOneAndUpdate(
			{ _id: parsed.data.id, discordId },
			{ $set: { name: parsed.data.name, query, updatedAt: now } },
			{ returnDocument: "after" }
		);
		if (!preset) return NextResponse.json({ message: "Dieses Overlay gibt es nicht mehr. Speichere es als neues Overlay." }, { status: 404 });
		return NextResponse.json({ preset: publicPreset(preset) });
	}
	if ((await collection.countDocuments({ discordId })) >= 12) {
		return NextResponse.json({ message: "Du kannst maximal zwölf Overlays speichern. Lösche zuerst ein altes." }, { status: 409 });
	}
	const preset: OverlayPresetDoc = { _id: crypto.randomUUID(), discordId, name: parsed.data.name, query, createdAt: now, updatedAt: now };
	await collection.insertOne(preset);
	return NextResponse.json({ preset: publicPreset(preset) });
}

export async function DELETE(request: Request) {
	const discordId = await currentDiscordId();
	if (!discordId) return NextResponse.json({ message: "Nicht angemeldet." }, { status: 401 });
	const id = new URL(request.url).searchParams.get("id") ?? "";
	if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ message: "Ungültiges Overlay." }, { status: 400 });
	await (await getDb()).collection<OverlayPresetDoc>(OVERLAY_PRESET_COLLECTION).deleteOne({ _id: id, discordId });
	return NextResponse.json({ ok: true });
}
