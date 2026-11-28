import type { RemoteAssetManager } from '../assets/RemoteAssetManager'

export type MusicMode = 'none' | 'hangar' | 'cruise' | 'overdrive' | 'boss'

/**
 * Dual-mode cyberpunk AudioManager:
 * - Tries remote GitHub audio tracks first via RemoteAssetManager (memory-only).
 * - Automatically falls back to a rich 3-layer procedural Web Audio API Synthwave sequencer & SFX synthesizer.
 */
export class AudioManager {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private musicGain: GainNode | null = null
  private sfxGain: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null

  private assetManager: RemoteAssetManager
  private remoteTrackBuffers = new Map<string, AudioBuffer>()
  private activeRemoteSource: AudioBufferSourceNode | null = null

  private muted = false
  private masterVolume = 0.65
  private mode: MusicMode = 'none'
  private stepIndex = 0
  private seqTimer: number | null = null
  private lastShotSoundTime = 0

  constructor(assetManager: RemoteAssetManager) {
    this.assetManager = assetManager
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      this.ctx = new AudioCtx()
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume
      this.masterGain.connect(this.ctx.destination)

      this.musicGain = this.ctx.createGain()
      this.musicGain.gain.value = 0.34
      this.musicGain.connect(this.masterGain)

      this.sfxGain = this.ctx.createGain()
      this.sfxGain.gain.value = 0.62
      this.sfxGain.connect(this.masterGain)

      this.noiseBuffer = this.createNoiseBuffer(this.ctx)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.2
    const buf = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    return buf
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.04)
    }
  }

  public setVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol))
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.04)
    }
  }

  public async preloadRemoteAudioKeys(keys: string[]): Promise<void> {
    if (!this.ctx) return
    await Promise.allSettled(
      keys.map(async (key) => {
        if (this.remoteTrackBuffers.has(key)) return
        const raw = await this.assetManager.fetchRemoteAudio(key)
        if (raw && this.ctx) {
          try {
            const decoded = await this.ctx.decodeAudioData(raw)
            this.remoteTrackBuffers.set(key, decoded)
          } catch {
            // fallback cleanly to synth
          }
        }
      }),
    )
  }

  public setMusicMode(nextMode: MusicMode): void {
    if (this.mode === nextMode) return
    this.mode = nextMode
    this.stopRemoteTrack()
    this.stopSynthSequencer()

    if (nextMode === 'none') return
    this.unlock()
    if (!this.ctx) return

    // Check if matching remote GitHub BGM buffer exists
    const remoteKey = nextMode === 'boss' ? 'bgm_boss' : nextMode === 'cruise' || nextMode === 'overdrive' ? 'bgm_ch1' : null
    if (remoteKey && this.remoteTrackBuffers.has(remoteKey) && this.musicGain) {
      const src = this.ctx.createBufferSource()
      src.buffer = this.remoteTrackBuffers.get(remoteKey)!
      src.loop = true
      src.playbackRate.value = nextMode === 'overdrive' ? 1.08 : 1.0
      src.connect(this.musicGain)
      src.start(0)
      this.activeRemoteSource = src
      return
    }

    // Start built-in Synthwave sequencer
    this.startSynthSequencer()
  }

  private stopRemoteTrack(): void {
    if (this.activeRemoteSource) {
      try {
        this.activeRemoteSource.stop()
        this.activeRemoteSource.disconnect()
      } catch {
        // ignore already stopped
      }
      this.activeRemoteSource = null
    }
  }

  private stopSynthSequencer(): void {
    if (this.seqTimer !== null) {
      window.clearInterval(this.seqTimer)
      this.seqTimer = null
    }
  }

  private startSynthSequencer(): void {
    this.stepIndex = 0
    const bpm = this.mode === 'boss' ? 136 : this.mode === 'overdrive' ? 128 : this.mode === 'hangar' ? 96 : 120
    const stepMs = (60 / bpm / 4) * 1000 // 16th-note pulse

    // Cyberpunk D-minor / Phrygian progression (MIDI notes)
    const bassRootsCruise = [38, 38, 41, 41, 36, 36, 43, 40] // D2, F2, C2, G2/E2
    const bassRootsBoss = [38, 39, 38, 45, 38, 39, 44, 43] // D2, Eb2, D2, A2 darksynth
    const arpOffsets = [0, 12, 15, 19, 24, 19, 15, 12]

    this.seqTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.muted) return
      const now = this.ctx.currentTime
      const step = this.stepIndex++
      const bar = Math.floor(step / 16) % 8
      const sub = step % 16

      if (this.mode === 'hangar') {
        // Ambient cyberpunk synth pad pulse
        if (sub === 0 || sub === 8) {
          const root = bassRootsCruise[bar]
          this.playSynthNote(now, this.midiToFreq(root), 'sawtooth', 0.38, 0.14, 520)
        }
        if (sub % 4 === 2) {
          const root = bassRootsCruise[bar]
          this.playSynthNote(now, this.midiToFreq(root + arpOffsets[sub % 8] + 12), 'triangle', 0.22, 0.07, 1600)
        }
        return
      }

      const roots = this.mode === 'boss' ? bassRootsBoss : bassRootsCruise
      const root = roots[bar]

      // 4-on-the-floor analog kick
      if (sub % 4 === 0) {
        this.playKick(now, this.mode === 'boss' ? 0.42 : 0.34)
      }
      // Gated synthwave snare on 4 & 12
      if (sub === 4 || sub === 12) {
        this.playSnare(now, 0.22)
      }
      // Crisp 16th rolling bassline
      const octaveBoost = sub % 2 === 1 ? 12 : 0
      const cutoff = this.mode === 'overdrive' ? 1750 : this.mode === 'boss' ? 1450 : 950
      this.playSynthNote(now, this.midiToFreq(root + octaveBoost), 'sawtooth', 0.11, 0.22, cutoff)

      // Shimmering lead arpeggio on Overdrive & Boss
      if (this.mode === 'overdrive' || this.mode === 'boss' || sub % 2 === 0) {
        const arpNote = root + 24 + arpOffsets[sub % arpOffsets.length]
        const vol = this.mode === 'overdrive' ? 0.15 : this.mode === 'boss' ? 0.12 : 0.065
        this.playSynthNote(
          now,
          this.midiToFreq(arpNote),
          this.mode === 'boss' ? 'square' : 'triangle',
          0.14,
          vol,
          this.mode === 'overdrive' ? 3600 : 2200,
        )
      }
    }, stepMs)
  }

  private midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12)
  }

  private playSynthNote(
    time: number,
    freq: number,
    type: OscillatorType,
    dur: number,
    vol: number,
    cutoff: number,
  ): void {
    if (!this.ctx || !this.musicGain) return
    const osc = this.ctx.createOscillator()
    const filter = this.ctx.createBiquadFilter()
    const gain = this.ctx.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(freq, time)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(cutoff, time)
    filter.frequency.exponentialRampToValueAtTime(Math.max(180, cutoff * 0.25), time + dur)

    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.linearRampToValueAtTime(vol, time + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(this.musicGain)

    osc.start(time)
    osc.stop(time + dur + 0.02)
  }

  private playKick(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.frequency.setValueAtTime(145, time)
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.12)
    gain.gain.setValueAtTime(vol, time)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.18)
    osc.connect(gain)
    gain.connect(this.musicGain)
    osc.start(time)
    osc.stop(time + 0.2)
  }

  private playSnare(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.setValueAtTime(1100, time)
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(vol, time)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.musicGain)
    src.start(time)
    src.stop(time + 0.16)
  }

  // ==================== PROCEDURAL SFX ====================

  public playLaser(weaponLevel: number, isRailgun = false, isOverdrive = false): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    if (now - this.lastShotSoundTime < 0.065) return
    this.lastShotSoundTime = now

    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = isRailgun ? 'sawtooth' : isOverdrive ? 'square' : 'triangle'
    const baseFreq = isRailgun ? 420 : 780 + weaponLevel * 65 + (isOverdrive ? 180 : 0)
    osc.frequency.setValueAtTime(baseFreq, now)
    osc.frequency.exponentialRampToValueAtTime(isRailgun ? 95 : 220, now + (isRailgun ? 0.13 : 0.075))

    gain.gain.setValueAtTime(isRailgun ? 0.18 : 0.11, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isRailgun ? 0.14 : 0.08))

    osc.connect(gain)
    gain.connect(this.sfxGain)
    osc.start(now)
    osc.stop(now + 0.15)
  }

  public playHit(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(520, now)
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.04)
    gain.gain.setValueAtTime(0.07, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045)
    osc.connect(gain)
    gain.connect(this.sfxGain)
    osc.start(now)
    osc.stop(now + 0.05)
  }

  public playExplosion(large = false): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const dur = large ? 0.65 : 0.28

    // Filtered noise burst
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(large ? 950 : 1400, now)
    filter.frequency.exponentialRampToValueAtTime(110, now + dur)

    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(large ? 0.48 : 0.25, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)

    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.sfxGain)
    src.start(now)
    src.stop(now + dur + 0.02)

    // Sub punch
    const sub = this.ctx.createOscillator()
    const subGain = this.ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(large ? 110 : 140, now)
    sub.frequency.exponentialRampToValueAtTime(28, now + dur * 0.85)
    subGain.gain.setValueAtTime(large ? 0.42 : 0.2, now)
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.85)
    sub.connect(subGain)
    subGain.connect(this.sfxGain)
    sub.start(now)
    sub.stop(now + dur)
  }

  public playBarrelRoll(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(260, now)
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.16)
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.34)
    gain.gain.setValueAtTime(0.18, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36)
    osc.connect(gain)
    gain.connect(this.sfxGain)
    osc.start(now)
    osc.stop(now + 0.38)
  }

  public playDeflect(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(1150, now)
    osc.frequency.exponentialRampToValueAtTime(2200, now + 0.09)
    gain.gain.setValueAtTime(0.19, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12)
    osc.connect(gain)
    gain.connect(this.sfxGain)
    osc.start(now)
    osc.stop(now + 0.13)
  }

  public playGraze(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(1600, now)
    osc.frequency.exponentialRampToValueAtTime(2600, now + 0.05)
    gain.gain.setValueAtTime(0.09, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06)
    osc.connect(gain)
    gain.connect(this.sfxGain)
    osc.start(now)
    osc.stop(now + 0.07)
  }

  public playPickup(isPower = false): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const notes = isPower ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 880, 1174.66]
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(f, now + idx * 0.045)
      gain.gain.setValueAtTime(0.15, now + idx * 0.045)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.14)
      osc.connect(gain)
      gain.connect(this.sfxGain)
      osc.start(now + idx * 0.045)
      osc.stop(now + idx * 0.045 + 0.15)
    })
  }

  public playShieldBreak(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(640, now)
    osc.frequency.linearRampToValueAtTime(90, now + 0.32)
    gain.gain.setValueAtTime(0.32, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
    osc.connect(gain)
    gain.connect(this.sfxGain)
    osc.start(now)
    osc.stop(now + 0.36)
  }

  public playOverdrive(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const freqs = [220, 330, 440, 660, 880]
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(f, now + i * 0.04)
      osc.frequency.exponentialRampToValueAtTime(f * 1.5, now + i * 0.04 + 0.35)
      gain.gain.setValueAtTime(0.16, now + i * 0.04)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.04 + 0.38)
      osc.connect(gain)
      gain.connect(this.sfxGain)
      osc.start(now + i * 0.04)
      osc.stop(now + i * 0.04 + 0.4)
    })
  }

  public playEmpBomb(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const sub = this.ctx.createOscillator()
    const subGain = this.ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(220, now)
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.85)
    subGain.gain.setValueAtTime(0.55, now)
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9)
    sub.connect(subGain)
    subGain.connect(this.sfxGain)
    sub.start(now)
    sub.stop(now + 0.95)
    this.playExplosion(true)
  }

  public playBossWarning(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.48
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(420, start)
      osc.frequency.linearRampToValueAtTime(640, start + 0.22)
      osc.frequency.linearRampToValueAtTime(380, start + 0.4)
      gain.gain.setValueAtTime(0.24, start)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42)
      osc.connect(gain)
      gain.connect(this.sfxGain)
      osc.start(start)
      osc.stop(start + 0.44)
    }
  }

  public dispose(): void {
    this.stopRemoteTrack()
    this.stopSynthSequencer()
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
    }
  }
}
