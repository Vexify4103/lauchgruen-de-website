"use client";

import { useEffect } from "react";

const RELOAD_KEY = "chunk-reload-at";
const RELOAD_PAUSE_MS = 60_000;

/** After a deploy, an open or cached page asks for script files that no longer exist. */
export function isMissingChunk(error: { name?: string; message?: string }): boolean {
	return error.name === "ChunkLoadError" || /loading (css )?chunk|failed to load chunk|dynamically imported module|importing a module script failed/i.test(error.message ?? "");
}

/**
 * Error page body. Missing script files after a deploy reload the page once by themselves; the pause
 * stops a loop when the files are really gone. "Neu laden" always loads the whole page, because a
 * retry inside React would keep the old scripts.
 */
export function ErrorScreen({ error, title, children, showDetails = false }: { error: Error & { digest?: string }; title: string; children: string; showDetails?: boolean }) {
	useEffect(() => {
		console.error("[page error]", error);
		if (!isMissingChunk(error)) return;
		try {
			const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
			if (Date.now() - last < RELOAD_PAUSE_MS) return;
			sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
		} catch {
			return; // Without storage there is no loop guard: leave it to the button.
		}
		window.location.reload();
	}, [error]);

	return (
		<div className="mx-auto grid min-h-[65vh] w-full max-w-2xl content-center gap-5 px-6 py-16">
			<h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-[var(--text)]">{title}</h1>
			<p className="max-w-[60ch] leading-7 text-[var(--muted)]">{children}</p>
			<button type="button" onClick={() => window.location.reload()} className="button primary justify-self-start">
				Neu laden
			</button>
			{showDetails ? (
				<details className="text-sm text-[var(--muted)]">
					<summary className="cursor-pointer font-bold">Technische Details</summary>
					<pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-xl bg-[var(--panel-solid)] p-4 text-xs leading-5 text-[var(--text)]">
						{[`${error.name}: ${error.message}`, error.digest ? `Digest: ${error.digest}` : null, error.stack?.split("\n").slice(1, 7).join("\n")]
							.filter(Boolean)
							.join("\n")}
					</pre>
				</details>
			) : null}
		</div>
	);
}
