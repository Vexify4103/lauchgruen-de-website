import type { CSSProperties } from "react";
import { OrbitCanvas } from "@/components/obs/tlgfabi/star-forger/OrbitCanvas";
import { carved } from "@/components/obs/tlgfabi/star-forger/star-fonts";

export const CARVED: CSSProperties = { fontFamily: carved.style.fontFamily, fontWeight: 400 };
/** Divine Architect Porcelain Aurelion Sol, the skin he picked. */
const SPLASH_URL = "https://ddragon.leagueoflegends.com/cdn/img/champion/centered/AurelionSol_38.jpg";
const SKIN_TILE_URL = "https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/AurelionSol_38.jpg";

/** Round champion or profile picture. Aurelion Sol's icon is shown in the skin, zoomed in on the face. */
export function IconImage({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
	const isAurelionSol = src.endsWith("/champion-icons/136.png");
	return (
		// eslint-disable-next-line @next/next/no-img-element
		<img
			src={isAurelionSol ? SKIN_TILE_URL : src}
			alt={alt}
			className={`size-full object-cover ${className}`}
			style={isAurelionSol ? { transform: "scale(1.55)", transformOrigin: "56% 38%" } : undefined}
		/>
	);
}

/** Portrait in the rank frame with golden horns and crown, orbited by three stars. */
export function StarPortrait({
	name,
	imageUrl,
	rankFrameUrl,
	heat,
	out = false,
}: {
	name: string;
	imageUrl: string | null;
	rankFrameUrl: string | null;
	heat: number;
	out?: boolean;
}) {
	return (
		<div className="absolute left-0 top-0 h-[232px] w-[216px]">
			<OrbitCanvas heat={out ? -1 : heat}>
				<svg aria-hidden viewBox="0 0 216 232" className="absolute inset-0 overflow-visible">
					<defs>
						<linearGradient id="sf-horn" x1="1" y1="1" x2="0" y2="0">
							<stop offset="0" stopColor="#f3cb78" />
							<stop offset=".42" stopColor="#94602a" />
							<stop offset=".8" stopColor="#2a211d" />
							<stop offset="1" stopColor="#15100e" />
						</linearGradient>
					</defs>
					{[1, -1].map((side) => (
						<g key={side} transform={`translate(108 0) scale(${side} 1) translate(-108 0)`}>
							{/* Long horn with the tip swept outwards and a short spike below it, black with a golden base like the skin's. */}
							<path d="M68 60 C50 62 34 56 20 42 C28 64 46 76 70 74 Z" fill="url(#sf-horn)" stroke="#d3a251" strokeWidth="1" strokeLinejoin="round" />
							<path
								d="M99 48 C82 47 67 40 57 28 C48 17 39 1 17 -8 C28 6 32 24 42 39 C54 57 74 67 95 66 Z"
								fill="url(#sf-horn)"
								stroke="#d3a251"
								strokeWidth="1.1"
								strokeLinejoin="round"
							/>
							<path d="M33 10 L42 10 M38 24 L51 20 M45 38 L59 30 M57 50 L69 39 M72 59 L81 45" fill="none" stroke="#d3a251" strokeOpacity=".45" strokeWidth="1.5" />
						</g>
					))}
				</svg>
				<div className="absolute left-[66px] top-[69px] size-[84px] overflow-hidden rounded-full bg-[#14110f]">
					{imageUrl ? (
						<IconImage src={imageUrl} alt={name} />
					) : (
						<div className="sf-gold grid size-full place-items-center text-4xl" style={CARVED}>
							{name.charAt(0)}
						</div>
					)}
				</div>
				{rankFrameUrl ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img aria-hidden src={rankFrameUrl} alt="" className="absolute left-[-15px] top-[-80px] h-auto w-[246px] max-w-none" />
				) : (
					<svg aria-hidden viewBox="0 0 216 232" className="absolute inset-0" fill="none">
						<circle cx="108" cy="111" r="43" className="sf-rim" strokeWidth="3" />
					</svg>
				)}
				<Crown heat={out ? 0 : heat} />
			</OrbitCanvas>
		</div>
	);
}

/** Dark brow plate with gold edges and a star gem that brightens with every win. */
function Crown({ heat }: { heat: number }) {
	const light = [0.25, 0.6, 0.85, 1][heat];
	return (
		<svg aria-hidden viewBox="0 0 72 44" className="absolute left-[72px] top-[38px] h-[44px] w-[72px] overflow-visible">
			<path
				d="M3 35 C13 24 22 20 28 19 L36 2 L44 19 C50 20 59 24 69 35 C57 30 47 29 36 38 C25 29 15 30 3 35 Z"
				fill="#231d1b"
				stroke="#e2b461"
				strokeWidth="1.6"
				strokeLinejoin="round"
			/>
			<g style={{ opacity: light, transition: "opacity 1.2s ease" }}>
				<circle className="sf-gem" cx="36" cy="22" r="12" fill={heat >= 3 ? "#ffb84d" : "#4ad696"} style={{ filter: "blur(6px)" }} />
				<path d="M36 11 Q37 21 44 22 Q37 23 36 33 Q35 23 28 22 Q35 21 36 11 Z" fill="#fff" />
			</g>
		</svg>
	);
}

// The left edge follows the star orbit around the portrait.
export const PANEL = "M5 3 H517 Q529 3 529 15 V197 Q529 209 517 209 H-6 A138 138 0 0 0 5 3 Z";
const INNER_ORBIT = "M-2 22 A128 128 0 0 1 -11 190";
const SKY: Array<[x: number, y: number, radius: number, delay: number]> = [
	[132, 14, 1, 0],
	[214, 18, 1.1, 1.4],
	[232, 62, 0.9, 2.3],
	[262, 34, 1.3, 0.7],
	[322, 14, 1, 3.1],
	[356, 60, 1.2, 1.9],
	[392, 36, 1, 0.4],
	[346, 188, 1.1, 2.7],
	[470, 197, 1.2, 1.1],
	[408, 128, 1, 3.6],
	[452, 136, 1.2, 2],
	[520, 14, 1, 0.2],
];

export function StarPanel() {
	return (
		<svg aria-hidden viewBox="0 0 532 212" className="absolute inset-0 overflow-visible">
			<defs>
				<linearGradient id="sf-panel" x1="0" x2="1" y1="0" y2=".4">
					<stop offset="0" stopColor="#0f0c0b" stopOpacity=".78" />
					<stop offset=".55" stopColor="#1a1512" stopOpacity=".64" />
					<stop offset="1" stopColor="#241911" stopOpacity=".62" />
				</linearGradient>
				<linearGradient id="sf-splash-fade" x1="0" x2="1">
					<stop offset=".16" stopColor="#000" />
					<stop offset=".5" stopColor="#fff" />
					<stop offset=".72" stopColor="#fff" />
					<stop offset="1" stopColor="#444" />
				</linearGradient>
				<mask id="sf-splash-mask">
					<rect width="532" height="212" fill="url(#sf-splash-fade)" />
				</mask>
				<clipPath id="sf-panel-clip">
					<path d={PANEL} />
				</clipPath>
			</defs>
			<path d={PANEL} fill="url(#sf-panel)" />
			<g clipPath="url(#sf-panel-clip)">
				<g mask="url(#sf-splash-mask)">
					<image href={SPLASH_URL} x="36" y="-6" width="576" height="324" opacity=".6" />
				</g>
				{SKY.map(([x, y, radius, delay]) => (
					<circle key={`${x}-${y}`} cx={x} cy={y} r={radius} fill="#ffe2a6" className="sf-twinkle" style={{ animationDelay: `${-delay}s` }} />
				))}
			</g>
			<path d={PANEL} fill="none" className="sf-rim" strokeOpacity=".5" strokeWidth="1.2" />
			<path d={INNER_ORBIT} fill="none" className="sf-rim" strokeOpacity=".55" strokeWidth="1.2" strokeDasharray="1 7" strokeLinecap="round" />
		</svg>
	);
}

const LONG_RAY = "M0 -58 Q3 -3 7 0 Q3 3 0 58 Q-3 3 -7 0 Q-3 -3 0 -58 Z";
const SHORT_RAY = "M0 -34 Q2 -2 4 0 Q2 2 0 34 Q-2 2 -4 0 Q-2 -2 0 -34 Z";

/** Big star with slow rays for the supernova scene. */
export function NovaStar({ size }: { size: number }) {
	return (
		<svg aria-hidden viewBox="-60 -60 120 120" width={size} height={size} className="sf-slam shrink-0 overflow-visible">
			<circle r="40" fill="#ffb84d" opacity=".75" style={{ filter: "blur(16px)" }} />
			<g className="sf-rays">
				{[0, 45, 90, 135].map((angle) => (
					<path key={angle} d={angle % 90 ? SHORT_RAY : LONG_RAY} fill="#ffe9b5" transform={`rotate(${angle})`} />
				))}
			</g>
			<circle r="20" fill="#fff" opacity=".6" style={{ filter: "blur(6px)" }} />
			<circle r="13" fill="#fff" />
		</svg>
	);
}
