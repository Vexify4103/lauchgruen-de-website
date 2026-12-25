"use client";

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { CommunityOverlayView } from "@/components/obs/CommunityPerformanceOverlay";
import type { CommunityObsSnapshot } from "@/lib/community-obs";
import type { CommunityOverlayStyle } from "@/lib/community-overlay-config";
import { DEMO_OVERLAY_CLOCK } from "@/lib/community-overlay-demo";
import { STYLE_META, galleryConfig, previewData } from "./style-meta";

/** Shows an overlay in its real size, made smaller only when it does not fit. */
export function FitOverlay({ children, className = "" }: { children: (scale: number) => ReactNode; className?: string }) {
	const outer = useRef<HTMLDivElement>(null);
	const inner = useRef<HTMLDivElement>(null);
	const [scale, setScale] = useState(0);

	useEffect(() => {
		const frame = outer.current;
		const content = inner.current;
		if (!frame || !content) return;
		const observer = new ResizeObserver(() => {
			if (!content.offsetWidth || !content.offsetHeight) return;
			setScale(Math.min(1, frame.clientWidth / content.offsetWidth, frame.clientHeight / content.offsetHeight));
		});
		observer.observe(frame);
		observer.observe(content);
		return () => observer.disconnect();
	}, []);

	return (
		<div ref={outer} className={`overlay-fit ${className}`}>
			<div ref={inner} className="overlay-canvas" style={{ transform: `translate(-50%, -50%) scale(${scale})`, visibility: scale ? "visible" : "hidden" }}>
				{children(scale || 1)}
			</div>
		</div>
	);
}

export const GalleryTile = memo(function GalleryTile({
	style,
	data,
	example,
	selected,
	onPick,
}: {
	style: CommunityOverlayStyle;
	data: CommunityObsSnapshot;
	example: boolean;
	selected: boolean;
	onPick: (style: CommunityOverlayStyle) => void;
}) {
	const [config] = useState(() => galleryConfig(style));
	const meta = STYLE_META[style];
	return (
		<div className="gallery-tile" data-selected={selected}>
			<div inert aria-hidden="true">
				<FitOverlay className="gallery-picture">
					{() => <CommunityOverlayView data={previewData(data, config, example)} config={config} clock={DEMO_OVERLAY_CLOCK} still />}
				</FitOverlay>
			</div>
			<button type="button" aria-pressed={selected} onClick={() => onPick(style)}>
				<strong>{meta.label}</strong>
				<span>{meta.description}</span>
			</button>
		</div>
	);
});
