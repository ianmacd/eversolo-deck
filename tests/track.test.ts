import dgram from "node:dgram";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import { played, track } from "../src/track";
import { broadcasts, magicPacket, wake } from "../src/wake";
import { FakeDeck, MockEversolo, until } from "./harness";

it("shows what Roon plays, not what the streamer's own player had last", () => {
	const s = new MockEversolo().state;
	expect(track(s)).toEqual({ title: "Cross Hands", artist: "Piano Interrupted", album: "Reorchestrations", format: "PCM 24-bit 44.1 kHz", source: "Roon Ready", output: "PCM 44.1 kHz", cover: "/SystemSettings/getItemSettingIcon?iconName=1.png&type=1" });
	expect(played(s)).toBeCloseTo(0.242, 3);
});

it("shows only the name of an outside input", () => {
	expect(track({ playType: 9, playingMusic: { title: "Old" }, everSoloPlayInfo: { souceType: 3, playTypeSubtitle: "Coaxial In" } })).toMatchObject({ title: "Coaxial In", artist: "", cover: "" });
});

it("reads the streamer's own player, and its radio, whose fields are one off", () => {
	const music = { id: 42, type: 0, title: "Song", artist: "Someone", album: "Record", extension: "flac", bits: "24", sampleRate: "96 kHz" };
	const own = { playType: 5, playingMusic: music, everSoloPlayInfo: {} };
	expect(track(own)).toMatchObject({ title: "Song", artist: "Someone", album: "Record", format: "FLAC 24-bit 96 kHz", source: "Internal player", cover: "/ZidooMusicControl/v2/getImage?id=42&musicType=0&type=4&target=16" });
	expect(track({ ...own, playingMusic: { ...music, title: "Radio X", artist: "Sweet Sixteen", album: "Billy Idol", stationId: "1", albumArt: "http://x/y.png" } })).toMatchObject({ title: "Sweet Sixteen", artist: "Billy Idol", album: "Radio X", cover: "http://x/y.png" });
	expect(track({}).title).toBe("");
	expect(played({})).toBeUndefined();
});

it("makes and sends the wake-up packet", async () => {
	const packet = magicPacket("80:0a:80:12:34:56");
	expect(packet.length).toBe(102);
	expect(packet.subarray(0, 12).toString("hex")).toBe("ffffffffffff800a80123456");
	expect(() => magicPacket("80:0a")).toThrow();
	expect(broadcasts("192.168.1.50")).toEqual(["192.168.1.255", "255.255.255.255"]);
	expect(broadcasts("eversolo.local")).toEqual(["255.255.255.255"]);
	const listener = dgram.createSocket("udp4");
	await new Promise<void>((r) => listener.bind(0, "127.0.0.1", () => r()));
	const heard = new Promise<Buffer>((r) => listener.once("message", r));
	await wake("80:0a:80:12:34:56", ["127.0.0.1"], [(listener.address() as AddressInfo).port]);
	expect((await heard).equals(packet)).toBe(true);
	listener.close();
});

it("learns the MAC address, and keeps the other settings", async () => {
	const eversolo = await new MockEversolo().start();
	const deck = await new FakeDeck({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 10 }).start();
	await until("the address kept", () => deck.globals.mac === "80:0a:80:12:34:56");
	expect(deck.globals).toEqual({ address: `127.0.0.1:${eversolo.port}`, pollSeconds: 10, mac: "80:0a:80:12:34:56", macOf: "127.0.0.1" });
	expect(eversolo.writes).toEqual([]);
	deck.stop();
	eversolo.stop();
});
