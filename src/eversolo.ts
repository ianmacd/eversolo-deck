import http from "node:http";

/** The HTTP control API that Eversolo streamers serve on the local network. */
export const DEFAULT_PORT = 9529;

export type Json = Record<string, any>;
export type Params = Record<string, string | number | boolean>;

export type Address = { host: string; port: number };

/** Accepts "192.168.1.50", "eversolo.local", "192.168.1.50:9529" or a pasted URL. Returns undefined if it is none of these. */
export function parseAddress(input: unknown): Address | undefined {
	if (typeof input !== "string") return undefined;
	const text = input.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
	const m = /^([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::(\d{1,5}))?$/i.exec(text);
	if (!m) return undefined;
	const host = m[1]!;
	// All digits and dots means an IPv4 address, which must then be a valid one.
	if (/^[\d.]+$/.test(host)) {
		const parts = host.split(".");
		if (parts.length !== 4 || parts.some((p) => p === "" || p.length > 3 || Number(p) > 255)) return undefined;
	}
	const port = m[2] ? Number(m[2]) : DEFAULT_PORT;
	if (port < 1 || port > 65535) return undefined;
	return { host, port };
}

export class EversoloError extends Error {}
/** The streamer could not be reached at all. */
export class OfflineError extends EversoloError {}
export class NotConfiguredError extends EversoloError {
	constructor() {
		super("Enter the streamer's IP address");
	}
}

type Job = { run: () => Promise<void>; write: boolean };

/**
 * Talks to one streamer, one request at a time. Every call is a GET, even those that change something, so the two
 * methods matter: `read` is for getters, may be called at any time, and is retried once. `write` changes something:
 * only call it for a press or a turn. It is never retried, since a second toggle would undo the first.
 */
export class EversoloClient {
	private address: Address | undefined;
	private agent = new http.Agent({ keepAlive: false });
	private readonly jobs: Job[] = [];
	private busy = false;

	constructor(
		private readonly timeoutMs = 5000,
		private readonly retryDelayMs = 250,
	) {}

	get host(): string | undefined {
		return this.address?.host;
	}

	/** Returns true if the address changed. */
	configure(address: Address | undefined): boolean {
		if (address?.host === this.address?.host && address?.port === this.address?.port) return false;
		this.address = address;
		return true;
	}

	/** Makes a picture's address, which the streamer often gives as a bare path, into a full one. */
	resolve(pathOrUrl: string): string | undefined {
		if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
		if (!this.address || !pathOrUrl.startsWith("/")) return undefined;
		return `http://${this.address.host}:${this.address.port}${pathOrUrl}`;
	}

	read(path: string, params?: Params): Promise<Json> {
		return this.enqueue(false, async (to) => {
			try {
				return check(await this.request(to, path, params));
			} catch (e) {
				if (e instanceof OfflineError) throw e;
				await new Promise((r) => setTimeout(r, this.retryDelayMs));
				return check(await this.request(to, path, params));
			}
		});
	}

	write(path: string, params?: Params): Promise<Json> {
		return this.enqueue(true, async (to) => check(await this.request(to, path, params)));
	}

	/** A button of the remote control, such as "Home". The streamer says OK even to a name it doesn't know. */
	async key(name: string): Promise<void> {
		await this.write("ZidooControlCenter/RemoteControl/sendkey", { key: `Key.${name}` });
	}

	private enqueue<T>(write: boolean, task: (to: Address) => Promise<T>): Promise<T> {
		const to = this.address;
		if (!to) return Promise.reject(new NotConfiguredError());
		return new Promise<T>((resolve, reject) => {
			const job: Job = { write, run: () => task(to).then(resolve, reject) };
			// Presses overtake waiting refreshes, but stay in order among themselves.
			const firstRead = write ? this.jobs.findIndex((j) => !j.write) : -1;
			if (firstRead >= 0) this.jobs.splice(firstRead, 0, job);
			else this.jobs.push(job);
			void this.pump();
		});
	}

	private async pump(): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		for (let job = this.jobs.shift(); job; job = this.jobs.shift()) await job.run();
		this.busy = false;
	}

	private request(to: Address, path: string, params: Params = {}): Promise<string> {
		const query = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
		return new Promise((resolve, reject) => {
			const req = http.request({ host: to.host, port: to.port, path: `/${path}${query ? `?${query}` : ""}`, agent: this.agent }, (res) => {
				const chunks: Buffer[] = [];
				res.on("data", (c: Buffer) => chunks.push(c));
				res.on("error", (e) => reject(new OfflineError(e.message)));
				res.on("end", () => {
					clearTimeout(deadline);
					const text = Buffer.concat(chunks).toString("utf8");
					if (res.statusCode && res.statusCode >= 400) reject(new EversoloError(`HTTP ${res.statusCode} from ${path}`));
					else resolve(text);
				});
			});
			const deadline = setTimeout(() => req.destroy(new Error("timed out")), this.timeoutMs);
			req.on("error", (e) => {
				clearTimeout(deadline);
				reject(new OfflineError(e.message));
			});
			req.end();
		});
	}
}

/** The real status is in the body: 200, "200", or, for getState, none at all. HTTP itself nearly always says 200. */
function check(text: string): Json {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		throw new EversoloError(`Unexpected answer: ${text.trim().slice(0, 40) || "nothing"}`);
	}
	if (typeof json !== "object" || json === null) throw new EversoloError("Unexpected answer");
	const { status, msg } = json as Json;
	if (status !== undefined && Number(status) !== 200) throw new EversoloError(`The streamer refused (${status}${msg ? `: ${msg}` : ""})`);
	return json as Json;
}
