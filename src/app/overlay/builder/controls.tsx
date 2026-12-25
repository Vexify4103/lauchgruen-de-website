"use client";

import { useState, type ReactNode } from "react";
import { LoadingOrb } from "@/components/LoadingIndicator";

export type TwitchLookupUser = { login: string; displayName: string; profileImageUrl: string; description: string };

export type TwitchLookup =
	| { status: "idle"; login: string }
	| { status: "loading"; login: string }
	| { status: "missing"; login: string; message: string }
	| { status: "error"; login: string; message: string }
	| { status: "found"; login: string; live: boolean; user: TwitchLookupUser };

export function TwitchSearchResult({ lookup, selectedLogin, onSelect }: { lookup: TwitchLookup; selectedLogin: string; onSelect: (user: TwitchLookupUser) => void }) {
	if (lookup.status === "idle") {
		return <p className="text-xs leading-5 text-[var(--muted)]">Mit Kanal zählt das Overlay nur die Spiele des laufenden Streams.</p>;
	}
	if (lookup.status === "loading") {
		return (
			<div aria-live="polite" className="flex items-center gap-2 rounded-xl border border-cyan-100/10 bg-cyan-200/[0.04] px-3 py-2.5 text-xs font-bold text-[var(--muted)]">
				<LoadingOrb state="searching" /> Suche nach @{lookup.login} …
			</div>
		);
	}
	if (lookup.status === "missing" || lookup.status === "error") {
		return (
			<div aria-live="polite" className="rounded-xl border border-rose-200/16 bg-rose-300/[0.06] px-3 py-2.5 text-xs font-bold leading-5 text-rose-50/68">
				{lookup.message}
			</div>
		);
	}

	const selected = selectedLogin === lookup.user.login;
	return (
		<button
			type="button"
			onClick={() => onSelect(lookup.user)}
			className={`group flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${
				selected ? "border-lime-200/35 bg-lime-200/[0.09]" : "border-white/10 bg-black/20 hover:border-cyan-100/28 hover:bg-cyan-200/[0.06]"
			}`}
		>
			{/* Twitch avatars are user-controlled CDN assets and should bypass image optimization here. */}
			{/* eslint-disable-next-line @next/next/no-img-element */}
			<img src={lookup.user.profileImageUrl} alt="" width={44} height={44} className="size-11 shrink-0 rounded-xl border border-white/12 object-cover" />
			<div className="min-w-0 flex-1">
				<div className="flex items-center gap-2">
					<span className="truncate text-xs font-bold text-emerald-50">{lookup.user.displayName}</span>
					<span className={`size-1.5 shrink-0 rounded-full ${lookup.live ? "bg-red-400" : "bg-emerald-100/22"}`} />
				</div>
				<div className="mt-1 truncate text-xs font-bold text-[var(--muted)]">twitch.tv/{lookup.user.login}</div>
			</div>
			<span className={`shrink-0 text-xs font-bold ${selected ? "text-lime-100" : "text-cyan-100/55 group-hover:text-cyan-100"}`}>
				{selected ? "Ausgewählt" : "Verwenden"}
			</span>
		</button>
	);
}

export function Panel({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
	const [open, setOpen] = useState(defaultOpen);
	return (
		<section className="builder-panel" data-open={open}>
			<button
				type="button"
				onClick={() => setOpen((current) => !current)}
				aria-expanded={open}
				className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left"
			>
				<span className="min-w-0">
					<span className="builder-panel-title">{title}</span>
				</span>
				<span
					className={`grid size-8 shrink-0 place-items-center rounded-xl border border-white/10 bg-black/20 text-[var(--muted)] transition ${open ? "rotate-180 border-lime-200/20 text-lime-100" : ""}`}
					aria-hidden="true"
				>
					<svg viewBox="0 0 20 20" className="size-4" fill="none">
						<path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
					</svg>
				</span>
			</button>
			{open ? <div className="grid gap-4 border-t border-white/8 px-4 pb-4 pt-4">{children}</div> : null}
		</section>
	);
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
	return (
		<label className="grid gap-1.5">
			<span className="builder-field">
				<span>{label}</span>
				{hint ? <small>{hint}</small> : null}
			</span>
			{children}
		</label>
	);
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
	return (
		<label className="rounded-xl border border-white/9 bg-black/20 p-2.5">
			<span className="text-xs font-bold text-[var(--muted)]">{label}</span>
			<div className="mt-2 flex items-center gap-2">
				<input type="color" value={value} onChange={(event) => onChange(event.target.value)} className="size-8 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
				<span className="font-mono text-xs font-bold uppercase text-emerald-100/65">{value}</span>
			</div>
		</label>
	);
}

export function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
	return (
		<label className="rounded-xl border border-white/9 bg-black/20 p-2.5">
			<span className="text-xs font-bold text-[var(--muted)]">{label}</span>
			<input
				type="number"
				inputMode="numeric"
				autoComplete="off"
				min={min}
				max={max}
				value={value}
				onChange={(event) => onChange(Math.max(min, Math.min(max, Number(event.target.value) || 0)))}
				className="mt-1 h-8 w-full appearance-none rounded-lg border border-white/8 bg-black/25 px-2 font-mono text-xs font-bold text-emerald-50 outline-none [appearance:textfield] focus:border-cyan-200/35 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
			/>
		</label>
	);
}

export function Toggle({ label, checked, onChange, disabled = false }: { label: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
	return (
		<label className={`builder-toggle ${disabled ? "cursor-not-allowed opacity-45" : ""}`}>
			<span>{label}</span>
			<input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
			<span className="relative h-5 w-9 shrink-0 rounded-full border border-white/12 bg-black/35 transition peer-checked:border-lime-200/40 peer-checked:bg-lime-300/25 after:absolute after:left-0.5 after:top-0.5 after:size-3.5 after:rounded-full after:bg-emerald-100/45 after:transition-transform peer-checked:after:translate-x-4 peer-checked:after:bg-lime-100" />
		</label>
	);
}

export const inputClass = "builder-input";
