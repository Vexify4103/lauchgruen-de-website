import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { enqueueDiscordJob } from "@/lib/discord-job-queue";
import { getMatchControlContext } from "@/lib/match-control";
import { writeAuditLog } from "@/lib/tournament-audit";
import { getMainCastView, markMainCastSeen, setMainCast } from "@/lib/tournament-cast";
import { buildMainCastDirectMessage, MAIN_STREAMER_DISCORD_ID } from "@/lib/tournament-cast-shared";
import { writeTournamentEvent } from "@/lib/tournament-events";
import { usesUltimateBravery } from "@/lib/tournament-kind";
import { getTournamentSettings } from "@/lib/tournament-settings";
import { TOURNAMENT_OWNER_DISCORD_IDS } from "@/lib/tournament-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
	z.object({ action: z.literal("set"), matchId: z.string().trim().min(1).nullable() }),
	z.object({ action: z.literal("seen"), revision: z.string().min(1) }),
]);

async function requireOwner() {
	const session = await auth();
	const discordId = session?.user?.discordId;
	if (!discordId || !TOURNAMENT_OWNER_DISCORD_IDS.has(discordId)) return null;
	return { discordId, label: session.user.discordHandle ?? discordId };
}

const forbidden = () => NextResponse.json({ message: "Nicht berechtigt." }, { status: 403 });

export async function GET() {
	const owner = await requireOwner();
	if (!owner) return forbidden();
	return NextResponse.json(await getMainCastView(owner.discordId));
}

/** Changes only the cast. Scores, status and the match version stay untouched, so an open result form keeps working. */
export async function POST(request: Request) {
	const owner = await requireOwner();
	if (!owner) return forbidden();
	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ message: "Ungültige Cast-Daten." }, { status: 400 });
	const settings = await getTournamentSettings();

	if (parsed.data.action === "seen") {
		if (owner.discordId !== MAIN_STREAMER_DISCORD_ID) return forbidden();
		const seen = await markMainCastSeen(settings.activeTournament.id, parsed.data.revision);
		const view = await getMainCastView(owner.discordId);
		return seen ? NextResponse.json(view) : NextResponse.json({ ...view, message: "Der Main Cast wurde gerade geändert." }, { status: 409 });
	}

	const { matchId } = parsed.data;
	const current = await getMainCastView(owner.discordId);
	// A double click must not send a second message.
	if ((current.cast?.matchId ?? null) === matchId) return NextResponse.json(current);

	let match: { id: string; teamA: string; teamB: string; round: string } | null = null;
	if (matchId) {
		const entry = (await getMatchControlContext()).matches.find((candidate) => candidate.id === matchId);
		if (!entry) return NextResponse.json({ message: "Match nicht gefunden." }, { status: 404 });
		if (!entry.teamAName || !entry.teamBName) return NextResponse.json({ message: "Dieses Match hat noch keine zwei Teams." }, { status: 409 });
		if (entry.status === "Finished") return NextResponse.json({ message: "Dieses Match ist bereits beendet." }, { status: 409 });
		match = { id: entry.id, teamA: entry.teamAName, teamB: entry.teamBName, round: entry.round };
	}

	const { revision, changedAt } = await setMainCast({ tournamentId: settings.activeTournament.id, match, actorDiscordId: owner.discordId, actorLabel: owner.label });

	let warning: string | undefined;
	if (owner.discordId !== MAIN_STREAMER_DISCORD_ID) {
		try {
			await enqueueDiscordJob({
				type: "main-cast",
				title: match ? `Main Cast: ${match.teamA} vs ${match.teamB}` : "Main Cast entfernt",
				operations: [buildMainCastDirectMessage({ match, changedBy: owner.label, revision, changedAt, hasDraft: !usesUltimateBravery(settings.activeTournament) })],
				actorLabel: owner.label,
			});
		} catch (error) {
			console.error("[main-cast] Discord-DM konnte nicht eingereiht werden.", error);
			warning = "Main Cast gespeichert, aber die Discord-DM an Lauchgruen konnte nicht eingereiht werden.";
		}
	}

	await writeAuditLog({
		action: "match.cast",
		targetType: "match",
		targetId: match?.id ?? current.cast?.matchId ?? "-",
		summary: match ? `Main Cast: ${match.teamA} vs ${match.teamB}.` : "Main Cast entfernt.",
		actorDiscordId: owner.discordId,
		actorLabel: owner.label,
		metadata: { matchId, previousMatchId: current.cast?.matchId ?? null },
	});
	await writeTournamentEvent({
		type: "match.cast",
		targetType: "match",
		targetId: match?.id ?? current.cast?.matchId ?? "-",
		createdBy: owner.label,
		payload: { matchId, previousMatchId: current.cast?.matchId ?? null },
	});

	return NextResponse.json({ ...(await getMainCastView(owner.discordId)), ...(warning ? { message: warning } : {}) });
}
