/**
 * Procedural district ambience built with the Web Audio API. No audio files:
 * every sound is generated live on the device.
 *
 * - "rain":  Neon Downtown — rain, a low city hum and a slow synth pad.
 * - "sakura": Sakura District — dusk breeze, a soft pentatonic pluck melody
 *   with echo, a warm pad and quiet wind chimes.
 * - "loft":  Rooftop Loft — low city hum, a slow lo-fi chord pad and soft
 *   electric-piano notes with a long echo.
 */
export type AmbienceTheme = "rain" | "sakura" | "loft";

export class DistrictAmbience {
  private theme: AmbienceTheme;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private timers: ReturnType<typeof setInterval>[] = [];
  private volume = 0.5;
  private muted = false;

  constructor(theme: AmbienceTheme = "rain") {
    this.theme = theme;
  }

  get running() {
    return Boolean(this.ctx);
  }

  private makeNoise(ctx: AudioContext, seconds = 3): AudioBuffer {
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = white * 0.55 + last * 2.2;
    }
    return buf;
  }

  start() {
    if (this.ctx) return;
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      this.master = master;

      if (this.theme === "sakura") this.buildSakura(ctx, master);
      else if (this.theme === "loft") this.buildLoft(ctx, master);
      else this.buildRain(ctx, master);

      master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.55, ctx.currentTime, 0.8);
      void ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Neon Downtown: rain, city hum, synth pad                            */
  /* ------------------------------------------------------------------ */

  private buildRain(ctx: AudioContext, master: GainNode) {
    const noiseBuffer = this.makeNoise(ctx, 3);
    const rain = ctx.createBufferSource();
    rain.buffer = noiseBuffer;
    rain.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 700;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 6400;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.09;
    rain.connect(hp).connect(lp).connect(rainGain).connect(master);
    rain.start();
    this.sources.push(rain);

    // city hum: two detuned low oscillators
    for (const [freq, gainValue] of [
      [52, 0.05],
      [78.2, 0.025],
    ] as [number, number][]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = freq;
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 180;
      const g = ctx.createGain();
      g.gain.value = gainValue;
      osc.connect(f).connect(g).connect(master);
      osc.start();
      this.sources.push(osc);
    }

    // synth pad drifting through a four-chord loop
    const padGain = ctx.createGain();
    padGain.gain.value = 0.055;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 900;
    padFilter.Q.value = 0.7;
    padGain.connect(padFilter).connect(master);
    const chords = [
      [146.83, 220.0, 293.66, 349.23], // Dm9-ish
      [116.54, 174.61, 233.08, 293.66], // Bbmaj7
      [130.81, 196.0, 261.63, 329.63], // Cmaj7
      [98.0, 146.83, 196.0, 246.94], // Gmaj
    ];
    let chordIndex = 0;
    const playChord = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      for (const freq of chords[chordIndex % chords.length]) {
        const osc = this.ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = freq;
        osc.detune.value = (Math.random() - 0.5) * 8;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(1, now + 2.2);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 7.6);
        osc.connect(g).connect(padGain);
        osc.start(now);
        osc.stop(now + 8);
      }
      chordIndex++;
    };
    playChord();
    this.timers.push(setInterval(playChord, 7000));

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 320;
    lfo.connect(lfoGain).connect(padFilter.frequency);
    lfo.start();
    this.sources.push(lfo);
  }

  /* ------------------------------------------------------------------ */
  /* Sakura District: breeze, koto-like plucks with echo, warm pad       */
  /* ------------------------------------------------------------------ */

  private buildSakura(ctx: AudioContext, master: GainNode) {
    // 1. dusk breeze: soft band-passed noise with a slow swell
    const breeze = ctx.createBufferSource();
    breeze.buffer = this.makeNoise(ctx, 3);
    breeze.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 460;
    bp.Q.value = 0.5;
    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.05;
    breeze.connect(bp).connect(breezeGain).connect(master);
    breeze.start();
    this.sources.push(breeze);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain).connect(breezeGain.gain);
    lfo.start();
    this.sources.push(lfo);

    // 2. warm drone pad (D and A) very quiet
    const padGain = ctx.createGain();
    padGain.gain.value = 0.03;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 700;
    padGain.connect(padFilter).connect(master);
    for (const freq of [146.83, 220.0, 293.66]) {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 6;
      const g = ctx.createGain();
      g.gain.value = 0.5;
      osc.connect(g).connect(padGain);
      osc.start();
      this.sources.push(osc);
    }

    // 3. echo bus for the plucks
    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = 0.42;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    const pluckBus = ctx.createGain();
    pluckBus.gain.value = 0.085;
    pluckBus.connect(master);
    pluckBus.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(master);

    // D major pentatonic across two octaves: bright, calm, Japanese scale colour
    const scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
    const playPluck = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const note = scale[Math.floor(Math.random() * scale.length)];
      for (const [mult, gainValue] of [
        [1, 1],
        [2, 0.28],
      ] as [number, number][]) {
        const osc = this.ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = note * mult;
        osc.detune.value = (Math.random() - 0.5) * 10;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(gainValue, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
        osc.connect(g).connect(pluckBus);
        osc.start(now);
        osc.stop(now + 2.0);
      }
    };
    playPluck();
    this.timers.push(setInterval(playPluck, 1050));

    // 4. wind chimes: a rare high ping with a long tail
    const playChime = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const freq = Math.random() > 0.5 ? 1567.98 : 1760.0;
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.05, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
      osc.connect(g).connect(master);
      osc.start(now);
      osc.stop(now + 2.7);
    };
    this.timers.push(setInterval(playChime, 5200));
  }

  /* ------------------------------------------------------------------ */
  /* Rooftop Loft: city hum, lo-fi chord pad, soft keys with echo        */
  /* ------------------------------------------------------------------ */

  private buildLoft(ctx: AudioContext, master: GainNode) {
    // 1. city hum far below: low-passed noise
    const hum = ctx.createBufferSource();
    hum.buffer = this.makeNoise(ctx, 3);
    hum.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 240;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.16;
    hum.connect(lp).connect(humGain).connect(master);
    hum.start();
    this.sources.push(hum);

    // 2. slow chord pad: Fmaj7 -> Am7 -> Dm9 -> Bbmaj7, crossfaded every 4 s
    const chords = [
      [174.61, 220.0, 261.63, 329.63],
      [220.0, 261.63, 329.63, 392.0],
      [146.83, 174.61, 220.0, 261.63],
      [116.54, 146.83, 174.61, 220.0],
    ];
    const padGains = chords.map(() => {
      const g = ctx.createGain();
      g.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 520;
      g.connect(filter).connect(master);
      return g;
    });
    chords.forEach((chord, index) => {
      for (const freq of chord) {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = freq;
        osc.detune.value = (Math.random() - 0.5) * 7;
        const g = ctx.createGain();
        g.gain.value = 0.32;
        osc.connect(g).connect(padGains[index]);
        osc.start();
        this.sources.push(osc);
      }
    });
    let chordIndex = 0;
    const setChord = (index: number) => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      padGains.forEach((g, i) => g.gain.setTargetAtTime(i === index ? 0.035 : 0, now, 1.1));
    };
    setChord(0);
    this.timers.push(
      setInterval(() => {
        chordIndex = (chordIndex + 1) % chords.length;
        setChord(chordIndex);
      }, 4200),
    );

    // 3. soft electric-piano notes with a long echo
    const delay = ctx.createDelay(1.6);
    delay.delayTime.value = 0.48;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    const noteBus = ctx.createGain();
    noteBus.gain.value = 0.07;
    noteBus.connect(master);
    noteBus.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(master);
    const scale = [349.23, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    const playNote = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const root = scale[Math.floor(Math.random() * 4)];
      for (const [mult, gainValue] of [[1, 1], [2, 0.18], [3, 0.06]] as [number, number][]) {
        const osc = this.ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = root * mult;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(gainValue, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
        osc.connect(g).connect(noteBus);
        osc.start(now);
        osc.stop(now + 2.7);
      }
    };
    playNote();
    this.timers.push(setInterval(playNote, 1900));

    // 4. a rare high chime
    this.timers.push(
      setInterval(() => {
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = Math.random() > 0.5 ? 1046.5 : 1318.5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.03, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
        osc.connect(g).connect(master);
        osc.start(now);
        osc.stop(now + 3.3);
      }, 7300),
    );
  }

  setVolume(value: number) {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.55, this.ctx.currentTime, 0.15);
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : this.volume * 0.55, this.ctx.currentTime, 0.15);
    }
  }

  dispose() {
    for (const timer of this.timers) clearInterval(timer);
    this.timers = [];
    try {
      for (const s of this.sources) {
        try {
          s.stop();
        } catch {
          /* already stopped */
        }
      }
      void this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.sources = [];
    this.ctx = null;
    this.master = null;
  }
}
