const VERTEX = `
attribute vec2 a_corner;
void main() { gl_Position = vec4(a_corner, 0.0, 1.0); }
`;

// Lengths in the 3D part are in units of the event horizon. The dark shadow of such a hole has a radius of 2.6 units.
const FRAGMENT = `
precision highp float;
uniform vec2 u_size;
uniform vec2 u_hole;
uniform float u_radius;
uniform float u_time;
uniform float u_pull;
uniform float u_heavy;
uniform float u_fire;
uniform sampler2D u_splash;
uniform float u_hasSplash;

const float SHADOW = 2.6;
const float CAMERA = 24.0;
const float FAR = 13.0;

mat2 turn(float angle) { float s = sin(angle), c = cos(angle); return mat2(c, -s, s, c); }

float hash(vec3 p) {
	p = fract(p * 0.3183099 + 0.1);
	p *= 17.0;
	return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
		f.z);
}

// Glowing gas at a point of the disc: streaks that race around the hole, inner ones faster, and drift inwards.
vec4 gas(vec3 at, vec3 ray) {
	float r = length(at.xz);
	float shape = smoothstep(2.1, 2.9, r) * (1.0 - smoothstep(4.6, 8.2, r));
	if (shape <= 0.0) return vec4(0.0);
	float angle = atan(at.z, at.x) + u_time * 15.0 * pow(r, -1.5) + 1.6 * log(r);
	vec2 around = vec2(cos(angle), sin(angle));
	float fine = noise(vec3(r * 9.0 + u_time * 5.0, around * 3.2));
	float broad = noise(vec3(r * 2.6 + u_time * 2.2, around * 1.5 + 7.0));
	float streaks = pow(fine, 1.6) * 1.25 + pow(broad, 2.0) * 1.2;
	// The side that moves towards the viewer is brighter.
	vec3 motion = vec3(at.z, 0.0, -at.x) / r;
	float beam = pow(1.0 / (1.0 + 0.42 * dot(motion, ray)), 3.0);
	float heat = clamp((r - 2.4) / 4.6, 0.0, 1.0);
	vec3 hot = mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.62, 0.3), u_heavy);
	vec3 mid = mix(vec3(1.0, 0.68, 0.27), vec3(0.95, 0.3, 0.1), u_heavy);
	vec3 cool = mix(vec3(0.95, 0.32, 0.08), vec3(0.45, 0.07, 0.04), u_heavy);
	vec3 color = heat < 0.4 ? mix(hot, mid, heat / 0.4) : mix(mid, cool, (heat - 0.4) / 0.6);
	float light = shape * (0.12 + streaks) * beam * mix(2.6, 0.9, heat);
	return vec4(color * light, clamp(shape * (0.25 + streaks), 0.0, 1.0));
}

// Same artwork, position and fade as the splash in StarPanel.
vec3 backdrop(vec2 at) {
	vec2 uv = (at - vec2(36.0, -6.0)) / vec2(576.0, 324.0);
	float x = at.x / u_size.x;
	float shown = smoothstep(0.16, 0.5, x) * (1.0 - 0.73 * smoothstep(0.72, 1.0, x));
	vec3 base = mix(vec3(0.085, 0.068, 0.06), vec3(0.2, 0.1, 0.04), u_fire * 0.7);
	vec3 art = texture2D(u_splash, clamp(uv, 0.0, 1.0)).rgb;
	return mix(base, art, shown * mix(0.6, 0.78, u_fire) * u_hasSplash);
}

void main() {
	vec2 pixel = vec2(gl_FragCoord.x, u_size.y - gl_FragCoord.y);
	vec2 off = pixel - u_hole;
	float unit = max(u_radius, 0.5) / SHADOW;
	vec2 p = turn(0.2) * vec2(off.x, -off.y) / unit;

	vec3 eye = vec3(0.0, sin(0.13), cos(0.13)) * CAMERA;
	vec3 forward = -normalize(eye);
	vec3 right = vec3(1.0, 0.0, 0.0);
	vec3 up = cross(right, forward);
	vec3 start = eye;
	vec3 ray = normalize(forward * CAMERA + right * p.x + up * p.y);

	vec3 glow = vec3(0.0);
	float cover = 0.0;
	float caught = 0.0;
	vec2 bent = p;

	// Only rays that come close are bent enough to see it.
	float along = -dot(start, ray);
	float nearest = length(start + ray * along);
	if (nearest < FAR) {
		vec3 at = start + ray * (along - sqrt(FAR * FAR - nearest * nearest));
		vec3 speed = ray;
		vec3 spin = cross(at, speed);
		float spin2 = dot(spin, spin);
		for (int i = 0; i < 170; i++) {
			float r = length(at);
			if (r < 1.0) { caught = 1.0; break; }
			if (r > FAR + 0.5) break;
			float hop = clamp(r * 0.085, 0.05, 0.7);
			speed += -1.5 * spin2 * at / pow(r, 5.0) * hop;
			vec3 next = at + speed * hop;
			if (at.y * next.y < 0.0) {
				vec4 hit = gas(mix(at, next, at.y / (at.y - next.y)), normalize(speed));
				glow += hit.rgb * (1.0 - cover);
				cover += hit.a * (1.0 - cover) * 0.85;
			}
			at = next;
		}
		// Where the bent ray meets a wall behind the hole, scaled back to the screen.
		speed = normalize(speed);
		float depth = dot(speed, forward);
		if (caught < 0.5) {
			vec3 wall = at + speed * ((FAR - dot(at, forward)) / max(depth, 0.12));
			bent = vec2(dot(wall, right), dot(wall, up)) * CAMERA / (CAMERA + FAR);
		}
	}

	// The artwork itself is dragged around and into the hole.
	float reach = length(off);
	float grip = exp(-reach / (46.0 + u_pull * 60.0)) * u_pull;
	bent = turn(-grip * 3.4) * bent * (1.0 + grip * 1.5);
	vec2 source = turn(-0.2) * bent * unit;
	vec3 behind = backdrop(u_hole + vec2(source.x, -source.y)) * (1.0 - caught);
	behind *= 1.0 - 0.45 * smoothstep(120.0, 20.0, reach);

	float ring = exp(-abs(length(p) - SHADOW) * 7.0) * (1.0 - caught * 0.6);
	vec3 ringColor = mix(vec3(1.0, 0.86, 0.6), vec3(1.0, 0.45, 0.18), u_heavy);
	float halo = exp(-max(length(p) - SHADOW, 0.0) * 0.55) * (1.0 - caught);
	glow += ringColor * (ring * 0.9 + halo * 0.2);
	glow = 1.0 - exp(-glow * 1.25);

	float open = smoothstep(2.0, 16.0, u_radius);
	float wall = smoothstep(250.0, 110.0, reach) * smoothstep(0.0, 0.25, u_pull);
	float alpha = max(max(wall, caught), max(glow.r, max(glow.g, glow.b)));
	vec3 color = behind * (1.0 - cover) * max(wall, caught) + glow;
	gl_FragColor = vec4(min(color, vec3(1.0)) * open, min(alpha, 1.0) * open);
}
`;

export type BlackHoleFrame = {
	/** Radius of the dark center in pixels. */
	radius: number;
	/** Seconds since it opened. */
	time: number;
	/** 0 to 1: how strongly it drags the artwork. */
	pull: number;
	/** Darker and redder, for a loss. */
	heavy: boolean;
	/** The panel burns because of a win streak. */
	burning: boolean;
};

/** A ray-traced black hole with a glowing disc that bends the splash art behind it. Null without WebGL. */
export function createBlackHole(canvas: HTMLCanvasElement, holeX: number, holeY: number, splashUrl: string) {
	const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
	if (!gl) return null;
	const program = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, VERTEX],
		[gl.FRAGMENT_SHADER, FRAGMENT],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) return null;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		console.error("Black hole shader:", gl.getProgramInfoLog(program));
		return null;
	}
	gl.useProgram(program);
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
	const corner = gl.getAttribLocation(program, "a_corner");
	gl.enableVertexAttribArray(corner);
	gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
	const at = (name: string) => gl.getUniformLocation(program, name);
	const uniforms = {
		radius: at("u_radius"),
		time: at("u_time"),
		pull: at("u_pull"),
		heavy: at("u_heavy"),
		fire: at("u_fire"),
		hasSplash: at("u_hasSplash"),
	};
	gl.uniform2f(at("u_size"), canvas.width, canvas.height);
	gl.uniform2f(at("u_hole"), holeX, holeY);

	gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
	gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([26, 21, 18]));
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	const splash = new Image();
	splash.crossOrigin = "anonymous";
	splash.onload = () => {
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, splash);
		gl.uniform1f(uniforms.hasSplash, 1);
	};
	splash.src = splashUrl;

	return {
		draw({ radius, time, pull, heavy, burning }: BlackHoleFrame) {
			gl.uniform1f(uniforms.radius, radius);
			gl.uniform1f(uniforms.time, time);
			gl.uniform1f(uniforms.pull, pull);
			gl.uniform1f(uniforms.heavy, heavy ? 1 : 0);
			gl.uniform1f(uniforms.fire, burning ? 1 : 0);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		},
		clear() {
			gl.clearColor(0, 0, 0, 0);
			gl.clear(gl.COLOR_BUFFER_BIT);
		},
	};
}
