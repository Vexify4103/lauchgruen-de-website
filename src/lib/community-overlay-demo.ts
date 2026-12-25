import { championPool } from "@/lib/obs-session";
import type { CommunityObsGame, CommunityObsSnapshot } from "./community-obs";

/** Fixed moment for the example data, so server and browser draw the same picture. */
export const DEMO_OVERLAY_CLOCK = Date.UTC(2026, 11, 20, 20, 0, 0);

const CHAMPION_ICONS = "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons";
const at = (minutesAgo: number) => new Date(DEMO_OVERLAY_CLOCK - minutesAgo * 60_000).toISOString();

const GAMES: Array<[id: number, name: string, win: boolean, kda: string, badge: CommunityObsGame["badge"]]> = [
	[103, "Ahri", true, "11/2/9", "MVP"],
	[134, "Syndra", true, "8/3/7", null],
	[61, "Orianna", false, "4/5/11", "ACE"],
	[517, "Sylas", true, "9/4/6", null],
	[142, "Zoe", true, "7/1/12", null],
	[112, "Viktor", false, "3/6/5", null],
	[245, "Ekko", true, "12/5/4", "MVP"],
	[99, "Lux", false, "2/4/14", null],
	[4, "Twisted Fate", true, "5/3/16", null],
	[268, "Azir", true, "6/2/8", null],
	[7, "LeBlanc", false, "5/7/3", null],
	[84, "Akali", true, "10/4/5", null],
	[238, "Zed", true, "13/6/2", "MVP"],
	[8, "Vladimir", false, "4/4/6", null],
	[1, "Annie", true, "7/3/10", null],
];

const LIVE_CHAMPIONS: Array<[id: number, name: string]> = [
	[266, "Aatrox"],
	[64, "Lee Sin"],
	[103, "Ahri"],
	[145, "Kai'Sa"],
	[40, "Janna"],
	[86, "Garen"],
	[121, "Kha'Zix"],
	[157, "Yasuo"],
	[22, "Ashe"],
	[89, "Leona"],
];
const ROLES = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"] as const;

const RANK: NonNullable<CommunityObsSnapshot["rank"]> = {
	queueId: 420,
	queueLabel: "Ranked Solo/Duo",
	tier: "GRANDMASTER",
	division: "I",
	leaguePoints: 812,
	wins: 142,
	losses: 103,
	winRate: 58,
	label: "Grandmaster I",
	score: 3612,
	progressPercent: 100,
	nextLabel: "Challenger",
};

const DEMO_GAMES: CommunityObsGame[] = GAMES.map(([id, championName, win, kda, badge], index) => ({
	matchId: `demo-${index}`,
	championName,
	championIconUrl: `${CHAMPION_ICONS}/${id}.png`,
	win,
	kda,
	durationSeconds: 1680 + index * 37,
	creepScore: 214 + index * 3,
	goldEarned: 12_400 + index * 180,
	lpChange: null,
	badge,
	items: [],
	endedAt: at(20 + index * 36),
}));

/** The same 5 wins and 3 losses, spread over fewer champions, so the pool looks like a normal evening. */
const POOL_GAMES = DEMO_GAMES.slice(0, 8).map((game, index) => ({
	...game,
	...[DEMO_GAMES[0], DEMO_GAMES[0], DEMO_GAMES[1], DEMO_GAMES[0], DEMO_GAMES[4], DEMO_GAMES[0], DEMO_GAMES[1], DEMO_GAMES[2]].map(({ championName, championIconUrl }) => ({
		championName,
		championIconUrl,
	}))[index],
}));

/** Example player for the gallery. Needs no Riot or Twitch request. */
export const DEMO_OVERLAY_SNAPSHOT: CommunityObsSnapshot = {
	streamer: "lauchgruen",
	riotId: "Lauchgruen#EUW",
	accountId: "demo-overlay-account",
	region: "euw1",
	online: true,
	leagueLive: true,
	streamStartedAt: at(192),
	streamDurationSeconds: 192 * 60,
	rank: RANK,
	baselineRank: { ...RANK, leaguePoints: 771, score: 3571 },
	lpDelta: 41,
	lpDeltaAvailable: true,
	sessionWins: 5,
	sessionLosses: 3,
	games: DEMO_GAMES,
	champions: championPool(POOL_GAMES),
	lpHistory: [3571, 3553, 3573, 3556, 3577, 3596, 3577, 3594, 3612],
	profileIconUrl: "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/profile-icons/4568.jpg",
	liveGame: {
		gameLength: 754,
		observedAt: at(0),
		queueId: 420,
		queueLabel: "Ranked Solo/Duo",
		gameMode: "CLASSIC",
		participants: LIVE_CHAMPIONS.map(([id, name], index) => ({
			name,
			championName: name,
			championIconUrl: `${CHAMPION_ICONS}/${id}.png`,
			teamId: index < 5 ? 100 : 200,
			role: ROLES[index % ROLES.length],
			isTrackedPlayer: index === 2,
			streamer: null,
		})),
	},
	apexGoals: { grandmasterScore: 3300, challengerScore: 3900, rankOneScore: 4600 },
	updatedAt: at(0),
};
