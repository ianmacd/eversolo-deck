import streamDeck, {
	type DialDownEvent,
	type DialRotateEvent,
	type DidReceiveSettingsEvent,
	type KeyAction,
	type KeyDownEvent,
	type KeyUpEvent,
	type SendToPluginEvent,
	SingletonAction,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
	type DialAction,
} from "@elgato/streamdeck";

import { brightPart, choices, type Context, KEYS, type KeySpec, num, ports, setBrightness, type Settings, volumeShown } from "./actions";
import * as art from "./art";
import { fetchArt } from "./artwork";
import { Hub, type Topic } from "./hub";
import { type Address, EversoloClient, EversoloError, type Json, NotConfiguredError, OfflineError, parseAddress } from "./eversolo";
import { played, playing, track } from "./track";
import { VolumeControl } from "./volume";
import { broadcasts, wake } from "./wake";

const UUID = "com.ian.eversolo";
const HOLD_MS = 1500;
/** How long a key that was only tapped says that it must be held. */
const HINT_MS = 1500;

streamDeck.logger.setLevel("info");
const log = streamDeck.logger.createScope("Eversolo");

const client = new EversoloClient();
const hub = new Hub(client);
const volume = new VolumeControl(hub);
let globals: Settings = {};

/** The MAC address can only be learned while the streamer is on, so it is kept for when it is off. */
const context: Context = {
	hub,
	volume,
	wake: async () => {
		if (!client.host) throw new NotConfiguredError();
		const mac = globals.macOf === client.host ? globals.mac : undefined;
		if (!mac) throw new EversoloError("The streamer's MAC address isn't known yet. Switch it on by hand once");
		await wake(mac, broadcasts(client.host));
	},
};

/** Asks for the MAC address if it isn't known for this address. This only reads from the streamer. */
async function learnMac(): Promise<void> {
	const { host } = client;
	if (!host || (globals.mac && globals.macOf === host)) return;
	const mac = (await client.read("ZidooControlCenter/getModel").catch(() => undefined))?.net_mac;
	if (host !== client.host || typeof mac !== "string" || !/^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(mac)) return;
	globals = { ...globals, mac, macOf: host };
	await streamDeck.settings.setGlobalSettings(globals);
}

function describe(e: Error | undefined): string {
	if (e instanceof NotConfiguredError) return "Set IP address";
	if (e instanceof OfflineError) return "Not reachable";
	return "No answer";
}

/** Runs what a press asks for. A failure shows the warning triangle on the key. */
async function act(action: KeyAction<Settings> | DialAction<Settings>, name: string, work: () => Promise<unknown>): Promise<void> {
	try {
		await work();
	} catch (e) {
		log.warn(`${name}: ${(e as Error).message}`);
		await action.showAlert();
	}
}

type Shown = { action: KeyAction<Settings>; settings: Settings; stop: (() => void)[]; last?: string; hold?: NodeJS.Timeout; hint?: NodeJS.Timeout };

class EversoloKey extends SingletonAction<Settings> {
	override readonly manifestId: string;
	protected readonly shown = new Map<string, Shown>();

	constructor(protected readonly spec: KeySpec) {
		super();
		this.manifestId = `${UUID}.${spec.id}`;
	}

	override onWillAppear(ev: WillAppearEvent<Settings>): void {
		if (!ev.action.isKey()) return;
		this.drop(ev.action.id);
		const shown: Shown = { action: ev.action, settings: ev.payload.settings, stop: [] };
		this.shown.set(ev.action.id, shown);
		// Reading only: nothing here may change anything on the streamer.
		for (const topic of this.spec.topics ?? []) shown.stop.push(hub.subscribe(topic, () => this.draw(shown)));
		this.draw(shown);
	}

	override onWillDisappear(ev: WillDisappearEvent<Settings>): void {
		this.drop(ev.action.id);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<Settings>): void {
		const shown = this.shown.get(ev.action.id);
		if (!shown) return;
		shown.settings = ev.payload.settings;
		this.draw(shown);
	}

	override async onKeyDown(ev: KeyDownEvent<Settings>): Promise<void> {
		const { hold } = this.spec;
		const run = (): Promise<void> => act(ev.action, this.spec.name, () => this.spec.press(context, ev.payload.settings));
		if (!hold) return run();
		const shown = this.shown.get(ev.action.id);
		if (!shown) return;
		clearInterval(shown.hold);
		clearTimeout(shown.hint);
		const start = Date.now();
		const tick = (): void => {
			const part = (Date.now() - start) / HOLD_MS;
			if (part >= 1) {
				this.release(shown);
				void run();
			} else void shown.action.setImage(art.toDataUri(art.holding(hold.palette, part, hold.label)));
		};
		shown.hold = setInterval(tick, 100);
		tick();
	}

	override onKeyUp(ev: KeyUpEvent<Settings>): void {
		const { hold } = this.spec;
		const shown = this.shown.get(ev.action.id);
		if (!hold || !shown?.hold) return;
		// Let go too soon: say what the key wants, or it looks broken.
		clearInterval(shown.hold);
		shown.hold = undefined;
		void shown.action.setImage(art.toDataUri(art.holding(hold.palette, 0, `for ${HOLD_MS / 1000} seconds`)));
		shown.hint = setTimeout(() => void shown.action.setImage(), HINT_MS);
	}

	private release(shown: Shown): void {
		clearInterval(shown.hold);
		shown.hold = undefined;
		void shown.action.setImage();
	}

	private drop(id: string): void {
		const shown = this.shown.get(id);
		clearInterval(shown?.hold);
		clearTimeout(shown?.hint);
		for (const stop of shown?.stop ?? []) stop();
		this.shown.delete(id);
	}

	private draw(shown: Shown): void {
		const svg = this.picture(shown.settings);
		if (svg === undefined || svg === shown.last) return;
		shown.last = svg;
		void shown.action.setImage(art.toDataUri(svg));
	}

	private picture(settings: Settings): string | undefined {
		const { topics = [], draw, fallback } = this.spec;
		if (draw) {
			const values = new Map<Topic, Json>();
			let error: Error | undefined;
			for (const t of topics) {
				const r = hub.reading(t);
				if (r.data) values.set(t, r.data);
				else error ??= r.error;
			}
			if (values.size === topics.length) return draw((t) => values.get(t)!, settings);
			if (error && !fallback) return art.problem(describe(error));
		}
		return fallback?.(settings);
	}
}

const coverOf = (state: Json): string => client.resolve(track(state).cover) ?? "";

/** The cover of the album, as large as the key. Press to play or pause. */
class CoverKey extends SingletonAction<Settings> {
	override readonly manifestId = `${UUID}.cover`;
	private readonly stops = new Map<string, () => void>();

	override onWillAppear(ev: WillAppearEvent<Settings>): void {
		if (!ev.action.isKey()) return;
		const action = ev.action;
		this.stops.get(action.id)?.();
		let shown: string | undefined;
		const draw = async (): Promise<void> => {
			const r = hub.reading("state");
			const url = r.data ? coverOf(r.data) : "";
			const key = r.data ? url : r.error ? describe(r.error) : "";
			if (key === shown) return;
			shown = key;
			if (!r.data && r.error) return action.setImage(art.toDataUri(art.problem(describe(r.error))));
			const image = url ? await fetchArt(url) : undefined;
			if (shown !== key) return;
			await action.setImage(image);
		};
		this.stops.set(action.id, hub.subscribe("state", () => void draw()));
		void draw();
	}

	override onWillDisappear(ev: WillDisappearEvent<Settings>): void {
		this.stops.get(ev.action.id)?.();
		this.stops.delete(ev.action.id);
	}

	override onKeyDown(ev: KeyDownEvent<Settings>): Promise<void> {
		return act(ev.action, "Album cover", () => playPause.press(context, {}));
	}
}

const playPause = KEYS.find((k) => k.id === "play-pause")!;
const mute = KEYS.find((k) => k.id === "mute")!;
const screen = KEYS.find((k) => k.id === "screen")!;
const skip = { 1: KEYS.find((k) => k.id === "next")!, [-1]: KEYS.find((k) => k.id === "previous")! };

abstract class EversoloDial extends SingletonAction<Settings> {
	private readonly stops = new Map<string, (() => void)[]>();
	protected abstract readonly topics: Topic[];
	protected abstract draw(action: DialAction<Settings>): Promise<void>;
	protected abstract push(): Promise<unknown>;

	override onWillAppear(ev: WillAppearEvent<Settings>): void {
		if (!ev.action.isDial()) return;
		const action = ev.action;
		this.stop(action.id);
		const draw = (): void => void this.draw(action).catch((e: Error) => log.warn(e.message));
		this.stops.set(
			action.id,
			this.topics.map((t) => hub.subscribe(t, draw)),
		);
		draw();
	}

	override onWillDisappear(ev: WillDisappearEvent<Settings>): void {
		this.stop(ev.action.id);
	}

	override onDialDown(ev: DialDownEvent<Settings>): Promise<void> {
		return act(ev.action, "Dial", () => this.push());
	}

	override onTouchTap(ev: TouchTapEvent<Settings>): Promise<void> {
		return act(ev.action, "Dial", () => this.push());
	}

	private stop(id: string): void {
		for (const s of this.stops.get(id) ?? []) s();
		this.stops.delete(id);
	}
}

class VolumeDial extends EversoloDial {
	override readonly manifestId = `${UUID}.volume-dial`;
	protected readonly topics: Topic[] = ["state"];

	protected push(): Promise<unknown> {
		return mute.press(context, {});
	}

	override onDialRotate(ev: DialRotateEvent<Settings>): Promise<void> {
		return act(ev.action, "Volume dial", () => volume.nudge(ev.payload.ticks * num(ev.payload.settings.step, 0.5, 0.5, 5, 0.5)));
	}

	protected async draw(action: DialAction<Settings>): Promise<void> {
		const { data, error } = hub.reading("state");
		const muted = !!data?.volumeData?.isMute;
		const now = data && volumeShown(data);
		await action.setFeedback({
			icon: art.toDataUri(art.dialBadge(muted ? "muted" : "volume")),
			title: "Volume",
			value: now ? now.text : error ? describe(error) : "",
			bar: Math.round(100 * (now?.part ?? 0)),
		});
	}
}

class BrightnessDial extends EversoloDial {
	override readonly manifestId = `${UUID}.brightness-dial`;
	protected readonly topics: Topic[] = ["brightness"];
	private pending = 0;
	private running: Promise<void> | undefined;

	protected push(): Promise<unknown> {
		return screen.press(context, {});
	}

	/** Fast turns are added up and sent as one change. */
	override onDialRotate(ev: DialRotateEvent<Settings>): Promise<void> {
		this.pending += ev.payload.ticks * num(ev.payload.settings.step, 5, 1, 25);
		return act(ev.action, "Brightness dial", () => {
			this.running ??= this.drain().finally(() => {
				this.running = undefined;
				this.pending = 0;
			});
			return this.running;
		});
	}

	private async drain(): Promise<void> {
		let now = 100 * brightPart(await hub.fresh("brightness"));
		while (this.pending !== 0) {
			now = Math.min(100, Math.max(0, now + this.pending));
			this.pending = 0;
			await setBrightness(hub, now);
		}
	}

	protected async draw(action: DialAction<Settings>): Promise<void> {
		const { data, error } = hub.reading("brightness");
		const percent = data ? Math.round(100 * brightPart(data)) : 0;
		await action.setFeedback({ icon: art.toDataUri(art.dialBadge("sun")), title: "Screen", value: data ? `${percent}%` : error ? describe(error) : "", bar: percent });
	}
}

class PlayingDial extends EversoloDial {
	override readonly manifestId = `${UUID}.playing-dial`;
	protected readonly topics: Topic[] = ["state"];
	private skipped = 0;
	/** The picture each dial has. A cover is large, so it is sent only when it changes. */
	private readonly icons = new Map<string, string>();

	override onWillAppear(ev: WillAppearEvent<Settings>): void {
		this.icons.delete(ev.action.id);
		super.onWillAppear(ev);
	}

	protected push(): Promise<unknown> {
		return playPause.press(context, {});
	}

	/** One track for each flick, however many clicks it has. */
	override async onDialRotate(ev: DialRotateEvent<Settings>): Promise<void> {
		const flick = Date.now() - this.skipped > 500;
		this.skipped = Date.now();
		if (flick) await act(ev.action, "Now playing dial", () => skip[ev.payload.ticks > 0 ? 1 : -1].press(context, {}));
	}

	protected async draw(action: DialAction<Settings>): Promise<void> {
		const { data, error } = hub.reading("state");
		const url = data ? coverOf(data) : "";
		const cover = url ? await fetchArt(url) : undefined;
		// The cover may have taken a while. Whatever came in meanwhile has its own draw.
		if (hub.reading("state").data !== data) return;
		const icon = cover ?? art.toDataUri(art.dialBadge("disc"));
		const changed = this.icons.get(action.id) !== icon;
		this.icons.set(action.id, icon);
		const t = data && track(data);
		await action.setFeedback({
			...(changed ? { icon } : {}),
			title: t ? t.title || "—" : error ? describe(error) : "",
			value: t ? [playing(data) ? "" : "Paused", t.artist].filter(Boolean).join(" · ") : "",
			bar: Math.round(100 * ((data && played(data)) ?? 0)),
		});
	}
}

for (const spec of KEYS) streamDeck.actions.registerAction(new EversoloKey(spec));
for (const a of [new CoverKey(), new VolumeDial(), new BrightnessDial(), new PlayingDial()]) streamDeck.actions.registerAction(a);

function apply(g: Settings): void {
	globals = g;
	hub.setInterval(num(g.pollSeconds, 5, 2, 300));
	volume.limitDb = g.volumeLimitDb === undefined || g.volumeLimitDb === "" ? undefined : num(g.volumeLimitDb, 0, -100, 0, 0.5);
	if (client.configure(parseAddress(g.address))) {
		volume.forget();
		hub.reset();
	}
	void learnMac().catch((e: Error) => log.warn(e.message));
}

streamDeck.settings.onDidReceiveGlobalSettings<Settings>((ev) => apply(ev.settings));

/** The Test button of the settings page. It only reads. */
async function test(address: Address | undefined): Promise<Json> {
	if (!address) return { ok: false, message: "That isn't an IP address or host name." };
	const probe = new EversoloClient();
	probe.configure(address);
	try {
		const d = await probe.read("ZidooControlCenter/getModel");
		if (!d.model || !d.firmware) throw new EversoloError("Something answered, but it isn't an Eversolo streamer.");
		return { ok: true, message: `Found ${d.deviceName || d.model}${d.deviceName && d.deviceName !== d.model ? ` · ${d.model}` : ""} · firmware ${String(d.firmware).replace(/^v/, "")}` };
	} catch (e) {
		return { ok: false, message: e instanceof OfflineError ? "No streamer answered at that address." : (e as Error).message };
	}
}

/** Not apps to open from a key: the first set-up, and a developer's tool. */
const HIDDEN_APPS = ["com.zidoo.setupwizard", "com.android.traceur"];
const LISTS: Topic[] = ["vuStyle", "spectrumStyle", "theme", "knobTheme", "filter", "replayGain"];

/** What the streamer itself offers, for the menus of the settings page. It only reads. */
async function options(of: string): Promise<[string, string][] | undefined> {
	if (of === "input" || of === "output") return ports(of, await hub.fresh("io")).map((p) => [p.tag, p.name]);
	if (of === "app") {
		const { apps } = await hub.fresh("apps");
		return (Array.isArray(apps) ? (apps as Json[]) : []).filter((a) => a.isCanOpen !== false && !HIDDEN_APPS.includes(a.packageName)).map((a) => [String(a.packageName), String(a.label ?? a.packageName)]);
	}
	const topic = LISTS.find((t) => t === of);
	return topic && choices(await hub.fresh(topic)).map((o) => [String(o.index), o.title]);
}

streamDeck.ui.onSendToPlugin(async (ev: SendToPluginEvent<Json, Settings>) => {
	const { event, address, of } = ev.payload ?? {};
	if (event === "test") await streamDeck.ui.sendToPropertyInspector({ event, ...(await test(parseAddress(address))) });
	else if (event === "options") {
		const list = await options(String(of)).catch(() => undefined);
		if (list?.length) await streamDeck.ui.sendToPropertyInspector({ event, of, list });
	}
});

await streamDeck.connect();
apply(await streamDeck.settings.getGlobalSettings<Settings>());
