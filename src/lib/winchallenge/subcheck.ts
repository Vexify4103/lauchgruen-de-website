/**
 * Automatic sub check (plan §9). A channel owner connects their Twitch account once with
 * `channel:read:subscriptions`. The site then reads that channel's subscriber list and confirms every
 * open payout whose payer gifted a sub on it. Tokens stay server-side in `winchallenge_sub_channels`
 * and are never sent to a client.
 *
 * Limits: Twitch lists current subs only (gifts drop off after about a month), anonymous gifts carry
 * no gifter, and old gifts are only told apart when the
 * channel was connected before the end (`rememberOldGifts`).
 */
import { getDb } from "@/lib/mongo";
import { listTwitchLinksForDiscordIds } from "@/lib/tournament-storage";
import { getVisibleChallenge, listParticipants, listPayouts, setPayoutStatus } from "@/lib/winchallenge/store";
import { giftKey, matchGifts, type TwitchSub } from "@/lib/winchallenge/subs";
import type { WinChallenge, WinParticipant } from "@/lib/winchallenge/types";

const SUB_CHANNELS = "winchallenge_sub_channels";
export const SUB_SCOPE = "channel:read:subscriptions";
export const SUB_CHECK_ACTOR = "Twitch";
const THROTTLE_MS = 15_000;
/** Background checks from page loads read a channel at most once a minute. */
const AUTO_THROTTLE_MS = 60_000;
const TWITCH_TIMEOUT_MS = 10_000;

type SubChannelDoc = {
	_id: string; // Twitch user id
	login: string;
	discordId: string;
	accessToken: string;
	refreshToken: string;
	expiresAt: string;
	connectedAt: string;
	updatedAt: string;
	lastCheckAt?: string;
	lastError?: string | null;
	/** Players' gifts that already existed before the end of this challenge. */
	oldGifts?: { challengeId: string; at: string; keys: string[] };
};

/** What clients may see about a connected channel. No tokens. */
export type SubChannelInfo = { login: string; connectedAt: string; lastCheckAt: string | null; lastError: string | null };

export type SubCheckResult = {
	confirmedIds: string[];
	channels: { login: string; state: "ok" | "not-connected" | "skipped" | "error"; error?: string }[];
};

async function channels() {
	return (await getDb()).collection<SubChannelDoc>(SUB_CHANNELS);
}

/** Local test runs can point the Twitch calls at a fake server. Never honoured in production builds. */
function twitchBase(): { api: string; auth: string } {
	const fake = process.env.NODE_ENV !== "production" ? process.env.WINCHALLENGE_FAKE_TWITCH_URL?.trim() : undefined;
	if (fake) return { api: `${fake}/helix`, auth: `${fake}/oauth2` };
	return { api: "https://api.twitch.tv/helix", auth: "https://id.twitch.tv/oauth2" };
}

function clientCredentials() {
	if (twitchBase().api.startsWith("http://")) return { id: "fake-client", secret: "fake-secret" };
	const id = process.env.TWITCH_CLIENT_ID?.trim();
	const secret = process.env.TWITCH_CLIENT_SECRET?.trim();
	if (!id || !secret) throw new Error("TWITCH_CLIENT_ID oder TWITCH_CLIENT_SECRET fehlt.");
	return { id, secret };
}

export async function saveSubChannel(input: {
	twitchUserId: string;
	login: string;
	discordId: string;
	accessToken: string;
	refreshToken: string;
	expiresIn: number;
}): Promise<void> {
	const now = new Date();
	await (
		await channels()
	).updateOne(
		{ _id: input.twitchUserId },
		{
			$set: {
				login: input.login.toLowerCase(),
				discordId: input.discordId,
				accessToken: input.accessToken,
				refreshToken: input.refreshToken,
				expiresAt: new Date(now.getTime() + input.expiresIn * 1000).toISOString(),
				connectedAt: now.toISOString(),
				updatedAt: now.toISOString(),
				lastError: null,
			},
		},
		{ upsert: true }
	);
}

export async function listSubChannels(logins: string[]): Promise<SubChannelInfo[]> {
	if (logins.length === 0) return [];
	const docs = await (await channels()).find({ login: { $in: logins.map((login) => login.toLowerCase()) } }).toArray();
	return docs.map((doc) => ({ login: doc.login, connectedAt: doc.connectedAt, lastCheckAt: doc.lastCheckAt ?? null, lastError: doc.lastError ?? null }));
}

async function refreshToken(doc: SubChannelDoc): Promise<string> {
	const { id, secret } = clientCredentials();
	const response = await fetch(`${twitchBase().auth}/token`, {
		method: "POST",
		body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: "refresh_token", refresh_token: doc.refreshToken }),
		cache: "no-store",
		signal: AbortSignal.timeout(TWITCH_TIMEOUT_MS),
	});
	if (!response.ok) throw new Error("Twitch-Verbindung abgelaufen. Bitte Kanal neu verbinden.");
	const json = (await response.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
	if (!json.access_token) throw new Error("Twitch-Verbindung abgelaufen. Bitte Kanal neu verbinden.");
	const now = Date.now();
	doc.accessToken = json.access_token;
	doc.refreshToken = json.refresh_token ?? doc.refreshToken;
	doc.expiresAt = new Date(now + (json.expires_in ?? 3600) * 1000).toISOString();
	await (
		await channels()
	).updateOne({ _id: doc._id }, { $set: { accessToken: doc.accessToken, refreshToken: doc.refreshToken, expiresAt: doc.expiresAt, updatedAt: new Date(now).toISOString() } });
	return doc.accessToken;
}

async function fetchSubs(doc: SubChannelDoc): Promise<TwitchSub[]> {
	const { id } = clientCredentials();
	let token = new Date(doc.expiresAt).getTime() - Date.now() < 60_000 ? await refreshToken(doc) : doc.accessToken;
	let refreshed = false;
	const subs: TwitchSub[] = [];
	let cursor: string | undefined;
	for (let page = 0; page < 50; page++) {
		const params = new URLSearchParams({ broadcaster_id: doc._id, first: "100" });
		if (cursor) params.set("after", cursor);
		const response = await fetch(`${twitchBase().api}/subscriptions?${params}`, {
			headers: { Authorization: `Bearer ${token}`, "Client-Id": id },
			cache: "no-store",
			signal: AbortSignal.timeout(TWITCH_TIMEOUT_MS),
		});
		if (response.status === 401 && !refreshed) {
			refreshed = true;
			token = await refreshToken(doc);
			page--;
			continue;
		}
		if (!response.ok) {
			const body = (await response.json().catch(() => null)) as { message?: string } | null;
			throw new Error(`Twitch: ${body?.message || `Fehler ${response.status}`}`);
		}
		const json = (await response.json()) as { data?: TwitchSub[]; pagination?: { cursor?: string } };
		subs.push(...(json.data ?? []).map((entry) => ({ user_id: entry.user_id, gifter_id: entry.gifter_id ?? "", is_gift: Boolean(entry.is_gift) })));
		cursor = json.pagination?.cursor;
		if (!cursor || !json.data?.length) break;
	}
	return subs;
}

/** Twitch user ids a payer may have gifted from: the id stored at sign-up and the currently linked one. */
async function payerTwitchIds(participants: WinParticipant[]): Promise<Map<string, Set<string>>> {
	const links = await listTwitchLinksForDiscordIds(participants.map((participant) => participant.discordId)).catch(() => []);
	const byDiscord = new Map(links.map((link) => [link.discordId, link.twitchUserId]));
	return new Map(
		participants.map((participant) => [
			participant.id,
			new Set([participant.twitchId, byDiscord.get(participant.discordId)].filter((value): value is string => Boolean(value))),
		])
	);
}

/**
 * Remembers the players' gifts that exist right now, so an older gift never pays for this challenge.
 * Runs when a channel is connected and again just before the end. Without an answer the earlier list stays. Never throws.
 */
export async function rememberOldGifts(challenge: WinChallenge, logins: string[]): Promise<void> {
	if (challenge.status !== "open") return;
	try {
		const collection = await channels();
		const [docs, ids] = await Promise.all([
			collection.find({ login: { $in: logins.map((login) => login.toLowerCase()) } }).toArray(),
			payerTwitchIds(await listParticipants(challenge.id)),
		]);
		const players = new Set([...ids.values()].flatMap((entry) => [...entry]));
		await Promise.all(
			docs.map(async (doc) => {
				try {
					const keys = (await fetchSubs(doc)).filter((sub) => sub.is_gift && players.has(sub.gifter_id)).map(giftKey);
					await collection.updateOne({ _id: doc._id }, { $set: { oldGifts: { challengeId: challenge.id, at: new Date().toISOString(), keys }, lastError: null } });
				} catch (error) {
					console.error("[winchallenge] old gifts could not be read:", doc.login, error);
					await collection.updateOne({ _id: doc._id }, { $set: { lastError: error instanceof Error ? error.message : "Prüfung fehlgeschlagen." } });
				}
			})
		);
	} catch (error) {
		console.error("[winchallenge] old gifts could not be saved:", error);
	}
}

/**
 * Reads the subscriber lists of connected payout channels and confirms the payouts they prove.
 * Without `force`, a channel checked in the last 15 seconds is skipped.
 */
export async function checkSubs(challenge: WinChallenge, options: { channels?: string[]; force?: boolean; throttleMs?: number } = {}): Promise<SubCheckResult> {
	const only = options.channels?.map((channel) => channel.toLowerCase());
	const payouts = (await listPayouts(challenge.id)).filter((payout) => payout.status !== "confirmed" && (!only || only.includes(payout.channel.toLowerCase())));
	const result: SubCheckResult = { confirmedIds: [], channels: [] };
	if (payouts.length === 0) return result;

	const logins = [...new Set(payouts.map((payout) => payout.channel.toLowerCase()))];
	const docs = new Map((await (await channels()).find({ login: { $in: logins } }).toArray()).map((doc) => [doc.login, doc]));
	const subsByChannel = new Map<string, TwitchSub[]>();
	const oldGifts = new Map<string, Set<string>>();
	for (const login of logins) {
		const doc = docs.get(login);
		if (!doc) {
			result.channels.push({ login, state: "not-connected" });
			continue;
		}
		if (!options.force && doc.lastCheckAt && Date.now() - new Date(doc.lastCheckAt).getTime() < (options.throttleMs ?? THROTTLE_MS)) {
			result.channels.push({ login, state: "skipped" });
			continue;
		}
		const lastCheckAt = new Date().toISOString();
		try {
			const subs = await fetchSubs(doc);
			subsByChannel.set(login, subs);
			const old = doc.oldGifts?.challengeId === challenge.id ? doc.oldGifts : null;
			// An old gift that ran out leaves the list, so the same person can be gifted again and it counts.
			const current = new Set(subs.map(giftKey));
			const keys = old?.keys.filter((key) => current.has(key)) ?? [];
			oldGifts.set(login, new Set(keys));
			await (
				await channels()
			).updateOne({ _id: doc._id }, { $set: { lastCheckAt, lastError: null, ...(old && keys.length < old.keys.length ? { oldGifts: { ...old, keys } } : {}) } });
			result.channels.push({ login, state: "ok" });
		} catch (error) {
			const message = error instanceof Error ? error.message : "Prüfung fehlgeschlagen.";
			await (await channels()).updateOne({ _id: doc._id }, { $set: { lastCheckAt, lastError: message } });
			result.channels.push({ login, state: "error", error: message });
		}
	}
	if (subsByChannel.size === 0) return result;

	const ids = await payerTwitchIds(await listParticipants(challenge.id));
	for (const payoutId of matchGifts(payouts, ids, subsByChannel, oldGifts)) {
		const updated = await setPayoutStatus({ payoutId, challengeId: challenge.id, status: "confirmed", allowedFrom: ["open", "paid"], actor: SUB_CHECK_ACTOR });
		if (updated) result.confirmedIds.push(payoutId);
	}
	return result;
}

const auto = globalThis as unknown as { __winAutoSubCheck?: Promise<void> };

/**
 * Check run by page loads (leaderboard, Einsatz) after the end, so nobody has to press a button.
 * One run per process at a time; channels are read at most once a minute. Never throws.
 */
export async function autoCheckSubs(): Promise<void> {
	auto.__winAutoSubCheck ??= (async () => {
		const challenge = await getVisibleChallenge();
		if (!challenge || challenge.status === "open") return;
		await checkSubs(challenge, { throttleMs: AUTO_THROTTLE_MS });
	})()
		.catch((error) => console.error("[winchallenge] automatic sub check failed:", error))
		.finally(() => {
			auto.__winAutoSubCheck = undefined;
		});
	await auto.__winAutoSubCheck;
}
