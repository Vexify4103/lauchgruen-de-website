/** One button press of a team, shared by the website (session) and the Stream Deck (personal key). */
import { LIVE_REQUIRED_ACTIONS, WinActionError, type WinTeamAction } from "@/lib/winchallenge/actions";
import { skipLiveCheck, teamLiveState, type LiveState } from "@/lib/winchallenge/live";
import { controlTeam, getParticipantByDiscord, getTeam, getVisibleChallenge, listParticipants } from "@/lib/winchallenge/store";
import type { WinChallenge, WinTeam } from "@/lib/winchallenge/types";

/** Challenge and team of a player right now. Read on every press, so team changes and removals apply at once. */
export async function loadControl(discordId: string): Promise<{ challenge: WinChallenge; team: WinTeam }> {
	const challenge = await getVisibleChallenge();
	if (!challenge) throw new WinActionError("no-challenge", "Aktuell gibt es keine Challenge.");
	const participant = await getParticipantByDiscord(challenge.id, discordId);
	const team = participant?.teamId ? await getTeam(participant.teamId) : null;
	if (!team) throw new WinActionError("not-in-team", "Du bist in keinem Team.");
	return { challenge, team };
}

/** Start time, stream rule and progress rules (plan §4), then the write. `finishedGameId` is set when this press completed a game. */
export async function pressControl(input: { challenge: WinChallenge; team: WinTeam; action: WinTeamAction; actor: string }): Promise<{ team: WinTeam; finishedGameId?: string }> {
	const { challenge, team, action, actor } = input;
	if (challenge.status !== "open") throw new WinActionError("ended", "Die Challenge ist beendet.");
	if (action.action === "start" && Date.now() < new Date(challenge.startAt).getTime()) {
		throw new WinActionError("too-early", "Start ist erst ab dem offiziellen Startzeitpunkt möglich.");
	}
	let liveCheck: LiveState | undefined;
	if (LIVE_REQUIRED_ACTIONS.has(action.action) && !skipLiveCheck()) {
		const members = (await listParticipants(challenge.id)).filter((entry) => team.memberIds.includes(entry.id));
		liveCheck = await teamLiveState(members);
		if (liveCheck === "offline") throw new WinActionError("not-live", "Einer von euch muss auf Twitch live sein.");
	}
	const updated = await controlTeam({ team, challenge, action, actor, liveCheck });
	const gameId = "gameId" in action ? action.gameId : null;
	const finished = gameId && updated.progress[gameId]?.doneAt && !team.progress[gameId]?.doneAt;
	return { team: updated, ...(finished ? { finishedGameId: gameId } : {}) };
}
