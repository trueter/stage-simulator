// Lets sound into the page: what the computer plays, a microphone, a music file or a made-up beat. It only listens. Nothing is saved, and nothing leaves the page.
import { testBeat } from '@stage/lights'
import { aiffToWav } from './aiff.ts'

export type SoundKind = 'computer' | 'mic' | 'file' | 'test'
/** Something people should read, instead of an error for programmers. */
export class SoundProblem extends Error {}
export interface SoundOptions {
  kind: SoundKind; file?: File;
  /** The next samples, one channel, and the second of performance.now() at which the last one was heard. */
  heard(samples: Float32Array, rate: number, at: number): void;
  /** The sharing ended, or the microphone was unplugged. */
  ended(): void;
}
/** Samples that come at once. */
const LOT = 1024
// It runs on the audio thread, so it goes on while another window is in front
const WORKLET = `registerProcessor('lots', class extends AudioWorkletProcessor {
  constructor() { super(); this.lot = new Float32Array(${LOT}); this.n = 0 }
  process([input]) {
    const size = input.length ? input[0].length : 128
    for (let i = 0; i < size; i++) {
      let v = 0; for (const channel of input) v += channel[i] / input.length
      this.lot[this.n++] = v
      if (this.n === ${LOT}) { this.port.postMessage({ lot: this.lot, at: currentTime + (i + 1) / sampleRate }); this.n = 0 }
    }
    return true
  }
})`
/** The voice filters of a call would take the music away. */
const RAW = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }

async function capture(kind: 'computer' | 'mic'): Promise<MediaStream> {
  const media = navigator.mediaDevices as MediaDevices | undefined
  if (kind === 'mic') {
    if (!media?.getUserMedia) throw new SoundProblem('This page may not use a microphone here. Open it on your own computer, at localhost.')
    try { return await media.getUserMedia({ audio: RAW }) } catch (e) { throw new SoundProblem((e as Error).name === 'NotAllowedError' ? 'The microphone is not allowed. Allow it in the address bar, and for the browser in the settings of the computer.' : `No microphone: ${(e as Error).message}`) }
  }
  if (!media?.getDisplayMedia) throw new SoundProblem('This browser can’t listen to the computer. Use Chrome or Edge at localhost, or the microphone.')
  let stream: MediaStream
  try { stream = await media.getDisplayMedia({ video: { displaySurface: 'monitor', frameRate: 1 }, audio: { ...RAW, suppressLocalAudioPlayback: false }, systemAudio: 'include', monitorTypeSurfaces: 'include', selfBrowserSurface: 'exclude' } as DisplayMediaStreamOptions) } catch (e) {
    throw new SoundProblem((e as Error).name === 'NotAllowedError' ? 'Nothing was shared. If you did press Share: on a Mac, allow the browser under Privacy & Security > Screen & System Audio Recording, then start it again.' : `The browser refused: ${(e as Error).message}`)
  }
  if (!stream.getAudioTracks().length) { for (const t of stream.getTracks()) t.stop(); throw new SoundProblem('Shared, but without sound. Try again and switch on the sound in the sharing window: it is there for the whole screen and for a tab, not for a window.') }
  return stream
}

export async function listen({ kind, file, heard, ended }: SoundOptions) {
  const context = new AudioContext(); let stream: MediaStream | undefined, address = '', closed = false
  const stop = () => { if (closed) return; closed = true; for (const t of stream?.getTracks() ?? []) t.stop(); if (address) URL.revokeObjectURL(address); player?.pause(); void context.close() }
  let player: HTMLAudioElement | undefined
  try {
    if (kind === 'computer' || kind === 'mic') stream = await capture(kind)
    try { await context.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(WORKLET)}`) } catch { throw new SoundProblem('This page may not listen here. Open it on your own computer, at localhost.') } // a data: address also works on a page from the disk
    await context.resume(); const node = new AudioWorkletNode(context, 'lots', { numberOfOutputs: 1 }); let source: AudioNode, name = ''
    if (stream) { const track = stream.getAudioTracks()[0]; name = track.label; track.addEventListener('ended', () => { if (!closed) { stop(); ended() } }); source = context.createMediaStreamSource(new MediaStream([track])) } else if (kind === 'file') {
      if (!file) throw new SoundProblem('Pick a music file.')
      name = file.name; const mac = /\.(aiff?|aifc)$/i.test(name) ? aiffToWav(await file.arrayBuffer()) : null; player = new Audio(address = URL.createObjectURL(mac ?? file)); player.loop = true; source = context.createMediaElementSource(player); source.connect(context.destination); try { await player.play() } catch { throw new SoundProblem(`The browser can’t play ${file.name}.`) }
    } else { const song = testBeat(context.sampleRate), buffer = context.createBuffer(1, song.length, context.sampleRate), loop = context.createBufferSource(); buffer.copyToChannel(song, 0); loop.buffer = buffer; loop.loop = true; loop.start(); source = loop; loop.connect(context.destination) }
    // the clock of the sound card and that of the page: the lot that came with the least delay shows how far they are apart
    let apart = Infinity; node.port.onmessage = ({ data }: MessageEvent<{ lot: Float32Array; at: number }>) => { if (closed) return; apart = Math.min(apart + 2e-6, performance.now() / 1000 - data.at); heard(data.lot, context.sampleRate, data.at + apart) }
    source.connect(node).connect(context.destination) // the node itself is silent; it only runs when it is connected
    return {
      kind, name, stop,
      /** Of a music file: the second that can be heard just now. */
      get position() { return player ? Math.max(0, player.currentTime - (context.outputLatency || 0)) : null },
      /** Goes to this second of a music file. */
      seek(second: number) { if (player) player.currentTime = Math.max(0, second) },
    }
  } catch (e) { stop(); throw e }
}
export type Listening = Awaited<ReturnType<typeof listen>>
