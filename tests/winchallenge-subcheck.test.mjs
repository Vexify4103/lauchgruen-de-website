import assert from "node:assert/strict";
import test from "node:test";
import { matchGifts } from "../src/lib/winchallenge/subs.ts";

const payout = (id, payerId, channel, status = "open") => ({ id, payerId, channel, status });
const ids = new Map([
	["p1", new Set(["tw1"])],
	["p2", new Set(["tw2", "tw2-old"])],
]);
const gift = (gifter, user) => ({ user_id: user, gifter_id: gifter, is_gift: true });

test("matchGifts confirms a payout gifted by the payer on its channel", () => {
	const subs = new Map([["winner", [gift("tw1", "viewer1")]]]);
	assert.deepEqual(matchGifts([payout("a", "p1", "Winner")], ids, subs), ["a"]);
});

test("matchGifts accepts the payer's older Twitch id", () => {
	const subs = new Map([["winner", [gift("tw2-old", "viewer1")]]]);
	assert.deepEqual(matchGifts([payout("a", "p2", "winner")], ids, subs), ["a"]);
});

test("matchGifts ignores anonymous gifts, own subs, other channels and confirmed payouts", () => {
	const subs = new Map([
		["winner", [{ user_id: "x", gifter_id: "", is_gift: true }, { user_id: "tw1", gifter_id: "", is_gift: false }]],
		["other", [gift("tw1", "viewer2")]],
	]);
	assert.deepEqual(matchGifts([payout("a", "p1", "winner")], ids, subs), []);
	assert.deepEqual(matchGifts([payout("b", "p1", "other", "confirmed")], ids, subs), []);
});

test("matchGifts counts one gifted sub for one payout only", () => {
	const subs = new Map([["winner", [gift("tw1", "viewer1")]]]);
	const both = [payout("a", "p1", "winner"), payout("b", "p1", "winner")];
	assert.deepEqual(matchGifts(both, ids, subs), ["a"]);
	subs.get("winner").push(gift("tw1", "viewer2"));
	assert.deepEqual(matchGifts(both, ids, subs), ["a", "b"]);
});

test("matchGifts skips channels that were not read", () => {
	assert.deepEqual(matchGifts([payout("a", "p1", "winner")], ids, new Map()), []);
});

import { resolvePayoutChannel, subChannelOf } from "../src/lib/winchallenge/subs.ts";

test("subChannelOf uses a named channel for subTarget channel", () => {
	const me = { id: "a", teamId: "t", twitchLogin: "me_tw", subTarget: "channel", subChannelLogin: "Friend_TV" };
	assert.equal(subChannelOf(me, [me], "lauchgruen"), "friend_tv");
	assert.equal(subChannelOf({ ...me, subChannelLogin: undefined }, [me], "lauchgruen"), "me_tw");
});

test("resolvePayoutChannel moves non-affiliate channels to the fallback", () => {
	const types = new Map([
		["aff", "affiliate"],
		["part", "partner"],
		["none", ""],
		["ghost", null],
	]);
	assert.deepEqual(resolvePayoutChannel("Aff", types, "lauchgruen"), { channel: "aff" });
	assert.deepEqual(resolvePayoutChannel("part", types, "lauchgruen"), { channel: "part" });
	assert.deepEqual(resolvePayoutChannel("none", types, "lauchgruen"), { channel: "lauchgruen", fallbackFrom: "none" });
	assert.deepEqual(resolvePayoutChannel("ghost", types, "lauchgruen"), { channel: "lauchgruen", fallbackFrom: "ghost" });
	assert.deepEqual(resolvePayoutChannel("lauchgruen", types, "lauchgruen"), { channel: "lauchgruen" });
});

test("resolvePayoutChannel keeps the choice without Twitch data", () => {
	assert.deepEqual(resolvePayoutChannel("none", null, "lauchgruen"), { channel: "none" });
});

test("matchGifts ignores gifts from before the end, but counts a new one", () => {
	const old = new Map([["winner", new Set(["viewer1:tw1"])]]);
	const subs = new Map([["winner", [gift("tw1", "viewer1")]]]);
	assert.deepEqual(matchGifts([payout("a", "p1", "Winner")], ids, subs, old), []);
	subs.get("winner").push(gift("tw1", "viewer2"));
	assert.deepEqual(matchGifts([payout("a", "p1", "Winner")], ids, subs, old), ["a"]);
});
