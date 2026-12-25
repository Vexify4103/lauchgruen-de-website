import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/** Class names that a file styles on their own, without a parent selector. */
function ownClasses(file) {
	const css = readFileSync(new URL(`../src/app/${file}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
	const names = new Set();
	for (const [, selectors] of css.matchAll(/([^{};]+)\{/g)) {
		for (const selector of selectors.split(",")) {
			const name = selector.trim().match(/^\.([a-z][\w-]*)$/i)?.[1];
			if (name) names.add(name);
		}
	}
	return names;
}

// The clip page only gets a phone rule from the other file, on purpose.
const SHARED = new Set(["clip-toolbar"]);

test("the page style files do not style each other's classes", () => {
	const stage = ownClasses("stage.css");
	assert.ok(stage.has("stage"));
	assert.deepEqual(
		[...ownClasses("site-pages.css")].filter((name) => stage.has(name) && !SHARED.has(name)),
		[]
	);
});
