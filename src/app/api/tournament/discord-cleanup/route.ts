import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { listDiscordGuildMembers } from "@/lib/discord";
import { claimDiscordCleanup, detachCurrentTeams, forgetCleanupPlayers, readCurrentTeams, releaseDiscordCleanup, rememberDiscordCleanup } from "@/lib/discord-cleanup";
import { buildDiscordCleanupOperations, DISCORD_DELETE_CONFIRMATION } from "@/lib/discord-cleanup-shared";
import { enqueueDiscordJob } from "@/lib/discord-job-queue";
import { writeAuditLog } from "@/lib/tournament-audit";
import { getTournamentSettings } from "@/lib/tournament-settings";
import { TOURNAMENT_OWNER_DISCORD_IDS } from "@/lib/tournament-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ tournamentId: z.string().trim().min(1), mode: z.enum(["archive", "delete"]), confirmation: z.string().optional() });

/** Archives or deletes the team channels and roles of a past tournament, at the earliest 14 days after its end. */
export async function POST(request: Request) {
	const session = await auth();
	const discordId = session?.user?.discordId;
	if (!discordId || !TOURNAMENT_OWNER_DISCORD_IDS.has(discordId)) return NextResponse.json({ message: "Nicht berechtigt." }, { status: 403 });
	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ message: "Ungültige Discord-Aktion." }, { status: 400 });
	const { tournamentId, mode } = parsed.data;
	if (mode === "delete" && parsed.data.confirmation !== DISCORD_DELETE_CONFIRMATION) return NextResponse.json({ message: "Bestätigung stimmt nicht überein." }, { status: 400 });
	const actorLabel = session.user.discordHandle ?? discordId;

	const [settings, storedTeams, guild] = await Promise.all([getTournamentSettings(), readCurrentTeams(), listDiscordGuildMembers()]);
	if (!guild.ok) return NextResponse.json({ message: guild.message }, { status: 502 });
	// A finished tournament can be cleaned up before it is archived on the website. Its roster is then not "current".
	const isActive = settings.activeTournament.id === tournamentId;
	if (isActive && settings.activeTournament.mode !== "finished") return NextResponse.json({ message: "Dieses Turnier ist noch nicht abgeschlossen." }, { status: 409 });
	if (isActive) await rememberDiscordCleanup(settings, storedTeams);

	const entry = await claimDiscordCleanup({ tournamentId, mode, actorLabel });
	if (!entry) return NextResponse.json({ message: "Das Aufräumen ist noch gesperrt oder wurde bereits gestartet." }, { status: 409 });

	const operations = buildDiscordCleanupOperations({
		teams: entry.teams,
		players: entry.players,
		mode,
		members: guild.members,
		currentTeams: isActive ? {} : storedTeams,
		tournamentRoleId: process.env.DISCORD_TOURNAMENT_ROLE_ID?.trim(),
		captainRoleId: process.env.DISCORD_CAPTAINS_ROLE_ID?.trim() || process.env.CAPTAIN_ROLE_ID?.trim(),
	});
	const title = `${entry.title}: Discord ${mode === "archive" ? "archivieren" : "löschen"}`;
	let job;
	try {
		job = await enqueueDiscordJob({ type: `discord-cleanup-${mode}`, title, operations, actorLabel });
	} catch (error) {
		console.error("[discord-cleanup] Job konnte nicht eingereiht werden.", error);
		await releaseDiscordCleanup(tournamentId, entry.status);
		return NextResponse.json({ message: "Der Discord-Job konnte nicht gestartet werden. Bitte erneut versuchen." }, { status: 502 });
	}
	// The job already runs, so a failure here must not look like a failed start.
	try {
		if (isActive) await detachCurrentTeams(storedTeams);
		if (mode === "delete") await forgetCleanupPlayers(tournamentId);
	} catch (error) {
		console.error("[discord-cleanup] Gespeicherte Teamdaten konnten nicht bereinigt werden.", error);
	}

	await writeAuditLog({
		action: `discord.cleanup.${mode}`,
		targetType: "discord",
		targetId: tournamentId,
		summary: `${title} (${operations.length} Aktionen).`,
		actorDiscordId: discordId,
		actorLabel,
		metadata: { discordJobId: job?.id, operations: operations.length, teams: entry.teams },
	});
	return NextResponse.json({ ok: true, queued: operations.length, job });
}
