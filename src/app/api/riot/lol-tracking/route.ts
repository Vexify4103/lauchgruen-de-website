import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { setLolTrackingOptedOut } from "@/lib/lol-tracking";

export const runtime = "nodejs";

const schema = z.object({ tracked: z.boolean() });

/** Turns LoL tracking by the Discord bot on or off for the signed-in member. */
export async function PATCH(request: Request) {
	const session = await auth();
	const discordId = session?.user?.discordId;
	if (!discordId) {
		return NextResponse.json({ message: "Bitte zuerst mit Discord anmelden." }, { status: 401 });
	}

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json({ message: "Ungültige Einstellung." }, { status: 400 });
	}

	try {
		await setLolTrackingOptedOut(discordId, !parsed.data.tracked);
	} catch (error) {
		console.error("[lol-tracking] save failed", error);
		return NextResponse.json({ message: "Die Einstellung konnte gerade nicht gespeichert werden. Bitte später erneut versuchen." }, { status: 500 });
	}
	return NextResponse.json({ ok: true, tracked: parsed.data.tracked });
}
