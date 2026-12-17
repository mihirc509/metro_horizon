import type {
  AudioSettings,
  EngineSoundProfile,
  ImpactMaterial,
  MusicTrackId,
  SurfaceType,
  VehicleId,
} from './types';

// Arabian Hijaz / Phrygian Dominant frequencies (Hz) for Dubai Mirage track
const HIJAZ_NOTES = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 277.18, 293.66, 311.13, 369.99];
const RALLY_BASS = [73.42, 73.42, 87.31, 98.0, 73.42, 65.41, 82.41, 98.0];
const OASIS_CHORDS = [
  [146.83, 220.0, 293.66, 369.99],
  [130.81, 196.0, 261.63, 329.63],
  [116.54, 174.61, 233.08, 293.66],
  [110.0, 164.81, 220.0, 277.18],
];

interface VehicleAudioSignature {
  pitchScale: number;
  harmonicRatio: number;
  subMix: number;
  filterBaseHz: number;
  hornFreqs: [number, number];
}

const VEHICLE_AUDIO_SIGNATURES: Record<VehicleId, VehicleAudioSignature> = {
  land_cruiser: {
    pitchScale: 1.08,
    harmonicRatio: 1.5,
    subMix: 0.42,
    filterBaseHz: 210,
    hornFreqs: [415, 523],
  },
  mahindra_thar: {
    pitchScale: 1.06,
    harmonicRatio: 1.5,
    subMix: 0.48,
    filterBaseHz: 205,
    hornFreqs: [410, 515],
  },
  scorpio_s11: {
    pitchScale: 0.9,
    harmonicRatio: 1.5,
    subMix: 0.56,
    filterBaseHz: 185,
    hornFreqs: [380, 480],
  },
  scorpio_n: {
    pitchScale: 1.02,
    harmonicRatio: 1.5,
    subMix: 0.47,
    filterBaseHz: 215,
    hornFreqs: [418, 528],
  },
  toyota_fortuner: {
    pitchScale: 0.96,
    harmonicRatio: 1.5,
    subMix: 0.5,
    filterBaseHz: 208,
    hornFreqs: [425, 535],
  },
  maruti_swift: {
    pitchScale: 1.38,
    harmonicRatio: 1.5,
    subMix: 0.26,
    filterBaseHz: 275,
    hornFreqs: [480, 590],
  },
  bugatti_chiron: {
    pitchScale: 1.48,
    harmonicRatio: 2.0,
    subMix: 0.44,
    filterBaseHz: 305,
    hornFreqs: [466, 587],
  },
  bentley_continental: {
    pitchScale: 0.88,
    harmonicRatio: 1.5,
    subMix: 0.58,
    filterBaseHz: 198,
    hornFreqs: [392, 494],
  },
  nissan_patrol: {
    pitchScale: 0.88,
    harmonicRatio: 1.5,
    subMix: 0.56,
    filterBaseHz: 185,
    hornFreqs: [392, 494],
  },
};

function createSoftClipCurve(amount = 1.45): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

/**
 * Builds a warm, musical 4-stroke internal combustion PeriodicWave table with natural
 * harmonic rolloff (strong 1st-4th firing orders, gentle chest warmth, zero shrill sawtooth buzz).
 */
function createCombustionWave(ctx: AudioContext, profile: EngineSoundProfile): PeriodicWave {
  const harmonics = 12;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);

  // Per-profile harmonic weights: [1st, 2nd, 3rd, 4th, 5th, 6th, ...]
  const table: number[] =
    profile === 'v8_rumble'
      ? [1.0, 0.76, 0.42, 0.34, 0.18, 0.14, 0.08, 0.06, 0.035, 0.02, 0.012, 0.008]
      : profile === 'twin_turbo_v6'
        ? [0.95, 0.62, 0.54, 0.26, 0.19, 0.16, 0.09, 0.05, 0.03, 0.018, 0.01, 0.006]
        : profile === 'amg_crackle'
          ? [1.0, 0.82, 0.48, 0.38, 0.24, 0.16, 0.11, 0.07, 0.04, 0.022, 0.014, 0.008]
          : [1.0, 0.85, 0.55, 0.42, 0.28, 0.19, 0.12, 0.08, 0.045, 0.025, 0.015, 0.009];

  for (let n = 1; n <= harmonics; n++) {
    const w = table[n - 1] ?? 0;
    // Slight phase variation gives realistic mechanical warmth instead of synthetic saw buzz
    real[n] = w * (n % 2 === 0 ? 0.28 : -0.14);
    imag[n] = w * 0.94;
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

export class DesertAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // 7 Independent Volume Channels
  private engineGain: GainNode | null = null;
  private exhaustGain: GainNode | null = null;
  private turboBusGain: GainNode | null = null;
  private environmentGain: GainNode | null = null;
  private tireBusGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private uiGain: GainNode | null = null;

  // Warm multi-harmonic combustion engine synth chain
  private oscPrimary: OscillatorNode | null = null;
  private oscDetune: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private subGainNode: GainNode | null = null;
  private intakeNoiseSrc: AudioBufferSourceNode | null = null;
  private intakeFilter: BiquadFilterNode | null = null;
  private intakeGain: GainNode | null = null;
  private oscTurbo: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineBassShelf: BiquadFilterNode | null = null;
  private turboSpoolGain: GainNode | null = null;

  // Dual-tone air horn synth
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private hornActive = false;

  // Ambient wind/sand/rain & tire scrub noise
  private noiseBuffer: AudioBuffer | null = null;
  private sandNoiseSrc: AudioBufferSourceNode | null = null;
  private weatherNoiseSrc: AudioBufferSourceNode | null = null;
  private tireScrubGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private weatherGain: GainNode | null = null;
  private weatherFilter: BiquadFilterNode | null = null;

  // Web Audio lookahead music sequencer (sample-accurate timing)
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private musicStep = 0;

  private settings: AudioSettings;
  private unlocked = false;
  private paused = false;
  private crackleCooldown = 0;
  private splashCooldown = 0;
  private prevRpm = 900;
  private prevThrottle = 0;

  constructor(initial: AudioSettings) {
    this.settings = { ...initial };
  }

  public unlock(): void {
    const nav = navigator as Navigator & {
      userActivation?: { hasBeenActive: boolean; isActive: boolean };
    };
    if (nav.userActivation && !nav.userActivation.hasBeenActive) {
      return;
    }

    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.settings.muted ? 0 : 0.74;
      master.connect(ctx.destination);
      this.masterGain = master;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;
      engineGain.connect(master);
      this.engineGain = engineGain;

      const exhaustGain = ctx.createGain();
      exhaustGain.gain.value = 0.0;
      exhaustGain.connect(master);
      this.exhaustGain = exhaustGain;

      const turboBusGain = ctx.createGain();
      turboBusGain.gain.value = this.settings.turboVolume ?? 0.72;
      turboBusGain.connect(master);
      this.turboBusGain = turboBusGain;

      const environmentGain = ctx.createGain();
      environmentGain.gain.value = this.settings.environmentVolume ?? 0.65;
      environmentGain.connect(master);
      this.environmentGain = environmentGain;

      const tireBusGain = ctx.createGain();
      tireBusGain.gain.value = this.settings.tireVolume ?? 0.7;
      tireBusGain.connect(master);
      this.tireBusGain = tireBusGain;

      const musicGain = ctx.createGain();
      musicGain.gain.value = this.settings.musicPlaying ? this.settings.musicVolume * 0.42 : 0;
      musicGain.connect(master);
      this.musicGain = musicGain;

      const uiGain = ctx.createGain();
      uiGain.gain.value = (this.settings.uiVolume ?? this.settings.effectsVolume ?? 0.7) * 0.72;
      uiGain.connect(master);
      this.uiGain = uiGain;

      // Pink/white noise buffer for sand scrub, weather wind, turbo BOV, splashes, and impacts
      const sampleRate = ctx.sampleRate;
      const len = sampleRate * 2;
      const buf = ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.96 * b0 + white * 0.04;
        data[i] = Math.max(-1, Math.min(1, b0 * 5.2 + white * 0.25));
      }
      this.noiseBuffer = buf;

      // Warm multi-harmonic automotive engine chain (low-shelf bass body + gentle musical lowpass)
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 220;
      filter.Q.value = 0.85;

      const bassShelf = ctx.createBiquadFilter();
      bassShelf.type = 'lowshelf';
      bassShelf.frequency.value = 115;
      bassShelf.gain.value = 6.0;

      const exhaustShaper = ctx.createWaveShaper();
      exhaustShaper.curve = createSoftClipCurve(1.45);
      exhaustShaper.oversample = '2x';

      filter.connect(bassShelf);
      bassShelf.connect(engineGain);
      bassShelf.connect(exhaustShaper);
      exhaustShaper.connect(exhaustGain);
      this.engineFilter = filter;
      this.engineBassShelf = bassShelf;

      const oscPrimary = ctx.createOscillator();
      const oscDetune = ctx.createOscillator();
      const oscHarmonic = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const detuneGain = ctx.createGain();
      detuneGain.gain.value = 0.72;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.62;
      const harmGain = ctx.createGain();
      harmGain.gain.value = 0.24;

      oscPrimary.connect(filter);
      oscDetune.connect(detuneGain);
      detuneGain.connect(filter);
      oscHarmonic.connect(harmGain);
      harmGain.connect(filter);
      oscSub.connect(subGain);
      subGain.connect(filter);

      oscPrimary.start();
      oscDetune.start();
      oscHarmonic.start();
      oscSub.start();

      this.oscPrimary = oscPrimary;
      this.oscDetune = oscDetune;
      this.oscHarmonic = oscHarmonic;
      this.oscSub = oscSub;
      this.subGainNode = subGain;

      // Subtle mechanical intake / induction air-rush layer (adds organic automotive texture on throttle!)
      const intakeNoise = ctx.createBufferSource();
      intakeNoise.buffer = buf;
      intakeNoise.loop = true;
      const intakeFilter = ctx.createBiquadFilter();
      intakeFilter.type = 'bandpass';
      intakeFilter.frequency.value = 340;
      intakeFilter.Q.value = 1.1;
      const intakeGain = ctx.createGain();
      intakeGain.gain.value = 0.0;
      intakeNoise.connect(intakeFilter);
      intakeFilter.connect(intakeGain);
      intakeGain.connect(engineGain);
      intakeNoise.start();
      this.intakeNoiseSrc = intakeNoise;
      this.intakeFilter = intakeFilter;
      this.intakeGain = intakeGain;

      // Refined low-level turbo spool (warm mid-high whoosh, never piercing sine whistle)
      const oscTurbo = ctx.createOscillator();
      oscTurbo.type = 'sine';
      oscTurbo.frequency.value = 1050;
      const turboSpoolGain = ctx.createGain();
      turboSpoolGain.gain.value = 0;
      oscTurbo.connect(turboSpoolGain);
      turboSpoolGain.connect(turboBusGain);
      oscTurbo.start();
      this.oscTurbo = oscTurbo;
      this.turboSpoolGain = turboSpoolGain;

      // Dual-tone Vehicle Horn
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'lowpass';
      hornFilter.frequency.value = 1450;
      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      const hornOscA = ctx.createOscillator();
      const hornOscB = ctx.createOscillator();
      hornOscA.type = 'sawtooth';
      hornOscB.type = 'triangle';
      hornOscA.frequency.value = 415;
      hornOscB.frequency.value = 523;
      hornOscA.connect(hornFilter);
      hornOscB.connect(hornFilter);
      hornFilter.connect(hornGain);
      hornGain.connect(uiGain);
      hornOscA.start();
      hornOscB.start();
      this.hornOscA = hornOscA;
      this.hornOscB = hornOscB;
      this.hornGain = hornGain;

      // Continuous surface-adaptive tire friction noise (Tire channel)
      const sandNoise = ctx.createBufferSource();
      sandNoise.buffer = buf;
      sandNoise.loop = true;
      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 780;
      tireFilter.Q.value = 0.9;
      const tireScrubGain = ctx.createGain();
      tireScrubGain.gain.value = 0;
      sandNoise.connect(tireFilter);
      tireFilter.connect(tireScrubGain);
      tireScrubGain.connect(tireBusGain);
      sandNoise.start();
      this.sandNoiseSrc = sandNoise;
      this.tireFilter = tireFilter;
      this.tireScrubGain = tireScrubGain;

      // Continuous desert wind / sandstorm / rain ambience (Environment channel)
      const weatherNoise = ctx.createBufferSource();
      weatherNoise.buffer = buf;
      weatherNoise.loop = true;
      const weatherFilter = ctx.createBiquadFilter();
      weatherFilter.type = 'lowpass';
      weatherFilter.frequency.value = 420;
      const weatherGain = ctx.createGain();
      weatherGain.gain.value = 0;
      weatherNoise.connect(weatherFilter);
      weatherFilter.connect(weatherGain);
      weatherGain.connect(environmentGain);
      weatherNoise.start();
      this.weatherNoiseSrc = weatherNoise;
      this.weatherFilter = weatherFilter;
      this.weatherGain = weatherGain;

      this.applyEngineProfileWaveforms(this.settings.engineProfile);
      this.unlocked = true;
      this.restartMusicLoop();
    } catch {
      // Headless or restricted audio environments fail gracefully
    }
  }

  private applyEngineProfileWaveforms(profile: EngineSoundProfile): void {
    if (!this.ctx || !this.oscPrimary || !this.oscHarmonic || !this.oscSub) return;
    const warmWave = createCombustionWave(this.ctx, profile);
    this.oscPrimary.setPeriodicWave(warmWave);
    if (this.oscDetune) {
      this.oscDetune.setPeriodicWave(warmWave);
    }
    this.oscHarmonic.type = 'triangle';
    this.oscSub.type = 'sine';
  }

  public updateSettings(next: AudioSettings): void {
    const profileChanged = next.engineProfile !== this.settings.engineProfile;
    const trackChanged =
      next.musicTrack !== this.settings.musicTrack ||
      next.musicPlaying !== this.settings.musicPlaying;
    this.settings = { ...next };

    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;

    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.settings.muted || this.paused ? 0 : 0.74,
        now,
        0.04
      );
    }
    if (this.turboBusGain) {
      this.turboBusGain.gain.setTargetAtTime(this.settings.turboVolume ?? 0.72, now, 0.04);
    }
    if (this.environmentGain) {
      this.environmentGain.gain.setTargetAtTime(
        this.settings.environmentVolume ?? 0.65,
        now,
        0.04
      );
    }
    if (this.tireBusGain) {
      this.tireBusGain.gain.setTargetAtTime(this.settings.tireVolume ?? 0.7, now, 0.04);
    }
    if (this.uiGain) {
      const uiVol = this.settings.uiVolume ?? this.settings.effectsVolume ?? this.settings.sfxVolume;
      this.uiGain.gain.setTargetAtTime(uiVol * 0.72, now, 0.04);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(
        this.settings.musicPlaying ? this.settings.musicVolume * 0.42 : 0,
        now,
        0.06
      );
    }
    if (profileChanged) {
      this.applyEngineProfileWaveforms(this.settings.engineProfile);
    }
    if (trackChanged) {
      this.restartMusicLoop();
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.setHorn(false);
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.settings.muted || paused ? 0 : 0.74,
        this.ctx.currentTime,
        0.05
      );
      if (!paused) {
        this.nextNoteTime = this.ctx.currentTime + 0.05;
      }
    }
  }

  public setHorn(active: boolean, vehicleId: VehicleId = 'land_cruiser'): void {
    if (this.hornActive === active && !active) return;
    this.hornActive = active;
    if (!this.ctx || !this.hornGain || !this.hornOscA || !this.hornOscB) return;
    const now = this.ctx.currentTime;
    const sig = VEHICLE_AUDIO_SIGNATURES[vehicleId] ?? VEHICLE_AUDIO_SIGNATURES.land_cruiser;
    if (active) {
      this.hornOscA.frequency.setTargetAtTime(sig.hornFreqs[0], now, 0.015);
      this.hornOscB.frequency.setTargetAtTime(sig.hornFreqs[1], now, 0.015);
      this.hornGain.gain.setTargetAtTime(0.28, now, 0.015);
    } else {
      this.hornGain.gain.setTargetAtTime(0, now, 0.025);
    }
  }

  public updateTelemetry(
    rpm: number,
    throttle: number,
    turboPsi: number,
    speedKmh: number,
    isDrifting: boolean,
    sandStormIntensity: number,
    rainIntensity: number,
    isPlaying: boolean,
    dt: number,
    nightFactor = 0,
    windSpeedMs = 4.5,
    vehicleId: VehicleId = 'land_cruiser',
    gear = 1,
    engineLoad = 0.4,
    surface: SurfaceType = 'soft_sand'
  ): void {
    if (!this.ctx || !this.unlocked || !this.oscPrimary || !this.oscHarmonic || !this.oscSub) {
      return;
    }
    const now = this.ctx.currentTime;
    const sig = VEHICLE_AUDIO_SIGNATURES[vehicleId] ?? VEHICLE_AUDIO_SIGNATURES.land_cruiser;
    const toneScale = 0.78 + this.settings.exhaustTone * 0.46;
    const profileMult =
      this.settings.engineProfile === 'v8_rumble'
        ? 0.86
        : this.settings.engineProfile === 'twin_turbo_v6'
          ? 1.18
          : this.settings.engineProfile === 'amg_crackle'
            ? 0.96
            : 1.06;

    // Authentic warm 4-stroke cylinder firing frequency (deep V8/V6 register, never thin synth pitch)
    const gearShiftResonance = 1 + Math.max(0, gear - 1) * 0.02 + engineLoad * 0.035;
    const baseHz = Math.max(
      26,
      (rpm / 60) * 1.12 * profileMult * sig.pitchScale * toneScale * gearShiftResonance
    );

    this.oscPrimary.frequency.setTargetAtTime(baseHz, now, 0.032);
    if (this.oscDetune) {
      // Twin-bank slight detune creates rich organic combustion beating & depth
      this.oscDetune.frequency.setTargetAtTime(baseHz * 1.0075, now, 0.032);
    }
    this.oscHarmonic.frequency.setTargetAtTime(baseHz * sig.harmonicRatio, now, 0.032);
    this.oscSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.032);
    if (this.subGainNode) {
      this.subGainNode.gain.setTargetAtTime(0.54 + sig.subMix * 0.45 + engineLoad * 0.16, now, 0.05);
    }

    const rpmDecel = this.prevRpm - rpm;
    const liftingOff = this.prevThrottle > 0.35 && throttle < 0.12 && rpm > 2300;
    this.prevRpm = rpm;
    this.prevThrottle = throttle;

    if (this.engineFilter) {
      // Warm automotive exhaust cutoff (170 Hz idle rumble -> 780 Hz full-throttle roar; gentle Q prevents buzz)
      const rpmNorm = Math.max(0, Math.min(1, (rpm - 750) / 5900));
      const cutoff =
        165 +
        sig.filterBaseHz * 0.32 +
        rpmNorm * 520 * (0.72 + this.settings.exhaustTone * 0.55) +
        throttle * 260 +
        engineLoad * 110;
      this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.045);
      this.engineFilter.Q.setTargetAtTime(
        0.78 + engineLoad * 0.28 + (this.settings.engineProfile === 'straight_pipe' ? 0.18 : 0),
        now,
        0.05
      );
    }
    if (this.engineBassShelf) {
      this.engineBassShelf.gain.setTargetAtTime(5.2 + throttle * 2.2 + engineLoad * 1.4, now, 0.06);
    }

    // Throttle-linked mechanical intake air rush
    if (this.intakeFilter && this.intakeGain) {
      const rpmNorm = Math.max(0, Math.min(1, (rpm - 800) / 5800));
      this.intakeFilter.frequency.setTargetAtTime(280 + rpmNorm * 480 + throttle * 220, now, 0.05);
      const intakeVol = isPlaying ? (0.012 + throttle * 0.075 + rpmNorm * 0.035) : 0;
      this.intakeGain.gain.setTargetAtTime(intakeVol, now, 0.05);
    }

    const loadBoostGain = 1 + engineLoad * 0.22 + (speedKmh > 60 ? 0.05 : 0);
    if (this.engineGain) {
      const targetVol = isPlaying
        ? this.settings.engineVolume * (0.095 + throttle * 0.115 + (rpm / 6800) * 0.075) * loadBoostGain
        : this.settings.engineVolume * 0.035;
      this.engineGain.gain.setTargetAtTime(targetVol, now, 0.055);
    }
    if (this.exhaustGain) {
      const exMix = this.settings.exhaustVolume ?? this.settings.engineVolume;
      const overrunBoost = rpmDecel > 25 && throttle < 0.1 && rpm > 2200 ? 0.05 : 0;
      const targetEx = isPlaying
        ? exMix * (0.1 + throttle * 0.13 + (rpm / 6800) * 0.085 + overrunBoost) * loadBoostGain
        : exMix * 0.032;
      this.exhaustGain.gain.setTargetAtTime(targetEx, now, 0.055);
    }

    if (this.oscTurbo && this.turboSpoolGain) {
      const turboAudible = this.settings.turboFlutter && isPlaying && turboPsi > 2.5;
      this.oscTurbo.frequency.setTargetAtTime(
        980 + Math.min(680, turboPsi * 34 + engineLoad * 95),
        now,
        0.055
      );
      this.turboSpoolGain.gain.setTargetAtTime(
        turboAudible ? Math.min(0.028, ((turboPsi - 2.5) / 22) * 0.026) : 0,
        now,
        0.06
      );
    }

    this.crackleCooldown = Math.max(0, this.crackleCooldown - dt);
    this.splashCooldown = Math.max(0, this.splashCooldown - dt);

    const crackleEligible =
      this.settings.engineProfile === 'amg_crackle' ||
      this.settings.engineProfile === 'straight_pipe' ||
      liftingOff;
    if (isPlaying && crackleEligible && throttle < 0.09 && rpm > 2300 && this.crackleCooldown <= 0) {
      if (liftingOff || Math.random() < 0.28) {
        this.playExhaustPop();
        this.crackleCooldown = 0.09 + Math.random() * 0.16;
      }
    }

    // Surface-specific tire friction synthesis (routed through dedicated Tire channel!)
    if (this.tireScrubGain && this.tireFilter) {
      let freqHz = 780;
      let qVal = 0.9;
      let surfaceGain = 1.0;
      if (surface === 'soft_sand') {
        freqHz = 540;
        qVal = 0.7;
        surfaceGain = 1.15;
      } else if (surface === 'gravel') {
        freqHz = 1340;
        qVal = 1.25;
        surfaceGain = 1.22;
      } else if (surface === 'rock') {
        freqHz = 1750;
        qVal = 1.85;
        surfaceGain = isDrifting ? 1.3 : 0.85;
      } else if (surface === 'wet_sand') {
        freqHz = 1120;
        qVal = 0.85;
        surfaceGain = 1.1;
      } else if (surface === 'asphalt') {
        freqHz = isDrifting ? 2150 : 620;
        qVal = isDrifting ? 3.2 : 0.7;
        surfaceGain = isDrifting ? 1.35 : 0.55;
      }
      this.tireFilter.frequency.setTargetAtTime(freqHz + Math.min(350, speedKmh * 2.4), now, 0.08);
      this.tireFilter.Q.setTargetAtTime(qVal, now, 0.08);
      const scrub = isPlaying
        ? Math.min(0.32, ((speedKmh / 140) * 0.11 + (isDrifting ? 0.16 : 0)) * surfaceGain)
        : 0;
      this.tireScrubGain.gain.setTargetAtTime(scrub, now, 0.06);
    }

    if (this.weatherGain && this.weatherFilter) {
      const gustFactor = Math.min(1.5, Math.max(0.2, windSpeedMs / 12));
      const nightHush = 1 - nightFactor * 0.35;
      const windLvl =
        0.015 * gustFactor * nightHush +
        sandStormIntensity * (0.2 + gustFactor * 0.06) +
        rainIntensity * 0.2;
      this.weatherGain.gain.setTargetAtTime(Math.min(0.45, windLvl), now, 0.12);
      const targetCutoff =
        rainIntensity > sandStormIntensity
          ? 1450 + rainIntensity * 650
          : 260 + gustFactor * 180 + sandStormIntensity * 580 - nightFactor * 70;
      this.weatherFilter.frequency.setTargetAtTime(Math.max(180, targetCutoff), now, 0.15);
    }
  }

  public playThunder(intensity = 0.85): void {
    const dest = this.environmentGain ?? this.uiGain;
    if (!this.ctx || !dest || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const lvl = Math.max(0.2, Math.min(1, intensity));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + 2.1);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42 * lvl, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.16 * lvl, now + 0.65);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.35);

    src.connect(lp);
    lp.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 2.45);
  }

  public playTurboBlowOff(): void {
    const dest = this.turboBusGain ?? this.uiGain;
    if (!this.ctx || !dest || !this.noiseBuffer || !this.settings.turboFlutter) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3400, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.22);
    filter.Q.value = 5.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.27);
  }

  public playGearShift(upshift: boolean): void {
    const dest = this.engineGain ?? this.uiGain;
    if (!this.ctx || !dest) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(upshift ? 145 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(upshift ? 68 : 92, now + 0.065);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playSuspensionImpact(severity: number): void {
    const dest = this.uiGain ?? this.tireBusGain;
    if (!this.ctx || !dest) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.15, Math.min(1, severity));

    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(92 + s * 28, now);
    thud.frequency.exponentialRampToValueAtTime(28, now + 0.18);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.32 * s, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    thud.connect(tGain);
    tGain.connect(dest);
    thud.start(now);
    thud.stop(now + 0.22);
  }

  public playWiperSwish(): void {
    if (!this.ctx || !this.uiGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(640, now);
    bp.frequency.exponentialRampToValueAtTime(1120, now + 0.14);
    bp.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.uiGain);
    src.start(now);
    src.stop(now + 0.2);
  }

  public playIndicatorTick(tickOn: boolean): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(tickOn ? 1680 : 1320, now);
    osc.frequency.exponentialRampToValueAtTime(tickOn ? 740 : 580, now + 0.018);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(g);
    g.connect(this.uiGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playUiClick(): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.03);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.uiGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playPurchaseChime(): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.16, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.28);
      osc.connect(g);
      g.connect(this.uiGain!);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.3);
    });
  }

  public playLevelUnlockFanfare(): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    [587.33, 739.99, 880, 1174.66].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.19, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.42);
      osc.connect(g);
      g.connect(this.uiGain!);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.45);
    });
  }

  public playCountdownBeep(isGo: boolean): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    const freqs = isGo ? [880, 1318.5] : [523.25];
    const dur = isGo ? 0.36 : 0.14;
    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = isGo ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(isGo ? 0.24 : 0.2, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(this.uiGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  public playWaterSplash(intensity: number): void {
    const dest = this.tireBusGain ?? this.uiGain;
    if (!this.ctx || !dest || !this.noiseBuffer || this.splashCooldown > 0) return;
    this.splashCooldown = 0.22;
    const now = this.ctx.currentTime;
    const lvl = Math.max(0.15, Math.min(1, intensity));
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + 0.26);
    bp.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24 * lvl, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.3);
  }

  /**
   * Material-aware collision & suspension impact sound synthesis.
   */
  public playImpact(severity: number, material: ImpactMaterial = 'rock'): void {
    if (material === 'ground') {
      this.playSuspensionImpact(severity);
      return;
    }
    if (!this.ctx || !this.uiGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.15, Math.min(1, severity));

    const osc = this.ctx.createOscillator();
    osc.type = material === 'metal' || material === 'vehicle' ? 'sawtooth' : 'triangle';
    const startHz =
      material === 'rock' ? 98 + s * 36 : material === 'wood' ? 175 : 135 + s * 55;
    const endHz = material === 'wood' ? 64 : 32;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.24);
    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.45 * s, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(oscGain);
    oscGain.connect(this.uiGain);
    osc.start(now);
    osc.stop(now + 0.28);

    if (material === 'metal' || material === 'vehicle') {
      const clang = this.ctx.createOscillator();
      clang.type = 'square';
      clang.frequency.setValueAtTime(material === 'metal' ? 420 + s * 120 : 290 + s * 90, now);
      clang.frequency.exponentialRampToValueAtTime(material === 'metal' ? 240 : 140, now + 0.32);
      const bpRing = this.ctx.createBiquadFilter();
      bpRing.type = 'bandpass';
      bpRing.frequency.value = material === 'metal' ? 860 : 620;
      bpRing.Q.value = 4.5;
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.28 * s, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      clang.connect(bpRing);
      bpRing.connect(cGain);
      cGain.connect(this.uiGain);
      clang.start(now);
      clang.stop(now + 0.36);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value =
      material === 'rock'
        ? 480 + s * 420
        : material === 'metal' || material === 'vehicle'
          ? 1050 + s * 700
          : 550 + s * 300;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.32 * s, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18 + s * 0.12);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.uiGain);
    noise.start(now);
    noise.stop(now + 0.34);
  }

  public playCheckpointChime(): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 739.99, 880.0];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.001, now + i * 0.06);
      gain.gain.linearRampToValueAtTime(0.22, now + i * 0.06 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.38);
      osc.connect(gain);
      gain.connect(this.uiGain!);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.42);
    });
  }

  public playRepairChime(): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.18, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.35);
      osc.connect(gain);
      gain.connect(this.uiGain!);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.36);
    });
  }

  private playExhaustPop(): void {
    const dest = this.exhaustGain ?? this.engineGain;
    if (!this.ctx || !dest || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32 * (this.settings.exhaustVolume ?? this.settings.engineVolume), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.085);
  }

  private getStepDurationSec(track: MusicTrackId): number {
    if (track === 'dune_basher') return 0.242;
    if (track === 'oasis_twilight') return 0.769;
    return 0.319;
  }

  private restartMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (!this.unlocked || !this.ctx || !this.settings.musicPlaying) return;

    this.musicStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.06;

    const LOOKAHEAD_SEC = 0.14;
    this.musicTimer = window.setInterval(() => {
      if (
        !this.ctx ||
        !this.musicGain ||
        this.paused ||
        this.settings.muted ||
        !this.settings.musicPlaying
      ) {
        return;
      }
      const now = this.ctx.currentTime;
      if (this.nextNoteTime < now - 0.25) {
        this.nextNoteTime = now + 0.04;
      }
      const stepDur = this.getStepDurationSec(this.settings.musicTrack);
      while (this.nextNoteTime < now + LOOKAHEAD_SEC) {
        this.scheduleMusicStep(this.settings.musicTrack, this.musicStep++, this.nextNoteTime);
        this.nextNoteTime += stepDur;
      }
    }, 30);
  }

  private scheduleMusicStep(track: MusicTrackId, step: number, when: number): void {
    if (!this.ctx || !this.musicGain) return;

    if (track === 'dubai_mirage') {
      const pattern = [0, 3, 4, 2, 5, 4, 3, 1, 0, 4, 7, 5, 4, 2, 1, 0];
      const idx = pattern[step % pattern.length];
      if (step % 2 === 0 || step % 7 === 0) {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(HIJAZ_NOTES[idx] * 2, when);
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(1600, when);
        filt.frequency.exponentialRampToValueAtTime(340, when + 0.28);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.24, when);
        g.gain.exponentialRampToValueAtTime(0.001, when + 0.34);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.musicGain);
        osc.start(when);
        osc.stop(when + 0.36);
      }
      if (step % 4 === 0) {
        const drum = this.ctx.createOscillator();
        drum.type = 'sine';
        drum.frequency.setValueAtTime(102, when);
        drum.frequency.exponentialRampToValueAtTime(48, when + 0.16);
        const dg = this.ctx.createGain();
        dg.gain.setValueAtTime(0.32, when);
        dg.gain.exponentialRampToValueAtTime(0.001, when + 0.18);
        drum.connect(dg);
        dg.connect(this.musicGain);
        drum.start(when);
        drum.stop(when + 0.2);
      }
    } else if (track === 'dune_basher') {
      const bassHz = RALLY_BASS[step % RALLY_BASS.length];
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassHz, when);
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(720, when);
      filt.frequency.exponentialRampToValueAtTime(190, when + 0.18);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.21);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.musicGain);
      osc.start(when);
      osc.stop(when + 0.22);

      if (step % 2 === 0) {
        const kick = this.ctx.createOscillator();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(125, when);
        kick.frequency.exponentialRampToValueAtTime(42, when + 0.11);
        const kg = this.ctx.createGain();
        kg.gain.setValueAtTime(0.34, when);
        kg.gain.exponentialRampToValueAtTime(0.001, when + 0.13);
        kick.connect(kg);
        kg.connect(this.musicGain);
        kick.start(when);
        kick.stop(when + 0.14);
      }
    } else {
      const chord = OASIS_CHORDS[step % OASIS_CHORDS.length];
      chord.forEach((hz) => {
        const osc = this.ctx!.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hz, when);
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, when);
        g.gain.linearRampToValueAtTime(0.075, when + 0.24);
        g.gain.exponentialRampToValueAtTime(0.001, when + 0.95);
        osc.connect(g);
        g.connect(this.musicGain!);
        osc.start(when);
        osc.stop(when + 1.0);
      });
    }
  }

  public dispose(): void {
    this.hornActive = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.sandNoiseSrc?.stop();
      this.weatherNoiseSrc?.stop();
      this.intakeNoiseSrc?.stop();
      this.oscPrimary?.stop();
      this.oscDetune?.stop();
      this.oscHarmonic?.stop();
      this.oscSub?.stop();
      this.oscTurbo?.stop();
      this.hornOscA?.stop();
      this.hornOscB?.stop();
    } catch {
      // Ignore already-stopped nodes
    }
    this.sandNoiseSrc = null;
    this.weatherNoiseSrc = null;
    this.intakeNoiseSrc = null;
    this.oscPrimary = null;
    this.oscDetune = null;
    this.oscHarmonic = null;
    this.oscSub = null;
    this.oscTurbo = null;
    this.hornOscA = null;
    this.hornOscB = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
