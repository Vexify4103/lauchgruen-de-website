import assert from "node:assert/strict";
import test from "node:test";
import { hiddenOutsideLeague } from "../src/components/obs/shared/visibility.ts";

test("streamer overlays hide only while live in another category", () => {
	assert.equal(hiddenOutsideLeague({ online: false, leagueLive: false }), false);
	assert.equal(hiddenOutsideLeague({ online: true, leagueLive: true }), false);
	assert.equal(hiddenOutsideLeague({ online: true, leagueLive: false }), true);
});
