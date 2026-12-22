import assert from "node:assert/strict";
import test from "node:test";
import { strayAuthRequest } from "../src/lib/auth-stray-requests.ts";

test("GET requests that Auth.js can only fail on are stray", () => {
	assert.equal(strayAuthRequest("/api/auth/signin/discord", false), "signin");
	assert.equal(strayAuthRequest("/api/auth/signin/discord", true), "signin");
	assert.equal(strayAuthRequest("/api/auth/callback/discord", false), "callback");
});

test("working Auth.js routes are left alone", () => {
	assert.equal(strayAuthRequest("/api/auth/callback/discord", true), null);
	for (const path of ["signin", "signout", "session", "csrf", "providers", "error"]) assert.equal(strayAuthRequest(`/api/auth/${path}`, false), null);
});
