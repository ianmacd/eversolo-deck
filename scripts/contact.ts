/** Draws every key on one sheet, to look them over: tsx scripts/contact.ts <out.png> */
import { writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import * as art from "../src/art";

const now = { text: "−32.5 dB", part: 0.67 };
const names = ["Minimum phase", "Linear phase apodizing", "Linear phase fast roll-off", "Minimum phase slow roll-off low dispersion"];
const keys = [
	art.home(), art.back(), art.nowPlaying(), art.screen(), art.screen("off"), art.restart(), art.power(), art.wake(), art.holding("power", 0.6, "Power Off"),
	art.portToggle("input"), ...Object.entries(art.INPUTS).map(([t, n]) => art.port("input", t, n)), art.port("input", "USB", "USB-B In", true), art.port("input", "USB", "USB-B In", false),
	art.portToggle("output"), ...Object.entries(art.OUTPUTS).map(([t, n]) => art.port("output", t, n)), art.port("output", "XLR", "BAL-XLR", true), art.port("output", "XLR", "BAL-XLR", false), art.port("input", "NEW", "Something In"),
	art.vuPower(true), art.vuPower(false), ...[0, 1, 2, 20].map((i) => art.choice("vuStyle", i, `VU meter ${i + 1}`)), art.choice("vuStyle", 4, "VU meter 5", true), art.choice("vuStyle", 4, "VU meter 5", false),
	art.spectrumPower(true), art.spectrumPower(false), art.choice("spectrumStyle", -1, "Spectrum style"), ...[0, 1, 2].map((i) => art.choice("spectrumStyle", i, `Spectrum ${i + 1}`)),
	...[0, 1, 2].map((i) => art.choice("theme", i, `Theme ${i + 1}`)), art.choice("knobTheme", 0, "Knob: Off"), art.choice("knobTheme", 4, "Knob: Theme 4"),
	...names.map((n, i) => art.choice("filter", i, n)), art.choice("filter", 1, names[1]!, false), art.choice("replayGain", 0, "Gain: Off"), art.choice("replayGain", 2, "Gain: Album"),
	art.brightness(undefined), art.brightness(0.61), art.brightness(0.25, 75), art.dsp(undefined), art.dsp(true), art.dsp(false), art.toggle(undefined, "Subwoofer"), art.toggle(true, "Previous Restarts"), art.toggle(false, "Gapless"), art.app(), art.app("Room Correction Pro"),
	art.previous(), art.playPause(undefined), art.playPause(true, 0.3), art.playPause(false, 0.7), art.next(), art.repeat(undefined), art.repeat("off"), art.repeat("one"), art.repeat("all"),
	art.shuffle(undefined), art.shuffle(false), art.seek(30), art.seek(-10), art.volumeStep(1), art.volumeStep(-1, now), art.volumePreset("−40"), art.volumePreset("−32.5", now), art.mute(true), art.mute(false),
	art.sleepTimer(undefined), art.sleepTimer(0), art.sleepTimer(40), art.sleepTimer(120), art.sleepTimer(0, 30), art.cardIcon("title", "Title"), art.cardIcon("album", "Album"), art.cardIcon("artist", "Artist"), art.cardIcon("info", "Format"), art.cardIcon("signal", "Signal"),
	art.cardIcon("device", "Streamer"), art.card("title", "Title", "Cross Hands (Hidden Orchestra Remix)"), art.card("info", "Format", "PCM 24-bit 44.1 kHz"), art.card("signal", "Signal", "Roon Ready\nPCM 44.1 kHz"), art.problem("Set IP address"), art.plugin(), art.volumeDialIcon(), art.brightnessDialIcon(), art.playingDialIcon(),
];
const across = 12;
const size = 152;
const rows = Math.ceil(keys.length / across);
const cells = keys.map((k, i) => {
	const png = new Resvg(k, { font: { loadSystemFonts: true, defaultFontFamily: "Segoe UI" } }).render().asPng().toString("base64");
	return `<image x="${(i % across) * size + 4}" y="${Math.floor(i / across) * size + 4}" width="144" height="144" href="data:image/png;base64,${png}"/>`;
});
writeFileSync(process.argv[2]!, new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${across * size}" height="${rows * size}"><rect width="100%" height="100%" fill="#111"/>${cells.join("")}</svg>`).render().asPng());
