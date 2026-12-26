/**
 * Small Win Challenge collections next to the main store: Stream Deck keys, opened overlays, viewer guesses and
 * Discord settings. Every document has a natural `_id`, so no extra index is needed. Kept off the team and challenge
 * documents on purpose: team writes replace the whole document, and players receive the whole challenge.
 */
import { createHash, randomBytes } from "node:crypto";
import { getDb } from "@/lib/mongo";
import type { WinTip } from "@/lib/winchallenge/tips";
import type { WinTeam } from "@/lib/winchallenge/types";

const DECK_KEYS = "winchallenge_deck_keys";
const OVERLAYS = "winchallenge_overlay_seen";
const TIPS = "winchallenge_tips";
const NOTIFY = "winchallenge_notify";
const SENT = "winchallenge_notify_sent";

/* ------------------------------------------------------------------ Stream Deck keys */

/** One key per player (`_id` = Discord id). Only the hash is stored; the key itself is shown once. */
type DeckKeyDoc = {
	_id: string;
	hash: string;
	name: string;
	createdAt: string;
	lastUsedAt?: string;
	/** Key test on the website: until then the next press is caught instead of counted. */
	testStartedAt?: string;
	testUntil?: string;
	testPress?: DeckTestPress;
};
export type DeckTestPress = { action: string; game: string | null };
/** `connected`: the plugin asked for the team since the test began. */
export type DeckTest = { waiting: boolean; connected: boolean; press: DeckTestPress | null };
export type DeckKeyInfo = { createdAt: string; lastUsedAt: string | null };

const DECK_KEY = /^lgd_[A-Za-z0-9_-]{43}$/;
const LAST_USED_STEP_MS = 60_000;
const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** Creates a key and replaces the previous one, which stops working. */
export async function createDeckKey(discordId: string, name: string): Promise<string> {
	const key = `lgd_${randomBytes(32).toString("base64url")}`;
	const collection = (await getDb()).collection<DeckKeyDoc>(DECK_KEYS);
	await collection.replaceOne({ _id: discordId }, { hash: hashKey(key), name, createdAt: new Date().toISOString() }, { upsert: true });
	return key;
}

export async function revokeDeckKey(discordId: string): Promise<void> {
	await (await getDb()).collection<DeckKeyDoc>(DECK_KEYS).deleteOne({ _id: discordId });
}

export async function deckKeyInfos(discordIds: string[]): Promise<Map<string, DeckKeyInfo>> {
	const docs = await (
		await getDb()
	)
		.collection<DeckKeyDoc>(DECK_KEYS)
		.find({ _id: { $in: discordIds } })
		.toArray();
	return new Map(docs.map((doc) => [doc._id, { createdAt: doc.createdAt, lastUsedAt: doc.lastUsedAt ?? null }]));
}

/** Player behind an `Authorization: Bearer` header, or null. */
export async function deckUser(request: Request): Promise<{ discordId: string; name: string } | null> {
	const key = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
	if (!DECK_KEY.test(key)) return null;
	const collection = (await getDb()).collection<DeckKeyDoc>(DECK_KEYS);
	const doc = await collection.findOne({ hash: hashKey(key) });
	if (!doc) return null;
	const testing = (doc.testUntil ?? "") > new Date().toISOString();
	if (testing || !doc.lastUsedAt || Date.now() - Date.parse(doc.lastUsedAt) > LAST_USED_STEP_MS) {
		await collection.updateOne({ _id: doc._id, hash: doc.hash }, { $set: { lastUsedAt: new Date().toISOString() } });
	}
	return { discordId: doc._id, name: doc.name };
}

const TEST_MS = 60_000;

/** False without a key. */
export async function startDeckTest(discordId: string): Promise<boolean> {
	const now = Date.now();
	const result = await (await getDb())
		.collection<DeckKeyDoc>(DECK_KEYS)
		.updateOne({ _id: discordId }, { $set: { testStartedAt: new Date(now).toISOString(), testUntil: new Date(now + TEST_MS).toISOString() }, $unset: { testPress: "" } });
	return result.matchedCount === 1;
}

export async function stopDeckTest(discordId: string): Promise<void> {
	await (await getDb()).collection<DeckKeyDoc>(DECK_KEYS).updateOne({ _id: discordId }, { $unset: { testUntil: "", testStartedAt: "", testPress: "" } });
}

/** Takes exactly one press while a test waits, so a forgotten test never swallows a second one. */
export async function catchDeckTest(discordId: string, press: DeckTestPress): Promise<boolean> {
	const result = await (await getDb())
		.collection<DeckKeyDoc>(DECK_KEYS)
		.updateOne({ _id: discordId, testUntil: { $gt: new Date().toISOString() } }, { $set: { testPress: press }, $unset: { testUntil: "" } });
	return result.modifiedCount === 1;
}

export async function readDeckTest(discordId: string): Promise<DeckTest> {
	const doc = await (await getDb()).collection<DeckKeyDoc>(DECK_KEYS).findOne({ _id: discordId });
	return {
		waiting: (doc?.testUntil ?? "") > new Date().toISOString(),
		connected: Boolean(doc?.testStartedAt && doc.lastUsedAt && doc.lastUsedAt >= doc.testStartedAt),
		press: doc?.testPress ?? null,
	};
}

/* ------------------------------------------------------------------ opened overlays */

type OverlayDoc = { _id: string; challengeSlug: string; teamSlug: string; at: string };
const g = globalThis as unknown as { __winOverlaySeen?: Map<string, number> };
const SEEN_STEP_MS = 10 * 60_000;

/** Remembers that a team's overlay ran in a streaming program. Overlays poll every 2 s, so writes are rare on purpose. */
export async function markOverlaySeen(challengeSlug: string, teamSlug: string): Promise<void> {
	const seen = (g.__winOverlaySeen ??= new Map());
	const id = `${challengeSlug}:${teamSlug}`;
	if (Date.now() - (seen.get(id) ?? 0) < SEEN_STEP_MS) return;
	seen.set(id, Date.now());
	try {
		await (await getDb()).collection<OverlayDoc>(OVERLAYS).updateOne({ _id: id }, { $set: { challengeSlug, teamSlug, at: new Date().toISOString() } }, { upsert: true });
	} catch (error) {
		seen.delete(id);
		throw error;
	}
}

/** Ids of teams whose overlay was opened. Entries older than the team belong to an earlier challenge with the same name. */
export async function teamsWithOverlay(challengeSlug: string, teams: Pick<WinTeam, "id" | "slug" | "createdAt">[]): Promise<Set<string>> {
	const docs = await (await getDb()).collection<OverlayDoc>(OVERLAYS).find({ challengeSlug }).toArray();
	const at = new Map(docs.map((doc) => [doc.teamSlug, doc.at]));
	return new Set(teams.filter((team) => (at.get(team.slug) ?? "") >= team.createdAt).map((team) => team.id));
}

/* ------------------------------------------------------------------ viewer guesses */

type TipDoc = WinTip & { _id: string };
const tipId = (challengeId: string, discordId: string) => `${challengeId}:${discordId}`;

export async function saveTip(tip: WinTip): Promise<void> {
	await (await getDb()).collection<TipDoc>(TIPS).replaceOne({ _id: tipId(tip.challengeId, tip.discordId) }, tip, { upsert: true });
}

export async function deleteTip(challengeId: string, discordId: string): Promise<void> {
	await (await getDb()).collection<TipDoc>(TIPS).deleteOne({ _id: tipId(challengeId, discordId) });
}

export async function getTip(challengeId: string, discordId: string): Promise<WinTip | null> {
	return (await getDb()).collection<TipDoc>(TIPS).findOne({ _id: tipId(challengeId, discordId) });
}

export async function listTips(challengeId: string): Promise<WinTip[]> {
	return (await getDb()).collection<TipDoc>(TIPS).find({ challengeId }).toArray();
}

/* ------------------------------------------------------------------ Discord settings */

/** Both switches are off until an admin turns them on. Choosing a channel alone sends nothing. */
export type NotifySettings = { channelId: string; posts: boolean; dms: boolean };
type NotifyDoc = NotifySettings & { _id: string; updatedAt: string; updatedBy: string };

export async function getNotifySettings(challengeId: string): Promise<NotifySettings> {
	const doc = await (await getDb()).collection<NotifyDoc>(NOTIFY).findOne({ _id: challengeId });
	return { channelId: doc?.channelId ?? "", posts: doc?.posts ?? false, dms: doc?.dms ?? false };
}

export async function saveNotifySettings(challengeId: string, settings: NotifySettings, actor: string): Promise<void> {
	await (await getDb())
		.collection<NotifyDoc>(NOTIFY)
		.updateOne({ _id: challengeId }, { $set: { ...settings, updatedAt: new Date().toISOString(), updatedBy: actor } }, { upsert: true });
}

/** True for exactly one caller per key. */
export async function claimNotice(key: string): Promise<boolean> {
	try {
		await (await getDb()).collection<{ _id: string; at: string }>(SENT).insertOne({ _id: key, at: new Date().toISOString() });
		return true;
	} catch (error) {
		if ((error as { code?: number }).code === 11000) return false;
		throw error;
	}
}

export async function releaseNotice(key: string): Promise<void> {
	await (await getDb()).collection<{ _id: string }>(SENT).deleteOne({ _id: key });
}
