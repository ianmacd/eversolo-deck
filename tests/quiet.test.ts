import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { FakeDeck, MockEversolo, sleep } from "./harness";

const ids: string[] = JSON.parse(readFileSync("com.ian.eversolo.sdPlugin/manifest.json", "utf8")).Actions.map((a: any) => a.UUID.replace("com.ian.eversolo.", ""));
let eversolo: MockEversolo;
let deck: FakeDeck;
beforeAll(async () => {
	eversolo = await new MockEversolo().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 2 }).start();
});
afterAll(() => (deck.stop(), eversolo.stop()));

it("changes nothing on the streamer until a key is pressed", async () => {
	expect(ids.length).toBeGreaterThan(40);
	for (const id of ids) deck.event("willAppear", id);
	await sleep(3000); // Long enough for a second round of polling.
	for (const id of ids) deck.event("didReceiveSettings", id, { step: 5, db: -20, port: "USB", choice: "2", percent: 50, setting: "gapless", minutes: 30, seconds: -10 });
	for (const id of ids) deck.event("willDisappear", id);
	for (const id of ids) deck.event("willAppear", id);
	for (const id of ids) deck.event("keyUp", id); // A release without a press.
	deck.emit({ event: "systemDidWakeUp" });
	deck.setGlobals({ address: `localhost:${eversolo.port}`, pollSeconds: 2, volumeLimitDb: -30 });
	await sleep(3000);
	expect(eversolo.writes).toEqual([]);
	// And it did read.
	for (const n of ["getState", "getInputAndOutputList", "getTimePowerOff", "getDSPCurrentSource", "getVUModeList", "getSpPlayModeList", "getPlayModeList", "getKnobThemeModeList", "getScreenBrightness", "getXlrOutputPcmFilterList", "getReplaygainList", "getSubOutputOption", "getSystemSettings", "getModel"]) expect(eversolo.calls.map((c) => c.name)).toContain(n);
	expect(deck.words("title")).toContain("Cross Hands");
	expect(deck.picture("input-toggle")).toContain("Internal player");
	expect(deck.picture("volume-up")).toContain("−50 dB");
	expect(deck.of("setFeedback", "volume-dial").at(-1).payload).toMatchObject({ title: "Volume", value: "−50 dB" });
	expect(deck.of("setFeedback", "playing-dial").at(-1).payload).toMatchObject({ title: "Cross Hands", value: "Piano Interrupted", bar: 24 });
	expect(deck.of("setFeedback", "brightness-dial").at(-1).payload).toMatchObject({ value: "61%" });
	expect(deck.of("setImage", "cover").at(-1).payload.image).toMatch(/^data:image\/png/);
	expect(deck.stderr).toBe("");
	expect(deck.sent.filter((m) => m.event === "showAlert")).toEqual([]);

	for (const id of ids) deck.event("willDisappear", id);
	await sleep(400);
	const before = eversolo.calls.length;
	await sleep(2600);
	expect(eversolo.calls.length).toBe(before); // No polling for keys that aren't visible.
}, 30_000);
