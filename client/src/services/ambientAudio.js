// Procedural Web Audio API environmental soundscape for SurviveX.
// Generates coastal ocean surf, wind breeze, and subtle disaster cues
// with zero external audio assets while honoring `gameSettings`.

export function computeAudioGains({
  scene = "classroom",
  active = false,
  paused = false,
  disasterActive = false,
  settings = {},
} = {}) {
  const muted = Boolean(settings.muted);
  const master = muted ? 0 : Math.max(0, Math.min(1, (settings.masterVolume ?? 80) / 100));
  const alerts = muted ? 0 : Math.max(0, Math.min(1, (settings.alertsVolume ?? 90) / 100));

  if (!active || paused || master <= 0) {
    return {
      masterGain: 0,
      windGain: 0,
      oceanGain: 0,
      alertGain: 0,
    };
  }

  const isCoastal = scene === "coastal";
  return {
    masterGain: master,
    windGain: (isCoastal ? 0.14 : 0.035) * master,
    oceanGain: (isCoastal ? 0.18 : 0) * master,
    alertGain: disasterActive ? 0.12 * master * alerts : 0,
  };
}

function createNoiseBuffer(ctx, durationSeconds = 3) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Pink-ish smoothed noise for natural wind & surf.
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.96300 * b1 + white * 0.2965164;
    b2 = 0.57000 * b2 + white * 1.0526913;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.12));
  }
  return buffer;
}

class AmbientAudioEngine {
  constructor() {
    this.ctx = null;
    this.nodes = null;
    this.lastConfig = null;
    this.unlockBound = null;
  }

  isSupported() {
    return (
      typeof window !== "undefined" &&
      Boolean(window.AudioContext || window.webkitAudioContext)
    );
  }

  ensureContext() {
    if (!this.isSupported()) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (!this.nodes) {
      this.setupGraph(this.ctx);
    }
    return this.ctx;
  }

  setupGraph(ctx) {
    const noiseBuffer = createNoiseBuffer(ctx, 3);

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // 1. Coastal wind loop
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 520;
    windFilter.Q.value = 0.9;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.08;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 180;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windFilter.frequency);
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);

    // 2. Ocean surf loop
    const oceanSource = ctx.createBufferSource();
    oceanSource.buffer = noiseBuffer;
    oceanSource.loop = true;
    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = "lowpass";
    oceanFilter.frequency.value = 380;
    const oceanWaveLfo = ctx.createOscillator();
    oceanWaveLfo.frequency.value = 0.14;
    const oceanWaveDepth = ctx.createGain();
    oceanWaveDepth.gain.value = 210;
    oceanWaveLfo.connect(oceanWaveDepth);
    oceanWaveDepth.connect(oceanFilter.frequency);
    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0;
    oceanSource.connect(oceanFilter);
    oceanFilter.connect(oceanGain);
    oceanGain.connect(master);

    // 3. Subtle disaster ambient rumble
    const alertOsc = ctx.createOscillator();
    alertOsc.type = "triangle";
    alertOsc.frequency.value = 68;
    const alertGain = ctx.createGain();
    alertGain.gain.value = 0;
    alertOsc.connect(alertGain);
    alertGain.connect(master);

    windSource.start();
    windLfo.start();
    oceanSource.start();
    oceanWaveLfo.start();
    alertOsc.start();

    this.nodes = {
      master,
      windGain,
      oceanGain,
      alertGain,
      sources: [windSource, windLfo, oceanSource, oceanWaveLfo, alertOsc],
    };
  }

  attachUnlockListeners() {
    if (typeof window === "undefined" || this.unlockBound) return;
    this.unlockBound = () => {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      if (this.lastConfig) {
        this.applyGains(this.lastConfig);
      }
    };
    window.addEventListener("pointerdown", this.unlockBound, { passive: true });
    window.addEventListener("keydown", this.unlockBound, { passive: true });
  }

  detachUnlockListeners() {
    if (typeof window === "undefined" || !this.unlockBound) return;
    window.removeEventListener("pointerdown", this.unlockBound);
    window.removeEventListener("keydown", this.unlockBound);
    this.unlockBound = null;
  }

  applyGains(config) {
    if (!this.ctx || !this.nodes) return;
    const gains = computeAudioGains(config);
    const now = this.ctx.currentTime;
    this.nodes.master.gain.setTargetAtTime(gains.masterGain, now, 0.12);
    this.nodes.windGain.gain.setTargetAtTime(gains.windGain, now, 0.25);
    this.nodes.oceanGain.gain.setTargetAtTime(gains.oceanGain, now, 0.35);
    this.nodes.alertGain.gain.setTargetAtTime(gains.alertGain, now, 0.15);
  }

  update(config) {
    this.lastConfig = config;
    if (!this.isSupported()) return;
    this.attachUnlockListeners();
    if (this.ctx && this.nodes) {
      this.applyGains(config);
    }
  }

  dispose() {
    this.detachUnlockListeners();
    if (this.nodes) {
      for (const src of this.nodes.sources) {
        try {
          src.stop();
        } catch {
          // ignore if already stopped
        }
      }
      this.nodes = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.lastConfig = null;
  }
}

export const ambientAudio = new AmbientAudioEngine();
