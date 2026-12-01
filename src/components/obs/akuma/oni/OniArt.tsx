import type { CSSProperties } from "react";
import { BLOOD } from "@/components/obs/akuma/oni/oni-css";
import { FireCanvas } from "@/components/obs/akuma/oni/FireCanvas";
import { mincho } from "@/components/obs/akuma/oni/oni-fonts";

export const MINCHO: CSSProperties = { fontFamily: mincho.style.fontFamily, fontWeight: 600 };
// Portrait circle in canvas coordinates.
const AURA = { kind: "aura", centerX: 128, centerY: 127, radius: 60 } as const;
const WALL = { kind: "wall" } as const;

/** Portrait in the rank frame with horns, flames and a third eye that opens with the win streak. */
export function OniPortrait({
	name,
	imageUrl,
	rankFrameUrl,
	heat,
	flamesOut = false,
}: {
	name: string;
	imageUrl: string | null;
	rankFrameUrl: string | null;
	heat: number;
	flamesOut?: boolean;
}) {
	return (
		<div className="absolute left-0 top-0 h-[232px] w-[216px]">
			<FireCanvas fire={AURA} width={256} height={250} heat={flamesOut ? -1 : heat} className="absolute left-[-20px] top-[-16px] max-w-none" />

			<svg aria-hidden viewBox="0 0 216 232" className="absolute inset-0 overflow-visible">
				<defs>
					<linearGradient id="oni-horn" x1="0" y1="1" x2="0" y2="0">
						<stop offset="0" stopColor="#0b1428" />
						<stop offset=".5" stopColor="#4a6790" />
						<stop offset="1" className="oni-flame-stop-hot" />
					</linearGradient>
				</defs>
				{[1, -1].map((side) => (
					<g key={side} transform={`translate(108 0) scale(${side} 1) translate(-108 0)`}>
						<path d="M79 80 C58 70 47 46 53 10 C59 34 76 52 97 69 Z" fill="url(#oni-horn)" stroke="#050a16" strokeWidth="1.5" strokeLinejoin="round" />
						<path d="M54 45 L62 40 M61 58 L71 50 M70 70 L83 59" stroke="#050a16" strokeOpacity=".7" strokeWidth="1.4" />
					</g>
				))}
			</svg>

			<div className="absolute left-[66px] top-[69px] size-[84px] overflow-hidden rounded-full bg-[#060b18]">
				{imageUrl ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={imageUrl} alt={name} className="size-full object-cover" />
				) : (
					<div className="oni-accent grid size-full place-items-center text-4xl" style={MINCHO}>
						{name.charAt(0)}
					</div>
				)}
			</div>
			{rankFrameUrl ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img aria-hidden src={rankFrameUrl} alt="" className="absolute left-[-15px] top-[-80px] h-auto w-[246px] max-w-none" />
			) : (
				<svg aria-hidden viewBox="0 0 216 232" className="absolute inset-0" fill="none">
					<circle cx="108" cy="111" r="43" className="oni-rim" strokeWidth="3" />
				</svg>
			)}
			<ThirdEye heat={heat} />
		</div>
	);
}

/** Closed without a streak, wide open in demon mode. */
function ThirdEye({ heat }: { heat: number }) {
	const open = [0.14, 0.42, 0.72, 1][heat];
	return (
		<svg aria-hidden viewBox="0 0 48 28" className="absolute left-[84px] top-[44px] h-[28px] w-[48px] overflow-visible">
			{heat >= 3 ? <ellipse className="oni-glow" cx="24" cy="14" rx="22" ry="12" fill={BLOOD} style={{ filter: "blur(6px)" }} /> : null}
			<g className="oni-lid" style={{ transform: `scaleY(${open})`, transformOrigin: "50% 50%" }}>
				<path d="M1 14 C10 2 38 2 47 14 C38 26 10 26 1 14 Z" fill="#050a16" stroke="#050a16" strokeWidth="2" />
				<path d="M4 14 C12 4 36 4 44 14 C36 24 12 24 4 14 Z" fill={heat >= 3 ? "#ffe3e6" : "#d9f9ff"} />
				<g className="oni-pupil">
					<circle cx="24" cy="14" r="7.2" fill={heat >= 3 ? BLOOD : "#2f7bff"} />
					<ellipse cx="24" cy="14" rx="2" ry="6.4" fill="#050a16" />
				</g>
			</g>
		</svg>
	);
}

/** Vertical "akuma" (demon) with a red "ao" (blue) seal. */
export function OniScroll() {
	return (
		<div className="absolute left-0 top-[26px] flex h-[180px] w-[28px] flex-col items-center justify-between" style={MINCHO}>
			<div className="oni-accent text-[25px] leading-[1.15] [writing-mode:vertical-rl]">悪魔</div>
			<div className="grid size-[26px] place-items-center rounded-[3px] text-[16px] leading-none text-white [text-shadow:none]" style={{ background: "#c8283a" }}>
				青
			</div>
		</div>
	);
}

const PANEL = "M32 3 H529 V209 H22 L3 190 V34 Z";
// Three claw slashes torn out of the right edge.
const CLAWS = [0, 1, 2].map((index) => {
	const y = 12 + index * 46;
	return `M540 ${y} Q518 ${y + 34} 484 ${y + 84} Q522 ${y + 46} 540 ${y + 13} Z`;
});

export function OniPanel() {
	return (
		<svg aria-hidden viewBox="0 0 532 212" className="absolute inset-0 overflow-visible">
			<defs>
				<linearGradient id="oni-panel" x1="0" x2="1">
					<stop offset="0" stopColor="#050a18" stopOpacity=".66" />
					<stop offset=".6" stopColor="#07112a" stopOpacity=".54" />
					<stop offset="1" stopColor="#0a1636" stopOpacity=".44" />
				</linearGradient>
				<clipPath id="oni-panel-clip">
					<path d={PANEL} />
				</clipPath>
			</defs>
			<path d={`${PANEL} ${CLAWS.join(" ")}`} fill="url(#oni-panel)" fillRule="evenodd" clipPath="url(#oni-panel-clip)" />
			<path d={PANEL} fill="none" className="oni-rim" strokeOpacity=".45" strokeWidth="1.2" />
			<g clipPath="url(#oni-panel-clip)">
				<g className="oni-claws">
					{CLAWS.map((claw) => (
						<path key={claw} d={claw} fill="none" className="oni-rim" strokeWidth="1.4" />
					))}
				</g>
			</g>
		</svg>
	);
}

/** Wall of blue fire that crosses the panel after a win. */
export function FireSweep() {
	return <FireCanvas fire={WALL} width={532} height={212} className="absolute left-0 top-0" />;
}

const CRACKS = [
	"M372 0 L352 34 L366 58 L330 96 L344 124 L306 160 L314 209",
	"M352 34 L300 52 L268 44 L214 70",
	"M330 96 L392 112 L430 104 L486 132",
	"M344 124 L262 138 L236 128 L170 158",
	"M306 160 L362 178 L380 209",
];

/** Cracks that run through the panel after a loss. */
export function PanelCracks() {
	return (
		<svg aria-hidden viewBox="0 0 532 212" className="oni-crack absolute inset-0" fill="none" strokeLinejoin="bevel">
			{CRACKS.map((crack, index) => (
				<g key={crack}>
					<path d={crack} pathLength={1} stroke="#000" strokeOpacity=".8" strokeWidth="3.4" style={{ animationDelay: `${180 + index * 70}ms` }} />
					<path d={crack} pathLength={1} stroke="#dbe6f5" strokeOpacity=".5" strokeWidth="1" style={{ animationDelay: `${180 + index * 70}ms` }} />
				</g>
			))}
		</svg>
	);
}
