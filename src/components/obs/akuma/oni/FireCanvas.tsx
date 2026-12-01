"use client";

import { useEffect, useRef } from "react";

type Particle = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; phase: number; spark: boolean };

/** `aura` burns around a ring, `wall` crosses the canvas once from left to right. */
type Fire = { kind: "aura"; centerX: number; centerY: number; radius: number } | { kind: "wall" };

const WALL_SECONDS = 1.15;
const MAX_PARTICLES = 340;
// Particles per second, size and rise speed for heat 0 to 3.
const AURA_RATE = [26, 80, 135, 210];
const AURA_SIZE = [15, 23, 30, 38];
const AURA_RISE = [34, 52, 68, 86];

/** Soft glowing dot, drawn once per color and reused for every particle. */
function makeSprite(red: number, green: number, blue: number) {
	const sprite = document.createElement("canvas");
	sprite.width = 64;
	sprite.height = 64;
	const context = sprite.getContext("2d");
	if (!context) return sprite;
	const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
	gradient.addColorStop(0, `rgba(${red},${green},${blue},1)`);
	gradient.addColorStop(0.35, `rgba(${red},${green},${blue},.5)`);
	gradient.addColorStop(1, `rgba(${red},${green},${blue},0)`);
	context.fillStyle = gradient;
	context.fillRect(0, 0, 64, 64);
	return sprite;
}

/** Blue particle fire. Heat -1 stops the fuel, so the flames burn out on their own. */
export function FireCanvas({ fire, width, height, heat = 3, className }: { fire: Fire; width: number; height: number; heat?: number; className?: string }) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const heatRef = useRef(heat);
	const { kind } = fire;
	const centerX = fire.kind === "aura" ? fire.centerX : 0;
	const centerY = fire.kind === "aura" ? fire.centerY : 0;
	const radius = fire.kind === "aura" ? fire.radius : 0;

	useEffect(() => {
		heatRef.current = heat;
	}, [heat]);

	useEffect(() => {
		const canvas = canvasRef.current;
		const context = canvas?.getContext("2d");
		if (!canvas || !context) return;
		const hot = makeSprite(214, 247, 255);
		const mid = makeSprite(70, 178, 255);
		const deep = makeSprite(24, 66, 214);
		let particles: Particle[] = [];
		let frame = 0;
		let last = performance.now();
		let elapsed = 0;
		let due = 0;

		const add = (particle: Omit<Particle, "age" | "phase">) => {
			if (particles.length < MAX_PARTICLES) particles.push({ ...particle, age: 0, phase: Math.random() * Math.PI * 2 });
		};
		const spawnAura = () => {
			const level = heatRef.current;
			// All around the ring except the very top, which belongs to the third eye.
			const angle = Math.PI * (-0.36 + Math.random() * 1.72);
			add({
				x: centerX + Math.cos(angle) * radius * (0.95 + Math.random() * 0.3),
				y: centerY + Math.sin(angle) * radius * 0.8,
				vx: Math.cos(angle) * 10,
				vy: -AURA_RISE[level] * (0.7 + Math.random() * 0.7),
				life: 0.6 + Math.random() * 0.8,
				size: AURA_SIZE[level] * (0.6 + Math.random() * 0.7),
				spark: level === 3 && Math.random() < 0.08,
			});
		};
		const spawnWall = () => {
			const front = (elapsed / WALL_SECONDS) * (width + 160) - 40;
			add({
				x: front - Math.random() * 170,
				y: height + 14 - Math.random() * 50,
				vx: 40 + Math.random() * 60,
				vy: -(190 + Math.random() * 250),
				life: 0.35 + Math.random() * 0.5,
				size: 38 + Math.random() * 36,
				spark: Math.random() < 0.1,
			});
		};

		const draw = (now: number) => {
			const delta = Math.min(0.05, (now - last) / 1000);
			last = now;
			elapsed += delta;
			if (kind === "aura") {
				due += heatRef.current >= 0 ? AURA_RATE[heatRef.current] * delta : 0;
				while (due >= 1) {
					due -= 1;
					spawnAura();
				}
			} else if (elapsed < WALL_SECONDS) {
				due += 420 * delta;
				while (due >= 1) {
					due -= 1;
					spawnWall();
				}
			}

			context.clearRect(0, 0, width, height);
			context.globalCompositeOperation = "lighter";
			particles = particles.filter((particle) => {
				particle.age += delta;
				const progress = particle.age / particle.life;
				if (progress >= 1) return false;
				particle.x += (particle.vx + Math.sin(particle.phase + particle.age * 9) * 22) * delta;
				particle.y += particle.vy * (1 + progress * 0.5) * delta;

				if (particle.spark) {
					context.globalAlpha = 1 - progress;
					context.drawImage(hot, particle.x - 2.5, particle.y - 2.5, 5, 5);
					return true;
				}
				// Narrow and tall while rising, so overlapping dots read as tongues.
				const drawWidth = particle.size * (1 - progress * 0.78);
				const drawHeight = drawWidth * (1.5 + progress * 0.9);
				const fade = Math.min(1, progress * 8) * (1 - progress);
				const paint = (sprite: HTMLCanvasElement, alpha: number) => {
					if (alpha <= 0.01) return;
					context.globalAlpha = alpha;
					context.drawImage(sprite, particle.x - drawWidth / 2, particle.y - drawHeight * 0.6, drawWidth, drawHeight);
				};
				paint(deep, fade);
				paint(mid, fade * Math.max(0, 1 - progress * 1.2) * (kind === "wall" ? 0.6 : 0.95));
				paint(hot, fade * Math.max(0, 1 - progress * 2.2) * (kind === "wall" ? 0.2 : 0.6));
				return true;
			});
			context.globalAlpha = 1;

			if (kind === "wall" && elapsed > WALL_SECONDS && !particles.length) return;
			frame = window.requestAnimationFrame(draw);
		};
		frame = window.requestAnimationFrame(draw);
		return () => window.cancelAnimationFrame(frame);
	}, [kind, centerX, centerY, radius, width, height]);

	return <canvas ref={canvasRef} aria-hidden width={width} height={height} className={className} />;
}
