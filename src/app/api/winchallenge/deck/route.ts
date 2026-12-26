/**
 * Stream Deck plugin (source in /streamdeck). `Authorization: Bearer <personal key>`, no cookies.
 * GET:  state of the player's team for the keys.
 * POST: { action: plus | minus | reset | timer | current | pick, gameId? } under the same rules as the website buttons.
 */
import { after } from "next/server";
import { z } from "zod";
import { loadControl, pressControl } from "@/lib/winchallenge/control";
import { deckAction, deckState, lastDoneGame } from "@/lib/winchallenge/deck";
import { catchDeckTest, deckUser } from "@/lib/winchallenge/extras";
import { handleWinError, winError, winJson } from "@/lib/winchallenge/http";
import { announceProgress } from "@/lib/winchallenge/notify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BAD_KEY = "Der Schlüssel ist ungültig oder wurde ersetzt.";
const schema = z.object({ action: z.enum(["plus", "minus", "reset", "timer", "current", "pick"]), gameId: z.string().min(1).max(60).optional() });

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
		const state = deckState(team, challenge);
		// Key test on the website: show this press there and change nothing.
		const pressed = parsed.data.action === "timer" ? null : (parsed.data.gameId ?? state.currentGameId);
		const press = { action: parsed.data.action, game: state.games.find((game) => game.id === pressed)?.title ?? null };
		if (await catchDeckTest(user.discordId, press)) return winJson({ ...state, test: true });
		// "pick" fills an empty choice. If the partner chose a game a moment ago, that choice stays.
		if (parsed.data.action === "pick" && state.currentGameId) return winJson(state);
		const action = deckAction(state, { ...parsed.data, action: parsed.data.action === "pick" ? "current" : parsed.data.action }, lastDoneGame(team));
		const result = await pressControl({ challenge, team, action, actor: `${user.name} (Stream Deck)` });
		const { finishedGameId } = result;
		if (finishedGameId) after(() => announceProgress({ challenge, team: result.team, gameId: finishedGameId }));
		return winJson(deckState(result.team, challenge));
	} catch (error) {
		return handleWinError(error, "Aktion fehlgeschlagen.");
	}
}
