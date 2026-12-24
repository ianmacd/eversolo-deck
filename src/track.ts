import type { Json } from "./eversolo";

/** What is playing, whichever of its several places the streamer keeps it in. */
export type Track = { title: string; artist: string; album: string; format: string; source: string; output: string; cover: string };

const OWN_PLAYER = 5;
const EXTERNAL_INPUT = 3; // of "souceType", which is how the API spells it

const text = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
const khz = (hz: unknown): string => (Number(hz) > 0 ? `${Number((Number(hz) / 1000).toFixed(1))} kHz` : "");
const join = (...parts: string[]): string => parts.filter(Boolean).join(" ");

/** The streamer's own player, as opposed to Roon, Bluetooth, an input and so on. */
export const ownPlayer = (s: Json): boolean => s.playType === OWN_PLAYER || !s.everSoloPlayInfo;

export const playing = (s: Json): boolean => Number(s.state) === 3;

export function position(s: Json): { at: number; of: number } {
	const info: Json = s.everSoloPlayInfo ?? {};
	return { at: Number(s.position ?? info.currentPosition ?? 0), of: Number(s.duration || info.duration || 0) };
}

export function played(s: Json): number | undefined {
	const { at, of } = position(s);
	return of > 0 && at >= 0 ? Math.min(1, at / of) : undefined;
}

export function track(s: Json): Track {
	const info: Json = s.everSoloPlayInfo ?? {};
	const audio: Json = info.everSoloPlayAudioInfo ?? {};
	const out: Json = info.everSoloPlayOutputInfo ?? {};
	const music: Json = s.playingMusic ?? {};
	const source = text(info.playTypeSubtitle);
	const output = join(text(out.outPutDecodec), khz(out.outPutSampleRate));
	const heard = join(text(audio.audioDecodec), Number(audio.audioBitsPerSample) > 0 ? `${audio.audioBitsPerSample}-bit` : "", khz(audio.audioSampleRate));

	if (!ownPlayer(s)) {
		// Here playingMusic is left over from whatever the streamer's own player had last, so it must not be shown.
		const bt: Json = info.everSoloBtInInfo ?? {};
		const external = info.souceType === EXTERNAL_INPUT;
		return {
			title: text(audio.songName) || text(bt.audioTitle) || (external ? source : ""),
			artist: text(audio.artistName) || text(bt.audioArtist),
			album: text(audio.albumName) || text(bt.audioAlbum),
			format: heard || output,
			source,
			output,
			cover: external ? "" : text(info.icon) || text(audio.albumUrl),
		};
	}
	// 0 for the first seconds of a stream.
	const bits = Number(music.bits) > 0 ? `${music.bits}-bit` : "";
	const rate = khz(music.sampleRateNumber) || (/[1-9]/.test(text(music.sampleRate)) ? text(music.sampleRate) : "");
	const codec = text(music.codec) || (music.extension === "web" ? "" : text(music.extension).toUpperCase());
	const picture = text(music.albumArtBig) || text(music.albumArt);
	const own = {
		format: join(codec, bits, rate) || heard,
		source: source || "Internal player",
		output,
		cover: picture || (music.id === undefined ? "" : `/ZidooMusicControl/v2/getImage?id=${encodeURIComponent(music.id)}&musicType=${encodeURIComponent(music.type ?? 0)}&type=4&target=16`),
	};
	// Internet radio gives the station as the title, the track as the artist and the artist as the album.
	if (music.stationId) return { title: text(music.artist) || text(music.title), artist: text(music.album), album: text(music.title), ...own };
	return { title: text(music.title), artist: text(music.artist), album: text(music.album), ...own };
}
