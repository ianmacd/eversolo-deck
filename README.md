# Eversolo for Stream Deck

Controls an Eversolo network streamer over the local network.

**Developed and tested against an Eversolo DMP-A10** (firmware 1.6.15). It may work with other Eversolo devices, but this
is entirely untested.

## Set-up

You need Windows 10 or later and Stream Deck 7.1 or later. There is no Mac version.

1. Download `com.ian.eversolo.streamDeckPlugin` from the
   [latest release](https://github.com/ianmacd/eversolo-deck/releases/latest), open it, and let Stream Deck install it.
2. Put any **Eversolo** action on a key, type the streamer's IP address in its settings, and press **Test**.

The address is shared by every Eversolo key. A host name, or `address:port`, works too (the port is 9529 otherwise).
A **volume limit** in decibels can be set there as well: the volume keys and dial never raise the volume past it.
**Refresh every** sets how often live information is read; it is shown only for actions that have any.

## The actions

| | |
| --- | --- |
| Screen | Home, Back, Now Playing screen, VU meter on/off, VU meter style, Spectrum on/off, Spectrum style, Playback theme, Knob theme, Screen on/off, Screen brightness, Open app |
| Power | Power on (Wake-on-LAN), Restart, Power off, Sleep timer |
| Inputs, outputs and sound | Input switch, Select input, Output switch, Select output, DAC filter, ReplayGain, DSP on/off, Setting on/off |
| Playback | Previous, Play / Pause, Next, Repeat, Shuffle, Seek |
| Volume | Volume up, Volume down, Set volume, Mute |
| Information | Title, Album, Artist, Format, Signal, Streamer, Album cover |
| Dials | Volume, Screen brightness, Now playing |

**Setting on/off** covers the subwoofer output, gapless playback, the original sampling-rate engine, CD auto play and more.

## Good to know

- **Volume passthrough.** While this is on for the output in use, the streamer accepts a new volume and ignores it. The
  volume keys then show the warning triangle. No key switches passthrough, because it sends the full level to the amplifier.
- **Muted.** The volume keys do nothing while muted: the streamer then gives its level as 0, so a step would lose the real one.
- **Power on** needs a network cable, and the streamer's MAC address, which the plug-in learns while the streamer is on.
- **Repeat and Shuffle** are one setting on the streamer, so only one can be on. Roon and the like keep their own.
- **Screen on/off** can't show the state, because the streamer doesn't give it.
- There is no key for standby or for a clock, because the DMP-A10 offers neither command.

## Nothing happens without a press

Keys that show something only call the streamer's getters, and only while they are visible. Commands are sent only for
a key press or a turn or push of a dial, and are never retried, because a second toggle would undo the first.
`tests/quiet.test.ts` checks this for every action. Restart and Power off must be held for 1.5 seconds.

## The API

Eversolo publishes no documentation. These calls come from the projects credited below, and from the settings menus that
the streamer itself serves. All are `GET http://<address>:9529/<path>`, even those that change something, with no password.

In the last column, **yes** means that the call was made to a DMP-A10 and its effect read back. **No** means that it
comes from the sources only.

| Path | Parameters | Checked |
| --- | --- | --- |
| `ZidooMusicControl/v2/getState` | Nearly everything: `state` (3 is playing), `position` and `duration` in ms, `volumeData`, `loopModel`, `vuDisplayMode`, `everSoloPlayInfo`, `playingMusic` | yes |
| `…/v2/playOrPause`, `playNext`, `playLast` | | no |
| `…/v2/seekTo` | `time` in ms | no |
| `…/v2/setLoopMode` | `loop`: 0 repeat all, 1 repeat one, 2 shuffle, 3 in order. Not `mode`, and any number is accepted | yes |
| `…/v2/setDevicesVolume` | `volume`: 0 to 200, in half decibels, so 200 is 0 dB | accepted; ignored with passthrough on |
| `…/v2/setMuteVolume` | `isMute`: 0 or 1 | accepted; only tried when it was already 0 |
| `…/v2/getInputAndOutputList` | | yes |
| `…/v2/setInputList`, `setOutInputList` | `tag` and `index`, as listed by the call above | no |
| `…/v2/changVUDisplay` | `openType`: 0 for the next VU screen, 1 for the next spectrum screen. The answer says which screen it went to | yes |
| `…/v2/setPowerOption` | `tag`: `poweroff`, `reboot` or `screen` | no |
| `…/v2/getTimePowerOff` | `mode=0` | yes |
| `…/v2/setTimePowerOff` | `index` and `time` (in seconds), as listed by the call above, and `isCustom=false`. To cancel, 0 and -1 | yes |
| `…/v2/getDSPCurrentSource` | `isDSP=true` | yes |
| `…/v2/setDSPSource` | `id`, `sourceType` and `eqId` from the call above, and `enable`: `true` or `false` | no |
| `SystemSettings/getSystemSettings` | Every menu, with the paths of its getters and setters | yes |
| `SystemSettings/displaySettings/setVUMode`, `setSpPlayModeList`, `setPlayModeList`, `setKnobThemeMode`, `setScreenBrightness` | `index` | yes |
| `SystemSettings/playSettings/setReplaygain` | `index` | yes |
| `SystemSettings/audioSettings/xlrOutputOption/setPcmFilter` | `index` | no |
| Switches, such as `SystemSettings/playSettings/setGallessnewPlay` | `switch`: 1 or 0. **`true` switches it off** | yes, on one |
| `ZidooControlCenter/RemoteControl/sendkey` | `key`: `Key.Home`, `Key.Back`, `Key.Screen.ON`, `Key.Screen.OFF`. Says OK even to a name it doesn't know | Home, and the screen keys by eye |
| `ZidooControlCenter/Apps/getApps`, `openApp` | `packageName` | list; opening by eye |
| `ZidooControlCenter/getModel` | | yes |

A refusal comes as HTTP 200 with another `status` in the body.

## Development

To build the package yourself, run `npm install`, `npm run build` and `npm run pack`, then open the file in `dist`.

The other steps are `npm run icons` (writes the manifest and PNGs from `src/actions.ts` and `src/art.ts`),
`npm test` (after a build) and `npm run validate`.

`npx tsx scripts/live.ts <address> out.png` shows every action against a real streamer, reading only.

## Credits

The API was worked out by the authors of [TheFab21/Eversolo](https://github.com/TheFab21/Eversolo) and
[hchris1/Eversolo](https://github.com/hchris1/Eversolo), [muzdai/eversolo](https://github.com/muzdai/eversolo),
[quillerpl/eversolo-winamp](https://github.com/quillerpl/eversolo-winamp),
[ultimoboulevard/eversolo-api-notes](https://github.com/ultimoboulevard/eversolo-api-notes) and others. No code was taken from them.

## Licence

Copyright © 2026 Ian Macdonald. GPL-3.0-or-later; see [LICENSE](LICENSE).
