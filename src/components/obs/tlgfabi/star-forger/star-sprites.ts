export type StarSprites = Record<"white" | "jade" | "ember" | "gold" | "dim", HTMLCanvasElement>;

/** Soft glowing dot, drawn once per color and reused for every particle. */
function glow(red: number, green: number, blue: number) {
	const sprite = document.createElement("canvas");
	sprite.width = 64;
	sprite.height = 64;
	const context = sprite.getContext("2d");
	if (!context) return sprite;
	const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
	gradient.addColorStop(0, `rgba(${red},${green},${blue},1)`);
	gradient.addColorStop(0.22, `rgba(${red},${green},${blue},.55)`);
	gradient.addColorStop(1, `rgba(${red},${green},${blue},0)`);
	context.fillStyle = gradient;
	context.fillRect(0, 0, 64, 64);
	return sprite;
}

export function makeStarSprites(): StarSprites {
	return { white: glow(255, 250, 238), jade: glow(74, 214, 150), ember: glow(255, 128, 48), gold: glow(255, 194, 84), dim: glow(158, 146, 128) };
}

export function stamp(context: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, size: number, alpha: number) {
	if (alpha <= 0.01 || size <= 0) return;
	context.globalAlpha = Math.min(1, alpha);
	context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
}

/** Four thin rays, the sparkle of a bright star. */
export function flare(context: CanvasRenderingContext2D, x: number, y: number, length: number, alpha: number) {
	if (alpha <= 0.01) return;
	const waist = Math.max(0.8, length * 0.09) * 0.4;
	context.globalAlpha = Math.min(1, alpha);
	context.fillStyle = "#fff";
	context.beginPath();
	context.moveTo(x, y - length);
	context.quadraticCurveTo(x + waist, y - waist, x + length, y);
	context.quadraticCurveTo(x + waist, y + waist, x, y + length);
	context.quadraticCurveTo(x - waist, y + waist, x - length, y);
	context.quadraticCurveTo(x - waist, y - waist, x, y - length);
	context.fill();
}
