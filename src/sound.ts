import type { Animal } from './puppets';

/** Animal noises, made on the spot. No files to load, so they start with the puppet. */
interface Note {
  /** Pitch in Hz along the note. */
  hz: number[];
  /** Seconds. */
  at?: number;
  for: number;
  wave?: OscillatorType;
  /** Band the voice sits in, Hz. */
  mouth?: number;
  /** Rattles a second. */
  growl?: number;
  loud?: number;
}
const VOICES: Record<Animal, Note[]> = {
  bunny: [{ hz: [700, 1150], for: 0.09 }, { hz: [800, 1350], at: 0.13, for: 0.1 }],
  giraffe: [{ hz: [190, 260, 330], for: 0.38, wave: 'triangle', loud: 1.3 }],
  triceratops: [{ hz: [120, 150, 70], for: 0.6, wave: 'sawtooth', mouth: 480, growl: 26, loud: 1.6 }],
  peacock: [{ hz: [560, 900, 860, 520], for: 0.42, wave: 'sawtooth', mouth: 1500 }],
  fox: [{ hz: [520, 980, 600], for: 0.09, wave: 'square', mouth: 1300 }, { hz: [560, 1080, 620], at: 0.15, for: 0.1, wave: 'square', mouth: 1300 }],
  duck: [{ hz: [330, 300, 230], for: 0.13, wave: 'sawtooth', mouth: 1150, growl: 60 }, { hz: [320, 290, 215], at: 0.19, for: 0.15, wave: 'sawtooth', mouth: 1100, growl: 60 }],
  crocodile: [{ hz: [900, 120], for: 0.05, wave: 'square', mouth: 1800 }, { hz: [900, 120], at: 0.15, for: 0.05, wave: 'square', mouth: 1800 }, { hz: [90, 70], at: 0.24, for: 0.3, wave: 'sawtooth', mouth: 380, growl: 22, loud: 1.4 }],
  lion: [{ hz: [130, 210, 190, 80], for: 0.75, wave: 'sawtooth', mouth: 620, growl: 34, loud: 1.7 }],
  rooster: [{ hz: [480, 520], for: 0.1, wave: 'sawtooth', mouth: 1500 }, { hz: [620, 640], at: 0.13, for: 0.09, wave: 'sawtooth', mouth: 1500 }, { hz: [760, 900, 860, 520], at: 0.25, for: 0.42, wave: 'sawtooth', mouth: 1600 }],
  cow: [{ hz: [125, 170, 165, 115], for: 0.8, wave: 'sawtooth', mouth: 430, loud: 1.7 }],
  turtle: [{ hz: [260, 520], for: 0.1 }, { hz: [330, 260], at: 0.14, for: 0.18 }],
  octopus: [0, 1, 2, 3].map((i) => ({ hz: [280 + i * 70, 700 + i * 160], at: i * 0.085, for: 0.07 })),
  unicorn: [{ hz: [760, 1250, 980, 1120, 640], for: 0.5, wave: 'triangle', growl: 13, loud: 1.2 }, ...[1568, 2093, 2637].map((hz, i) => ({ hz: [hz, hz], at: 0.46 + i * 0.07, for: 0.2, loud: 0.5 }))],
  dragon: [{ hz: [70, 150, 130, 48], for: 0.95, wave: 'sawtooth', mouth: 560, growl: 40, loud: 1.9 }, { hz: [1900, 2600, 900], at: 0.25, for: 0.6, wave: 'square', mouth: 2300, growl: 95, loud: 0.35 }],
  butterfly: [1047, 1319, 1568, 2093].map((hz, i) => ({ hz: [hz, hz], at: i * 0.07, for: 0.28, loud: 0.6 })),
};
const FANFARE: Note[] = [523, 659, 784, 1047].map((hz, i) => ({ hz: [hz, hz], at: i * 0.08, for: i === 3 ? 0.4 : 0.12, wave: 'triangle', loud: 0.7 }));
const GIGGLE: Note[] = [880, 1040, 920, 1100].map((hz, i) => ({ hz: [hz, hz * 0.86], at: i * 0.08, for: 0.07, loud: 0.8 }));

function play(ctx: BaseAudioContext, to: AudioNode, notes: readonly Note[], from: number): void {
  for (const n of notes) {
    const start = from + (n.at ?? 0);
    const end = start + n.for;
    const voice = ctx.createOscillator();
    voice.type = n.wave ?? 'sine';
    if (n.hz.length > 1) voice.frequency.setValueCurveAtTime(Float32Array.from(n.hz), start, n.for);
    const gain = ctx.createGain();
    const loud = 0.22 * (n.loud ?? 1);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(loud, start + 0.012);
    gain.gain.setValueAtTime(loud, start + n.for * 0.6);
    gain.gain.linearRampToValueAtTime(0, end);
    let last: AudioNode = voice;
    if (n.mouth) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = n.mouth;
      f.Q.value = 5;
      last = last.connect(f);
    }
    if (n.growl) {
      const rattle = ctx.createOscillator();
      const depth = ctx.createGain();
      const shake = ctx.createGain();
      rattle.frequency.value = n.growl;
      depth.gain.value = 0.4;
      shake.gain.value = 0.6;
      rattle.connect(depth).connect(shake.gain);
      last = last.connect(shake);
      rattle.start(start);
      rattle.stop(end);
    }
    last.connect(gain).connect(to);
    voice.start(start);
    voice.stop(end);
  }
}

export class Sound {
  on = true;
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private recent: number[] = [];

  /** Browsers want a click first. */
  wake(): void {
    if (this.ctx) return void this.ctx.resume();
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    // Six excited hands must not hurt anyone's ears.
    const limit = this.ctx.createDynamicsCompressor();
    limit.threshold.value = -16;
    limit.ratio.value = 12;
    this.out = limit;
    limit.connect(this.ctx.destination);
  }

  private notes(notes: readonly Note[], always = false): void {
    if (!this.on || !this.ctx || !this.out) return;
    const now = performance.now();
    this.recent = this.recent.filter((t) => now - t < 600);
    if (!always && this.recent.length >= 3) return;
    this.recent.push(now);
    play(this.ctx, this.out, notes, this.ctx.currentTime);
  }

  animal(a: Animal): void {
    this.notes(VOICES[a]);
  }
  giggle(): void {
    this.notes(GIGGLE);
  }
  fanfare(): void {
    this.notes(FANFARE, true);
  }
  /** Says it, for kids who cannot read yet. Only with a voice that lives on this computer. */
  say(text: string): void {
    if (!this.on || !('speechSynthesis' in window)) return;
    const voices = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.startsWith('en'));
    const voice = voices.find((v) => /samantha|karen|daniel/i.test(v.name)) ?? voices[0];
    if (!voice) return;
    const words = new SpeechSynthesisUtterance(text);
    words.voice = voice;
    words.pitch = 1.35;
    speechSynthesis.cancel();
    speechSynthesis.speak(words);
  }

  /** For tests: one noise as samples. */
  static async render(a: Animal): Promise<Float32Array> {
    const ctx = new OfflineAudioContext(1, 44100, 44100);
    play(ctx, ctx.destination, VOICES[a], 0);
    return (await ctx.startRendering()).getChannelData(0);
  }
}
