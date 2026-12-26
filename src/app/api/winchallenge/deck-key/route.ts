/** Personal Stream Deck key of the logged-in player. POST creates one (the old one stops working), DELETE removes it. */
import { createDeckKey, revokeDeckKey } from "@/lib/winchallenge/extras";
import { currentUser, handleWinError, winError, winJson } from "@/lib/winchallenge/http";
import { getParticipantByDiscord, getVisibleChallenge } from "@/lib/winchallenge/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
	const user = await currentUser();
	if (!user) return winError(401, "Bitte mit Discord anmelden.");
	try {
		const challenge = await getVisibleChallenge();
		if (!challenge || !(await getParticipantByDiscord(challenge.id, user.discordId))) return winError(403, "Du bist nicht angemeldet.");
		return winJson({ key: await createDeckKey(user.discordId, user.name) });
	} catch (error) {
		return handleWinError(error, "Schlüssel konnte nicht erstellt werden.");
	}
}

export async function DELETE() {
	const user = await currentUser();
	if (!user) return winError(401, "Bitte mit Discord anmelden.");
	try {
		await revokeDeckKey(user.discordId);
		return winJson({ ok: true });
	} catch (error) {
		return handleWinError(error, "Schlüssel konnte nicht gelöscht werden.");
	}
}
