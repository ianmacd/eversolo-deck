import { afterAll, beforeAll, expect, it } from "vitest";
import { FakeDeck, MockEversolo, sleep } from "./harness";

let eversolo: MockEversolo;
let deck: FakeDeck;
beforeAll(async () => {
	eversolo = await new MockEversolo().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 300 }).start();
});
async function fresh(): Promise<{ deck: FakeDeck; eversolo: MockEversolo }> {
	const eversolo = await new MockEversolo().start();
	return { eversolo, deck: await new FakeDeck({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 300 }).start() };
}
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

it("says that it must be held after a tap, then goes back", async () => {
	const { deck, eversolo } = await fresh();
	deck.event("willAppear", "power-off");
	deck.event("keyDown", "power-off");
	await sleep(120);
	deck.event("keyUp", "power-off");
	await sleep(700);
	expect(deck.words("power-off")).toBe("Hold for 1.5 seconds");
	await sleep(1300);
	expect(deck.picture("power-off")).toBe("");
	// A hold that starts during the hint isn't disturbed by it.
	deck.event("keyDown", "power-off");
	deck.event("keyUp", "power-off");
	await sleep(700);
	deck.event("keyDown", "power-off");
	await sleep(1100);
	expect(deck.words("power-off")).toBe("Hold Power Off");
	await sleep(1000);
	deck.event("keyUp", "power-off");
	await sleep(200);
	expect(deck.picture("power-off")).toBe("");
	expect(eversolo.writes.filter((w) => w.name === "setPowerOption").length).toBe(1);
	deck.stop();
	eversolo.stop();
}, 20_000);
