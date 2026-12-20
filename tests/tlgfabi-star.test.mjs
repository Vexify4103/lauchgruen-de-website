import assert from "node:assert/strict";
import test from "node:test";
import { championLabel, starMood } from "../src/components/obs/tlgfabi/star-forger/star-labels.ts";
import { azChallengePath } from "../src/lib/az-challenge.ts";

const games = (...wins) => wins.map((win) => ({ win }));

test("champion ids from match data become display names", () => {
	assert.equal(championLabel("AurelionSol"), "Aurelion Sol");
	assert.equal(championLabel("JarvanIV"), "Jarvan IV");
	assert.equal(championLabel("MonkeyKing"), "Wukong");
	assert.equal(championLabel("KSante"), "K'Sante");
	assert.equal(championLabel("Ahri"), "Ahri");
});

test("the mood line collects stardust up to the third win", () => {
	assert.equal(starMood([]).label, "Noch kein Spiel");
	assert.equal(starMood(games(true, false)).label, "Sternenstaub 1/3");
	assert.equal(starMood(games(true, true, false)).label, "Sternenstaub 2/3");
	assert.equal(starMood(games(true, true, true, false)).label, "3 Siege in Folge");
	assert.equal(starMood(games(true, true, true, true, true)).label, "5+ Siege in Folge");
	assert.equal(starMood(games(false, true)).label, "Sternenstaub 0/3");
	assert.equal(starMood(games(false, false, true)).label, "2 Niederlagen in Folge");
});

test("the A-Z overlay polls its own URL, not the rank overlay's", () => {
	assert.equal(azChallengePath("tlgfabi"), "tlgfabi-az");
});
