/**
 * Public view of the challenge: leaderboard page, team pages and overlays all read this shape.
 * Never contains Discord ids or join codes.
 */
import type { TwitchStream } from "@/lib/twitch";
import { gamePlayMs, gameProgress, gamesDone } from "@/lib/winchallenge/actions";
import { liveStatus } from "@/lib/winchallenge/live";
import { rankTeams } from "@/lib/winchallenge/ranking";
import { expectedPot } from "@/lib/winchallenge/payout";
import { getVisibleChallenge, listEvents, listParticipants, listPayouts, listTeams, playersInFullTeams } from "@/lib/winchallenge/store";
import { listTips } from "@/lib/winchallenge/extras";
import { publicTips, type PublicTips } from "@/lib/winchallenge/tips";
import { teamGames } from "@/lib/winchallenge/team-rules";
import { clockRunning } from "@/lib/winchallenge/timer";
import type { WinChallenge, WinTeamGameRules, WinTeamStatus } from "@/lib/winchallenge/types";

export type PublicStream = { title: string; game: string; viewers: number; thumbnailUrl: string };

export type PublicMember = { name: string; twitch: string; avatar: string | null; live: boolean; stream: PublicStream | null };

/** `playMs` at `serverNow`; while `playing`, add the time since then. */
export type PublicGameState = { id: string; count: number; tries: number; doneAt: string | null; playMs: number; playing: boolean };

export type PublicTeam = {
	slug: string;
	name: string;
	status: WinTeamStatus;
	rank: number;
	done: number;
	total: number;
	/** Running time at `serverNow`; add the time since then while `running`. */
	elapsedMs: number;
	running: boolean;
	finishedAt: string | null;
	members: PublicMember[];
	currentGameId: string | null;
	games: PublicGameState[];
	/** Games this team plays under its own rule, by game id. */
	gameRules: WinTeamGameRules;
};

export type PublicFeedEntry = { at: string; team: string; text: string };

/** A sub that is not confirmed yet, shown publicly after the end. */
export type PublicDebt = { payer: string; recipient: string; channel: string; status: "open" | "paid" };

export type PublicChallenge = {
	serverNow: number;
	challenge: Pick<WinChallenge, "name" | "slug" | "startAt" | "status" | "signupOpen" | "split" | "games" | "endedAt"> | null;
	teams: PublicTeam[];
	participants: number;
	soloParticipants: number;
	pot: number;
	payouts: { total: number; done: number };
	debts: PublicDebt[];
	feed: PublicFeedEntry[];
	/** Viewer guesses. */
	tips: PublicTips;
};

const FEED_KINDS = ["game-done", "team-finished", "team-create", "challenge-ended"];

function feedText(kind: string, gameTitle: string | undefined): string {
	if (kind === "game-done") return `hat ${gameTitle ?? "ein Spiel"} geschafft`;
	if (kind === "team-finished") return "ist fertig";
	if (kind === "team-create") return "ist dabei";
	return "Challenge beendet";
}

function publicStream(stream: TwitchStream | undefined): PublicStream | null {
	if (!stream) return null;
	return { title: stream.title, game: stream.gameName, viewers: stream.viewerCount, thumbnailUrl: stream.thumbnailUrl };
}

export async function buildPublicChallenge(): Promise<PublicChallenge> {
	const serverNow = Date.now();
	const challenge = await getVisibleChallenge();
	if (!challenge)
		return {
			serverNow,
			challenge: null,
			teams: [],
			participants: 0,
			soloParticipants: 0,
			pot: 0,
			payouts: { total: 0, done: 0 },
			debts: [],
			feed: [],
			tips: { total: 0, byTeam: {}, ranking: [] },
		};

	const [teams, participants, events, payouts, tips] = await Promise.all([
		listTeams(challenge.id),
		listParticipants(challenge.id),
		listEvents(challenge.id, { kinds: FEED_KINDS, limit: 20 }),
		listPayouts(challenge.id),
		listTips(challenge.id),
	]);
	const members = participants.filter((participant) => participant.teamId);
	const { live, logins, names, avatars, streams } = await liveStatus(members).catch(
		(): Awaited<ReturnType<typeof liveStatus>> => ({
			live: new Set<string>(),
			logins: new Map<string, string>(),
			names: new Map<string, string>(),
			avatars: new Map<string, string>(),
			streams: new Map(),
			ok: false,
		})
	);
	const byId = new Map(participants.map((participant) => [participant.id, participant]));
	const teamName = new Map(teams.map((team) => [team.id, team.name]));
	const rulesByTeam = new Map(teams.map((team) => [team.id, team.gameRules]));
	const gameTitle = (teamId: string | undefined, gameId: string) =>
		teamGames(challenge.games, teamId ? rulesByTeam.get(teamId) : undefined).find((game) => game.id === gameId)?.title;

	const ranked = rankTeams(teams, challenge.games, serverNow, challenge);
	const winners = challenge.status === "open" ? [] : ranked.filter((row) => row.rank === 1 && row.team.status === "finished");
	// Per-game play time stops when the challenge ends.
	const playNow = challenge.endedAt ? Math.min(serverNow, new Date(challenge.endedAt).getTime()) : serverNow;
	return {
		serverNow,
		challenge: {
			name: challenge.name,
			slug: challenge.slug,
			startAt: challenge.startAt,
			status: challenge.status,
			signupOpen: challenge.signupOpen,
			split: challenge.split,
			games: challenge.games,
			endedAt: challenge.endedAt,
		},
		teams: ranked.map(({ team, rank, elapsedMs }) => ({
			slug: team.slug,
			name: team.name,
			status: team.status,
			rank,
			done: gamesDone(team, challenge.games),
			total: challenge.games.length,
			elapsedMs,
			running: clockRunning(team, challenge),
			finishedAt: team.finishedAt ?? null,
			members: team.memberIds.map(
				(id): PublicMember => ({
					// Players are shown by their Twitch name; Discord names stay in admin.
					name: names.get(id) ?? byId.get(id)?.twitchLogin ?? "?",
					twitch: logins.get(id) ?? byId.get(id)?.twitchLogin ?? "",
					avatar: avatars.get(id) ?? null,
					live: live.has(id),
					stream: publicStream(streams.get(id)),
				})
			),
			currentGameId: team.currentGameId ?? null,
			// Rules of games that were removed from the challenge are left out.
			gameRules: Object.fromEntries(Object.entries(team.gameRules ?? {}).filter(([gameId]) => challenge.games.some((game) => game.id === gameId))),
			games: challenge.games.map((game) => {
				const progress = gameProgress(team, game.id);
				return {
					id: game.id,
					count: progress.count,
					tries: progress.tries,
					doneAt: progress.doneAt ?? null,
					playMs: gamePlayMs(team, game.id, playNow),
					playing: !challenge.endedAt && team.status === "running" && team.currentGameId === game.id && Boolean(team.currentSince),
				};
			}),
		})),
		participants: participants.length,
		soloParticipants: participants.filter((participant) => !participant.teamId).length,
		pot: challenge.status === "open" ? expectedPot(playersInFullTeams(teams).length) : payouts.length,
		payouts: { total: payouts.length, done: payouts.filter((payout) => payout.status === "confirmed").length },
		debts: payouts
			.filter((payout): payout is typeof payout & { status: "open" | "paid" } => payout.status !== "confirmed")
			.map((payout) => ({
				payer: names.get(payout.payerId) ?? byId.get(payout.payerId)?.twitchLogin ?? "?",
				recipient: names.get(payout.recipientId) ?? byId.get(payout.recipientId)?.twitchLogin ?? "?",
				channel: payout.channel,
				status: payout.status,
			}))
			.sort((a, b) => (a.status === b.status ? a.payer.localeCompare(b.payer, "de") : a.status === "open" ? -1 : 1)),
		tips: publicTips(tips, teams, winners.length ? { ids: winners.map((row) => row.team.id), elapsedMs: winners[0].elapsedMs } : null),
		feed: events
			.filter((event) => event.kind === "challenge-ended" || (event.teamId && teamName.has(event.teamId)))
			.map((event) => ({
				at: event.at,
				team: event.teamId ? (teamName.get(event.teamId) ?? "") : "",
				text: feedText(event.kind, event.gameId ? gameTitle(event.teamId, event.gameId) : undefined),
			})),
	};
}
