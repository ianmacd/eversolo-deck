/**
 * All key artwork, as 144 x 144 SVG. Stream Deck draws SVG with a basic renderer, so this keeps to shapes, gradients
 * and opacity: no filters, masks or clip paths.
 */
import { fit } from "./text";

const FONT = "Segoe UI, Arial, sans-serif";

export function esc(s: string): string {
	return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}

type Palette = readonly [from: string, to: string, glow: string];

/** One hue per family, so that a page of keys can be read by colour. */
export const PALETTES = {
	home: ["#ff9a3d", "#d6246e", "#ffe28a"],
	back: ["#19c9b4", "#0b4f8a", "#a5fff0"],
	playing: ["#ff4fa3", "#5b1fb8", "#ffc1ec"],
	screen: ["#23b5ff", "#1b3fb5", "#c4f1ff"],
	input: ["#22c77a", "#065a63", "#c5ffd9"],
	inputOff: ["#2f5550", "#12262b", "#7fb3a6"],
	vuOff: ["#4a4550", "#17151c", "#8d8797"],
	previous: ["#7a5cff", "#2b1a8f", "#d3c8ff"],
	play: ["#ff5a5f", "#a3123f", "#ffd0a8"],
	pause: ["#ff8a2b", "#c01f4a", "#ffe3a3"],
	next: ["#5c7cff", "#1a2f9c", "#c8d8ff"],
	repeat: ["#ffb81f", "#c7480a", "#fff0a6"],
	shuffle: ["#9bd62a", "#0f7a4c", "#f2ffb0"],
	modeOff: ["#4b5163", "#1c1f2b", "#8f98b3"],
	volume: ["#1fd0e8", "#1450b0", "#c9fbff"],
	mute: ["#ff5b4d", "#7d0f2e", "#ffc3b0"],
	seek: ["#d95cff", "#4b1a9e", "#f5cfff"],
	sleep: ["#5b6cff", "#2a0f5e", "#ffd9a0"],
	restart: ["#ff9f1c", "#8f2a0b", "#ffe6a8"],
	power: ["#ff3d4f", "#5e0718", "#ffb0a8"],
	title: ["#ff5fa0", "#571a63", "#ffc7e0"],
	album: ["#ffab40", "#7a2a28", "#ffe5b0"],
	artist: ["#35d0a5", "#0f4a68", "#c6ffe9"],
	info: ["#4fa8ff", "#1f2f80", "#cbe6ff"],
	signal: ["#ffd23f", "#8a3d12", "#fff3b8"],
	device: ["#ff6f91", "#3d2a7a", "#ffd3de"],
	output: ["#e0703a", "#5a1f4a", "#ffd9bd"],
	outputOff: ["#5a4038", "#231820", "#b39a90"],
	spectrum: ["#2fe0c2", "#5a2bb0", "#cafff4"],
	theme: ["#ff7ab8", "#3a2a9c", "#ffd9ee"],
	knob: ["#c9a15a", "#3d2a1c", "#ffeec8"],
	brightness: ["#ffc93d", "#b0500f", "#fff4c0"],
	filter: ["#4fd1ff", "#27408f", "#d5f4ff"],
	gain: ["#7ddc5a", "#14605a", "#e2ffcf"],
	dsp: ["#a56bff", "#32157a", "#e6d5ff"],
	setting: ["#38c5d8", "#1d3f7a", "#c9f8ff"],
	app: ["#ff8f5a", "#7a2468", "#ffdcc4"],
	wake: ["#3ddc84", "#0b5a4a", "#d0ffe2"],
	problem: ["#5a5f70", "#1b1d26", "#9aa0b5"],
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof PALETTES;

function svg(p: Palette, body: string, defs = ""): string {
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="144" height="144" viewBox="0 0 144 144"><defs>` +
		`<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient>` +
		`<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${p[2]}" stop-opacity="0.6"/><stop offset="1" stop-color="${p[2]}" stop-opacity="0"/></radialGradient>` +
		`<linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="24" x2="0" y2="96"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>` +
		`<linearGradient id="badge" gradientUnits="userSpaceOnUse" x1="0" y1="-26" x2="0" y2="26"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>` +
		`<linearGradient id="foot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.45"/></linearGradient>` +
		`${defs}</defs><rect width="144" height="144" fill="url(#bg)"/>` +
		`<circle cx="22" cy="12" r="70" fill="#ffffff" fill-opacity="0.07"/><circle cx="132" cy="120" r="58" fill="#000000" fill-opacity="0.08"/>` +
		`<circle cx="72" cy="58" r="66" fill="url(#glow)"/><rect y="88" width="144" height="56" fill="url(#foot)"/>${body}</svg>`
	);
}

function text(s: string, x: number, y: number, size: number, o: { fill?: string; anchor?: string; weight?: number; opacity?: number } = {}): string {
	return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${o.weight ?? 700}" text-anchor="${o.anchor ?? "middle"}" fill="${o.fill ?? "#ffffff"}" fill-opacity="${o.opacity ?? 1}">${esc(s)}</text>`;
}

function label(s: string): string {
	const f = fit(s, 132, 1, [20, 18, 16, 14, 12]);
	return text(f.lines[0] ?? "", 72, 130, f.size);
}

const line = (d: string, width = 8, stroke = "url(#ink)", extra = ""): string =>
	`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const fill = (d: string, colour = "url(#ink)", extra = ""): string => `<path d="${d}" fill="${colour}" stroke="${colour}" stroke-width="5" stroke-linejoin="round" ${extra}/>`;
const shade = (inner: string): string => `<g transform="translate(0 4)" opacity="0.28">${inner}</g>`;
/** A line with a soft drop shadow. */
const drawn = (d: string, width = 8): string => shade(line(d, width, "#000000")) + line(d, width);
const solid = (d: string): string => shade(fill(d, "#000000")) + fill(d);

// ---------- Remote control ----------

export function home(): string {
	return svg(
		PALETTES.home,
		solid("M72 26 L112 60 L102 60 L102 96 L42 96 L42 60 L32 60 Z") +
			`<rect x="62" y="68" width="20" height="29" rx="4" fill="#d6246e"/><rect x="64.500" y="70.500" width="15" height="26" rx="2.500" fill="#ffd257"/><circle cx="76" cy="84" r="1.800" fill="#b3400f"/>` +
			`<rect x="88" y="30" width="9" height="16" rx="2" fill="#ffffff"/>` +
			label("Home"),
	);
}

export function back(): string {
	return svg(PALETTES.back, drawn("M54 32 L32 54 L54 76 M34 54 L88 54 A20 20 0 0 1 88 94 L58 94", 10) + label("Back"));
}

export function nowPlaying(): string {
	const bars = [
		[88, 26, "#ffe066"],
		[98, 42, "#7dffcf"],
		[108, 18, "#8fd0ff"],
	]
		.map(([x, h, c]) => `<rect x="${x}" y="${84 - Number(h)}" width="7" height="${h}" rx="3" fill="${c}"/>`)
		.join("");
	return svg(
		PALETTES.playing,
		`<rect x="22" y="28" width="100" height="68" rx="10" fill="#000000" fill-opacity="0.25" transform="translate(0 4)"/><rect x="22" y="28" width="100" height="68" rx="10" fill="#22093f" stroke="url(#ink)" stroke-width="5"/>` +
			vinyl(54, 62, 24, "#ffc35a") +
			bars +
			label("Now Playing"),
	);
}

function vinyl(x: number, y: number, r: number, colour: string): string {
	return (
		`<circle cx="${x}" cy="${y}" r="${r}" fill="#0c0714"/><circle cx="${x}" cy="${y}" r="${r * 0.82}" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.500"/>` +
		`<circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.500"/><circle cx="${x}" cy="${y}" r="${r * 0.4}" fill="${colour}"/><circle cx="${x}" cy="${y}" r="${r * 0.1}" fill="#ffffff"/>`
	);
}

export function screen(state?: "on" | "off"): string {
	const rays = Array.from({ length: 8 }, (_, i) => {
		const a = (i * Math.PI) / 4;
		return line(`M${(72 + 17 * Math.cos(a)).toFixed(1)} ${(56 + 17 * Math.sin(a)).toFixed(1)} L${(72 + 23 * Math.cos(a)).toFixed(1)} ${(56 + 23 * Math.sin(a)).toFixed(1)}`, 4, "#ffd84a");
	}).join("");
	return svg(
		PALETTES.screen,
		`<rect x="22" y="30" width="100" height="60" rx="9" fill="#000000" fill-opacity="0.28"/><rect x="22" y="26" width="100" height="60" rx="9" fill="#0a1c4d" stroke="url(#ink)" stroke-width="5"/>` +
			(state === "off" ? "" : `${rays}<circle cx="72" cy="56" r="11" fill="#ffd84a"/>`) +
			line("M56 98 L88 98", 7) +
			label(state === "on" ? "Screen On" : state === "off" ? "Screen Off" : "Screen"),
	);
}

export function restart(): string {
	return svg(PALETTES.restart, drawn("M100 44 A34 34 0 1 0 106 64", 10) + solid("M106 24 L106 50 L82 46 Z") + label("Restart"));
}

export function power(): string {
	return svg(PALETTES.power, drawn("M52 38 A34 34 0 1 0 92 38 M72 24 L72 58", 10) + label("Power Off"));
}

export function wake(): string {
	return svg(PALETTES.wake, drawn("M52 38 A34 34 0 1 0 92 38 M72 24 L72 58", 10) + label("Power On"));
}

/** Shown while a key that must be held is held. `part` runs from 0 to 1. */
export function holding(p: PaletteName, part: number, what: string): string {
	const end = Math.min(0.999, Math.max(0.001, part)) * 2 * Math.PI;
	return svg(
		PALETTES[p],
		`<circle cx="72" cy="58" r="36" fill="none" stroke="#000000" stroke-opacity="0.3" stroke-width="10"/>` +
			line(`M72 22 A36 36 0 ${end > Math.PI ? 1 : 0} 1 ${(72 + 36 * Math.sin(end)).toFixed(1)} ${(58 - 36 * Math.cos(end)).toFixed(1)}`, 10) +
			text("Hold", 72, 65, 20) +
			label(what),
	);
}

// ---------- Inputs and outputs ----------

/** The DMP-A10's sockets, by the API's "tag". The streamer's own names are used once they are known. */
export const INPUTS: Record<string, string> = {
	XMOS: "Internal player",
	BT: "Bluetooth",
	USB: "USB-B",
	SPDIF: "Optical 1",
	SPDIF1: "Optical 2",
	RCA: "Coaxial 1",
	RCA0: "Coaxial 2",
	EARC: "ARC",
	RCA_A: "RCA 1",
	RCA_A2: "RCA 2",
	XLR_A: "XLR",
};
export const OUTPUTS: Record<string, string> = { XLR: "XLR", RCA: "RCA", XLRRCA: "XLR/RCA", SPDIF: "OPT/COAX", USB: "USB DAC" };

type Glyph = "player" | "bluetooth" | "usb" | "optical" | "coaxial" | "arc" | "rca" | "xlr" | "both" | "digital" | "other";
const INPUT_GLYPHS: Record<string, Glyph> = { XMOS: "player", BT: "bluetooth", USB: "usb", SPDIF: "optical", SPDIF1: "optical", RCA: "coaxial", RCA0: "coaxial", EARC: "arc", RCA_A: "rca", RCA_A2: "rca", XLR_A: "xlr" };
const OUTPUT_GLYPHS: Record<string, Glyph> = { XLR: "xlr", RCA: "rca", XLRRCA: "both", SPDIF: "digital", USB: "usb" };

function xlr(x: number, y: number, r: number, dark: string): string {
	const pin = (a: number, b: number): string => `<circle cx="${(x + a * r).toFixed(1)}" cy="${(y + b * r).toFixed(1)}" r="${(r / 6).toFixed(1)}" fill="#ffd257"/>`;
	return (
		shade(`<circle cx="${x}" cy="${y}" r="${r}" fill="#000000"/>`) +
		`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#ink)"/><circle cx="${x}" cy="${y}" r="${r * 0.75}" fill="${dark}"/><rect x="${x - r / 6}" y="${y - r}" width="${r / 3}" height="${r / 3}" rx="3" fill="${dark}"/>` +
		pin(-0.36, -0.19) + pin(0.36, -0.19) + pin(0, 0.39)
	);
}

function optical(x: number, y: number, k: number, dark: string): string {
	return `<g transform="translate(${x} ${y}) scale(${k})">${solid("M-26 -26 L26 -26 L26 16 L14 30 L-14 30 L-26 16 Z")}<rect x="-16" y="-14" width="32" height="28" rx="5" fill="${dark}"/><circle r="15" fill="#ff3b3b" fill-opacity="0.35"/><circle r="8" fill="#ff4b4b"/><circle cx="-2" cy="-2" r="2.800" fill="#ffd6d0"/></g>`;
}

function glyph(kind: Glyph, dark: string): string {
	switch (kind) {
		case "player":
			return shade(`<circle cx="72" cy="58" r="35" fill="#000000"/>`) + `<circle cx="72" cy="58" r="35" fill="url(#ink)"/><circle cx="72" cy="58" r="28" fill="${dark}"/>` + `<path d="M63 42 L63 74 L90 58 Z" fill="#ffc35a" stroke="#ffc35a" stroke-width="4" stroke-linejoin="round"/>`;
		case "usb":
			return (
				drawn("M72 94 L72 34 M72 78 L48 64 L48 52 M72 70 L96 56 L96 46", 7) +
				solid("M72 20 L81 35 L63 35 Z") +
				`<circle cx="72" cy="94" r="8.500" fill="url(#ink)"/><circle cx="48" cy="49" r="7" fill="#ffe066"/><rect x="89.500" y="37" width="13" height="13" rx="2" fill="#7dffcf"/>`
			);
		case "optical":
			return optical(72, 58, 1, dark);
		case "coaxial":
			return socket(72, 58, 34, "#ff9a3d", dark);
		case "digital":
			return optical(46, 58, 0.78, dark) + socket(98, 58, 22, "#ff9a3d", dark);
		case "rca":
			return socket(48, 58, 21, "#ffffff", dark) + socket(96, 58, 21, "#ff4b4b", dark);
		case "xlr":
			return xlr(72, 58, 36, dark);
		case "both":
			return xlr(46, 58, 25, dark) + socket(98, 58, 21, "#ff4b4b", dark);
		case "arc":
			return solid("M34 40 L110 40 L110 62 L98 76 L46 76 L34 62 Z") + `<path d="M43 48 L101 48 L101 60 L94 68 L50 68 L43 60 Z" fill="${dark}"/>` + [54, 63, 72, 81, 90].map((x) => `<rect x="${x - 2}" y="53" width="4" height="9" rx="1" fill="#ffd257"/>`).join("");
		case "bluetooth":
			return `<rect x="46" y="20" width="52" height="76" rx="26" fill="#000000" fill-opacity="0.25" transform="translate(0 4)"/><rect x="46" y="20" width="52" height="76" rx="26" fill="#2f7bff"/>` + line("M58 44 L86 72 L72 86 L72 30 L86 44 L58 72", 6, "#ffffff");
		default:
			return drawn("M38 58 L92 58 M74 38 L94 58 L74 78", 9) + line("M108 30 L108 86", 8);
	}
}

function socket(x: number, y: number, r: number, ring: string, dark: string): string {
	return shade(`<circle cx="${x}" cy="${y}" r="${r}" fill="#000000"/>`) + `<circle cx="${x}" cy="${y}" r="${r}" fill="${ring}"/><circle cx="${x}" cy="${y}" r="${r * 0.68}" fill="${dark}"/><circle cx="${x}" cy="${y}" r="${r * 0.42}" fill="#e9edf2"/><circle cx="${x}" cy="${y}" r="${r * 0.18}" fill="${dark}"/>`;
}

const LAMP = `<circle cx="126" cy="18" r="10" fill="#7dffcf" fill-opacity="0.35"/><circle cx="126" cy="18" r="6" fill="#d8ffe9"/>`;

export type Side = "input" | "output";
export const socketName = (side: Side, tag: string): string => (side === "input" ? INPUTS : OUTPUTS)[tag] ?? tag;

/** One input or output. `active` is true when in use, false when not, and undefined when that isn't the question. */
export function port(side: Side, tag: string, name: string, active?: boolean): string {
	const kind = (side === "input" ? INPUT_GLYPHS : OUTPUT_GLYPHS)[tag] ?? "other";
	const p = side === "input" ? (active === false ? PALETTES.inputOff : PALETTES.input) : active === false ? PALETTES.outputOff : PALETTES.output;
	const dark = side === "input" ? "#06343d" : "#43122f";
	return svg(p, (active === false ? `<g opacity="0.62">${glyph(kind, dark)}</g>` : glyph(kind, dark)) + (active ? LAMP : "") + label(name.replace(/ (In|Out)$/, "")));
}

export function portToggle(side: Side): string {
	return svg(PALETTES[side], drawn("M34 44 L104 44 M88 28 L106 44 L88 60 M110 78 L40 78 M56 62 L38 78 L56 94", 9) + label(side === "input" ? "Input" : "Output"));
}

// ---------- VU meter, spectrum and themes ----------

const METER_COLOURS: Palette[] = [
	["#ffb347", "#8a3a0a", "#ffe9b8"],
	["#2fc4ff", "#0f3f8f", "#c9f2ff"],
	["#3ddc6f", "#0b5a3a", "#d0ffd9"],
	["#a05cff", "#3a1287", "#e4d0ff"],
	["#ff4a4a", "#7a0c1c", "#ffc9bd"],
	["#dfe6f2", "#66708a", "#ffffff"],
	["#2fe0c2", "#0a5560", "#cafff4"],
	["#ffd93b", "#8f5a05", "#fff6bd"],
	["#ff6fa8", "#7a1550", "#ffd0e2"],
	["#7a8cff", "#252a87", "#d5dcff"],
	["#f0a860", "#4a2415", "#ffe6c4"],
];
/** Neighbouring styles differ in colour, so that a step is seen at a glance. The colours are not the streamer's. */
const styleColour = (i: number): Palette => METER_COLOURS[((i % METER_COLOURS.length) + METER_COLOURS.length) % METER_COLOURS.length]!;

function meter(on: boolean, needle: number, accent: string): string {
	const a = needle * 0.8;
	const tip = `${(72 + 46 * Math.sin(a)).toFixed(1)} ${(88 - 46 * Math.cos(a)).toFixed(1)}`;
	const ticks = Array.from({ length: 9 }, (_, i) => {
		const t = (-1 + i / 4) * 0.8;
		const p = (r: number): string => `${(72 + r * Math.sin(t)).toFixed(1)} ${(88 - r * Math.cos(t)).toFixed(1)}`;
		return line(`M${p(43)} L${p(50)}`, 3, i > 5 ? "#e8323c" : on ? "#3b2a1c" : "#77727f");
	}).join("");
	return (
		`<rect x="16" y="30" width="112" height="68" rx="10" fill="#000000" fill-opacity="0.35"/><rect x="16" y="26" width="112" height="68" rx="10" fill="#15121a"/>` +
		`<rect x="22" y="32" width="100" height="56" rx="6" fill="${on ? "url(#face)" : "#2c2933"}"/>${ticks}` +
		line(`M72 88 L${tip}`, 3.5, on ? "#d9202e" : "#8d8797") +
		`<path d="M58 88 A14 14 0 0 1 86 88 Z" fill="${on ? accent : "#46424f"}"/>`
	);
}

const FACE = (colour: string): string => `<radialGradient id="face" cx="0.5" cy="0.9" r="0.9"><stop offset="0" stop-color="#fffbe8"/><stop offset="1" stop-color="${colour}"/></radialGradient>`;

export function vuPower(on: boolean): string {
	const p = on ? (["#ffb347", "#a32a1a", "#fff0b8"] as const) : PALETTES.vuOff;
	return svg(p, meter(on, on ? 0.45 : -1, "#a32a1a") + label(on ? "VU On" : "VU Off"), FACE("#ffd98a"));
}

function bars(on: boolean, colours: readonly string[]): string {
	const heights = [22, 40, 54, 36, 60, 46, 28, 16];
	return (
		`<rect x="16" y="30" width="112" height="68" rx="10" fill="#000000" fill-opacity="0.35"/><rect x="16" y="26" width="112" height="68" rx="10" fill="#120c1f"/>` +
		heights.map((h, i) => `<rect x="${23 + i * 12.5}" y="${89 - (on ? h : 6)}" width="9.500" height="${on ? h : 6}" rx="2.500" fill="${on ? colours[i % colours.length] : "#5d5768"}"/>`).join("")
	);
}
const RAINBOW = ["#ff5f7e", "#ff8f5a", "#ffd257", "#a8e05a", "#4fe0a5", "#4fc8ff", "#7a8cff", "#c77dff"] as const;

export function spectrumPower(on: boolean): string {
	return svg(on ? PALETTES.spectrum : PALETTES.vuOff, bars(on, RAINBOW) + label(on ? "Spectrum On" : "Spectrum Off"));
}

/** The settings that are a list of choices, each with its own picture. */
export type ListKind = "vuStyle" | "spectrumStyle" | "theme" | "knobTheme" | "filter" | "replayGain";

function listGlyph(kind: ListKind, i: number): string {
	const c = styleColour(i);
	switch (kind) {
		case "vuStyle":
			return meter(true, 0.1 + ((i * 7) % 5) * 0.12, c[1]);
		case "spectrumStyle":
			return bars(true, i < 0 ? RAINBOW : [c[2], c[0]]);
		case "theme":
			return (
				`<rect x="18" y="32" width="108" height="62" rx="9" fill="#000000" fill-opacity="0.28"/><rect x="18" y="28" width="108" height="62" rx="9" fill="#160d2e" stroke="url(#ink)" stroke-width="5"/><rect x="${i % 2 ? 80 : 28}" y="39" width="36" height="40" rx="4" fill="${c[0]}"/>` +
				[44, 56, 68].map((y, n) => `<rect x="${i % 2 ? 28 : 74}" y="${y}" width="${[42, 30, 36][n]}" height="6" rx="3" fill="${n ? "#a99fd0" : "#ffffff"}"/>`).join("")
			);
		case "knobTheme":
			return shade(`<circle cx="72" cy="58" r="37" fill="#000000"/>`) + `<circle cx="72" cy="58" r="37" fill="url(#ink)"/><circle cx="72" cy="58" r="30" fill="#14100c"/><circle cx="72" cy="58" r="21" fill="none" stroke="${i === 0 ? "#4b443c" : c[0]}" stroke-width="8"/><circle cx="72" cy="58" r="9" fill="${i === 0 ? "#4b443c" : c[2]}"/>`;
		case "filter":
			return line("M22 90 L122 90 M22 90 L22 26", 4, "#ffffff", `stroke-opacity="0.45"`) + drawn("M24 42 L62 42 Q80 42 86 62 Q92 84 104 86 L120 86", 8);
		case "replayGain":
			return [
				[26, 30, "#ffffff"],
				[50, 52, "#ffe066"],
				[74, 40, "#ffffff"],
				[98, 60, "#ffe066"],
			]
				.map(([x, h, f]) => `<rect x="${x}" y="${92 - Number(h)}" width="16" height="${h}" rx="4" fill="${f}"/>`)
				.join("") + line("M20 46 L124 46", 4, "#ff5f4d", `stroke-dasharray="9 8"`);
	}
}
const LIST_PALETTES: Record<ListKind, PaletteName> = { vuStyle: "vuOff", spectrumStyle: "spectrum", theme: "theme", knobTheme: "knob", filter: "filter", replayGain: "gain" };

/** One of a list. `active` marks a key that stands for one fixed choice. */
export function choice(kind: ListKind, index: number, name: string, active?: boolean): string {
	const coloured = kind === "vuStyle" || (kind === "spectrumStyle" && index >= 0);
	const p = active === false || (kind === "replayGain" && index === 0 && active === undefined) ? PALETTES.modeOff : coloured ? styleColour(index) : PALETTES[LIST_PALETTES[kind]];
	return svg(p, (active === false ? `<g opacity="0.7">${listGlyph(kind, index)}</g>` : listGlyph(kind, index)) + (active ? LAMP : "") + caption(name), FACE(styleColour(index)[0]));
}

/** A label that may take two lines, for the longer names. */
function caption(s: string): string {
	const one = fit(s, 132, 1, [20, 18, 16]);
	if (!one.lines[0]?.endsWith("…")) return label(s);
	const f = fit(s, 138, 2, [15, 14, 13, 12]);
	return `<rect y="100" width="144" height="44" fill="#000000" fill-opacity="0.35"/>` + f.lines.map((l, i) => text(l, 72, (f.lines.length > 1 ? 117 : 127) + i * 17, f.size)).join("");
}

export function brightness(part: number | undefined, target?: number): string {
	const rays = Array.from({ length: 12 }, (_, i) => {
		const a = (i * Math.PI) / 6;
		const on = part === undefined || i / 12 < part;
		const p = (r: number): string => `${(72 + r * Math.sin(a)).toFixed(1)} ${(58 - r * Math.cos(a)).toFixed(1)}`;
		return line(`M${p(26)} L${p(36)}`, 6, on ? "#fff3b0" : "#000000", on ? "" : `stroke-opacity="0.28"`);
	}).join("");
	const words = part === undefined ? (target ? `Screen ${target}%` : "Brightness") : `Screen ${Math.round(part * 100)}%`;
	return svg(PALETTES.brightness, shade(`<circle cx="72" cy="58" r="18" fill="#000000"/>`) + `<circle cx="72" cy="58" r="18" fill="#ffffff"/>` + (target ? `<g>${text(String(target), 72, 64, 17, { fill: "#8a3a0a" })}</g>` : "") + rays + label(words));
}

// ---------- DSP, switches and apps ----------

export function dsp(on: boolean | undefined): string {
	const slider = (x: number, y: number, c: string): string => line(`M${x} 28 L${x} 90`, 6, "#ffffff", `stroke-opacity="0.5"`) + `<rect x="${x - 12}" y="${y - 7}" width="24" height="14" rx="5" fill="${c}"/>`;
	const c = on === false ? ["#aab2c8", "#aab2c8", "#aab2c8"] : ["#ffe066", "#7dffcf", "#ff8fbd"];
	return svg(on === false ? PALETTES.modeOff : PALETTES.dsp, slider(40, 68, c[0]!) + slider(72, 44, c[1]!) + slider(104, 60, c[2]!) + label(on === undefined ? "DSP" : on ? "DSP On" : "DSP Off"));
}

export function toggle(on: boolean | undefined, name: string): string {
	const x = on === false ? 50 : 94;
	return svg(
		on === false ? PALETTES.modeOff : PALETTES.setting,
		`<rect x="22" y="34" width="100" height="52" rx="26" fill="#000000" fill-opacity="0.28"/><rect x="22" y="30" width="100" height="52" rx="26" fill="${on === false ? "#2a2f40" : "#7dffcf"}" stroke="url(#ink)" stroke-width="5"/>` + `<circle cx="${x}" cy="56" r="19" fill="#ffffff"/>` + caption(name),
	);
}

export function app(name?: string): string {
	const tiles = [0, 1, 2, 3].map((i) => `<rect x="${40 + (i % 2) * 35}" y="${25 + Math.floor(i / 2) * 35}" width="29" height="29" rx="8" fill="${["#ffffff", "#ffe066", "#7dffcf", "#ffffff"][i]}"/>`).join("");
	return svg(PALETTES.app, `<g transform="translate(0 4)" opacity="0.28"><rect x="40" y="25" width="64" height="64" rx="8" fill="#000000"/></g>` + tiles + caption(name || "Open App"));
}

// ---------- Transport ----------

export function previous(): string {
	return svg(PALETTES.previous, solid("M106 30 L106 90 L62 60 Z") + solid("M68 30 L68 90 L38 60 Z") + drawn("M34 32 L34 88", 8) + label("Previous"));
}

export function next(): string {
	return svg(PALETTES.next, solid("M38 30 L38 90 L82 60 Z") + solid("M76 30 L76 90 L106 60 Z") + drawn("M110 32 L110 88", 8) + label("Next"));
}

/** `part` is how much of the track has played, from 0 to 1. */
export function playPause(playing: boolean | undefined, part?: number): string {
	const bar =
		part === undefined
			? ""
			: `<rect x="16" y="102" width="112" height="6" rx="3" fill="#000000" fill-opacity="0.35"/><rect x="16" y="102" width="${Math.max(6, 112 * Math.min(1, part)).toFixed(1)}" height="6" rx="3" fill="#ffe28a"/>`;
	const pauseGlyph = (x: number, h: number): string => solid(`M${x} ${58 - h} L${x + 14} ${58 - h} L${x + 14} ${58 + h} L${x} ${58 + h} Z`);
	if (playing === undefined) return svg(PALETTES.play, solid("M28 30 L28 86 L72 58 Z") + pauseGlyph(82, 28) + pauseGlyph(106, 28) + label("Play / Pause"));
	return playing ? svg(PALETTES.pause, pauseGlyph(47, 30) + pauseGlyph(83, 30) + bar + label("Pause")) : svg(PALETTES.play, solid("M52 26 L52 90 L104 58 Z") + bar + label("Play"));
}

/** The streamer's repeat, apart from its loop mode numbers. */
export function repeat(mode: "off" | "all" | "one" | undefined): string {
	const off = mode === "off";
	const one = mode === "one";
	return svg(
		off ? PALETTES.modeOff : PALETTES.repeat,
		drawn("M34 58 L34 50 Q34 38 46 38 L104 38 M92 24 L107 38 L92 52 M110 62 L110 70 Q110 82 98 82 L40 82 M52 68 L37 82 L52 96", 8) +
			(one ? `<circle cx="72" cy="60" r="16" fill="#8f2a0b"/>${text("1", 72, 68, 23)}` : "") +
			label(mode === undefined ? "Repeat" : off ? "Repeat Off" : one ? "Repeat One" : "Repeat All"),
	);
}

export function shuffle(on: boolean | undefined): string {
	return svg(
		on === false ? PALETTES.modeOff : PALETTES.shuffle,
		drawn("M32 82 L46 82 C70 82 72 38 98 38 L108 38 M96 25 L110 38 L96 51", 8) + drawn("M32 38 L46 38 C54 38 59 43 63 49 M81 71 C85 77 90 82 98 82 L108 82 M96 69 L110 82 L96 95", 8) + label(on === undefined ? "Shuffle" : on ? "Shuffle On" : "Shuffle Off"),
	);
}

export function seek(seconds: number): string {
	const forward = seconds >= 0;
	const arc = forward ? "M70 28 A34 34 0 1 0 106 62" : "M74 28 A34 34 0 1 1 38 62";
	const head = forward ? "M72 17 L72 39 L89 28 Z" : "M72 17 L72 39 L55 28 Z";
	return svg(PALETTES.seek, drawn(arc, 8) + solid(head) + text(String(Math.abs(seconds)), 72, 72, 27) + label(forward ? "Forward" : "Rewind"));
}

// ---------- Volume ----------

const SPEAKER = "M30 48 L44 48 L62 32 L62 86 L44 70 L30 70 Z";

const levelBar = (part: number): string =>
	`<rect x="16" y="104" width="112" height="6" rx="3" fill="#000000" fill-opacity="0.35"/><rect x="16" y="104" width="${(112 * Math.min(1, Math.max(0, part))).toFixed(1)}" height="6" rx="3" fill="#ffe066"/>`;

/** What to say of the volume now: its text, and how far up it is from 0 to 1. */
export type Shown = { text: string; part: number };

export function volumeStep(direction: 1 | -1, now?: Shown): string {
	const sign = direction > 0 ? "M80 58 L114 58 M97 41 L97 75" : "M80 58 L114 58";
	return svg(PALETTES.volume, solid(SPEAKER) + drawn(sign, 10) + (now ? levelBar(now.part) : "") + label(now?.text ?? (direction > 0 ? "Volume Up" : "Volume Down")));
}

export function volumePreset(target: string, now?: Shown): string {
	const size = target.length > 4 ? 26 : target.length > 3 ? 31 : 38;
	return svg(PALETTES.volume, solid("M16 52 L25 52 L38 39 L38 79 L25 66 L16 66 Z") + text(target, 92, 60 + size * 0.36, size) + (now ? levelBar(now.part) : "") + label("Set Volume"));
}

export function mute(muted: boolean | undefined): string {
	const waves = drawn("M76 46 Q84 59 76 72 M90 36 Q104 59 90 82", 8);
	const cross = drawn("M80 44 L110 74 M110 44 L80 74", 9);
	return svg(muted === false ? PALETTES.volume : PALETTES.mute, solid(SPEAKER) + (muted === false ? waves : cross) + label(muted === undefined ? "Mute" : muted ? "Muted" : "Sound On"));
}

// ---------- Sleep timer ----------

export function sleepTimer(minutes: number | undefined, fixed?: number): string {
	const on = !!minutes;
	const part = on ? Math.min(1, minutes / 120) : 0;
	const end = Math.max(0.001, Math.min(0.999, part)) * 2 * Math.PI;
	const big = on ? String(minutes) : fixed ? String(fixed) : "Z";
	return svg(
		on ? PALETTES.sleep : minutes === undefined ? PALETTES.sleep : PALETTES.modeOff,
		`<circle cx="72" cy="60" r="36" fill="#000000" fill-opacity="0.25" stroke="#ffffff" stroke-opacity="0.25" stroke-width="7"/>` +
			(on ? line(`M72 24 A36 36 0 ${end > Math.PI ? 1 : 0} 1 ${(72 + 36 * Math.sin(end)).toFixed(1)} ${(60 - 36 * Math.cos(end)).toFixed(1)}`, 7, "#ffc46b") : "") +
			text(big, 72, 71, big.length > 2 ? 28 : 32) +
			(big === "Z" ? text("z", 90, 50, 20, { opacity: 0.85 }) + text("z", 102, 36, 14, { opacity: 0.7 }) : "") +
			line("M62 15 L82 15", 7) +
			label(on ? "min to sleep" : minutes === undefined ? "Sleep Timer" : "Sleep: Off"),
	);
}

// ---------- Information cards ----------

export type CardKind = "title" | "album" | "artist" | "info" | "signal" | "device";

function badge(kind: CardKind, x: number, y: number, k: number): string {
	const g: Record<CardKind, string> = {
		title: line("M-4 17 L-4 -14 L16 -19 L16 8", 5) + `<ellipse cx="-10" cy="17" rx="8" ry="6.500" fill="url(#ink)"/><ellipse cx="10" cy="11" rx="8" ry="6.500" fill="url(#ink)"/>`,
		album: vinyl(0, 0, 25, "#ff8a2b"),
		artist: `<rect x="-9" y="-24" width="18" height="30" rx="9" fill="url(#ink)"/>` + line("M-17 -4 Q-17 14 0 14 Q17 14 17 -4 M0 14 L0 24 M-10 24 L10 24", 5),
		info: line("M-24 0 L-16 0 L-10 -16 L0 18 L9 -20 L15 0 L24 0", 5.5),
		signal: `<circle cx="-19" cy="0" r="7" fill="#7dffcf"/><circle cx="19" cy="-14" r="7" fill="#ff8fbd"/><circle cx="19" cy="14" r="7" fill="#8fd0ff"/>` + line("M-10 0 L0 0 M0 0 Q4 -14 10 -14 M0 0 Q4 14 10 14", 5),
		device: `<rect x="-25" y="-15" width="50" height="30" rx="5" fill="url(#ink)"/><rect x="-19" y="-9" width="28" height="18" rx="2" fill="#3d2a7a"/><circle cx="17" cy="0" r="5.500" fill="#ffc35a"/>`,
	};
	return `<g transform="translate(${x} ${y}) scale(${k})">${g[kind].replaceAll("url(#ink)", "url(#badge)")}</g>`;
}

export function cardIcon(kind: CardKind, name: string): string {
	return svg(PALETTES[kind], badge(kind, 72, 60, 1.45) + label(name));
}

/** A key of text, with a small coloured header. */
export function card(kind: CardKind, header: string, value: string): string {
	const f = fit(value, 138, 5, [25, 22, 19, 17, 15], 98);
	const step = f.size * 1.18;
	const first = 90 - ((f.lines.length - 1) * step) / 2 + f.size * 0.35;
	return svg(
		PALETTES[kind],
		`<rect y="36" width="144" height="108" fill="#0a0812" fill-opacity="0.62"/><rect y="36" width="144" height="2.500" fill="${PALETTES[kind][2]}" fill-opacity="0.8"/>` +
			badge(kind, 21, 18, 0.5) +
			text(header, 40, 24, 16, { anchor: "start" }) +
			f.lines.map((l, i) => text(l, 72, first + i * step, f.size, { weight: 600 })).join(""),
	);
}

/** Shown on live keys when there is nothing to show. */
export function problem(message: string): string {
	const f = fit(message, 128, 2, [18, 16, 14]);
	return svg(
		PALETTES.problem,
		drawn("M40 52 Q72 24 104 52 M54 67 Q72 51 90 67", 7) + `<circle cx="72" cy="82" r="6" fill="url(#ink)"/>` + line("M44 90 L100 30", 7, "#ff6b6b") + f.lines.map((l, i) => text(l, 72, (f.lines.length > 1 ? 114 : 126) + i * 20, f.size)).join(""),
	);
}

// ---------- Plug-in and dials ----------

export function plugin(): string {
	const wave = [18, 30, 107, 119].map((x, i) => `<rect x="${x}" y="${72 - [14, 26, 26, 14][i]!}" width="7" height="${2 * [14, 26, 26, 14][i]!}" rx="3.500" fill="#ffffff" fill-opacity="0.85"/>`).join("");
	return svg(["#ff9f2e", "#5a1638", "#ffe3b8"], `<g transform="translate(0 14)">${glyph("player", "#1d1012")}</g>` + wave);
}

export const volumeDialIcon = (): string => svg(PALETTES.volume, dialRing() + `<g transform="translate(29 25) scale(0.6)">${solid(SPEAKER)}${drawn("M76 46 Q84 59 76 72 M90 36 Q104 59 90 82", 9)}</g>` + label("Volume Dial"));
export const brightnessDialIcon = (): string => svg(PALETTES.brightness, dialRing() + `<circle cx="72" cy="60" r="11" fill="#ffffff"/>` + Array.from({ length: 8 }, (_, i) => line(`M72 43 L72 39`, 5, "#ffffff", `transform="rotate(${i * 45} 72 60)"`)).join("") + label("Screen Dial"));
export const playingDialIcon = (): string => svg(PALETTES.playing, dialRing() + vinyl(72, 60, 23, "#ffc35a") + label("Now Playing"));

function dialRing(): string {
	return `<circle cx="72" cy="60" r="38" fill="#000000" fill-opacity="0.25" stroke="#ffffff" stroke-opacity="0.25" stroke-width="7"/>` + line("M45 87 A38 38 0 1 1 110 60", 7, "#ffe066");
}

/** The little picture at the left of a dial's display. */
export function dialBadge(kind: "volume" | "muted" | "disc" | "sun"): string {
	const p = kind === "volume" ? PALETTES.volume : kind === "muted" ? PALETTES.mute : kind === "sun" ? PALETTES.brightness : PALETTES.playing;
	const body = kind === "sun" ? `<circle cx="72" cy="72" r="24" fill="#ffffff"/>` + Array.from({ length: 8 }, (_, i) => line("M72 36 L72 26", 9, "#ffffff", `transform="rotate(${i * 45} 72 72)"`)).join("") : kind === "disc" ? vinyl(72, 72, 52, "#ffc35a") : `<g transform="translate(0 14)">${solid(SPEAKER)}${kind === "muted" ? drawn("M80 44 L110 74 M110 44 L80 74", 9) : drawn("M76 46 Q84 59 76 72 M90 36 Q104 59 90 82", 8)}</g>`;
	return svg(p, body);
}

export function toDataUri(s: string): string {
	return `data:image/svg+xml;base64,${Buffer.from(s, "utf8").toString("base64")}`;
}
