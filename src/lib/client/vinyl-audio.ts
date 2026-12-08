/**
 * The generated "record" behind the login turntable, ported from the Vinyl section's audio.ts: every
 * side is a small beat made with WebAudio, and platter speed scales its tempo and pitch together.
 * Nothing plays until start() is called from a click.
 */
export type Track = {
  length: number // seconds at normal speed
  bpm: number
  root: number // MIDI note
  chords: number[][] // four bars, semitones from the root
  kick: string // 16 steps, 'x' = hit
  snare: string
  hat: string
  bass: number[] // 16 steps, -1 = rest, otherwise semitones above the chord root
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12)

export class Deck {
  readonly ctx: AudioContext
  readonly analyser: AnalyserNode
  private out: GainNode
  private tone: BiquadFilterNode
  private noise: AudioBuffer
  private crackle: GainNode
  private scratchGain: GainNode
  private scratchFilter: BiquadFilterNode
  private timer = 0
  private next = 0
  private step = 0
  private track: Track
  private bins: Uint8Array<ArrayBuffer>
  speed = 0

  constructor(track: Track) {
    const ctx = (this.ctx = new AudioContext())
    this.track = track
    this.out = ctx.createGain()
    this.out.gain.value = 0
    this.tone = ctx.createBiquadFilter()
    this.tone.type = 'lowpass'
    this.tone.frequency.value = 400
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 3
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 256
    this.analyser.smoothingTimeConstant = 0.78
    this.bins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount))
    this.out.connect(this.tone).connect(comp).connect(this.analyser).connect(ctx.destination)

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1

    // Surface noise: a quiet hiss with the odd pop, looped.
    const crackleBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const c = crackleBuf.getChannelData(0)
    for (let i = 0; i < c.length; i++) c[i] = (Math.random() * 2 - 1) * 0.04 + (Math.random() < 0.0004 ? (Math.random() * 2 - 1) * 0.9 : 0)
    const crackleSrc = ctx.createBufferSource()
    crackleSrc.buffer = crackleBuf
    crackleSrc.loop = true
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 900
    this.crackle = ctx.createGain()
    this.crackle.gain.value = 0
    crackleSrc.connect(hp).connect(this.crackle).connect(this.analyser)
    crackleSrc.start()

    // Scratch: band-passed noise whose pitch follows how fast the hand moves.
    const scratchSrc = ctx.createBufferSource()
    scratchSrc.buffer = this.noise
    scratchSrc.loop = true
    this.scratchFilter = ctx.createBiquadFilter()
    this.scratchFilter.type = 'bandpass'
    this.scratchFilter.Q.value = 4
    this.scratchGain = ctx.createGain()
    this.scratchGain.gain.value = 0
    scratchSrc.connect(this.scratchFilter).connect(this.scratchGain).connect(this.analyser)
    scratchSrc.start()
  }

  start() {
    void this.ctx.resume()
    clearInterval(this.timer)
    this.next = this.ctx.currentTime + 0.05
    this.timer = window.setInterval(() => this.schedule(), 25)
  }

  stop() {
    clearInterval(this.timer)
  }

  setTrack(t: Track) {
    this.track = t
    this.step = 0
    this.next = this.ctx.currentTime + 0.12
    this.drop()
  }

  /** Called every frame with the platter speed (1 = 33⅓ rpm). */
  setSpeed(speed: number, scratch = 0) {
    const t = this.ctx.currentTime
    this.speed = speed
    const s = Math.min(1.4, Math.abs(speed))
    this.out.gain.setTargetAtTime(Math.min(1, s * 1.6) * 0.9, t, 0.03)
    this.tone.frequency.setTargetAtTime(180 + 16000 * Math.min(1, s * s), t, 0.04)
    this.crackle.gain.setTargetAtTime(Math.min(1, s) * 0.35, t, 0.1)
    this.scratchGain.gain.setTargetAtTime(scratch * 0.55, t, 0.02)
    this.scratchFilter.frequency.setTargetAtTime(500 + Math.min(4, Math.abs(speed)) * 1400, t, 0.02)
  }

  /** Overall loudness of the low end, 0–1, for the halo. */
  level() {
    this.analyser.getByteFrequencyData(this.bins)
    let sum = 0
    for (let i = 1; i < 9; i++) sum += this.bins[i]
    return sum / (8 * 255)
  }

  spectrum() {
    this.analyser.getByteFrequencyData(this.bins)
    return this.bins
  }

  dispose() {
    clearInterval(this.timer)
    void this.ctx.close()
  }

  // Needle drop: a soft thump and a crackle burst.
  private drop() {
    const t = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    const f = this.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 1200
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.5, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
    src.connect(f).connect(g).connect(this.analyser)
    src.start(t, Math.random(), 0.15)
  }

  private schedule() {
    const sp = this.speed
    const now = this.ctx.currentTime
    if (sp < 0.08) {
      this.next = now + 0.05
      return
    }
    const stepDur = 60 / (this.track.bpm * sp) / 4
    while (this.next < now + 0.12) {
      this.play(this.step, this.next, sp, stepDur)
      this.next += stepDur
      this.step = (this.step + 1) % 64
    }
  }

  private play(step: number, t: number, sp: number, stepDur: number) {
    const tr = this.track
    const s = step % 16
    const chord = tr.chords[Math.floor(step / 16) % tr.chords.length]
    if (tr.kick[s] === 'x') this.kick(t, sp)
    if (tr.snare[s] === 'x') this.snare(t, sp)
    if (tr.hat[s] === 'x') this.hat(t, s % 4 === 2 ? 0.16 : 0.09)
    if (tr.bass[s] >= 0) this.voice('triangle', midi(tr.root - 12 + chord[0] + tr.bass[s]) * sp, t, stepDur * 1.8, 0.32, 0.005)
    if (s === 0) chord.forEach((n) => this.pad(midi(tr.root + n) * sp, t, stepDur * 16))
    if (s % 4 === 3 && (step * 7) % 5 < 2) this.voice('sine', midi(tr.root + 12 + chord[(step >> 2) % chord.length]) * sp, t, 0.6, 0.12, 0.002)
  }

  private kick(t: number, sp: number) {
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.frequency.setValueAtTime(130 * sp, t)
    o.frequency.exponentialRampToValueAtTime(42 * sp, t + 0.18)
    g.gain.setValueAtTime(0.95, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42)
    o.connect(g).connect(this.out)
    o.start(t)
    o.stop(t + 0.45)
  }

  private snare(t: number, sp: number) {
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    const f = this.ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 1900 * sp
    f.Q.value = 0.7
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.42, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
    src.connect(f).connect(g).connect(this.out)
    src.start(t, Math.random(), 0.22)
    this.voice('triangle', 190 * sp, t, 0.08, 0.2, 0.001)
  }

  private hat(t: number, gain: number) {
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    const f = this.ctx.createBiquadFilter()
    f.type = 'highpass'
    f.frequency.value = 7200
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05)
    src.connect(f).connect(g).connect(this.out)
    src.start(t, Math.random(), 0.06)
  }

  private voice(type: OscillatorType, freq: number, t: number, dur: number, gain: number, attack: number) {
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + attack + 0.001)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(this.out)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  private pad(freq: number, t: number, dur: number) {
    const f = this.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 1100
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.4)
    g.gain.setValueAtTime(0.05, t + dur * 0.8)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    f.connect(g).connect(this.out)
    for (const cents of [-9, 9]) {
      const o = this.ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = freq
      o.detune.value = cents
      o.connect(f)
      o.start(t)
      o.stop(t + dur + 0.05)
    }
  }
}

/** Two sides of the record. */
export const SIDES: readonly Track[] = [
  { length: 96, bpm: 86, root: 57, chords: [[0, 3, 7], [-4, 0, 3], [-7, -3, 0], [-2, 2, 5]], kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: [0, -1, -1, 0, -1, -1, 7, -1, 0, -1, -1, -1, 3, -1, -1, -1] },
  { length: 104, bpm: 92, root: 62, chords: [[0, 3, 7], [5, 8, 12], [3, 7, 10], [-2, 2, 5]], kick: 'x.......x.x.....', snare: '....x.......x..x', hat: '..x...x...x...x.', bass: [0, -1, 0, -1, -1, -1, 0, -1, 12, -1, -1, 0, -1, -1, 7, -1] },
]
