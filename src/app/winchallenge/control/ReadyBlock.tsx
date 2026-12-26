import { missingChecks, type ReadyCheck } from "@/lib/winchallenge/readiness";

/** "Bin ich bereit?" before the start. The hint only shows for open points. */
export function ReadyBlock({ checks }: { checks: ReadyCheck[] }) {
	if (checks.length === 0) return null;
	const missing = missingChecks(checks).length;
	const unknown = missing === 0 && checks.some((check) => check.ok === null);
	return (
		<section className="wc-block">
			<h2 className="wc-block-title">Bin ich bereit?</h2>
			<p className="mt-2 text-[var(--muted)]">
				{unknown
					? "Ein Punkt lässt sich gerade nicht prüfen."
					: missing === 0
						? "Bei dir passt alles Wichtige."
						: missing === 1
							? "Ein Punkt fehlt dir noch."
							: `${missing} Punkte fehlen dir noch.`}
			</p>
			<ul className="wc-tasks">
				{checks.map((check) => (
					<li key={check.id} data-state={check.ok ? "done" : "open"}>
						<span className="wc-task-mark" aria-hidden="true">
							{check.ok ? "✓" : ""}
						</span>
						<div className="wc-task-text">
							<strong>
								{check.label}
								<span className="sr-only">{check.ok ? " (erledigt)" : check.ok === null ? " (unbekannt)" : " (offen)"}</span>
							</strong>
							{check.ok ? null : <span>{check.hint}</span>}
						</div>
						{!check.ok && check.id === "sub" ? (
							<a href="/winchallenge/mitmachen" className="button small ghost">
								Kanal ändern
							</a>
						) : null}
						{!check.ok && check.id === "tracking" ? (
							<a href="/api/twitch/connect?purpose=subs&from=winchallenge-control" className="button small ghost">
								Sub-Erkennung einschalten
							</a>
						) : null}
						{!check.ok && check.id === "twitch" ? (
							<a href="/api/twitch/connect?from=winchallenge" className="button small ghost">
								Verknüpfen
							</a>
						) : null}
					</li>
				))}
			</ul>
		</section>
	);
}
