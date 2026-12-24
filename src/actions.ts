import * as art from "./art";
import { EversoloError, type Json } from "./eversolo";
import type { Hub, Topic } from "./hub";
import { ownPlayer, played, playing, position, type Track, track } from "./track";
import { dbText, level, toDb, type VolumeControl } from "./volume";

export type Settings = Json;

export type Context = { hub: Hub; volume: VolumeControl; wake: () => Promise<void> };

/**
 * One kind of key. `press` is the only place that may change anything on the streamer: it runs only when the key is
 * pressed. `topics` are read, never written, to draw the key.
 */
export type KeySpec = {
	id: string;
	name: string;
	tooltip: string;
	/** The picture in the action list, and on the key until there is something live to show. */
	icon: () => string;
	topics?: Topic[];
	draw?: (read: (t: Topic) => Json, s: Settings) => string;
	/** Drawn even before the first reading, or while the streamer is away. */
	fallback?: (s: Settings) => string;
	press: (c: Context, s: Settings) => Promise<unknown>;
	/** Must be held, so that a stray touch does nothing. The label shown meanwhile. */
	hold?: { palette: art.PaletteName; label: string };
};

const MUSIC = "ZidooMusicControl/v2";
const DISPLAY = "SystemSettings/displaySettings";
const PLAY = "SystemSettings/playSettings";
const AUDIO = "SystemSettings/audioSettings";

export function num(v: unknown, otherwise: number, low = -Infinity, high = Infinity, step = 1): number {
	const n = typeof v === "string" && v.trim() === "" ? NaN : Number(v ?? NaN);
	return Number.isFinite(n) ? Math.min(high, Math.max(low, Math.round(n / step) * step)) : otherwise;
}

const key = (name: string) => (c: Context): Promise<void> => c.hub.client.key(name);

const transport = async (c: Context, order: string, params?: Record<string, number>): Promise<void> => {
	await c.hub.client.write(`${MUSIC}/${order}`, params);
	c.hub.refreshSoon("state");
};

// ---------- The screen's modes ----------

/** vuDisplayMode and spDisplayMode. Both are -1 on the home screen and in apps. */
type Screen = { vu: number; sp: number };
const SCREENS = { playing: { vu: 0, sp: 0 }, vu: { vu: 1, sp: 0 }, vuLarge: { vu: 2, sp: 0 }, spectrum: { vu: 0, sp: 1 }, spectrumLarge: { vu: 0, sp: 2 } } satisfies Record<string, Screen>;
const screenOf = (d: Json): Screen => ({ vu: num(d.vuDisplayMode, -1), sp: num(d.spDisplayMode, -1) });
const same = (a: Screen, b: Screen): boolean => a.vu === b.vu && a.sp === b.sp;
const SCREEN_STEP_MS = 350;

/** The API can only go to the next screen. It says which one that is, so carry on until it is the right one. */
async function showScreen(c: Context, goal: Screen): Promise<void> {
	let now = screenOf(await c.hub.fresh("state"));
	for (let i = 0; i < 6 && !same(now, goal); i++) {
		if (i > 0) await new Promise((r) => setTimeout(r, SCREEN_STEP_MS));
		now = screenOf(await c.hub.client.write(`${MUSIC}/changVUDisplay`, { openType: goal.sp > 0 ? 1 : 0 }));
	}
	c.hub.patch("state", { vuDisplayMode: now.vu, spDisplayMode: now.sp });
	c.hub.refreshSoon("state");
	if (!same(now, goal)) throw new EversoloError("The streamer didn't go to that screen");
}

const meterKey = (id: string, name: string, what: string, field: "vu" | "sp", small: Screen, large: Screen, picture: (on: boolean) => string): KeySpec => ({
	id,
	name,
	tooltip: `Shows the ${what} on the streamer's screen, or goes back to Now Playing.`,
	icon: () => picture(true),
	topics: ["state"],
	draw: (read) => picture(screenOf(read("state"))[field] > 0),
	press: async (c, s) => showScreen(c, screenOf(await c.hub.fresh("state"))[field] > 0 ? SCREENS.playing : s.size === "normal" ? small : large),
});

// ---------- Settings that are a list of choices ----------

type Choice = { index: number; title: string };
export const choices = (d: Json): Choice[] => (Array.isArray(d.data) ? d.data.map((o: Json, i: number) => ({ index: num(o.index, i), title: String(o.title ?? i) })) : []);

const listKey = (id: string, name: string, tooltip: string, topic: art.ListKind, path: string, after?: (c: Context) => void): KeySpec => ({
	id,
	name,
	tooltip,
	icon: () => art.choice(topic, topic === "spectrumStyle" ? -1 : 1, name),
	topics: [topic],
	draw: (read, s) => {
		const now = num(read(topic).currentIndex, 0);
		const fixed = fixedChoice(s);
		const shown = fixed ?? now;
		const title = choices(read(topic)).find((o) => o.index === shown)?.title ?? `${name} ${shown + 1}`;
		// A bare "Off" or "Track" wouldn't say what it is about.
		const words = topic === "replayGain" ? `Gain: ${title}` : topic === "knobTheme" ? `Knob: ${title}` : title;
		return art.choice(topic, shown, words, fixed === undefined ? undefined : fixed === now);
	},
	press: async (c, s) => {
		const d = await c.hub.fresh(topic);
		const all = choices(d);
		if (!all.length) throw new EversoloError("The streamer gave no choices");
		const at = all.findIndex((o) => o.index === num(d.currentIndex, 0));
		const next = fixedChoice(s) ?? all[(at + (s.choice === "previous" ? -1 : 1) + all.length) % all.length]!.index;
		if (!all.some((o) => o.index === next)) throw new EversoloError("The streamer doesn't have that choice");
		await c.hub.client.write(path, { index: next });
		c.hub.patch(topic, { currentIndex: next });
		c.hub.refreshSoon(topic);
		after?.(c);
	},
});
/** The one choice a key goes straight to, or undefined if it steps. */
function fixedChoice(s: Settings): number | undefined {
	return s.choice === undefined || s.choice === "next" || s.choice === "previous" ? undefined : num(s.choice, 0, 0);
}

// ---------- Inputs and outputs ----------

type Port = { tag: string; name: string; index: number; enabled: boolean };
export function ports(side: art.Side, d: Json): Port[] {
	const list = side === "input" ? d.inputData : d.outputData;
	return Array.isArray(list) ? list.map((p: Json, i: number) => ({ tag: String(p.tag), name: String(p.name ?? p.tag), index: num(p.index, i), enabled: p.enable !== false })) : [];
}
function current(side: art.Side, d: Json): Port | undefined {
	const at = num(side === "input" ? d.inputIndex : d.outputIndex, -1);
	return ports(side, d).find((p) => p.index === at);
}

async function choosePort(c: Context, side: art.Side, tag: string, io: Json): Promise<void> {
	const p = ports(side, io).find((x) => x.tag === tag);
	if (!p) throw new EversoloError(`The streamer has no ${side} called ${tag}`);
	if (!p.enabled) throw new EversoloError(`${p.name} isn't connected`);
	await c.hub.client.write(`${MUSIC}/${side === "input" ? "setInputList" : "setOutInputList"}`, { tag: p.tag, index: p.index });
	c.volume.forget();
	c.hub.patch("io", side === "input" ? { inputIndex: p.index } : { outputIndex: p.index });
	c.hub.refreshSoon("io", "state", "dsp");
}

const portKeys = (side: art.Side, first: string, second: string): KeySpec[] => {
	const Name = side === "input" ? "Input" : "Output";
	const chosen = (s: Settings): string => (typeof s.port === "string" ? s.port : first);
	return [
		{
			id: `${side}-toggle`,
			name: `${Name} switch`,
			tooltip: `Switches between two ${side}s, and shows the one in use.`,
			icon: () => art.portToggle(side),
			topics: ["io"],
			draw: (read) => {
				const p = current(side, read("io"));
				return p ? art.port(side, p.tag, p.name) : art.portToggle(side);
			},
			press: async (c, s) => {
				const io = await c.hub.fresh("io");
				const now = current(side, io);
				if (!now) throw new EversoloError(`The streamer didn't say which ${side} is in use`);
				const a = String(s.portA ?? first);
				await choosePort(c, side, now.tag === a ? String(s.portB ?? second) : a, io);
			},
		},
		{
			id: `${side}-select`,
			name: `Select ${side}`,
			tooltip: `Goes straight to one ${side}. Bright when that ${side} is in use.`,
			icon: () => art.port(side, second, Name),
			topics: ["io"],
			draw: (read, s) => {
				const tag = chosen(s);
				const name = ports(side, read("io")).find((p) => p.tag === tag)?.name;
				return art.port(side, tag, name ?? art.socketName(side, tag), current(side, read("io"))?.tag === tag);
			},
			fallback: (s) => art.port(side, chosen(s), art.socketName(side, chosen(s))),
			press: async (c, s) => choosePort(c, side, chosen(s), await c.hub.fresh("io")),
		},
	];
};

// ---------- On/off settings ----------

/**
 * Volume passthrough is left out on purpose: it sends the full level to the amplifier.
 * `tag` is how the streamer's own settings list names the switch.
 */
export const SWITCHES: Record<string, { name: string; topic: "settings" | "subwoofer"; tag: string; path: string }> = {
	subwoofer: { name: "Subwoofer", topic: "subwoofer", tag: "SettingsItemTagSubSwitchEnable", path: `${AUDIO}/subOutputOption/setSubSwitchEnable` },
	gapless: { name: "Gapless", topic: "settings", tag: "SettingsItemTagGallessnewPlay", path: `${PLAY}/setGallessnewPlay` },
	eos: { name: "EOS Engine", topic: "settings", tag: "SettingsItemTagEOSEngine", path: `${PLAY}/setEOSEngine` },
	autoSource: { name: "Auto Input", topic: "settings", tag: "SettingsItemTagAutoChangeSource", path: `${PLAY}/setAutoChangeSource` },
	cdAutoPlay: { name: "CD Auto Play", topic: "settings", tag: "SettingsItemTagCDAutoPlay", path: `${PLAY}/setCDAutoPlay` },
	previousRestarts: { name: "Previous Restarts", topic: "settings", tag: "SettingsItemTagSeekZeroPlay", path: `${PLAY}/setSeekZeroPlay` },
	playingSpectrum: { name: "Spectrum Behind", topic: "settings", tag: "SettingsItemTagShowSpBg", path: `${DISPLAY}/setShowSpBg` },
	playingBackground: { name: "Album Behind", topic: "settings", tag: "SettingsItemTagShowPlayBg", path: `${DISPLAY}/setShowPlayBg` },
};
const switchFor = (s: Settings) => SWITCHES[s.setting] ?? SWITCHES.subwoofer!;

export function switchState(tag: string, ...from: (Json | undefined)[]): boolean | undefined {
	for (const d of from) {
		const items: Json[] = [...(d?.items ?? []), ...(d?.settings ?? []).flatMap((g: Json) => g.items ?? [])];
		const found = items.find((i) => i.tag === tag);
		if (typeof found?.switchStatus === "boolean") return found.switchStatus;
	}
	return undefined;
}

// ---------- Sleep timer ----------

/** The time left is "1:59:58". Counts a part of a minute as a whole one. */
export function minutesLeft(d: Json): number {
	if (typeof d.time !== "string" || !/^\d+(:\d+)+$/.test(d.time)) return 0;
	return Math.ceil(d.time.split(":").reduce((sum, p) => sum * 60 + Number(p), 0) / 60);
}

// ---------- Volume and information ----------

export function volumeShown(state: Json): art.Shown | undefined {
	const v = level(state);
	if (!v) return undefined;
	const text = v.muted ? "Muted" : v.fixed ? "Fixed" : dbText(toDb(v.raw, v.max));
	return { text, part: v.muted ? 0 : (v.raw - v.min) / Math.max(1, v.max - v.min) };
}

const volumeStep = (direction: 1 | -1): KeySpec => ({
	id: direction > 0 ? "volume-up" : "volume-down",
	name: direction > 0 ? "Volume up" : "Volume down",
	tooltip: `Turns the volume ${direction > 0 ? "up" : "down"} by a step you choose, and shows the level.`,
	icon: () => art.volumeStep(direction),
	topics: ["state"],
	draw: (read) => art.volumeStep(direction, volumeShown(read("state"))),
	fallback: () => art.volumeStep(direction),
	press: (c, s) => c.volume.nudge(direction * num(s.step, 1, 0.5, 10, 0.5)),
});

const cardSpec = (kind: art.CardKind, id: string, name: string, tooltip: string, value: (t: Track) => string): KeySpec => ({
	id,
	name,
	tooltip: `${tooltip} Press to refresh.`,
	icon: () => art.cardIcon(kind, name),
	topics: ["state"],
	draw: (read) => art.card(kind, name, value(track(read("state"))) || "—"),
	press: (c) => c.hub.fresh("state"),
});

// ---------- Repeat and shuffle: one "loop mode" ----------

const LOOP = { all: 0, one: 1, shuffle: 2, off: 3 };
/** The mode to go back to when shuffle is switched off. */
let beforeShuffle = LOOP.off;
/** Roon and the like keep their own play order, which the streamer can't change. */
const ownOrder = (s: Json): boolean => ownPlayer(s) || s.everSoloPlayInfo.canChangePlayMode !== false;

async function setLoop(c: Context, pick: (now: number) => number): Promise<void> {
	const s = await c.hub.fresh("state");
	if (!ownOrder(s)) throw new EversoloError(`${track(s).source || "This source"} has its own repeat and shuffle`);
	const now = num(s.loopModel, LOOP.off);
	const loop = pick(now);
	if (loop === LOOP.shuffle) beforeShuffle = now;
	await c.hub.client.write(`${MUSIC}/setLoopMode`, { loop });
	c.hub.patch("state", { loopModel: loop });
	c.hub.refreshSoon("state");
}

const BRIGHT_STEPS = [25, 50, 75, 100];
export const brightPart = (d: Json): number => num(d.currentValue, 0) / Math.max(1, num(d.maxValue, 115));

/** Never quite dark, or the screen would seem to be broken. */
export async function setBrightness(hub: Hub, percent: number): Promise<void> {
	const max = num(hub.reading("brightness").data?.maxValue, 115, 1);
	const index = Math.round((Math.min(100, Math.max(5, percent)) / 100) * max);
	await hub.client.write(`${DISPLAY}/setScreenBrightness`, { index });
	hub.patch("brightness", { currentValue: index });
	hub.refreshSoon("brightness");
}

export const KEYS: KeySpec[] = [
	// ---- The streamer's own screen
	{ id: "home", name: "Home", tooltip: "Shows the home screen on the streamer.", icon: art.home, press: key("Home") },
	{ id: "back", name: "Back", tooltip: "Goes back one screen on the streamer.", icon: art.back, press: key("Back") },
	{ id: "now-playing-screen", name: "Now Playing screen", tooltip: "Shows the Now Playing screen on the streamer.", icon: art.nowPlaying, press: (c) => showScreen(c, SCREENS.playing) },
	meterKey("vu-toggle", "VU meter on/off", "VU meter", "vu", SCREENS.vu, SCREENS.vuLarge, art.vuPower),
	listKey("vu-style", "VU meter style", "Steps through the VU meter styles, or goes to one you choose.", "vuStyle", `${DISPLAY}/setVUMode`),
	meterKey("spectrum-toggle", "Spectrum on/off", "spectrum analyser", "sp", SCREENS.spectrum, SCREENS.spectrumLarge, art.spectrumPower),
	listKey("spectrum-style", "Spectrum style", "Steps through the spectrum styles, or goes to one you choose.", "spectrumStyle", `${DISPLAY}/setSpPlayModeList`),
	listKey("theme", "Playback theme", "Steps through the themes of the Now Playing screen, or goes to one you choose.", "theme", `${DISPLAY}/setPlayModeList`),
	listKey("knob-theme", "Knob theme", "Steps through the themes of the little screen in the volume knob, or goes to one you choose.", "knobTheme", `${DISPLAY}/setKnobThemeMode`),
	{
		id: "screen",
		name: "Screen on/off",
		tooltip: "Switches the streamer's screen on or off. The music goes on.",
		icon: () => art.screen(),
		fallback: (s) => art.screen(s.to === "on" || s.to === "off" ? s.to : undefined),
		// The streamer doesn't say whether its screen is on, so this can't show it.
		press: (c, s) => (s.to === "on" ? c.hub.client.key("Screen.ON") : s.to === "off" ? c.hub.client.key("Screen.OFF") : c.hub.client.write(`${MUSIC}/setPowerOption`, { tag: "screen" })),
	},
	{
		id: "brightness",
		name: "Screen brightness",
		tooltip: "Steps through four levels of brightness, or goes to one you choose.",
		icon: () => art.brightness(undefined),
		topics: ["brightness"],
		draw: (read, s) => art.brightness(brightPart(read("brightness")), num(s.percent, 0) || undefined),
		press: async (c, s) => {
			const now = Math.round(brightPart(await c.hub.fresh("brightness")) * 100);
			await setBrightness(c.hub, num(s.percent, 0, 0, 100) || (BRIGHT_STEPS.find((b) => b > now + 1) ?? BRIGHT_STEPS[0]!));
		},
	},
	{
		id: "open-app",
		name: "Open app",
		tooltip: "Opens an app on the streamer, such as a music service or the CD player.",
		icon: () => art.app(),
		fallback: (s) => art.app(s.appName),
		press: async (c, s) => {
			if (!s.app) throw new EversoloError("Choose an app in the key's settings");
			await c.hub.client.write("ZidooControlCenter/Apps/openApp", { packageName: String(s.app) });
			c.hub.refreshSoon("state");
		},
	},

	// ---- Power
	{ id: "power-on", name: "Power on", tooltip: "Wakes the streamer over the network (Wake-on-LAN). It must be on a network cable.", icon: art.wake, press: (c) => c.wake() },
	{ id: "restart", name: "Restart", tooltip: "Restarts the streamer. Hold the key for 1.5 seconds.", icon: art.restart, hold: { palette: "restart", label: "Restart" }, press: (c) => c.hub.client.write(`${MUSIC}/setPowerOption`, { tag: "reboot" }) },
	{ id: "power-off", name: "Power off", tooltip: "Switches the streamer off. Hold the key for 1.5 seconds.", icon: art.power, hold: { palette: "power", label: "Power Off" }, press: (c) => c.hub.client.write(`${MUSIC}/setPowerOption`, { tag: "poweroff" }) },

	// ---- Inputs, outputs and sound
	...portKeys("input", "XMOS", "USB"),
	...portKeys("output", "XLRRCA", "SPDIF"),
	listKey("dac-filter", "DAC filter", "Steps through the DAC's filters, or goes to one you choose.", "filter", `${AUDIO}/xlrOutputOption/setPcmFilter`),
	listKey("replay-gain", "ReplayGain", "Steps through ReplayGain off, track and album, or goes to one you choose. It works with the internal player only.", "replayGain", `${PLAY}/setReplaygain`),
	{
		id: "dsp",
		name: "DSP on/off",
		tooltip: "Switches the DSP on or off for the input in use, with the configuration chosen in the Eversolo app.",
		icon: () => art.dsp(undefined),
		topics: ["dsp"],
		draw: (read) => art.dsp(!!read("dsp").dspSource?.enable),
		press: async (c) => {
			const d = await c.hub.fresh("dsp");
			const source: Json | undefined = d.dspSource;
			if (source?.id === undefined) throw new EversoloError("There is no DSP for this input");
			await c.hub.client.write(`${MUSIC}/setDSPSource`, { id: source.id, sourceType: source.sourceType ?? "", enable: !source.enable, eqId: source.eqId });
			c.hub.patch("dsp", { dspSource: { ...source, enable: !source.enable } });
			c.hub.refreshSoon("dsp");
		},
	},
	{
		id: "setting",
		name: "Setting on/off",
		tooltip: "Switches one of the streamer's settings on or off, such as the subwoofer output or gapless playback.",
		icon: () => art.toggle(undefined, "Setting"),
		topics: ["settings", "subwoofer"],
		draw: (read, s) => art.toggle(switchState(switchFor(s).tag, read("subwoofer"), read("settings")), switchFor(s).name),
		fallback: (s) => art.toggle(undefined, switchFor(s).name),
		press: async (c, s) => {
			const { topic, tag, path } = switchFor(s);
			const on = switchState(tag, await c.hub.fresh(topic));
			if (on === undefined) throw new EversoloError("The streamer doesn't have that setting");
			// It must be 1 or 0: the streamer takes "true" to mean off.
			await c.hub.client.write(path, { switch: on ? 0 : 1 });
			await new Promise((r) => setTimeout(r, 250));
			await c.hub.refresh(topic);
		},
	},

	// ---- Transport
	{ id: "previous", name: "Previous", tooltip: "Goes to the previous track.", icon: art.previous, press: (c) => transport(c, "playLast") },
	{
		id: "play-pause",
		name: "Play / Pause",
		tooltip: "Plays or pauses. Shows the state and how much of the track has played.",
		icon: () => art.playPause(undefined),
		topics: ["state"],
		draw: (read) => art.playPause(playing(read("state")), played(read("state"))),
		fallback: () => art.playPause(undefined),
		press: (c) => transport(c, "playOrPause"),
	},
	{ id: "next", name: "Next", tooltip: "Goes to the next track.", icon: art.next, press: (c) => transport(c, "playNext") },
	{
		id: "repeat",
		name: "Repeat",
		tooltip: "Steps through repeat off, all and one, and shows the one in use. Not for Roon and the like, which have their own.",
		icon: () => art.repeat(undefined),
		topics: ["state"],
		draw: (read) => {
			const loop = num(read("state").loopModel, LOOP.off);
			return art.repeat(!ownOrder(read("state")) ? undefined : loop === LOOP.all ? "all" : loop === LOOP.one ? "one" : "off");
		},
		fallback: () => art.repeat(undefined),
		press: (c) => setLoop(c, (now) => (now === LOOP.all ? LOOP.one : now === LOOP.one ? LOOP.off : LOOP.all)),
	},
	{
		id: "shuffle",
		name: "Shuffle",
		tooltip: "Switches shuffle on or off, and shows its state. Not for Roon and the like, which have their own.",
		icon: () => art.shuffle(undefined),
		topics: ["state"],
		draw: (read) => art.shuffle(ownOrder(read("state")) ? num(read("state").loopModel, LOOP.off) === LOOP.shuffle : undefined),
		fallback: () => art.shuffle(undefined),
		press: (c) => setLoop(c, (now) => (now === LOOP.shuffle ? beforeShuffle : LOOP.shuffle)),
	},
	{
		id: "seek",
		name: "Seek",
		tooltip: "Jumps forward or back in the track by the seconds you choose.",
		icon: () => art.seek(30),
		fallback: (s) => art.seek(num(s.seconds, 30, -600, 600)),
		press: async (c, s) => {
			const d = await c.hub.fresh("state");
			const { at, of } = position(d);
			if (!(of > 0) || (!ownPlayer(d) && d.everSoloPlayInfo.isCanSeek === false)) throw new EversoloError("This source can't seek");
			const to = at + num(s.seconds, 30, -600, 600) * 1000;
			await transport(c, "seekTo", { time: Math.round(Math.max(0, Math.min(to, of - 1000))) });
		},
	},

	// ---- Volume
	volumeStep(1),
	volumeStep(-1),
	{
		id: "volume-set",
		name: "Set volume",
		tooltip: "Goes straight to a volume you choose, in decibels.",
		icon: () => art.volumePreset("−40"),
		topics: ["state"],
		draw: (read, s) => art.volumePreset(dbText(num(s.db, -40, -100, 0, 0.5)).replace(" dB", ""), volumeShown(read("state"))),
		fallback: (s) => art.volumePreset(dbText(num(s.db, -40, -100, 0, 0.5)).replace(" dB", "")),
		press: (c, s) => c.volume.set(num(s.db, -40, -100, 0, 0.5)),
	},
	{
		id: "mute",
		name: "Mute",
		tooltip: "Mutes the sound or brings it back, and shows the state.",
		icon: () => art.mute(undefined),
		topics: ["state"],
		draw: (read) => art.mute(!!read("state").volumeData?.isMute),
		fallback: () => art.mute(undefined),
		press: async (c) => {
			const v: Json | undefined = (await c.hub.fresh("state")).volumeData;
			if (typeof v?.isMute !== "boolean") throw new EversoloError("The streamer didn't say whether it is muted");
			await c.hub.client.write(`${MUSIC}/setMuteVolume`, { isMute: v.isMute ? 0 : 1 });
			c.volume.forget();
			c.hub.refreshSoon("state");
		},
	},

	// ---- Sleep timer
	{
		id: "sleep-timer",
		name: "Sleep timer",
		tooltip: "Sets the timer that switches the streamer off, and shows the minutes left.",
		icon: () => art.sleepTimer(undefined),
		topics: ["timer"],
		draw: (read, s) => art.sleepTimer(minutesLeft(read("timer")), num(s.minutes, 0, 0)),
		fallback: () => art.sleepTimer(undefined),
		press: async (c, s) => {
			const d = await c.hub.fresh("timer");
			const all: Json[] = Array.isArray(d.data) ? d.data : [];
			const off = all.find((o) => o.isClose);
			const times = all.filter((o) => !o.isClose && !o.isCustom && Number(o.time) > 0);
			const left = minutesLeft(d);
			const fixed = num(s.minutes, 0, 0);
			// Either a fixed time, on or off; or the next longer time at each press, and off after the longest.
			const next = fixed ? (left ? off : times.find((o) => o.time === fixed * 60)) : (times.find((o) => o.time > left * 60) ?? off);
			if (!next) throw new EversoloError("The streamer doesn't offer that time");
			await c.hub.client.write(`${MUSIC}/setTimePowerOff`, { index: next.index, time: next.time, isCustom: false });
			await c.hub.refresh("timer");
			c.hub.refreshSoon("timer");
		},
	},

	// ---- Information
	cardSpec("title", "title", "Title", "The title of the track.", (t) => t.title),
	cardSpec("album", "album", "Album", "The album, or the radio station.", (t) => t.album),
	cardSpec("artist", "artist", "Artist", "The artist.", (t) => t.artist),
	cardSpec("info", "format", "Format", "The format of the track, such as PCM 24-bit 96 kHz.", (t) => t.format),
	cardSpec("signal", "signal", "Signal", "Where the music comes from, and what goes to the output.", (t) => [t.source, t.output].filter(Boolean).join("\n")),
	{
		id: "device",
		name: "Streamer",
		tooltip: "The streamer's model and firmware. Press to refresh.",
		icon: () => art.cardIcon("device", "Streamer"),
		topics: ["model"],
		draw: (read) => art.card("device", "Streamer", [read("model").deviceName ?? read("model").model, read("model").firmware].filter(Boolean).join("\n") || "—"),
		press: (c) => c.hub.fresh("model"),
	},
];
