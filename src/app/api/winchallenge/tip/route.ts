/**
 * Viewer guess: which team wins and how long it needs. One per Discord account, open until the official start.
 * GET: own guess. POST: { team: slug, minutes }. DELETE: take it back.
 */
import { z } from "zod";
import { auth } from "@/lib/auth";
import { checkTeamName } from "@/lib/team-name-filter";
import { getTwitchLink } from "@/lib/tournament-storage";
import { deleteTip, getTip, saveTip } from "@/lib/winchallenge/extras";
import { currentUser, handleWinError, winError, winJson } from "@/lib/winchallenge/http";
import { getTeam, getTeamBySlug, getVisibleChallenge } from "@/lib/winchallenge/store";
import { TIP_MAX_MS, TIP_MIN_MS } from "@/lib/winchallenge/tips";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Name shown in the public ranking: Twitch name if linked, else the Discord display name. */
async function publicName(discordId: string): Promise<string> {
	const link = await getTwitchLink(discordId).catch(() => null);
	const name = (link?.displayName || (await auth())?.user?.name || "").trim().slice(0, 40);
	return name && checkTeamName(name).ok ? name : "Gast";
}

async function openChallenge() {
	const challenge = await getVisibleChallenge();
	return challenge?.status === "open" && Date.now() < Date.parse(challenge.startAt) ? challenge : null;
}

export async function GET() {
	const user = await currentUser();
	if (!user) return winJson({ loggedIn: false });
	try {
		const challenge = await getVisibleChallenge();
		const tip = challenge ? await getTip(challenge.id, user.discordId) : null;
		const team = tip ? await getTeam(tip.teamId) : null;
		return winJson({ loggedIn: true, name: await publicName(user.discordId), tip: tip && team ? { team: team.slug, teamName: team.name, guessMs: tip.guessMs } : null });
	} catch (error) {
		return handleWinError(error, "Dein Tipp konnte nicht geladen werden.");
	}
}

const schema = z.object({
	team: z.string().min(1).max(80),
	minutes: z
		.number()
		.int()
		.min(TIP_MIN_MS / 60_000)
		.max(TIP_MAX_MS / 60_000),
});

export async function POST(request: Request) {
	const user = await currentUser();
	if (!user) return winError(401, "Bitte mit Discord anmelden.");
	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return winError(400, "Bitte Team und Zeit angeben.");
	try {
		const challenge = await openChallenge();
		if (!challenge) return winError(400, "Tippen geht nur bis zum Start.", "closed");
		const team = await getTeamBySlug(challenge.id, parsed.data.team);
		if (!team || team.memberIds.length !== 2) return winError(400, "Dieses Team kannst du nicht tippen.");
		await saveTip({
			challengeId: challenge.id,
			discordId: user.discordId,
			name: await publicName(user.discordId),
			teamId: team.id,
			guessMs: parsed.data.minutes * 60_000,
			at: new Date().toISOString(),
		});
		return winJson({ ok: true });
	} catch (error) {
		return handleWinError(error, "Tipp konnte nicht gespeichert werden.");
	}
}

export async function DELETE() {
	const user = await currentUser();
	if (!user) return winError(401, "Bitte mit Discord anmelden.");
	try {
		const challenge = await openChallenge();
		if (!challenge) return winError(400, "Nach dem Start bleibt dein Tipp stehen.", "closed");
		await deleteTip(challenge.id, user.discordId);
		return winJson({ ok: true });
	} catch (error) {
		return handleWinError(error, "Tipp konnte nicht gelöscht werden.");
	}
}
