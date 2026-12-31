import type { Role } from './moods'

let context: AudioContext | undefined
let source: AudioBufferSourceNode | undefined
let frame = 0
let generation = 0
let portrait: SVGElement | null = null

// Called by the user's voice toggle (audio needs a user gesture).
export function enableAudio() {
  context ??= new AudioContext()
  void context.resume()
}

export function stopSpeech() {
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
  source.connect(meter).connect(context.destination)
  source.onended = () => { stopSpeech(); onEnd() }
  source.start()
  portrait = document.querySelector<SVGElement>('.line-portrait.' + role)
  portrait?.setAttribute('data-voice', '')
  function animate() {
    if (!portrait) return
    meter.getFloatTimeDomainData(samples)
    let power = 0
    for (const sample of samples) power += sample * sample
    portrait.style.setProperty('--openness', String(Math.min(1.35, Math.sqrt(power / samples.length) * 12)))
    frame = requestAnimationFrame(animate)
  }
  animate()
}
