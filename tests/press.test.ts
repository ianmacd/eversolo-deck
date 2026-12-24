import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { type Call, FakeDeck, MockEversolo, sleep, until } from "./harness";

let eversolo: MockEversolo;
let deck: FakeDeck;
beforeAll(async () => {
	eversolo = await new MockEversolo().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 300 }).start();
});
afterAll(() => (deck.stop(), eversolo.stop()));
beforeEach(() => {
	eversolo.calls = [];
	deck.sent = [];
});

const tap = (id: string, settings: object = {}): void => {
	deck.event("willAppear", id, settings);
	deck.event("keyDown", id, settings);
	deck.event("keyUp", id, settings);
};
async function press(id: string, settings: object = {}): Promise<Call[]> {
	const before = eversolo.writes.length;
	tap(id, settings);
	await until(`${id} writes`, () => eversolo.writes.length > before);
	await sleep(60);
	return eversolo.writes.slice(before);
}
/** What was sent, as "name?a=1&b=2". */
const sent = async (id: string, settings: object = {}): Promise<string[]> => (await press(id, settings)).map((c) => `${c.name}?${new URLSearchParams(c.query)}`);
async function refused(id: string, settings: object = {}): Promise<void> {
	const alerts = deck.of("showAlert", id).length;
	const before = eversolo.writes.length;
	tap(id, settings);
	await until(`${id} alerts`, () => deck.of("showAlert", id).length > alerts);
	expect(eversolo.writes.length).toBe(before);
}

it.each<[string, object, string]>([
	["home", {}, "sendkey?key=Key.Home"],
	["back", {}, "sendkey?key=Key.Back"],
	["screen", {}, "setPowerOption?tag=screen"],
	["screen", { to: "on" }, "sendkey?key=Key.Screen.ON"],
	["screen", { to: "off" }, "sendkey?key=Key.Screen.OFF"],
	["open-app", { app: "com.eversolo.eversolocd", appName: "CD Player" }, "openApp?packageName=com.eversolo.eversolocd"],
	["previous", {}, "playLast?"],
	["play-pause", {}, "playOrPause?"],
	["next", {}, "playNext?"],
	["cover", {}, "playOrPause?"],
])("%s %o sends one command", async (id, settings, expected) => {
	expect(await sent(id, settings)).toEqual([expected]);
});

it("switches inputs and outputs by tag, with the streamer's index", async () => {
	expect(await sent("input-toggle")).toEqual(["setInputList?tag=USB&index=2"]);
	expect(await sent("input-toggle")).toEqual(["setInputList?tag=XMOS&index=0"]);
	expect(await sent("input-select", { port: "SPDIF" })).toEqual(["setInputList?tag=SPDIF&index=3"]);
	await until("the lamp", () => deck.words("input-select").includes("Optical 1"));
	expect(await sent("output-toggle")).toEqual(["setOutInputList?tag=SPDIF&index=3"]);
	expect(await sent("output-toggle", { portB: "XLR" })).toEqual(["setOutInputList?tag=XLRRCA&index=2"]);
	await refused("output-select", { port: "USB" }); // Nothing is connected there.
	await refused("input-select", { port: "NOPE" });
});

it("steps through lists, wraps round, and goes to a fixed choice", async () => {
	expect(await sent("vu-style")).toEqual(["setVUMode?index=1"]);
	expect(await sent("vu-style", { choice: "previous" })).toEqual(["setVUMode?index=0"]);
	expect(await sent("vu-style", { choice: "previous" })).toEqual(["setVUMode?index=20"]);
	expect(await sent("vu-style", { choice: "next" })).toEqual(["setVUMode?index=0"]);
	expect(await sent("spectrum-style", { choice: "3" })).toEqual(["setSpPlayModeList?index=3"]);
	expect(await sent("theme")).toEqual(["setPlayModeList?index=2"]);
	expect(await sent("knob-theme")).toEqual(["setKnobThemeMode?index=2"]);
	expect(await sent("dac-filter", { choice: "0" })).toEqual(["setPcmFilter?index=0"]);
	expect(await sent("replay-gain")).toEqual(["setReplaygain?index=1"]);
	await refused("replay-gain", { choice: "9" });
});

it("switches the DSP and the settings, with 1 and 0 for the latter", async () => {
	expect(await sent("dsp")).toEqual(["setDSPSource?id=1&sourceType=XMOS&enable=true&eqId=1"]);
	await until("DSP On", () => deck.words("dsp") === "DSP On");
	expect(await sent("dsp")).toEqual(["setDSPSource?id=1&sourceType=XMOS&enable=false&eqId=1"]);
	expect(await sent("setting")).toEqual(["setSubSwitchEnable?switch=1"]);
	expect(await sent("setting", { setting: "gapless" })).toEqual(["setGallessnewPlay?switch=0"]);
	expect(eversolo.switches.SettingsItemTagGallessnewPlay).toBe(false);
	await refused("setting", { setting: "cdAutoPlay" }); // This one doesn't have it.
});

it("sets the brightness", async () => {
	eversolo.brightness = 70; // 61%
	expect(await sent("brightness")).toEqual(["setScreenBrightness?index=86"]);
	eversolo.brightness = 115;
	expect(await sent("brightness")).toEqual(["setScreenBrightness?index=29"]);
	expect(await sent("brightness", { percent: "50" })).toEqual(["setScreenBrightness?index=58"]);
	deck.event("willAppear", "brightness-dial");
	deck.event("dialRotate", "brightness-dial", {}, { ticks: -30, pressed: false });
	await until("never quite dark", () => eversolo.brightness === 6);
});

it("sets the sleep timer", async () => {
	expect(await sent("sleep-timer")).toEqual(["setTimePowerOff?index=1&time=600&isCustom=false"]);
	await until("10 on the key", () => deck.words("sleep-timer").includes("10"));
	expect(await sent("sleep-timer")).toEqual(["setTimePowerOff?index=2&time=1200&isCustom=false"]);
	eversolo.timer = { index: 7, time: "1:59:58" };
	expect(await sent("sleep-timer")).toEqual(["setTimePowerOff?index=0&time=-1&isCustom=false"]);
	expect(await sent("sleep-timer", { minutes: "60" })).toEqual(["setTimePowerOff?index=5&time=3600&isCustom=false"]);
	expect(await sent("sleep-timer", { minutes: "60" })).toEqual(["setTimePowerOff?index=0&time=-1&isCustom=false"]);
});

it("seeks within the track", async () => {
	expect(await sent("seek", { seconds: "30" })).toEqual(["seekTo?time=115000"]);
	expect(await sent("seek", { seconds: "-600" })).toEqual(["seekTo?time=0"]);
	expect(await sent("seek", { seconds: "600" })).toEqual(["seekTo?time=350000"]);
	eversolo.state.everSoloPlayInfo.isCanSeek = false;
	await refused("seek");
	eversolo.state.everSoloPlayInfo.isCanSeek = true;
});

it("repeats and shuffles in the streamer's own player, but not for Roon", async () => {
	await refused("repeat");
	await refused("shuffle");
	eversolo.state.playType = 5;
	eversolo.loop = 3;
	expect(await sent("repeat")).toEqual(["setLoopMode?loop=0"]);
	expect(await sent("repeat")).toEqual(["setLoopMode?loop=1"]);
	expect(await sent("shuffle")).toEqual(["setLoopMode?loop=2"]);
	expect(await sent("shuffle")).toEqual(["setLoopMode?loop=1"]); // Back to what it was.
	expect(await sent("repeat")).toEqual(["setLoopMode?loop=3"]);
	eversolo.state.playType = 6;
});

it("retries a read that is refused, but never a command", async () => {
	eversolo.input = 0;
	eversolo.errors.set("getInputAndOutputList", 1);
	expect(await sent("input-toggle")).toEqual(["setInputList?tag=USB&index=2"]);
	eversolo.calls = [];
	eversolo.errors.set("playOrPause", 1);
	deck.event("keyDown", "play-pause");
	await until("an alert", () => deck.of("showAlert", "play-pause").length > 0);
	await sleep(800);
	expect(eversolo.writes.map((c) => c.name)).toEqual(["playOrPause"]);
	// If the current input can't be read, nothing is switched.
	eversolo.errors.set("getInputAndOutputList", 9);
	await refused("input-toggle");
	eversolo.errors.clear();
});

it("fills the menus of the settings page", async () => {
	const ask = async (of: string): Promise<unknown> => {
		deck.sent = [];
		deck.emit({ event: "propertyInspectorDidAppear", action: "com.ian.eversolo.title", context: "ctx-title", device: "D" });
		deck.emit({ event: "sendToPlugin", action: "com.ian.eversolo.title", context: "ctx-title", payload: { event: "options", of } });
		await until("a list", () => deck.sent.some((m) => m.event === "sendToPropertyInspector"));
		return deck.sent.find((m) => m.event === "sendToPropertyInspector").payload;
	};
	deck.event("willAppear", "title");
	expect(await ask("app")).toEqual({ event: "options", of: "app", list: [["com.eversolo.eversolocd", "CD Player"]] });
	expect(await ask("replayGain")).toMatchObject({ list: [["0", "Off"], ["1", "Track"], ["2", "Album"]] });
	expect(await ask("output")).toMatchObject({ list: expect.arrayContaining([["XLRRCA", "XLR/RCA"]]) });
	expect(eversolo.writes).toEqual([]);
});
