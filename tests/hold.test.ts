import { afterAll, beforeAll, expect, it } from "vitest";
import { FakeDeck, MockEversolo, sleep } from "./harness";

let eversolo: MockEversolo;
let deck: FakeDeck;
beforeAll(async () => {
	eversolo = await new MockEversolo().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 300 }).start();
});
afterAll(() => (deck.stop(), eversolo.stop()));

it.concurrent.each([
	["restart", "reboot"],
	["power-off", "poweroff"],
])("%s works only when held", async (id, order) => {
	const sent = (): number => eversolo.writes.filter((w) => w.name === "setPowerOption" && w.query.tag === order).length;
	deck.event("willAppear", id);
	deck.event("keyDown", id);
	await sleep(900);
	deck.event("keyUp", id);
	await sleep(1000);
	expect(sent()).toBe(0);
	deck.event("keyDown", id);
	await sleep(900);
	deck.event("willDisappear", id); // Leaving the page also cancels.
	await sleep(900);
	expect(sent()).toBe(0);
	deck.event("willAppear", id);
	deck.event("keyDown", id);
	await sleep(2300);
	deck.event("keyUp", id);
	expect(sent()).toBe(1);
}, 20_000);
