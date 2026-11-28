/**
 * GET   /api/winchallenge/me: own sign-up, team (with join code), Twitch link, payouts.
 *       After the end it first runs the automatic sub check, so the Einsatz page shows fresh states.
 * PATCH /api/winchallenge/me: { subTarget: self | partner } or { subTarget: channel, channel: login }:
 *       where this player's gifted subs go. A named channel must be Twitch Affiliate or Partner.
 */
import { z } from "zod";
import { currentUser, handleWinError, winError, winJson } from "@/lib/winchallenge/http";
import { loadMyState } from "@/lib/winchallenge/me";
import { canReceiveSubs, channelTypes } from "@/lib/winchallenge/affiliate";
import { setSubTarget } from "@/lib/winchallenge/store";
import { autoCheckSubs } from "@/lib/winchallenge/subcheck";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
	const user = await currentUser();
	if (!user) return winJson({ loggedIn: false });
	try {
		await autoCheckSubs();
		const { state } = await loadMyState(user.discordId);
		return winJson({ loggedIn: true, isOwner: user.isOwner, ...state });
	} catch (error) {
		return handleWinError(error, "Deine Daten konnten nicht geladen werden.");
	}
}

const patchSchema = z.union([
	z.object({ subTarget: z.enum(["self", "partner"]) }),
	z.object({
		subTarget: z.literal("channel"),
		channel: z
			.string()
			.trim()
			.transform((value) =>
				value
					.replace(/^(https?:\/\/)?(www\.)?twitch\.tv\//i, "")
					.replace(/\/.*$/, "")
					.toLowerCase()
			)
			.pipe(z.string().regex(/^[a-z0-9_]{3,25}$/, "Bitte einen gültigen Twitch-Kanalnamen eingeben.")),
	}),
]);

export async function PATCH(request: Request) {
	const user = await currentUser();
	if (!user) return winError(401, "Bitte mit Discord anmelden.");
	const parsed = patchSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return winError(400, parsed.error.issues[0]?.message ?? "Ungültige Auswahl.");
	try {
		const { participant } = await loadMyState(user.discordId);
		if (!participant) return winError(404, "Du bist nicht angemeldet.");
		if (parsed.data.subTarget === "channel") {
			const { channel } = parsed.data;
			const types = await channelTypes([channel]);
			if (!types) return winError(503, "Twitch ist gerade nicht erreichbar. Versuch es gleich nochmal.");
			if (types.get(channel) === null) return winError(400, `Den Kanal ${channel} gibt es auf Twitch nicht.`);
			if (!canReceiveSubs(types.get(channel))) return winError(400, `${channel} ist kein Twitch-Affiliate oder Partner. Dort kann niemand Subs verschenken.`);
			await setSubTarget(participant.id, "channel", channel);
			return winJson({ ok: true });
		}
		await setSubTarget(participant.id, parsed.data.subTarget);
		return winJson({ ok: true });
	} catch (error) {
		return handleWinError(error, "Auswahl konnte nicht gespeichert werden.");
	}
}
