import type { Role } from './moods'

let context: AudioContext | undefined
let source: AudioBufferSourceNode | undefined
let frame = 0
let generation = 0
let portrait: SVGElement | null = null

let activeRole: Role | undefined
let level = 0
let pan: StereoPannerNode | undefined
let gain: GainNode | undefined

export function spatialVoice(x: number, distance: number) {
  if (!context || !pan || !gain) return
  pan.pan.setTargetAtTime(.75 * x, context.currentTime, .08)
  gain.gain.setTargetAtTime(Math.max(.32, 1 / (1 + .18 * Math.max(0, distance - 2))), context.currentTime, .08)
}

export function mouthLevel(role: Role) {
  return activeRole === role ? level : undefined
}

// Called by the user's voice toggle (audio needs a user gesture).
export function enableAudio() {
  context ??= new AudioContext()
  void context.resume()
}

export function stopSpeech() {
  gain = undefined
  pan = undefined
  activeRole = undefined
  generation++
  cancelAnimationFrame(frame)
  portrait?.removeAttribute('data-voice')
  portrait = null
  if (source) {
    source.onended = null
    source.stop()
    source = undefined
  }
}

export async function playSpeech(data: ArrayBuffer, role: Role, onEnd: () => void) {
  if (!context) return
  stopSpeech()
  const active = generation
  const buffer = await context.decodeAudioData(data)
  if (active !== generation) return
  const meter = context.createAnalyser()
  meter.fftSize = 1024
  const samples = new Float32Array(meter.fftSize)
  source = context.createBufferSource()
  source.buffer = buffer
  pan = context.createStereoPanner()
  gain = context.createGain()
  source.connect(meter).connect(pan).connect(gain).connect(context.destination)
  source.onended = () => { stopSpeech(); onEnd() }
  activeRole = role
  level = 0
  source.start()
  portrait = document.querySelector<SVGElement>('.line-portrait.' + role)
  portrait?.setAttribute('data-voice', '')
  function animate() {
    if (active !== generation) return
    meter.getFloatTimeDomainData(samples)
    let power = 0
    for (const sample of samples) power += sample * sample
    level = Math.min(1.35, Math.sqrt(power / samples.length) * 12)
    portrait?.style.setProperty('--openness', String(level))
    frame = requestAnimationFrame(animate)
  }
  animate()
}
