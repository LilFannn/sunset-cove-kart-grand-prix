// Synthesised WebAudio: engine hum, countdown beeps, pickups, boosts, hits
// and a little finish fanfare. No audio files, created on first gesture.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 70;
    const sub = this.ctx.createOscillator();
    sub.type = "square";
    sub.frequency.value = 35;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 620;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    sub.start();
    this.engineSub = sub;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  engine(speedRatio, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const f = 62 + speedRatio * 210;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.06);
    this.engineSub.frequency.setTargetAtTime(f / 2, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 + speedRatio * 0.05 : 0, t, 0.09);
  }

  tone(freq, dur, type = "sine", vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.18, freq = 900, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  beep(final) {
    this.tone(final ? 880 : 440, final ? 0.5 : 0.22, "square", 0.16);
  }
  pickup() {
    this.tone(660, 0.09, "triangle", 0.2);
    this.tone(990, 0.12, "triangle", 0.2, null, 0.07);
  }
  itemReady() {
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.11, "triangle", 0.18, null, i * 0.06));
  }
  boost() {
    this.noise(0.45, 0.16, 1400);
    this.tone(220, 0.4, "sawtooth", 0.07, 660);
  }
  tierUp(tier) {
    this.tone(520 + tier * 220, 0.1, "square", 0.1);
  }
  hit() {
    this.noise(0.3, 0.26, 300);
    this.tone(160, 0.32, "triangle", 0.24, 60);
  }
  shieldBlock() {
    this.tone(1180, 0.18, "sine", 0.2, 760);
  }
  bump() {
    this.noise(0.12, 0.12, 420);
  }
  lap(finalLap) {
    const notes = finalLap ? [659, 784, 988, 1319] : [587, 880];
    notes.forEach((f, i) => this.tone(f, 0.16, "triangle", 0.2, null, i * 0.1));
  }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      this.tone(f, i === 5 ? 0.7 : 0.2, "triangle", 0.22, null, i * 0.16));
  }
}
