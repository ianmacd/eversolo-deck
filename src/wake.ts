import dgram from "node:dgram";
import { EversoloError } from "./eversolo";

/** Six bytes of FF, then the MAC address sixteen times. */
export function magicPacket(mac: string): Buffer {
	const hex = mac.replace(/[^0-9a-f]/gi, "");
	if (hex.length !== 12) throw new EversoloError("The streamer's MAC address isn't known yet");
	return Buffer.concat([Buffer.alloc(6, 0xff), ...Array<Buffer>(16).fill(Buffer.from(hex, "hex"))]);
}

/** Everyone on the streamer's own network, and everyone on ours. The first matters if the PC has several networks. */
export function broadcasts(host: string | undefined): string[] {
	const m = /^(\d+\.\d+\.\d+)\.\d+$/.exec(host ?? "");
	return [...(m ? [`${m[1]}.255`] : []), "255.255.255.255"];
}

/** On Windows a packet can be lost, with no error, if its socket is closed as soon as it is said to be sent. */
const LINGER_MS = 250;

/** Wakes the streamer with Wake-on-LAN: when it is off, nothing on it listens for anything else. */
export async function wake(mac: string, targets: string[], ports = [9, 7]): Promise<void> {
	const packet = magicPacket(mac);
	const socket = dgram.createSocket("udp4");
	try {
		await new Promise<void>((resolve, reject) => {
			socket.once("error", reject);
			socket.bind(0, () => resolve());
		});
		socket.setBroadcast(true);
		const sends = targets.flatMap((to) => ports.map((port) => new Promise<void>((resolve, reject) => socket.send(packet, port, to, (e) => (e ? reject(e) : resolve())))));
		const results = await Promise.allSettled(sends);
		if (results.every((r) => r.status === "rejected")) throw new EversoloError("Couldn't send the wake-up packet");
		await new Promise((r) => setTimeout(r, LINGER_MS));
	} finally {
		socket.close();
	}
}
