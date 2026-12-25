"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import {
	DEFAULT_FREEFORM_LAYOUT,
	FREEFORM_CANVAS,
	MODERN_FREEFORM_LAYOUT,
	FREEFORM_ELEMENT_TYPES,
	type CommunityOverlayConfig,
	type FreeformElementType,
	type FreeformOverlayElement,
} from "@/lib/community-overlay-config";
import { ColorField, Field, NumberField, Panel, Toggle } from "./controls";

const FREEFORM_ELEMENT_META: Record<FreeformElementType, { label: string; description: string }> = {
	identity: { label: "Spieler", description: "Riot-ID und Live-Zeit" },
	rank: { label: "Rang", description: "Tier, Division und LP" },
	session: { label: "Session", description: "Bilanz, Winrate und LP" },
	goal: { label: "Rangziel", description: "Dynamische Fortschrittsleiste" },
	history: { label: "Matchhistorie", description: "Bis zu 15 letzte Spiele" },
	liveGame: { label: "Live-Spiel", description: "Teilnehmer des aktuellen Games" },
};

type Layout = FreeformOverlayElement[];
const copyLayout = (layout: Layout) => layout.map((element) => ({ ...element }));

/** Layout editing with undo. Every change replaces the whole layout, so one step back is one entry. */
export function useFreeformEditor(config: CommunityOverlayConfig, setConfig: Dispatch<SetStateAction<CommunityOverlayConfig>>) {
	const [undoSteps, setUndoSteps] = useState<Layout[]>([]);
	const [redoSteps, setRedoSteps] = useState<Layout[]>([]);
	const [selected, select] = useState<FreeformElementType | null>(config.freeformLayout[0]?.type ?? null);
	const [grid, setGrid] = useState(true);
	const [snap, setSnap] = useState(true);
	const [safeArea, setSafeArea] = useState(true);
	const layout = config.freeformLayout;
	const startLayout = config.modernBlocks ? MODERN_FREEFORM_LAYOUT : DEFAULT_FREEFORM_LAYOUT;

	function commit(next: Layout, extra: Partial<CommunityOverlayConfig> = {}) {
		setUndoSteps((steps) => [...steps, copyLayout(layout)].slice(-40));
		setRedoSteps([]);
		setConfig((current) => ({ ...current, ...extra, freeformLayout: copyLayout(next) }));
	}

	function change(type: FreeformElementType, update: Partial<FreeformOverlayElement>) {
		commit(layout.map((element) => (element.type === type ? { ...element, ...update } : element)));
	}

	return {
		selected,
		select,
		grid,
		setGrid,
		snap,
		setSnap,
		safeArea,
		setSafeArea,
		canUndo: undoSteps.length > 0,
		canRedo: redoSteps.length > 0,
		commit,
		change,
		add(type: FreeformElementType) {
			select(type);
			if (layout.some((element) => element.type === type)) return;
			const template = startLayout.find((element) => element.type === type)!;
			const maxZ = Math.max(0, ...layout.map((element) => element.zIndex));
			commit([...layout, { ...template, zIndex: Math.min(20, maxZ + 1) }], {
				...(type === "goal" ? { showGoal: true } : {}),
				...(type === "liveGame" ? { showLiveGame: true } : {}),
			});
		},
		remove(type: FreeformElementType) {
			commit(layout.filter((element) => element.type !== type));
			select((current) => (current === type ? null : current));
		},
		reset() {
			commit(startLayout);
			select(startLayout[0].type);
		},
		undo() {
			const previous = undoSteps.at(-1);
			if (!previous) return;
			setRedoSteps((steps) => [...steps, copyLayout(layout)].slice(-40));
			setUndoSteps((steps) => steps.slice(0, -1));
			setConfig((current) => ({ ...current, freeformLayout: copyLayout(previous) }));
		},
		redo() {
			const next = redoSteps.at(-1);
			if (!next) return;
			setUndoSteps((steps) => [...steps, copyLayout(layout)].slice(-40));
			setRedoSteps((steps) => steps.slice(0, -1));
			setConfig((current) => ({ ...current, freeformLayout: copyLayout(next) }));
		},
		moveLayer(type: FreeformElementType, direction: "front" | "back") {
			const zValues = layout.map((element) => element.zIndex);
			change(type, { zIndex: direction === "front" ? Math.min(20, Math.max(...zValues) + 1) : Math.max(1, Math.min(...zValues) - 1) });
		},
		keepSafe(type: FreeformElementType) {
			const element = layout.find((entry) => entry.type === type);
			if (!element) return;
			const margin = 32;
			change(type, {
				x: Math.max(margin, Math.min(element.x, FREEFORM_CANVAS.width - element.width - margin)),
				y: Math.max(margin, Math.min(element.y, FREEFORM_CANVAS.height - element.height - margin)),
			});
		},
		/** For a newly loaded design: old undo steps belong to another layout. */
		clearHistory(first: FreeformElementType | null) {
			setUndoSteps([]);
			setRedoSteps([]);
			select(first);
		},
	};
}

export function FreeformPanel({ config, editor }: { config: CommunityOverlayConfig; editor: ReturnType<typeof useFreeformEditor> }) {
	const active = config.freeformLayout.find((element) => element.type === editor.selected) ?? null;
	return (
		<Panel title="Bausteine und Position" defaultOpen>
			<div className="grid grid-cols-2 gap-2">
				<button
					type="button"
					onClick={editor.undo}
					disabled={!editor.canUndo}
					className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-xs font-bold text-emerald-100/65 disabled:opacity-25"
				>
					Rückgängig
				</button>
				<button
					type="button"
					onClick={editor.redo}
					disabled={!editor.canRedo}
					className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-xs font-bold text-emerald-100/65 disabled:opacity-25"
				>
					Wiederholen
				</button>
			</div>
			<div className="grid gap-2 rounded-xl border border-white/8 bg-black/15 p-2">
				<Toggle label="20-Pixel-Raster" checked={editor.grid} onChange={editor.setGrid} />
				<Toggle label="Am Raster einrasten" checked={editor.snap} onChange={editor.setSnap} />
				<Toggle label="Safe Area anzeigen" checked={editor.safeArea} onChange={editor.setSafeArea} />
			</div>
			<div className="grid grid-cols-2 gap-2">
				{FREEFORM_ELEMENT_TYPES.map((type) => {
					const present = config.freeformLayout.some((element) => element.type === type);
					const selected = editor.selected === type;
					return (
						<button
							key={type}
							type="button"
							onClick={() => (present ? editor.select(type) : editor.add(type))}
							className={`rounded-xl border px-3 py-3 text-left transition ${selected ? "border-cyan-200/55 bg-cyan-200/[0.12]" : present ? "border-lime-200/18 bg-lime-200/[0.06] hover:border-lime-200/35" : "border-dashed border-white/12 bg-black/15 opacity-60 hover:opacity-100"}`}
						>
							<span className="block text-xs font-bold text-emerald-50">{FREEFORM_ELEMENT_META[type].label}</span>
							<span className="mt-1 block text-xs leading-4 text-[var(--muted)]">{present ? FREEFORM_ELEMENT_META[type].description : "+ Hinzufügen"}</span>
						</button>
					);
				})}
			</div>

			{active ? (
				<div className="rounded-2xl border border-cyan-100/12 bg-black/18 p-3">
					<div className="flex items-center justify-between gap-3">
						<div>
							<div className="text-xs font-bold text-cyan-100/42">Ausgewählt</div>
							<div className="mt-1 text-sm font-bold">{FREEFORM_ELEMENT_META[active.type].label}</div>
						</div>
						<button
							type="button"
							onClick={() => editor.remove(active.type)}
							className="rounded-lg border border-rose-200/18 bg-rose-300/[0.07] px-2.5 py-2 text-xs font-bold text-rose-100/75 transition hover:border-rose-200/35 hover:bg-rose-300/[0.12]"
						>
							Entfernen
						</button>
					</div>

					<div className="mt-4 grid grid-cols-2 gap-2">
						<NumberField label="X" value={active.x} min={0} max={FREEFORM_CANVAS.width - active.width} onChange={(value) => editor.change(active.type, { x: value })} />
						<NumberField
							label="Y"
							value={active.y}
							min={0}
							max={FREEFORM_CANVAS.height - active.height}
							onChange={(value) => editor.change(active.type, { y: value })}
						/>
						<NumberField
							label="Breite"
							value={active.width}
							min={150}
							max={FREEFORM_CANVAS.width - active.x}
							onChange={(value) => editor.change(active.type, { width: value })}
						/>
						<NumberField
							label="Höhe"
							value={active.height}
							min={72}
							max={FREEFORM_CANVAS.height - active.y}
							onChange={(value) => editor.change(active.type, { height: value })}
						/>
						<NumberField label="Ebene" value={active.zIndex} min={1} max={20} onChange={(value) => editor.change(active.type, { zIndex: value })} />
					</div>
					<div className="mt-3 grid grid-cols-3 gap-2">
						<button
							type="button"
							onClick={() => editor.moveLayer(active.type, "back")}
							className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-2 text-xs font-bold text-[var(--muted)]"
						>
							Nach hinten
						</button>
						<button
							type="button"
							onClick={() => editor.keepSafe(active.type)}
							className="rounded-xl border border-amber-200/14 bg-amber-200/[0.05] px-2 py-2 text-xs font-bold text-amber-100/65"
						>
							Safe Area
						</button>
						<button
							type="button"
							onClick={() => editor.moveLayer(active.type, "front")}
							className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-2 text-xs font-bold text-[var(--muted)]"
						>
							Nach vorne
						</button>
					</div>

					<div className="mt-4 grid grid-cols-2 gap-2">
						<ColorField label="Text" value={active.textColor || config.text} onChange={(value) => editor.change(active.type, { textColor: value })} />
						<ColorField label="Akzent" value={active.accentColor || config.primary} onChange={(value) => editor.change(active.type, { accentColor: value })} />
						<ColorField
							label="Hintergrund"
							value={active.backgroundColor || config.background}
							onChange={(value) => editor.change(active.type, { backgroundColor: value })}
						/>
						<ColorField label="Rand" value={active.borderColor || config.border} onChange={(value) => editor.change(active.type, { borderColor: value })} />
					</div>
					<div className="mt-3 grid gap-2">
						<Toggle label="Hintergrund" checked={active.showBackground} onChange={(value) => editor.change(active.type, { showBackground: value })} />
						<Toggle label="Rahmen" checked={active.showBorder} onChange={(value) => editor.change(active.type, { showBorder: value })} />
						{active.showBackground ? (
							<Field label="Deckkraft" hint={`${active.backgroundOpacity}%`}>
								<input
									type="range"
									min="0"
									max="100"
									value={active.backgroundOpacity}
									onChange={(event) => editor.change(active.type, { backgroundOpacity: Number(event.target.value) })}
									className="w-full accent-cyan-200"
								/>
							</Field>
						) : null}
					</div>
					<button
						type="button"
						onClick={() => editor.change(active.type, { textColor: "", accentColor: "", backgroundColor: "", borderColor: "" })}
						className="mt-3 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-bold text-[var(--muted)] transition hover:border-white/20 hover:text-emerald-50"
					>
						Globale Farben übernehmen
					</button>
				</div>
			) : (
				<div className="rounded-xl border border-dashed border-white/12 px-3 py-4 text-center text-xs leading-5 text-[var(--muted)]">
					Wähle einen Baustein aus oder füge einen hinzu.
				</div>
			)}

			<button
				type="button"
				onClick={editor.reset}
				className="w-full rounded-xl border border-amber-200/16 bg-amber-200/[0.05] px-3 py-2.5 text-xs font-bold text-amber-50/68 transition hover:border-amber-200/30 hover:bg-amber-200/[0.09]"
			>
				Standardlayout wiederherstellen
			</button>
		</Panel>
	);
}
