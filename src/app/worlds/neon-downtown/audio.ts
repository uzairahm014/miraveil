/**
 * Procedural Neon Downtown ambience built with the Web Audio API.
 * No audio files: rain, a low city hum and a slow synth pad are generated live.
 */
export class CityAmbience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private chordTimer: ReturnType<typeof setInterval> | null = null;
  private volume = 0.5;
  private muted = false;
  private padGain: GainNode | null = null;

  get running() {
    return Boolean(this.ctx);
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

      // 1. rain: filtered white noise with a slow swell
      const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = white * 0.55 + last * 2.2;
      }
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

      // 2. city hum: two detuned low oscillators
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

      // 3. synth pad that drifts through a four-chord loop
      const padGain = ctx.createGain();
      padGain.gain.value = 0.055;
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = "lowpass";
      padFilter.frequency.value = 900;
      padFilter.Q.value = 0.7;
      padGain.connect(padFilter).connect(master);
      this.padGain = padGain;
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
      this.chordTimer = setInterval(playChord, 7000);

      // slow filter movement
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.06;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 320;
      lfo.connect(lfoGain).connect(padFilter.frequency);
      lfo.start();
      this.sources.push(lfo);

      master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.55, ctx.currentTime, 0.8);
      void ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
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
    if (this.chordTimer) clearInterval(this.chordTimer);
    this.chordTimer = null;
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
    this.padGain = null;
  }
}
