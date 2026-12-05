"use client";

import { useEffect, useRef } from "react";

/** A line that releases smoke. `nx`/`ny` point away from the HUD, `rate` is puffs per second. */
export type SmokeEmitter = { x1: number; y1: number; x2: number; y2: number; nx: number; ny: number; rate: number; rise?: number };

type Puff = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	age: number;
	life: number;
	size: number;
	grow: number;
	angle: number;
	spin: number;
	phase: number;
	sprite: number;
	alpha: number;
	glow: boolean;
};

const MAX_PUFFS = 420;

/** Soft, uneven puff: a few overlapping blobs, drawn once per color. */
function makePuff(red: number, green: number, blue: number, seed: number) {
	const size = 128;
	const sprite = document.createElement("canvas");
	sprite.width = size;
	sprite.height = size;
	const context = sprite.getContext("2d");
	if (!context) return sprite;
	let state = seed;
	const random = () => {
		state = (state * 16807) % 2147483647;
		return state / 2147483647;
	};
	for (let blob = 0; blob < 7; blob += 1) {
		const angle = random() * Math.PI * 2;
		const distance = random() * size * 0.18;
		const x = size / 2 + Math.cos(angle) * distance;
		const y = size / 2 + Math.sin(angle) * distance;
		const radius = size * (0.22 + random() * 0.2);
		const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
		gradient.addColorStop(0, `rgba(${red},${green},${blue},0.34)`);
		gradient.addColorStop(0.55, `rgba(${red},${green},${blue},0.14)`);
		gradient.addColorStop(1, `rgba(${red},${green},${blue},0)`);
		context.fillStyle = gradient;
		context.fillRect(0, 0, size, size);
	}
	return sprite;
}

/**
 * Purple shadow smoke that drifts off the given edges. Areas in `exclude` stay clear
 * so the HUD stays readable; `include` limits the smoke to one area instead.
 */
export function ShadowSmoke({
	width,
	height,
	emitters,
	exclude = [],
	include,
	visible,
	density = 1,
	reach = 1,
	className,
}: {
	width: number;
	height: number;
	emitters: SmokeEmitter[];
	exclude?: Array<Array<[number, number]>>;
	include?: Array<[number, number]>;
	visible: boolean;
	density?: number;
	/** How far the smoke drifts and how big it gets. */
	reach?: number;
	className?: string;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const visibleRef = useRef(visible);
	const wakeRef = useRef<() => void>(() => undefined);
	const shape = JSON.stringify({ emitters, exclude, include, density, reach });

	useEffect(() => {
		visibleRef.current = visible;
		if (visible) wakeRef.current();
	}, [visible]);

	useEffect(() => {
		const canvas = canvasRef.current;
		const context = canvas?.getContext("2d");
		if (!canvas || !context) return;
		const { emitters: lines, exclude: holes, include: area, density: amount, reach } = JSON.parse(shape) as {
			emitters: SmokeEmitter[];
			exclude: Array<Array<[number, number]>>;
			include?: Array<[number, number]>;
			density: number;
			reach: number;
		};
		const shadows = [makePuff(16, 4, 30, 11), makePuff(30, 8, 54, 23), makePuff(10, 2, 20, 37)];
		const glows = [makePuff(138, 77, 255, 41), makePuff(184, 120, 255, 53)];
		const lengths = lines.map((line) => Math.hypot(line.x2 - line.x1, line.y2 - line.y1));
		let puffs: Puff[] = [];
		let due = lines.map(() => 0);
		let frame = 0;
		let running = false;
		let last = 0;

		const spawn = (line: SmokeEmitter, length: number) => {
			if (puffs.length >= MAX_PUFFS) return;
			const along = Math.random();
			const glow = Math.random() < 0.25;
			const rise = line.rise ?? 1;
			const outward = (3 + Math.random() * 7) * reach;
			// Stretched along the edge, so the smoke reads as wisps and not as bubbles.
			const edgeAngle = Math.atan2(line.y2 - line.y1, line.x2 - line.x1);
			puffs.push({
				x: line.x1 + (line.x2 - line.x1) * along + line.nx * Math.random() * 6,
				y: line.y1 + (line.y2 - line.y1) * along + line.ny * Math.random() * 6,
				vx: line.nx * outward + (Math.random() - 0.5) * 6 * reach,
				vy: line.ny * outward - (3 + Math.random() * 7) * rise * reach,
				age: 0,
				life: 2.4 + Math.random() * 2.6,
				size: (22 + Math.random() * (length > 200 ? 36 : 24)) * Math.sqrt(reach),
				grow: (5 + Math.random() * 8) * reach,
				angle: edgeAngle + (Math.random() - 0.5) * 0.7,
				spin: (Math.random() - 0.5) * 0.25,
				phase: Math.random() * Math.PI * 2,
				sprite: Math.floor(Math.random() * (glow ? glows.length : shadows.length)),
				alpha: glow ? 0.3 + Math.random() * 0.22 : 0.55 + Math.random() * 0.35,
				glow,
			});
		};

		const trace = (points: Array<[number, number]>) => {
			context.beginPath();
			points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
			context.closePath();
		};
		const clip = () => {
			if (!area) return;
			trace(area);
			context.clip();
		};
		/** Erases each hole on its own, so overlapping holes stay clear too. */
		const eraseHoles = () => {
			context.globalCompositeOperation = "destination-out";
			context.globalAlpha = 1;
			context.fillStyle = "#000";
			for (const hole of holes) {
				trace(hole);
				context.fill();
			}
		};

		const draw = (now: number) => {
			const delta = Math.min(0.05, (now - last) / 1000);
			last = now;
			if (visibleRef.current) {
				due = due.map((value, index) => {
					let next = value + lines[index].rate * amount * delta;
					while (next >= 1) {
						next -= 1;
						spawn(lines[index], lengths[index]);
					}
					return next;
				});
			}

			context.clearRect(0, 0, width, height);
			context.save();
			clip();
			puffs = puffs.filter((puff) => {
				puff.age += delta;
				const progress = puff.age / puff.life;
				if (progress >= 1) return false;
				puff.x += (puff.vx + Math.sin(puff.phase + puff.age * 1.3) * 7) * delta;
				puff.y += puff.vy * delta;
				puff.vx *= 1 - 0.25 * delta;
				puff.size += puff.grow * delta;
				puff.angle += puff.spin * delta;
				const fade = Math.sin(Math.PI * progress) * puff.alpha;
				if (fade <= 0.01) return true;
				context.globalCompositeOperation = puff.glow ? "lighter" : "source-over";
				context.globalAlpha = Math.min(1, fade);
				context.translate(puff.x, puff.y);
				context.rotate(puff.angle);
				context.drawImage(puff.glow ? glows[puff.sprite] : shadows[puff.sprite], -puff.size, -puff.size * 0.38, puff.size * 2, puff.size * 0.76);
				context.setTransform(1, 0, 0, 1, 0, 0);
				return true;
			});
			eraseHoles();
			context.restore();

			if (!visibleRef.current && !puffs.length) {
				running = false;
				return;
			}
			frame = window.requestAnimationFrame(draw);
		};

		const start = () => {
			if (running) return;
			running = true;
			last = performance.now();
			frame = window.requestAnimationFrame(draw);
		};
		wakeRef.current = start;
		if (visibleRef.current) start();
		return () => {
			running = false;
			wakeRef.current = () => undefined;
			window.cancelAnimationFrame(frame);
		};
	}, [shape, width, height]);

	return <canvas ref={canvasRef} aria-hidden width={width} height={height} className={className} />;
}
