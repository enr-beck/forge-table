import { SOUND_DEFAULTS, SoundMerger, type SoundKind, type SoundSettings } from "../game/sounds.ts";

/**
 * Plays the table's sounds (phase 048). Every sound is made here with the Web Audio API: a few tones and short noise
 * bursts, no sound files. Browsers let a page play sound only after a click or a key press in it, so the audio
 * context is created and started on the first one (unlock); until then nothing plays and nothing is queued.
 */
export class SoundPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly merger = new SoundMerger();
  private settings: SoundSettings = SOUND_DEFAULTS;

  setSettings(settings: SoundSettings): void {
    this.settings = settings;
    if (this.master !== null) this.master.gain.value = loudness(settings.volume);
  }

  /** Call from a click or key press: creates or resumes the audio context. */
  unlock(): void {
    if (typeof AudioContext === "undefined") return; // tests (jsdom), very old browsers
    if (this.ctx === null) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = loudness(this.settings.volume);
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  /** Plays the sound unless sounds are off, the page has not been clicked yet, or the same sound just played. */
  play(kind: SoundKind): void {
    const { ctx, master } = this;
    if (!this.settings.on || this.settings.volume === 0 || ctx === null || master === null) return;
    if (ctx.state !== "running") return;
    if (!this.merger.admit(kind, performance.now())) return;
    RECIPES[kind](new Voice(ctx, master, ctx.currentTime + 0.01));
  }
}

/** Volume percent → gain; squared, because the ear hears loudness roughly logarithmically. */
function loudness(volume: number): number {
  const v = Math.max(0, Math.min(100, volume)) / 100;
  return v * v * 0.8;
}

interface ToneOptions {
  readonly wave?: OscillatorType;
  readonly freq: number;
  /** Slides to this frequency over the tone's length. */
  readonly to?: number;
  /** Seconds after the sound's start. */
  readonly at?: number;
  readonly dur: number;
  readonly gain: number;
}

interface NoiseOptions {
  readonly at?: number;
  readonly dur: number;
  readonly gain: number;
  readonly filter: BiquadFilterType;
  readonly freq: number;
}

/** Builds one sound from tones and noise, all starting from one point in time. */
class Voice {
  constructor(
    private readonly ctx: AudioContext,
    private readonly out: AudioNode,
    private readonly start: number,
  ) {}

  tone({ wave = "sine", freq, to, at = 0, dur, gain }: ToneOptions): void {
    const t = this.start + at;
    const osc = this.ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    if (to !== undefined) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    osc.connect(this.envelope(t, dur, gain));
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  noise({ at = 0, dur, gain, filter, freq }: NoiseOptions): void {
    const t = this.start + at;
    const length = Math.ceil(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const biquad = this.ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.value = freq;
    src.connect(biquad);
    biquad.connect(this.envelope(t, dur, gain));
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  /** A gain that rises within 8 ms and fades out over the rest of dur. */
  private envelope(t: number, dur: number, gain: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    return g;
  }
}

const RECIPES: Readonly<Record<SoundKind, (v: Voice) => void>> = {
  // Two rising bell tones: clear enough to be heard from another tab.
  yourTurn: (v) => {
    v.tone({ freq: 659, dur: 0.45, gain: 0.5 });
    v.tone({ freq: 1318, dur: 0.3, gain: 0.08 });
    v.tone({ freq: 880, at: 0.14, dur: 0.6, gain: 0.5 });
    v.tone({ freq: 1760, at: 0.14, dur: 0.4, gain: 0.08 });
  },
  theirTurn: (v) => v.tone({ freq: 392, dur: 0.22, gain: 0.22 }),
  // Two high pings: "you are wanted".
  attention: (v) => {
    v.tone({ freq: 1175, dur: 0.22, gain: 0.4 });
    v.tone({ wave: "triangle", freq: 1175, at: 0.16, dur: 0.35, gain: 0.35 });
  },
  draw: (v) => v.noise({ dur: 0.09, gain: 0.25, filter: "bandpass", freq: 2600 }),
  damageThem: (v) => {
    v.tone({ freq: 190, to: 70, dur: 0.22, gain: 0.6 });
    v.noise({ dur: 0.06, gain: 0.25, filter: "lowpass", freq: 900 });
  },
  damageYou: (v) => {
    v.tone({ freq: 150, to: 50, dur: 0.3, gain: 0.75 });
    v.noise({ dur: 0.08, gain: 0.3, filter: "lowpass", freq: 700 });
  },
  combatDamageThem: (v) => {
    v.tone({ wave: "triangle", freq: 120, to: 45, dur: 0.3, gain: 0.6 });
    v.noise({ dur: 0.12, gain: 0.35, filter: "lowpass", freq: 600 });
  },
  combatDamageYou: (v) => {
    v.tone({ wave: "triangle", freq: 100, to: 38, dur: 0.38, gain: 0.7 });
    v.noise({ dur: 0.15, gain: 0.4, filter: "lowpass", freq: 500 });
  },
  // A falling buzz: the spell fizzles out.
  countered: (v) => {
    v.tone({ wave: "sawtooth", freq: 520, to: 130, dur: 0.4, gain: 0.12 });
    v.tone({ freq: 260, to: 65, dur: 0.4, gain: 0.3 });
  },
  win: (v) => {
    [523, 659, 784, 1047].forEach((freq, i) => v.tone({ wave: "triangle", freq, at: i * 0.12, dur: 0.5, gain: 0.4 }));
  },
  lose: (v) => {
    [440, 349, 294].forEach((freq, i) => v.tone({ wave: "triangle", freq, at: i * 0.2, dur: 0.6, gain: 0.4 }));
  },
};
