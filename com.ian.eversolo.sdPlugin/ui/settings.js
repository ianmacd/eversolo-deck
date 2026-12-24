// The settings page of every action. Stream Deck calls connectElgatoStreamDeckSocket when it opens.
// The menus as a DMP-A10 (firmware 1.6.15) gives them. The streamer's own list replaces them as soon as it answers.
const numbered = (name, count, first = 1) => Array.from({ length: count }, (_, i) => [String(i), `${name} ${i + first}`]);
const LISTS = {
	input: [["XMOS", "Internal player"], ["BT", "Bluetooth In"], ["USB", "USB-B In"], ["SPDIF", "Optical 1 In"], ["SPDIF1", "Optical 2 In"], ["RCA", "Coaxial 1 In"], ["RCA0", "Coaxial 2 In"], ["EARC", "ARC In"], ["RCA_A", "RCA 1 In"], ["RCA_A2", "RCA 2 In"], ["XLR_A", "XLR In"]],
	output: [["XLR", "BAL-XLR"], ["RCA", "Analog-RCA"], ["XLRRCA", "XLR/RCA"], ["SPDIF", "OPT/COAX"], ["USB", "USB DAC"]],
	vuStyle: numbered("VU meter", 21),
	spectrumStyle: numbered("Spectrum", 4),
	theme: numbered("Theme", 7),
	knobTheme: [["0", "Off"], ...numbered("Theme", 13, 0).slice(1)],
	filter: ["Minimum phase", "Linear phase apodizing", "Linear phase fast roll-off", "Linear phase slow roll-off", "Minimum phase fast roll-off", "Minimum phase slow roll-off", "Minimum phase slow roll-off low dispersion"].map((n, i) => [String(i), n]),
	replayGain: [["0", "Off"], ["1", "Track"], ["2", "Album"]],
	app: [],
};
const STEPS = [["next", "Next one at each press"], ["previous", "Previous one at each press"]];
const MINUTES = [10, 20, 30, 40, 60, 90, 120].map((m) => [m, `${m} minutes, on or off`]);
const SEEKS = [30, 10, 60, -10, -30, -60].map((s) => [s, `${Math.abs(s)} seconds ${s > 0 ? "forward" : "back"}`]);
const SIZES = [["large", "Large"], ["normal", "Normal, with the format"]];
const SETTINGS = [["subwoofer", "Subwoofer output"], ["gapless", "Gapless playback"], ["eos", "Eversolo Original Sampling-rate engine"], ["autoSource", "Switch input automatically"], ["cdAutoPlay", "Play a CD when it is inserted"], ["previousRestarts", "Previous restarts the track first"], ["playingSpectrum", "Spectrum behind Now Playing"], ["playingBackground", "Album picture behind Now Playing"]];

/** Each action's own settings: [name, label, default, choices | "number", low, high, step]. `{ of }` is a menu that the streamer fills. */
const FIELDS = {
	"input-toggle": [["portA", "First input", "XMOS", { of: "input" }], ["portB", "Second input", "USB", { of: "input" }]],
	"input-select": [["port", "Input", "XMOS", { of: "input" }]],
	"output-toggle": [["portA", "First output", "XLRRCA", { of: "output" }], ["portB", "Second output", "SPDIF", { of: "output" }]],
	"output-select": [["port", "Output", "XLRRCA", { of: "output" }]],
	"vu-toggle": [["size", "Size", "large", SIZES]],
	"spectrum-toggle": [["size", "Size", "large", SIZES]],
	"vu-style": [["choice", "Go to", "next", { of: "vuStyle", first: STEPS }]],
	"spectrum-style": [["choice", "Go to", "next", { of: "spectrumStyle", first: STEPS }]],
	theme: [["choice", "Go to", "next", { of: "theme", first: STEPS }]],
	"knob-theme": [["choice", "Go to", "next", { of: "knobTheme", first: STEPS }]],
	"dac-filter": [["choice", "Go to", "next", { of: "filter", first: STEPS }]],
	"replay-gain": [["choice", "Go to", "next", { of: "replayGain", first: STEPS }]],
	screen: [["to", "Each press", "toggle", [["toggle", "Switches it on or off"], ["on", "Switches it on"], ["off", "Switches it off"]]]],
	brightness: [["percent", "Each press", 0, [[0, "Next of 25, 50, 75, 100%"], ...[5, 10, 25, 40, 50, 60, 75, 90, 100].map((p) => [p, `${p}%`])]]],
	"brightness-dial": [["step", "Step per click, %", 5, "number", 1, 25, 1]],
	"open-app": [["app", "App", "", { of: "app", first: [["", "Choose an app"]], nameIn: "appName" }]],
	setting: [["setting", "Setting", "subwoofer", SETTINGS]],
	"volume-up": [["step", "Step, dB", 1, "number", 0.5, 10, 0.5]],
	"volume-down": [["step", "Step, dB", 1, "number", 0.5, 10, 0.5]],
	"volume-dial": [["step", "Step per click, dB", 0.5, "number", 0.5, 5, 0.5]],
	"volume-set": [["db", "Volume, dB", -40, "number", -100, 0, 0.5]],
	"sleep-timer": [["minutes", "Each press", 0, [[0, "Next longer time, then off"], ...MINUTES]]],
	seek: [["seconds", "Jump", 30, SEEKS]],
};

/** Actions that show nothing live, so are never refreshed. */
const NOT_LIVE = ["home", "back", "now-playing-screen", "screen", "open-app", "power-on", "restart", "power-off", "previous", "next", "seek"];

const $ = (id) => document.getElementById(id);
let socket, uuid, actionId;
let settings = {};
let shared = {};

const send = (event, payload, extra = {}) => socket.send(JSON.stringify({ event, context: uuid, ...extra, payload }));

const within = (value, low, high, step) => Math.min(high, Math.max(low, Math.round(value / step) * step));

function field([name, label, initial, kind, low, high, step]) {
	const row = document.createElement("div");
	row.className = "row";
	const caption = document.createElement("label");
	caption.textContent = label;
	caption.htmlFor = `own-${name}`;
	const number = kind === "number";
	const input = document.createElement(number ? "input" : "select");
	input.id = `own-${name}`;
	const value = settings[name] ?? initial;
	if (number) {
		Object.assign(input, { type: "number", min: low, max: high, step, value });
	} else {
		const menu = Array.isArray(kind) ? kind : [...(kind.first ?? []), ...LISTS[kind.of]];
		for (const [v, text] of menu) input.add(new Option(text, String(v)));
		// Keep a choice that isn't on the list, such as an app when the streamer is away.
		if (!menu.some(([v]) => String(v) === String(value))) input.add(new Option(settings[kind.nameIn] ?? String(value), String(value)));
		input.value = String(value);
	}
	input.addEventListener("change", () => {
		settings[name] = number ? within(input.value === "" ? initial : Number(input.value) || 0, low, high, step) : input.value;
		if (number) input.value = settings[name];
		if (kind.nameIn) settings[kind.nameIn] = input.value ? input.selectedOptions[0].textContent : "";
		send("setSettings", settings);
	});
	row.append(caption, input);
	return row;
}

function askForLists() {
	const wanted = new Set((FIELDS[actionId] ?? []).map((f) => f[3]?.of).filter(Boolean));
	for (const of of wanted) send("sendToPlugin", { event: "options", of }, { action: `com.ian.eversolo.${actionId}` });
}

function showOwn() {
	const fields = FIELDS[actionId] ?? [];
	$("refresh").hidden = $("refreshNote").hidden = NOT_LIVE.includes(actionId);
	$("own").replaceChildren(...fields.map(field));
	$("shared").style.cssText = fields.length ? "" : "border: 0; padding-top: 0; margin-top: 4px";
}

function showShared() {
	if (document.activeElement !== $("address")) $("address").value = shared.address ?? "";
	if (document.activeElement !== $("volumeLimit")) $("volumeLimit").value = shared.volumeLimitDb ?? "";
	$("pollSeconds").value = String(shared.pollSeconds ?? 5);
}

function result(message, state = "") {
	$("result").textContent = message;
	$("result").className = state;
}

function save(change) {
	shared = { ...shared, ...change };
	send("setGlobalSettings", shared);
}

function test() {
	const address = $("address").value.trim();
	if (address !== (shared.address ?? "")) save({ address });
	if (!address) return result("Enter the streamer's IP address.", "bad");
	result("Looking…");
	send("sendToPlugin", { event: "test", address }, { action: `com.ian.eversolo.${actionId}` });
}

$("address").addEventListener("change", test);
$("address").addEventListener("keydown", (e) => e.key === "Enter" && test());
$("test").addEventListener("click", test);
$("volumeLimit").addEventListener("change", () => {
	const v = $("volumeLimit").value.trim();
	const limit = v === "" ? "" : within(Number(v) || 0, -100, 0, 0.5);
	$("volumeLimit").value = limit;
	save({ volumeLimitDb: limit });
});
$("pollSeconds").addEventListener("change", () => save({ pollSeconds: Number($("pollSeconds").value) }));

window.connectElgatoStreamDeckSocket = (port, id, registerEvent, _info, actionInfo) => {
	const info = JSON.parse(actionInfo);
	uuid = id;
	actionId = info.action.replace("com.ian.eversolo.", "");
	settings = info.payload.settings ?? {};
	showOwn();
	socket = new WebSocket(`ws://127.0.0.1:${port}`);
	socket.onopen = () => {
		socket.send(JSON.stringify({ event: registerEvent, uuid }));
		send("getGlobalSettings");
		askForLists();
	};
	socket.onmessage = ({ data }) => {
		const m = JSON.parse(data);
		if (m.event === "didReceiveGlobalSettings") {
			shared = m.payload.settings ?? {};
			showShared();
		} else if (m.event === "didReceiveSettings") {
			settings = m.payload.settings ?? {};
			showOwn();
		} else if (m.event === "sendToPropertyInspector" && m.payload?.event === "test") {
			result(m.payload.message, m.payload.ok ? "good" : "bad");
			if (m.payload.ok) askForLists();
		} else if (m.event === "sendToPropertyInspector" && m.payload?.event === "options" && LISTS[m.payload.of]) {
			LISTS[m.payload.of] = m.payload.list;
			showOwn();
		}
	};
};
