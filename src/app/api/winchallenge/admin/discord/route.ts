/**
 * Discord messages of the Win Challenge (owners only).
 * GET: settings and text channels. PUT: save settings. POST: { test: channel | dm }, one test message (DM only to yourself).
 */
import { z } from "zod";
import { listDiscordTextChannels, sendDiscordChannelMessage, sendDiscordDirectMessage } from "@/lib/discord";
import { writeAuditLog } from "@/lib/tournament-audit";
import { getNotifySettings, saveNotifySettings } from "@/lib/winchallenge/extras";
import { currentUser, handleWinError, winError, winJson } from "@/lib/winchallenge/http";
import { sendMode } from "@/lib/winchallenge/notify";
import { getCurrentChallenge } from "@/lib/winchallenge/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function gate() {
	const user = await currentUser();
	if (!user) return { error: winError(401, "Bitte mit Discord anmelden.") } as const;
	if (!user.isOwner) return { error: winError(403, "Nicht berechtigt.") } as const;
	const challenge = await getCurrentChallenge();
	if (!challenge) return { error: winError(404, "Aktuell gibt es keine Challenge.") } as const;
	return { user, challenge } as const;
}

export async function GET() {
	try {
		const access = await gate();
		if ("error" in access) return access.error;
		const [settings, channels] = await Promise.all([getNotifySettings(access.challenge.id), listDiscordTextChannels()]);
		return winJson({ settings, channels, canSend: sendMode() === "send" });
	} catch (error) {
		return handleWinError(error, "Discord-Einstellungen konnten nicht geladen werden.");
	}
}

const settingsSchema = z
	.object({ channelId: z.string().regex(/^(\d{17,20})?$/, "Ungültiger Kanal."), posts: z.boolean(), dms: z.boolean() })
	.refine((value) => !value.posts || value.channelId, "Bitte zuerst einen Kanal wählen.");

export async function PUT(request: Request) {
	try {
		const access = await gate();
		if ("error" in access) return access.error;
		const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
		if (!parsed.success) return winError(400, parsed.error.issues[0]?.message ?? "Ungültige Eingabe.");
		await saveNotifySettings(access.challenge.id, parsed.data, access.user.name);
		await writeAuditLog({
			action: "winchallenge.discord",
			targetType: "winchallenge",
			targetId: access.challenge.id,
			summary: `Discord-Nachrichten: Kanal ${parsed.data.posts ? "an" : "aus"}, Erinnerungen ${parsed.data.dms ? "an" : "aus"}`,
			actorDiscordId: access.user.discordId,
			actorLabel: access.user.name,
		}).catch((error) => console.error("[winchallenge] audit failed", error));
		return winJson({ ok: true });
	} catch (error) {
		return handleWinError(error, "Discord-Einstellungen konnten nicht gespeichert werden.");
	}
}

export async function POST(request: Request) {
	try {
		const access = await gate();
		if ("error" in access) return access.error;
		const parsed = z.object({ test: z.enum(["channel", "dm"]) }).safeParse(await request.json().catch(() => null));
		if (!parsed.success) return winError(400, "Ungültige Eingabe.");
		if (sendMode() !== "send") return winError(400, "Nachrichten gehen nur vom echten Server raus.");
		const message = "Testnachricht der Win Challenge. Wenn du das liest, klappt es.";
		const { channelId } = await getNotifySettings(access.challenge.id);
		if (parsed.data.test === "channel" && !channelId) return winError(400, "Bitte zuerst einen Kanal speichern.");
		const result =
			parsed.data.test === "dm" ? await sendDiscordDirectMessage({ discordId: access.user.discordId, message }) : await sendDiscordChannelMessage({ channelId, message });
		return result.ok ? winJson({ ok: true }) : winError(502, result.message);
	} catch (error) {
		return handleWinError(error, "Testnachricht konnte nicht gesendet werden.");
	}
}
