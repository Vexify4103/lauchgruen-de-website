/**
 * Key test of the logged-in player: the next Stream Deck press is shown on the website instead of counting.
 * POST starts it (ends after one press or one minute), GET reads it, DELETE stops it.
 */
import { readDeckTest, startDeckTest, stopDeckTest } from "@/lib/winchallenge/extras";
import { currentUser, handleWinError, winError, winJson } from "@/lib/winchallenge/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function withUser(task: (discordId: string) => Promise<Response>) {
	const user = await currentUser();
	if (!user) return winError(401, "Bitte mit Discord anmelden.");
	try {
		return await task(user.discordId);
	} catch (error) {
		return handleWinError(error, "Der Test hat nicht geklappt.");
	}
}

export async function GET() {
	return withUser(async (discordId) => winJson(await readDeckTest(discordId)));
}

export async function POST() {
	return withUser(async (discordId) => ((await startDeckTest(discordId)) ? winJson({ ok: true }) : winError(400, "Erstelle zuerst einen Schlüssel.")));
}

export async function DELETE() {
	return withUser(async (discordId) => {
		await stopDeckTest(discordId);
		return winJson({ ok: true });
	});
}
