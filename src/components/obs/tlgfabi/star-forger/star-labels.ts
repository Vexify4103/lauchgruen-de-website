import { DEMON_STREAK, winStreak, type OniGame } from "@/components/obs/akuma/oni/oni-tracker";

/** Wins in a row that bring down the sky: the tracker's streak reaction. */
export const SKYFALL_STREAK = DEMON_STREAK;
/** The API shows five games, so a longer streak can only be shown as "5+". */
export const VISIBLE_GAMES = 5;

// Match data names champions by id. Most ids only lack the spaces.
const CHAMPION_NAMES: Record<string, string> = {
	Belveth: "Bel'Veth",
	Chogath: "Cho'Gath",
	DrMundo: "Dr. Mundo",
	FiddleSticks: "Fiddlesticks",
	KSante: "K'Sante",
	Kaisa: "Kai'Sa",
	Khazix: "Kha'Zix",
	KogMaw: "Kog'Maw",
	Leblanc: "LeBlanc",
	MonkeyKing: "Wukong",
	RekSai: "Rek'Sai",
	Velkoz: "Vel'Koz",
};

/** "AurelionSol" from the match data as "Aurelion Sol". */
export function championLabel(id: string) {
	return CHAMPION_NAMES[id] ?? id.replace(/([a-z])([A-Z])/g, "$1 $2");
}

export function streakLabel(streak: number) {
	return streak >= VISIBLE_GAMES ? `${VISIBLE_GAMES}+` : String(streak);
}

/** Line under CS/min: stardust collected for the next big star, or how many losses in a row. */
export function starMood(games: Array<Pick<OniGame, "win">>): { label: string; tone: "gold" | "star" | "dusk" | "plain" } {
	if (!games.length) return { label: "Noch kein Spiel", tone: "plain" };
	const streak = winStreak(games);
	if (streak >= SKYFALL_STREAK) return { label: `${streakLabel(streak)} Siege in Folge`, tone: "gold" };
	if (streak > 0) return { label: `Sternenstaub ${streak}/${SKYFALL_STREAK}`, tone: "star" };
	const firstWin = games.findIndex((game) => game.win);
	const losses = firstWin === -1 ? games.length : firstWin;
	return { label: losses >= 2 ? `${streakLabel(losses)} Niederlagen in Folge` : `Sternenstaub 0/${SKYFALL_STREAK}`, tone: "dusk" };
}
