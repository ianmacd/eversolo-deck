import { type ChildProcess, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { type WebSocket, WebSocketServer } from "ws";

/** `name` is the last part of the path. */
export type Call = { name: string; path: string; query: Record<string, string> };
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export async function until(what: string, ok: () => unknown, ms = 6000): Promise<void> {
	const end = Date.now() + ms;
	while (!ok()) {
		if (Date.now() > end) throw new Error(`Timed out: ${what}`);
		await sleep(15);
	}
}

/** Every call is a GET, so what counts as a command goes by name. Anything unknown counts as one. */
export const isWrite = (c: Call): boolean => !/^get[A-Z]/.test(c.name);

const list = (names: string[], currentIndex: number): object => ({ status: 200, currentIndex, data: names.map((title, index) => ({ index, title })) });

/** A pretend DMP-A10, with answers copied from a real one. */
export class MockEversolo {
	calls: Call[] = [];
	/** Calls that are refused, and how many more times. */
	errors = new Map<string, number>();
	input = 0;
	output = 2;
	usbDac = false;
	volume = 100;
	muted = false;
	passthrough = false;
	loop = 3;
	vu = 0;
	sp = 0;
	timer = { index: 0, time: "" };
	dsp = false;
	brightness = 70;
	lists: Record<string, { names: string[]; now: number }> = {
		VUMode: { names: Array.from({ length: 21 }, (_, i) => `VU meter ${i + 1}`), now: 0 },
		SpPlayMode: { names: ["Spectrum 1", "Spectrum 2", "Spectrum 3", "Spectrum 4"], now: 1 },
		PlayMode: { names: Array.from({ length: 7 }, (_, i) => `Theme ${i + 1}`), now: 1 },
		KnobThemeMode: { names: ["Off", "Theme 1", "Theme 2"], now: 1 },
		PcmFilter: { names: ["Minimum phase", "Linear phase apodizing", "Linear phase fast roll-off"], now: 0 },
		Replaygain: { names: ["Off", "Track", "Album"], now: 0 },
	};
	switches: Record<string, boolean> = { SettingsItemTagGallessnewPlay: true, SettingsItemTagEOSEngine: false };
	subwoofer = false;
	/** As with Roon: the streamer's own player has a stale radio station. */
	state: Record<string, any> = {
		state: 3, position: 85000, duration: 351000, playType: 6,
		playingMusic: { id: 172527544, type: 3, title: "Classic FM Calm", stationId: "x" },
		everSoloPlayInfo: {
			canChangePlayMode: false, isCanSeek: true, playType: 6, playTypeSubtitle: "Roon Ready", souceType: -1, icon: "/SystemSettings/getItemSettingIcon?iconName=1.png&type=1",
			everSoloPlayAudioInfo: { songName: "Cross Hands", artistName: "Piano Interrupted", albumName: "Reorchestrations", audioBitsPerSample: 24, audioDecodec: "PCM", audioSampleRate: 44100 },
			everSoloPlayOutputInfo: { outPutDecodec: "PCM", outPutSampleRate: 44100 },
		},
	};
	private server!: http.Server;
	port = 0;

	async start(): Promise<this> {
		this.server = http.createServer((req, res) => {
			const url = new URL(req.url!, "http://x");
			const call = { name: url.pathname.split("/").at(-1)!, path: url.pathname.slice(1), query: Object.fromEntries(url.searchParams) };
			if (call.name === "getItemSettingIcon") return res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]));
			this.calls.push(call);
			const left = this.errors.get(call.name) ?? 0;
			if (left > 0) {
				this.errors.set(call.name, left - 1);
				return res.end(JSON.stringify({ status: 805, msg: "The parameter is error or no parameter is submitted" }));
			}
			res.end(JSON.stringify(this.answer(call)));
		});
		await new Promise<void>((r) => this.server.listen(0, "127.0.0.1", r));
		this.port = (this.server.address() as AddressInfo).port;
		return this;
	}

	stop(): void {
		this.server.closeAllConnections();
		this.server.close();
	}

	get writes(): Call[] {
		return this.calls.filter(isWrite);
	}

	private answer({ name, query }: Call): object {
		const ok = { status: 200 };
		const get = /^get(?:XlrOutput)?(\w+?)List$/.exec(name)?.[1];
		if (get && this.lists[get]) return list(this.lists[get].names, this.lists[get].now);
		const set = /^set(\w+?)(List)?$/.exec(name)?.[1];
		if (set && this.lists[set]) return (this.lists[set].now = Number(query.index)), ok;
		const flag = (title: string, tag: string, switchStatus: boolean): object => ({ title, tag, switchStatus });
		switch (name) {
			case "getState":
				return { ...this.state, loopModel: this.loop, vuDisplayMode: this.vu, spDisplayMode: this.sp, volumeData: { maxVolume: 200, minVolume: 0, currenttVolume: this.muted ? 0 : this.volume, isMute: this.muted, isLock: false, isVolumeEnable: true } };
			case "setDevicesVolume": if (!this.passthrough) this.volume = Number(query.volume); return ok;
			case "setMuteVolume": this.muted = query.isMute === "1"; return ok;
			case "setLoopMode": this.loop = Number(query.loop); return ok;
			case "getInputAndOutputList":
				return {
					...ok, inputIndex: this.input, outputIndex: this.output,
					inputData: [["XMOS", "Internal player"], ["BT", "Bluetooth In"], ["USB", "USB-B In"], ["SPDIF", "Optical 1 In"]].map(([tag, title], index) => ({ tag, name: title, index })),
					outputData: [["XLR", "BAL-XLR"], ["RCA", "Analog-RCA"], ["XLRRCA", "XLR/RCA"], ["SPDIF", "OPT/COAX"], ["USB", "USB DAC"]].map(([tag, title]) => ({ tag, name: title, enable: tag !== "USB" || this.usbDac })),
				};
			case "setInputList": this.input = Number(query.index); return ok;
			case "setOutInputList": this.output = Number(query.index); return ok;
			case "changVUDisplay": {
				// The order a real one goes in.
				const [a, b] = query.openType === "1" ? (this.sp === 1 ? [0, 2] : this.sp === 2 ? [-1, -1] : [0, 1]) : this.vu === 2 ? [-1, -1] : this.sp > 0 ? [0, 0] : [this.vu + 1, 0];
				[this.vu, this.sp] = [a!, b!];
				return { ...ok, vuDisplayMode: this.vu, spDisplayMode: this.sp };
			}
			case "getTimePowerOff":
				return { ...ok, ...this.timer, data: [{ isClose: true, time: -1, index: 0 }, ...[10, 20, 30, 40, 60, 90, 120].map((m, i) => ({ time: m * 60, index: i + 1 })), { isCustom: true, time: 0, lastTime: 9000, index: 8 }] };
			case "setTimePowerOff": {
				const s = Number(query.time);
				this.timer = { index: Number(query.index), time: s > 0 ? [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n, i) => (i ? String(n).padStart(2, "0") : n)).join(":") : "" };
				return ok;
			}
			case "getDSPCurrentSource": return { status: "200", dspSource: { id: 1, eqId: 1, name: "Internal player", enable: this.dsp, sourceType: "XMOS" } };
			case "setDSPSource": this.dsp = query.enable === "true"; return ok;
			case "getScreenBrightness": return { ...ok, currentValue: this.brightness, maxValue: 115, minValue: 0 };
			case "setScreenBrightness": this.brightness = Number(query.index); return ok;
			case "getSystemSettings": return { ...ok, settings: [{ title: "Playback", items: Object.entries(this.switches).map(([tag, on]) => flag(tag, tag, on)) }] };
			case "getSubOutputOption": return { ...ok, items: [flag("Subwoofer Output", "SettingsItemTagSubSwitchEnable", this.subwoofer)] };
			case "setGallessnewPlay": this.switches.SettingsItemTagGallessnewPlay = query.switch === "1"; return ok;
			case "setSubSwitchEnable": this.subwoofer = query.switch === "1"; return ok;
			case "getModel": return { ...ok, model: "DMP-A10", deviceName: "DMP-A10", firmware: "v1.6.15", net_mac: "80:0a:80:12:34:56" };
			case "getApps": return { ...ok, apps: [{ label: "CD Player", packageName: "com.eversolo.eversolocd", isCanOpen: true }, { label: "SetUpWizard", packageName: "com.zidoo.setupwizard", isCanOpen: true }] };
			default: return ok;
		}
	}
}

/** Runs the built plug-in the way Stream Deck does. */
export class FakeDeck {
	sent: any[] = [];
	stderr = "";
	private socket!: WebSocket;
	private readonly server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
	private child!: ChildProcess;
	/** Its own copy: the SDK rotates its log files at start-up, which collides if two plug-ins share a folder. */
	private readonly home = mkdtempSync(path.join(tmpdir(), "eversolo-test-"));

	constructor(public globals: Record<string, unknown>) {}

	async start(): Promise<this> {
		await new Promise<void>((r) => (this.server.address() ? r() : this.server.once("listening", () => r())));
		const connected = new Promise<void>((r) =>
			this.server.once("connection", (s) => {
				this.socket = s;
				s.on("message", (raw) => {
					const m = JSON.parse(String(raw));
					this.sent.push(m);
					if (m.event === "setGlobalSettings") this.globals = m.payload;
					if (m.event === "getGlobalSettings") this.emit({ event: "didReceiveGlobalSettings", id: m.id, payload: { settings: this.globals } });
				});
				r();
			}),
		);
		const info = { application: { font: "Segoe UI", language: "en", platform: "windows", platformVersion: "11", version: "7.1.0" }, colors: {}, devicePixelRatio: 2, devices: [{ id: "D", name: "Deck", size: { columns: 9, rows: 4 }, type: 11 }], plugin: { uuid: "com.ian.eversolo", version: "1.0.0.0" } };
		const cwd = path.join(this.home, "com.ian.eversolo.sdPlugin");
		for (const part of ["manifest.json", "bin"]) cpSync(`com.ian.eversolo.sdPlugin/${part}`, path.join(cwd, part), { recursive: true });
		mkdirSync(path.join(cwd, "logs"));
		this.child = spawn(process.execPath, ["bin/plugin.js", "-port", String((this.server.address() as AddressInfo).port), "-pluginUUID", "P", "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)], { cwd });
		this.child.stderr!.on("data", (d) => (this.stderr += d));
		this.child.on("exit", (code) => code && (this.stderr += `exit ${code}`));
		await Promise.race([connected, sleep(8000).then(() => Promise.reject(new Error(`No connection. ${this.stderr}`)))]);
		await until("global settings asked for", () => this.sent.some((m) => m.event === "getGlobalSettings"));
		await sleep(50);
		return this;
	}

	stop(): void {
		this.child.once("exit", () => rmSync(this.home, { recursive: true, force: true, maxRetries: 5 }));
		this.child.kill();
		this.server.close();
		for (const c of this.server.clients) c.terminate();
	}

	emit(m: object): void {
		this.socket.send(JSON.stringify(m));
	}

	event(event: string, id: string, settings: object = {}, extra: object = {}): void {
		const controller = id.endsWith("-dial") ? "Encoder" : "Keypad";
		this.emit({ event, action: `com.ian.eversolo.${id}`, context: `ctx-${id}`, device: "D", payload: { controller, settings, resources: {}, coordinates: { column: 0, row: 0 }, isInMultiAction: false, state: 0, ...extra } });
	}

	setGlobals(g: Record<string, unknown>): void {
		this.globals = g;
		this.emit({ event: "didReceiveGlobalSettings", payload: { settings: g } });
	}

	of(event: string, id: string): any[] {
		return this.sent.filter((m) => m.event === event && m.context === `ctx-${id}`);
	}

	/** The latest picture on a key, as SVG. */
	picture(id: string): string {
		const image: string | undefined = this.of("setImage", id).at(-1)?.payload.image;
		return image ? Buffer.from(image.split(",")[1]!, "base64").toString() : "";
	}

	/** The text on a key, with its lines joined. */
	words(id: string): string {
		return [...this.picture(id).matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]).join(" ");
	}
}
