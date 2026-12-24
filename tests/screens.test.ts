import { afterAll, beforeAll, expect, it } from "vitest";
import { FakeDeck, MockEversolo, sleep, until } from "./harness";

let eversolo: MockEversolo;
let deck: FakeDeck;
beforeAll(async () => {
	eversolo = await new MockEversolo().start();
	deck = await new FakeDeck({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 300 }).start();
});
afterAll(() => (deck.stop(), eversolo.stop()));

it.each<[string, object, [number, number], [number, number]]>([
	["vu-toggle", {}, [0, 0], [2, 0]],
	["vu-toggle", {}, [2, 0], [0, 0]],
	["vu-toggle", { size: "normal" }, [-1, -1], [1, 0]],
	["spectrum-toggle", {}, [1, 0], [0, 2]],
	["spectrum-toggle", {}, [0, 2], [0, 0]],
	["now-playing-screen", {}, [0, 1], [0, 0]],
	["now-playing-screen", {}, [0, 0], [0, 0]],
])("%s %o goes from %j to %j and stops there", async (id, settings, from, to) => {
	[eversolo.vu, eversolo.sp] = from;
	deck.sent = [];
	deck.event("willAppear", id, settings);
	deck.event("keyDown", id, settings);
	const there = (): boolean => eversolo.vu === to[0] && eversolo.sp === to[1];
	await until("the screen", there);
	await sleep(500); // Longer than one step.
	expect(there()).toBe(true);
	expect(deck.of("showAlert", id)).toEqual([]);
});
