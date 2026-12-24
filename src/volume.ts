import { EversoloError, type Json } from "./eversolo";
import type { Hub } from "./hub";

/** A known level is trusted this long, so a quick turn of the dial doesn't wait for a read at each click. */
const TRUST_MS = 2000;
/** How long the streamer may take to act on a new level. */
const SETTLE_MS = 450;

/** The streamer counts in half decibels, with 0 dB at the top. */
export const HALF = 2;
export const toDb = (raw: number, max: number): number => (raw - max) / HALF;
export const dbText = (db: number): string => `${db < 0 ? "−" : ""}${Math.abs(db)} dB`;

export type Level = { raw: number; min: number; max: number; muted: boolean; fixed: boolean };

/** Reads the level from getState. "currenttVolume" is how the API spells it. */
export function level(state: Json): Level | undefined {
	const v: Json | undefined = state.volumeData;
	const raw = Number(v?.currenttVolume ?? NaN);
	if (!v || !Number.isFinite(raw)) return undefined;
	return { raw, min: Number(v.minVolume) || 0, max: Number(v.maxVolume) || 200, muted: !!v.isMute, fixed: v.isVolumeEnable === false || !!v.isLock };
}

/** Steps the volume, in half decibels. Fast turns are added up and sent as one change. */
export class VolumeControl {
	private pending = 0;
	private running: Promise<void> | undefined;
	private known: (Level & { at: number }) | undefined;
	/** The user's own limit, in decibels. Raising the volume stops here. */
	limitDb: number | undefined;

	constructor(
		private readonly hub: Hub,
		private readonly settleMs = SETTLE_MS,
	) {}

	forget(): void {
		this.known = undefined;
		this.pending = 0;
	}

	nudge(db: number): Promise<void> {
		this.pending += Math.round(db * HALF);
		this.running ??= this.drain().finally(() => {
			this.running = undefined;
			this.pending = 0;
		});
		return this.running;
	}

	async set(db: number): Promise<void> {
		await this.running?.catch(() => undefined);
		const now = await this.current();
		const next = clamp(now.max + db * HALF, now.min, this.top(now));
		await this.send(next, now);
		await this.confirm(now.raw, next);
	}

	private top(l: Level): number {
		return this.limitDb === undefined ? l.max : Math.min(l.max, l.max + this.limitDb * HALF);
	}

	private async drain(): Promise<void> {
		while (this.pending !== 0) {
			const start = (await this.current()).raw;
			let next = start;
			while (this.pending !== 0) {
				const now = await this.current();
				const delta = this.pending;
				this.pending = 0;
				// If the level is already above the limit, a step up leaves it alone and doesn't drop it.
				next = clamp(now.raw + delta, now.min, Math.max(now.raw, this.top(now)));
				if (next !== now.raw) await this.send(next, now);
			}
			await this.confirm(start, next);
		}
	}

	/** With "Volume passthrough" on, the streamer says OK to a new level and ignores it. */
	private async confirm(before: number, wanted: number): Promise<void> {
		if (before === wanted) return;
		await new Promise((r) => setTimeout(r, this.settleMs));
		if (this.pending !== 0) return;
		const now = level(await this.hub.fresh("state"));
		if (now?.raw !== before) return;
		this.known = undefined;
		throw new EversoloError("The volume didn't change. Is Volume passthrough on for this output?");
	}

	private async current(): Promise<Level> {
		if (this.known && Date.now() - this.known.at < TRUST_MS) return this.known;
		const l = level(await this.hub.fresh("state"));
		if (!l) throw new EversoloError("The streamer gave no volume");
		if (l.fixed) throw new EversoloError("The volume is fixed");
		// While muted the streamer gives the level as 0, so a step from there would lose the real one.
		if (l.muted) throw new EversoloError("Muted: unmute first");
		return l;
	}

	private async send(raw: number, from: Level): Promise<void> {
		const shown = this.hub.reading("state").data?.volumeData ?? {};
		this.hub.patch("state", { volumeData: { ...shown, currenttVolume: raw } });
		try {
			await this.hub.client.write("ZidooMusicControl/v2/setDevicesVolume", { volume: raw });
			this.known = { ...from, raw, at: Date.now() };
		} catch (e) {
			this.known = undefined;
			this.hub.refreshSoon("state");
			throw e;
		}
	}
}

function clamp(n: number, low: number, high: number): number {
	return Math.min(high, Math.max(low, Math.round(n)));
}
