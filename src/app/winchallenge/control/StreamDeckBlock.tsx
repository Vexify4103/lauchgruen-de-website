"use client";

import { useState } from "react";
import type { DeckKeyInfo } from "@/lib/winchallenge/extras";
import { Message } from "../parts";
import { formatDateTime, winFetch } from "../win-api";

const PLUGIN_URL = "/winchallenge/lauchgruen-win-challenge.streamDeckPlugin";

/**
 * Connects the Stream Deck plugin with a personal key. The key is never written on the page, because players
 * often set this up while they stream.
 */
export function StreamDeckBlock({ info, reload }: { info: DeckKeyInfo | null; reload: () => Promise<void> }) {
	const [key, setKey] = useState<string | null>(null);
	const [message, setMessage] = useState<{ text: string; danger?: boolean } | null>(null);
	const [busy, setBusy] = useState(false);

	async function copy(value: string) {
		try {
			await navigator.clipboard.writeText(value);
			setMessage({ text: "Schlüssel kopiert. Füge ihn jetzt im Stream Deck ein." });
		} catch {
			setMessage({ text: "Kopieren hat nicht geklappt. Drück nochmal auf „Schlüssel kopieren“.", danger: true });
		}
	}

	async function run(task: () => Promise<void>) {
		setBusy(true);
		setMessage(null);
		try {
			await task();
			await reload();
		} catch (cause) {
			setMessage({ text: cause instanceof Error ? cause.message : "Das hat nicht geklappt.", danger: true });
		} finally {
			setBusy(false);
		}
	}

	const create = () =>
		run(async () => {
			const created = await winFetch<{ key: string }>("/api/winchallenge/deck-key", { method: "POST" });
			setKey(created.key);
			await copy(created.key);
		});

	return (
		<section className="wc-block">
			<h2 className="wc-block-title">Stream Deck</h2>
			<p className="mt-2 max-w-[65ch] text-[var(--muted)]">
				Zähler, Reset und Pause per Tastendruck, ohne die Website zu öffnen. Nur für Windows. Jeder im Team braucht seinen eigenen Schlüssel. Gib ihn niemandem, denn damit
				kann man euer Team steuern.
			</p>
			<div aria-live="polite" className="wc-messages mt-4">
				{message ? <Message tone={message.danger ? "danger" : undefined}>{message.text}</Message> : null}
			</div>
			<ul className="wc-rows">
				<li>
					<span>1. Plugin herunterladen und doppelklicken</span>
					<a href={PLUGIN_URL} download className="button small ghost">
						Plugin laden
					</a>
				</li>
				<li>
					<span>
						2. Schlüssel erstellen
						{info ? (
							<small className="block text-[var(--muted)]">
								Erstellt {formatDateTime(info.createdAt)}, {info.lastUsedAt ? `zuletzt benutzt ${formatDateTime(info.lastUsedAt)}` : "noch nie benutzt"}
							</small>
						) : null}
					</span>
					<span className="flex flex-wrap gap-2">
						{key ? (
							<button type="button" className="button small" onClick={() => void copy(key)}>
								Schlüssel kopieren
							</button>
						) : null}
						{info ? (
							<button
								type="button"
								className="button small ghost"
								disabled={busy}
								onClick={() => {
									if (!window.confirm("Schlüssel löschen? Dein Stream Deck kann das Team dann nicht mehr steuern.")) return;
									void run(async () => {
										await winFetch("/api/winchallenge/deck-key", { method: "DELETE" });
										setKey(null);
										setMessage({ text: "Schlüssel gelöscht." });
									});
								}}
							>
								Löschen
							</button>
						) : null}
						<button
							type="button"
							className="button small ghost"
							disabled={busy}
							onClick={() => {
								if (!info || window.confirm("Neuen Schlüssel erstellen? Der alte funktioniert dann nicht mehr.")) void create();
							}}
						>
							{info ? "Neu erstellen" : "Erstellen und kopieren"}
						</button>
					</span>
				</li>
				<li>
					<span>3. Im Stream Deck eine Taste aus „Lauchgruen Win Challenge“ hinzufügen und den Schlüssel dort einmal einfügen</span>
				</li>
				<li>
					<span>4. Mit „Spiel wechseln“ auswählen, was ihr gerade spielt. „Sieg“, „Zurück“ und „Reset“ gelten dann für dieses Spiel.</span>
				</li>
			</ul>
		</section>
	);
}
