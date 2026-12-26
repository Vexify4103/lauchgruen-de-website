/**
 * POST /api/winchallenge/control: a team member presses a button.
 * { action: start|pause|resume|done|undo|plus|minus|reset|current|give-up, gameId? }
 * Start, resume, done, plus and reset need one member live on Twitch (plan §4).
 */
import { after } from "next/server";
import { z } from "zod";
import type { WinTeamAction } from "@/lib/winchallenge/actions";
import { loadControl, pressControl } from "@/lib/winchallenge/control";
import { currentUser, handleWinError, winError, winJson } from "@/lib/winchallenge/http";
import { announceProgress } from "@/lib/winchallenge/notify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gameId = z.string().min(1).max(60);
const schema = z.discriminatedUnion("action", [
	z.object({ action: z.literal("start") }),
	z.object({ action: z.literal("pause") }),
	z.object({ action: z.literal("resume") }),
	z.object({ action: z.literal("give-up") }),
	z.object({ action: z.literal("current"), gameId: gameId.nullable() }),
	z.object({ action: z.enum(["done", "undo", "plus", "minus", "reset"]), gameId }),
]);

export async function POST(request: Request) {
	const user = await currentUser();
	if (!user) return winError(401, "Bitte mit Discord anmelden.");
	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return winError(400, "Ungültige Aktion.");
	const action = parsed.data as WinTeamAction;
	try {
		const { challenge, team } = await loadControl(user.discordId);
		const result = await pressControl({ challenge, team, action, actor: user.name });
		const { finishedGameId } = result;
		if (finishedGameId) after(() => announceProgress({ challenge, team: result.team, gameId: finishedGameId }));
		return winJson({ ok: true, status: result.team.status, version: result.team.version });
	} catch (error) {
		return handleWinError(error, "Aktion fehlgeschlagen.");
	}
}
