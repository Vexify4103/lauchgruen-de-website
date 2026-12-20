/** Center of the black hole on the panel. */
export const HOLE_X = 285;
export const HOLE_Y = 106;
/** The old scene is gone after this time and the new one comes out. */
export const SWALLOW_MS = 1150;

/** Elements with this attribute fall in as one piece, text falls in letter by letter. Other graphics just disappear. */
export const PIECE = "data-sf-piece";

const STEPS = 16;
// The farthest piece starts last and must be gone before SWALLOW_MS.
const FIRST_START_MS = 60;
const LAST_START_MS = 460;
const FALL_MS = 680;
const LETTER_STYLE = ["font-family", "font-size", "font-weight", "font-variant-numeric", "color", "text-shadow"];
// How far something turns around the hole while it falls.
const WINDING = 1.15;

/** Spiral into the hole. `progress` 0 to 1, positions relative to the hole. Dust and letters use the same path. */
export function infall(distance: number, angle: number, progress: number) {
	const left = Math.max(0.03, 1 - Math.pow(progress, 2.3));
	const turned = angle + WINDING * Math.log(left);
	return { x: Math.cos(turned) * distance * left, y: Math.sin(turned) * distance * left, distance: distance * left, angle: turned };
}

/**
 * Tears a scene apart: puts copies of its letters and icons into `target` and lets each one fall into the hole,
 * the closest first, stretched towards it. The scene itself must be hidden by the caller.
 */
export function swallowScene(scene: HTMLElement, target: HTMLElement) {
	const origin = scene.getBoundingClientRect();
	const centerX = origin.left + HOLE_X;
	const centerY = origin.top + HOLE_Y;
	const pieces: Array<{ element: HTMLElement; box: DOMRect; x: number; y: number; distance: number }> = [];
	const add = (element: HTMLElement, box: DOMRect) => {
		if (box.width < 0.5 || box.height < 0.5) return;
		Object.assign(element.style, {
			position: "absolute",
			margin: "0",
			left: `${box.left - origin.left}px`,
			top: `${box.top - origin.top}px`,
			width: `${box.width}px`,
			height: `${box.height}px`,
		});
		const x = box.left + box.width / 2 - centerX;
		const y = box.top + box.height / 2 - centerY;
		pieces.push({ element, box, x, y, distance: Math.max(1, Math.hypot(x, y)) });
	};

	const range = document.createRange();
	const collect = (node: Node) => {
		if (node instanceof Text) {
			const parent = node.parentElement;
			if (!parent || !node.data.trim()) return;
			const style = getComputedStyle(parent);
			for (let index = 0; index < node.length; index += 1) {
				if (!node.data[index].trim()) continue;
				range.setStart(node, index);
				range.setEnd(node, index + 1);
				const box = range.getBoundingClientRect();
				const letter = document.createElement("span");
				letter.textContent = node.data[index];
				// Not the `font` shorthand: it is empty when tabular numbers are on.
				for (const property of LETTER_STYLE) letter.style.setProperty(property, style.getPropertyValue(property));
				letter.style.lineHeight = `${box.height}px`;
				add(letter, box);
			}
		} else if (node instanceof HTMLElement && node.hasAttribute(PIECE)) {
			add(node.cloneNode(true) as HTMLElement, node.getBoundingClientRect());
		} else if (!(node instanceof HTMLCanvasElement)) {
			node.childNodes.forEach(collect);
		}
	};
	collect(scene);

	const farthest = Math.max(1, ...pieces.map((piece) => piece.distance));
	target.replaceChildren(...pieces.map((piece) => piece.element));
	for (const { element, box, x, y, distance } of pieces) {
		const angle = Math.atan2(y, x);
		const frames = Array.from({ length: STEPS + 1 }, (_, step): Keyframe => {
			const progress = step / STEPS;
			const now = infall(distance, angle, progress);
			const stretch = Math.pow(progress, 2.6);
			// Pulled long towards the hole and squeezed sideways.
			const long = (1 + stretch * 2.6) * (1 - 0.6 * Math.pow(progress, 7));
			const thin = 1 - 0.82 * stretch;
			// Big pieces must shrink to fit into the hole.
			const fit = Math.min(1, (now.distance * 1.1) / (Math.max(box.width, box.height) * long));
			const size = 1 + (fit - 1) * Math.min(1, progress * 1.7);
			const swing = now.angle - angle;
			return {
				transform: `translate(${(now.x - x).toFixed(2)}px, ${(now.y - y).toFixed(2)}px) rotate(${now.angle.toFixed(3)}rad) scale(${(long * size).toFixed(3)}, ${(thin * size).toFixed(3)}) rotate(${(swing * 0.75 - now.angle).toFixed(3)}rad)`,
				// Gone at the edge of the hole. What starts right above the hole fades out instead of vanishing.
				opacity: Math.min(1, Math.max(0, (now.distance - 22) / 26, 1 - progress * 2)),
			};
		});
		element.animate(frames, { duration: FALL_MS, delay: FIRST_START_MS + (distance / farthest) * (LAST_START_MS - FIRST_START_MS), fill: "both" });
	}
}
