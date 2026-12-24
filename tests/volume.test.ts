import { afterAll, beforeAll, expect, it } from "vitest";
import { FakeDeck, MockEversolo, sleep, until } from "./harness";

let eversolo: MockEversolo;
let deck: FakeDeck;
beforeAll(async () => {
	eversolo = await new MockEversolo().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 300 }).start();
	for (const id of ["volume-up", "volume-down", "volume-set", "volume-dial", "mute"]) deck.event("willAppear", id);
});
afterAll(() => (deck.stop(), eversolo.stop()));
const alerts = (id: string): number => deck.of("showAlert", id).length;

it("adds up quick volume steps, and respects the limit", async () => {
	eversolo.volume = 100; // −50 dB
	for (let i = 0; i < 6; i++) deck.event("keyDown", "volume-up", { step: 1.5 });
	await until("−41 dB", () => eversolo.volume === 118);
	deck.event("keyDown", "volume-down", {});
	await until("−42 dB", () => eversolo.volume === 116);
	deck.event("dialRotate", "volume-dial", {}, { ticks: -3, pressed: false });
	await until("−43.5 dB", () => eversolo.volume === 113);
	await until("the dial", () => deck.of("setFeedback", "volume-dial").at(-1).payload.value === "−43.5 dB");

	deck.setGlobals({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 300, volumeLimitDb: -40 });
	deck.event("dialRotate", "volume-dial", {}, { ticks: 60, pressed: false });
	await until("−40 dB", () => eversolo.volume === 120);
	deck.event("keyDown", "volume-set", { db: -10 });
	await sleep(700);
	expect(eversolo.volume).toBe(120);
	await sleep(2100); // Until the known level is no longer trusted.
	eversolo.volume = 160; // Raised elsewhere, above the limit: a step up must neither raise nor drop it.
	deck.event("keyDown", "volume-up", {});
	await sleep(400);
	expect(eversolo.volume).toBe(160);
	deck.event("keyDown", "volume-down", {});
	await until("−21 dB", () => eversolo.volume === 158);
	await sleep(700);
	expect(deck.sent.filter((m) => m.event === "showAlert")).toEqual([]);
}, 20_000);

it("leaves the level alone while muted, when it reads as 0", async () => {
	deck.event("keyDown", "mute");
	await until("muted", () => eversolo.muted);
	await until("the key says so", () => deck.words("volume-up") === "Muted");
	eversolo.calls = [];
	const before = alerts("volume-up");
	deck.event("keyDown", "volume-up", {});
	await until("an alert", () => alerts("volume-up") > before);
	expect(eversolo.writes).toEqual([]);
	deck.event("keyDown", "mute");
	await until("unmuted", () => !eversolo.muted);
	expect(eversolo.volume).toBe(158);
}, 15_000);

it("warns when passthrough makes the streamer ignore the volume", async () => {
	eversolo.passthrough = true;
	eversolo.volume = 200;
	await sleep(2100);
	const before = alerts("volume-down");
	deck.event("keyDown", "volume-down", {});
	await until("an alert", () => alerts("volume-down") > before);
	await until("the real level", () => deck.words("volume-down") === "0 dB");
	const again = alerts("volume-set");
	deck.event("keyDown", "volume-set", { db: -20 });
	await until("an alert", () => alerts("volume-set") > again);
}, 15_000);
