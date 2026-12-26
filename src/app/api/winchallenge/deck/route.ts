/**
 * Stream Deck plugin (source in /streamdeck). `Authorization: Bearer <personal key>`, no cookies.
 * GET:  state of the player's team for the keys.
 * POST: { action: plus | minus | reset | timer | current, gameId? } under the same rules as the website buttons.
 */
import { after } from "next/server";
import { z } from "zod";
import { loadControl, pressControl } from "@/lib/winchallenge/control";
import { deckAction, deckState, lastDoneGame } from "@/lib/winchallenge/deck";
import { deckUser } from "@/lib/winchallenge/extras";
import { handleWinError, winError, winJson } from "@/lib/winchallenge/http";
import { announceProgress } from "@/lib/winchallenge/notify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BAD_KEY = "Der Schlüssel ist ungültig oder wurde ersetzt.";
const schema = z.object({ action: z.enum(["plus", "minus", "reset", "timer", "current"]), gameId: z.string().min(1).max(60).optional() });

export async function GET(request: Request) {
	try {
		const user = await deckUser(request);
		if (!user) return winError(401, BAD_KEY, "bad-key");
		const { challenge, team } = await loadControl(user.discordId);
		return winJson(deckState(team, challenge));
	} catch (error) {
		return handleWinError(error, "Status konnte nicht geladen werden.");
	}
}

export async function POST(request: Request) {
	try {
		const user = await deckUser(request);
		if (!user) return winError(401, BAD_KEY, "bad-key");
		const parsed = schema.safeParse(await request.json().catch(() => null));
		if (!parsed.success) return winError(400, "Ungültige Aktion.", "bad-action");
		const { challenge, team } = await loadControl(user.discordId);
		const action = deckAction(deckState(team, challenge), parsed.data, lastDoneGame(team));
		const result = await pressControl({ challenge, team, action, actor: `${user.name} (Stream Deck)` });
		const { finishedGameId } = result;
		if (finishedGameId) after(() => announceProgress({ challenge, team: result.team, gameId: finishedGameId }));
		return winJson(deckState(result.team, challenge));
	} catch (error) {
		return handleWinError(error, "Aktion fehlgeschlagen.");
	}
}
