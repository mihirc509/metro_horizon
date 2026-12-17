import * as THREE from 'three';
import type { GraphicsPreset, HeadlightMode, WeatherMode } from './types';

// ============================================================================
// Graphics Quality Presets (LOW / HIGH / ULTRA)
// ============================================================================

export interface GraphicsPresetConfig {
  preset: GraphicsPreset;
  pixelRatioCap: number;
  baseResolutionScale: number;
  minAdaptiveScale: number;
  maxAdaptiveScale: number;
  targetFps: number;
  shadowMapSize: number;
  shadowFrustumHalf: number;
  shadowRadius: number;
  anisotropy: number;
  envIntensityMultiplier: number;
  defaultPostProcessing: boolean;
  bloomEnabled: boolean;
  bloomScale: number; // 0.5 = half-res bloom for high FPS
  ssaoEnabled: boolean;
  ssaoStrength: number;
  colorGradingEnabled: boolean;
  particleDensityMultiplier: number;
  terrainLodScale: number; // >1 extends high-detail LOD0 distance
}

export const GRAPHICS_PRESET_CONFIGS: Record<GraphicsPreset, GraphicsPresetConfig> = {
  low: {
    preset: 'low',
    pixelRatioCap: 1.0,
    baseResolutionScale: 0.85,
    minAdaptiveScale: 0.65,
    maxAdaptiveScale: 1.0,
    targetFps: 45,
    shadowMapSize: 1024,
    shadowFrustumHalf: 52,
    shadowRadius: 1.5,
    anisotropy: 2,
    envIntensityMultiplier: 0.8,
    defaultPostProcessing: false,
    bloomEnabled: false,
    bloomScale: 0.5,
    ssaoEnabled: false,
    ssaoStrength: 0,
    colorGradingEnabled: false,
    particleDensityMultiplier: 0.58,
    terrainLodScale: 0.82,
  },
  high: {
    preset: 'high',
    pixelRatioCap: 1.5,
    baseResolutionScale: 1.0,
    minAdaptiveScale: 0.72,
    maxAdaptiveScale: 1.0,
    targetFps: 54,
    shadowMapSize: 2048,
    shadowFrustumHalf: 46,
    shadowRadius: 2.8,
    anisotropy: 8,
    envIntensityMultiplier: 1.15,
    defaultPostProcessing: true,
    bloomEnabled: true,
    bloomScale: 0.5,
    ssaoEnabled: false,
    ssaoStrength: 0,
    colorGradingEnabled: true,
    particleDensityMultiplier: 1.0,
    terrainLodScale: 1.0,
  },
  ultra: {
    preset: 'ultra',
    pixelRatioCap: 2.0,
    baseResolutionScale: 1.0,
    minAdaptiveScale: 0.8,
    maxAdaptiveScale: 1.0,
    targetFps: 56,
    shadowMapSize: 4096,
    shadowFrustumHalf: 40,
    shadowRadius: 3.6,
    anisotropy: 16,
    envIntensityMultiplier: 1.42,
    defaultPostProcessing: true,
    bloomEnabled: true,
    bloomScale: 0.5,
    ssaoEnabled: true,
    ssaoStrength: 0.42,
    colorGradingEnabled: true,
    particleDensityMultiplier: 1.32,
    terrainLodScale: 1.24,
  },
};

// ============================================================================
// Adaptive Rendering Resolution Controller (Zero-Oscillation Hysteresis)
// ============================================================================

export class AdaptiveResolutionController {
  public currentScale: number;
  public emaFrameMs = 16.67;
  private preset: GraphicsPreset;
  private enabled: boolean;
  private cooldownSec = 0;
  private sustainedHighHeadroomSec = 0;

  constructor(preset: GraphicsPreset = 'high', enabled = true) {
    this.preset = preset;
    this.enabled = enabled;
    this.currentScale = GRAPHICS_PRESET_CONFIGS[preset].baseResolutionScale;
  }

  public setPreset(preset: GraphicsPreset): number {
    this.preset = preset;
    const cfg = GRAPHICS_PRESET_CONFIGS[preset];
    this.currentScale = cfg.baseResolutionScale;
    this.cooldownSec = 0.8;
    this.sustainedHighHeadroomSec = 0;
    return this.currentScale;
  }

  public setEnabled(enabled: boolean): number {
    this.enabled = enabled;
    const cfg = GRAPHICS_PRESET_CONFIGS[this.preset];
    if (!enabled) {
      this.currentScale = cfg.baseResolutionScale;
    }
    this.cooldownSec = 0.6;
    this.sustainedHighHeadroomSec = 0;
    return this.currentScale;
  }

  /**
   * Feeds real wall-clock frame delta (ms) and returns true when render scale changed.
   * Ignores tab-switch pauses (> 220ms) and uses asymmetric hysteresis so scale stays rock-solid.
   */
  public recordFrame(frameMs: number): boolean {
    if (!this.enabled) return false;
    if (!Number.isFinite(frameMs) || frameMs <= 0.5 || frameMs > 220) return false;

    const dtSec = frameMs / 1000;
    this.emaFrameMs = this.emaFrameMs * 0.9 + frameMs * 0.1;
    this.cooldownSec = Math.max(0, this.cooldownSec - dtSec);

    const cfg = GRAPHICS_PRESET_CONFIGS[this.preset];
    const targetFrameMs = 1000 / cfg.targetFps;
    const downThresholdMs = targetFrameMs * 1.18; // Drop scale if >18% over frame budget
    const upThresholdMs = targetFrameMs * 0.82; // Raise scale only with >=18% headroom

    if (this.emaFrameMs > downThresholdMs) {
      this.sustainedHighHeadroomSec = 0;
      if (this.cooldownSec <= 0 && this.currentScale > cfg.minAdaptiveScale + 0.001) {
        const step = this.emaFrameMs > downThresholdMs * 1.35 ? 0.08 : 0.05;
        this.currentScale = Number(
          Math.max(cfg.minAdaptiveScale, this.currentScale - step).toFixed(2)
        );
        this.cooldownSec = 1.15;
        return true;
      }
    } else if (this.emaFrameMs < upThresholdMs) {
      this.sustainedHighHeadroomSec += dtSec;
      if (
        this.cooldownSec <= 0 &&
        this.sustainedHighHeadroomSec >= 2.2 &&
        this.currentScale < cfg.maxAdaptiveScale - 0.001
      ) {
        this.currentScale = Number(
          Math.min(cfg.maxAdaptiveScale, this.currentScale + 0.05).toFixed(2)
        );
        this.cooldownSec = 1.6;
        this.sustainedHighHeadroomSec = 0;
        return true;
      }
    } else {
      this.sustainedHighHeadroomSec = Math.max(0, this.sustainedHighHeadroomSec - dtSec * 0.5);
    }

    return false;
  }

  public getEffectivePixelRatio(devicePixelRatio: number, isSoftwareGl: boolean): number {
    if (isSoftwareGl) return 1.0;
    const cfg = GRAPHICS_PRESET_CONFIGS[this.preset];
    const baseDpr = Math.min(Math.max(1, devicePixelRatio), cfg.pixelRatioCap);
    return Math.max(0.6, Math.min(cfg.pixelRatioCap, baseDpr * this.currentScale));
  }
}

// ============================================================================
// Physically-Inspired 24h Solar & Weather Atmosphere Solver (Zero DOM, Testable)
// ============================================================================

export type HdrEnvKey = 'sunny' | 'sunset' | 'sandstorm' | 'night' | 'rain';

export interface SolarAtmosphereSample {
  timeOfDayHours: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunDirX: number;
  sunDirY: number;
  sunDirZ: number;
  isMoonlit: boolean;
  skyTopHex: number;
  skyMidHex: number;
  skyHorizonHex: number;
  sunGlowHex: number;
  fogHex: number;
  fogDensity: number;
  sunColorHex: number;
  sunIntensity: number;
  bounceColorHex: number;
  bounceIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  envIntensity: number;
  hdrEnvKey: HdrEnvKey;
  cloudCoverage: number;
  cloudTintHex: number;
  starIntensity: number;
  sandStorm: number;
  rainIntensity: number;
  nightFactor: number;
  autoHeadlightStrength: number;
  exposure: number;
  windSpeedMs: number;
  windAngleDeg: number;
  // Cinematic color grading targets
  gradeSaturation: number;
  gradeContrast: number;
  gradeWarmth: number; // -1 cool .. +1 warm golden
  gradeTintHex: number;
  gradeTintStrength: number;
  vignetteStrength: number;
  bloomStrength: number;
  bloomThreshold: number;
}

export const DEFAULT_WEATHER_TIME_HOURS: Record<WeatherMode, number> = {
  clear_sun: 14.25, // Crisp bright Dubai afternoon
  desert_sunset: 18.2, // Dramatic golden-hour low sun
  shamal_sandstorm: 15.4, // Mid-afternoon blowing Shamal
  arabian_night: 22.75, // Deep starlit Arabian night
  monsoon_rain: 16.5, // Moody late-afternoon desert squall
  mixed_playground: 15.2, // Sunlit afternoon with passing rain & golden rays
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const f = clamp01(t);
  const rA = (hexA >> 16) & 0xff;
  const gA = (hexA >> 8) & 0xff;
  const bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff;
  const gB = (hexB >> 8) & 0xff;
  const bB = hexB & 0xff;
  const r = Math.round(rA + (rB - rA) * f);
  const g = Math.round(gA + (gB - gA) * f);
  const b = Math.round(bA + (bB - bA) * f);
  return (r << 16) | (g << 8) | b;
}

export function formatTimeOfDay(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const hh = Math.floor(norm);
  const mm = Math.floor((norm - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function resolveHeadlightStrength(
  autoStrength: number,
  mode: HeadlightMode
): number {
  if (mode === 'on') return 1.0;
  if (mode === 'off') return 0.0;
  return clamp01(autoStrength);
}

/**
 * Computes continuous physically coherent sky, sun/moon arc, fog visibility,
 * HDR IBL key, wind, headlights, and cinematic color grading for any
 * 24-hour desert time + weather combination.
 */
export function computeSolarAtmosphere(
  timeOfDayHours: number,
  weatherMode: WeatherMode,
  mixedPhaseSec = 0
): SolarAtmosphereSample {
  const h = ((timeOfDayHours % 24) + 24) % 24;

  // Solar arc: sunrise ~06:00, solar noon ~12:30 (peak ~58°), sunset ~19:00
  const sunPhase = ((h - 6.0) / 13.0) * Math.PI;
  const rawSunSin = Math.sin(sunPhase);
  const rawSunElevDeg = rawSunSin * 56.0;
  const isDaySolar = h >= 5.5 && h <= 19.5 && rawSunElevDeg > -4.5;

  // Smooth daylight / golden-hour / night weights
  const dayFactor = clamp01((rawSunElevDeg - 2) / 22);
  const goldenFactor = clamp01(1 - Math.abs(rawSunElevDeg - 7.5) / 12.5) * clamp01((rawSunElevDeg + 5) / 8);
  const nightFactorBase = clamp01((-rawSunElevDeg + 2.0) / 14.0);

  // Choose active celestial body (Sun during day/twilight, Arabian Moon at night)
  const isMoonlit = !isDaySolar || nightFactorBase > 0.78;
  let sunElevationDeg: number;
  let sunAzimuthDeg: number;
  if (!isMoonlit) {
    sunElevationDeg = Math.max(4.5, rawSunElevDeg);
    // East (95°) at sunrise -> South-West (215°) afternoon -> West-NW (268°) at sunset
    sunAzimuthDeg = lerp(98, 266, clamp01((h - 6.0) / 13.0));
  } else {
    // High moon arc across the night sky
    const nightProgress = h >= 19.0 ? (h - 19.0) / 11.0 : (h + 5.0) / 11.0;
    sunElevationDeg = 24 + Math.sin(clamp01(nightProgress) * Math.PI) * 32;
    sunAzimuthDeg = lerp(120, 235, clamp01(nightProgress));
  }

  // Base clear-sky palette interpolated across Night -> Golden Hour -> Midday
  let skyTopHex = lerpHex(0x02040d, 0x1659b0, dayFactor);
  let skyMidHex = lerpHex(0x060b1c, 0x6db3eb, dayFactor);
  let skyHorizonHex = lerpHex(0x0e1930, 0xf2d6b3, dayFactor);
  let sunGlowHex = lerpHex(0x88b8f8, 0xfff0cc, dayFactor);
  let fogHex = lerpHex(0x091020, 0xe8cca8, dayFactor);
  let sunColorHex = lerpHex(0x98bbf0, 0xfff3dc, dayFactor);
  let hemiSkyHex = lerpHex(0x14264a, 0x8cc8f8, dayFactor);
  let hemiGroundHex = lerpHex(0x0a0809, 0xc77d48, dayFactor);
  let bounceColorHex = lerpHex(0x0b1222, 0xe8a062, dayFactor);
  let cloudTintHex = lerpHex(0x162138, 0xfff7ec, dayFactor);

  // Blend Golden Hour / Dawn-Sunset crimson-amber drama
  if (goldenFactor > 0.01) {
    const g = goldenFactor * 0.92;
    skyTopHex = lerpHex(skyTopHex, 0x201d47, g * 0.85);
    skyMidHex = lerpHex(skyMidHex, 0xb04f62, g * 0.88);
    skyHorizonHex = lerpHex(skyHorizonHex, 0xf9833c, g);
    sunGlowHex = lerpHex(sunGlowHex, 0xff7b2e, g);
    fogHex = lerpHex(fogHex, 0xdf7e48, g * 0.92);
    sunColorHex = lerpHex(sunColorHex, 0xff8c3d, g);
    hemiSkyHex = lerpHex(hemiSkyHex, 0xa8627d, g * 0.85);
    hemiGroundHex = lerpHex(hemiGroundHex, 0x9c4c27, g * 0.85);
    bounceColorHex = lerpHex(bounceColorHex, 0xf27d3b, g * 0.9);
    cloudTintHex = lerpHex(cloudTintHex, 0xffae6e, g);
  }

  let sunIntensity = isMoonlit
    ? lerp(0.26, 0.36, 1 - goldenFactor)
    : lerp(2.15, 2.95, dayFactor);
  let hemiIntensity = lerp(0.24, 1.1, dayFactor);
  let bounceIntensity = lerp(0.05, 0.52, dayFactor) + goldenFactor * 0.22;
  let envIntensity = lerp(0.24, 1.12, dayFactor) + goldenFactor * 0.1;
  let fogDensity = lerp(0.0042, 0.00155, dayFactor) + goldenFactor * 0.00085;
  let cloudCoverage = 0.28 + goldenFactor * 0.14;
  let exposure = lerp(0.94, 1.08, dayFactor) + goldenFactor * 0.05;
  let windSpeedMs = lerp(3.4, 5.2, dayFactor) + goldenFactor * 1.4;
  let windAngleDeg = 32 + goldenFactor * 14;
  let sandStorm = 0.02 + goldenFactor * 0.04;
  let rainIntensity = 0;
  let nightFactor = nightFactorBase;

  // Base cinematic color grading by time of day
  let gradeSaturation = lerp(0.92, 1.07, dayFactor) + goldenFactor * 0.1;
  let gradeContrast = lerp(1.09, 1.04, dayFactor) + goldenFactor * 0.05;
  let gradeWarmth = lerp(-0.22, 0.12, dayFactor) + goldenFactor * 0.34;
  let gradeTintHex = goldenFactor > 0.35 ? 0xff9a52 : isMoonlit ? 0x5c85c4 : 0xffe4bc;
  let gradeTintStrength = goldenFactor > 0.35 ? 0.11 : isMoonlit ? 0.09 : 0.04;
  let vignetteStrength = lerp(0.32, 0.18, dayFactor) + goldenFactor * 0.08;
  let bloomStrength = lerp(0.52, 0.22, dayFactor) + goldenFactor * 0.16;
  let bloomThreshold = lerp(0.76, 1.06, dayFactor) - goldenFactor * 0.10;

  let hdrEnvKey: HdrEnvKey =
    nightFactor > 0.62 ? 'night' : goldenFactor > 0.38 ? 'sunset' : 'sunny';

  // Weather modifiers compose seamlessly over the live time of day!
  if (weatherMode === 'shamal_sandstorm') {
    const stormDay = 1 - nightFactor * 0.65;
    skyTopHex = lerpHex(0x3a2819, 0x9b6e42, stormDay);
    skyMidHex = lerpHex(0x523922, 0xcc9358, stormDay);
    skyHorizonHex = lerpHex(0x634529, 0xe3ab6f, stormDay);
    sunGlowHex = lerpHex(0x9a7048, 0xffc982, stormDay);
    fogHex = lerpHex(0x543a23, 0xd49456, stormDay);
    fogDensity = 0.0118;
    sunColorHex = lerpHex(0xa8825a, 0xffc67d, stormDay);
    sunIntensity = lerp(0.42, 1.38, stormDay);
    hemiSkyHex = lerpHex(0x593e28, 0xdba36a, stormDay);
    hemiGroundHex = lerpHex(0x362213, 0x8f592c, stormDay);
    hemiIntensity = lerp(0.72, 1.14, stormDay);
    bounceColorHex = 0xc98548;
    bounceIntensity = 0.32 * stormDay;
    envIntensity = lerp(0.45, 0.88, stormDay);
    cloudCoverage = 0.68;
    cloudTintHex = lerpHex(0x5e4128, 0xdfa66c, stormDay);
    sandStorm = 1.0;
    rainIntensity = 0;
    nightFactor = Math.max(nightFactor, 0.24);
    exposure = 1.01;
    windSpeedMs = 20.5;
    windAngleDeg = 24;
    gradeSaturation = 0.88;
    gradeContrast = 1.06;
    gradeWarmth = 0.28;
    gradeTintHex = 0xd9924c;
    gradeTintStrength = 0.14;
    vignetteStrength = 0.34;
    bloomStrength = 0.28;
    bloomThreshold = 0.86;
    hdrEnvKey = 'sandstorm';
  } else if (weatherMode === 'monsoon_rain') {
    const rainDay = 1 - nightFactor * 0.7;
    skyTopHex = lerpHex(0x0b121c, 0x243445, rainDay);
    skyMidHex = lerpHex(0x162230, 0x485b6e, rainDay);
    skyHorizonHex = lerpHex(0x233140, 0x738494, rainDay);
    sunGlowHex = lerpHex(0x5d728a, 0xbdd0e3, rainDay);
    fogHex = lerpHex(0x1c2836, 0x687785, rainDay);
    fogDensity = 0.0068;
    sunColorHex = lerpHex(0x7c97b8, 0xc2d5e8, rainDay);
    sunIntensity = lerp(0.5, 1.32, rainDay);
    hemiSkyHex = lerpHex(0x2d4157, 0x73889c, rainDay);
    hemiGroundHex = lerpHex(0x1e1814, 0x574030, rainDay);
    hemiIntensity = lerp(0.72, 1.04, rainDay);
    bounceColorHex = 0x5a6b7a;
    bounceIntensity = 0.18 * rainDay;
    envIntensity = lerp(0.52, 0.95, rainDay);
    cloudCoverage = 0.88;
    cloudTintHex = lerpHex(0x253240, 0x627384, rainDay);
    sandStorm = 0;
    rainIntensity = 1.0;
    nightFactor = Math.max(nightFactor, 0.44);
    exposure = 1.02;
    windSpeedMs = 12.8;
    windAngleDeg = 64;
    gradeSaturation = 0.84;
    gradeContrast = 1.1;
    gradeWarmth = -0.2;
    gradeTintHex = 0x6e8fa8;
    gradeTintStrength = 0.1;
    vignetteStrength = 0.3;
    bloomStrength = 0.38;
    bloomThreshold = 0.8;
    hdrEnvKey = 'rain';
  } else if (weatherMode === 'mixed_playground') {
    // Mixed Sun + Daylight + Passing Rain Squalls on the same playground
    const showerWave = clamp01(0.48 + 0.36 * Math.sin(mixedPhaseSec * 0.24));
    const sunBreak = 1 - showerWave * 0.45;
    const warmBurst = clamp01(0.5 + 0.5 * Math.cos(mixedPhaseSec * 0.17));
    skyTopHex = lerpHex(0x1f5ca8, 0x2c425e, showerWave);
    skyMidHex = lerpHex(0x6db3eb, 0x627c96, showerWave);
    skyHorizonHex = lerpHex(0xf2d1a0, 0x9aaec2, showerWave * 0.72);
    skyHorizonHex = lerpHex(skyHorizonHex, 0xf8ae6d, warmBurst * 0.28);
    sunGlowHex = lerpHex(0xffe9b5, 0xffb368, warmBurst * 0.55);
    fogHex = lerpHex(0xdcc29e, 0x7d92a6, showerWave * 0.65);
    fogDensity = lerp(0.0019, 0.0044, showerWave);
    sunColorHex = lerpHex(0xfff0cf, 0xffcb8a, warmBurst * 0.48);
    sunIntensity = lerp(1.55, 2.55, sunBreak) * (1 - nightFactor * 0.72);
    hemiSkyHex = lerpHex(0x88c2f4, 0x748da6, showerWave);
    hemiGroundHex = lerpHex(0x9b6b45, 0x5c4f44, showerWave);
    hemiIntensity = lerp(0.88, 1.12, sunBreak);
    bounceColorHex = lerpHex(0xe5a469, 0x7a8fa3, showerWave * 0.6);
    bounceIntensity = 0.34 * sunBreak;
    envIntensity = lerp(0.88, 1.18, sunBreak);
    cloudCoverage = lerp(0.44, 0.78, showerWave);
    cloudTintHex = lerpHex(0xfff1dc, 0x7e92a6, showerWave * 0.7);
    sandStorm = 0.03;
    rainIntensity = lerp(0.18, 0.78, showerWave);
    nightFactor = Math.max(nightFactor, showerWave * 0.14);
    exposure = lerp(1.02, 1.09, sunBreak);
    windSpeedMs = lerp(6.8, 13.5, showerWave);
    windAngleDeg = 46 + Math.sin(mixedPhaseSec * 0.12) * 24;
    gradeSaturation = lerp(0.95, 1.08, warmBurst);
    gradeContrast = 1.07;
    gradeWarmth = lerp(-0.08, 0.24, warmBurst);
    gradeTintHex = warmBurst > 0.5 ? 0xffcb8a : 0x89aecb;
    gradeTintStrength = 0.07;
    vignetteStrength = 0.24;
    bloomStrength = 0.36;
    bloomThreshold = 0.84;
    hdrEnvKey = showerWave > 0.62 ? 'rain' : warmBurst > 0.68 ? 'sunset' : 'sunny';
  } else if (weatherMode === 'desert_sunset' && goldenFactor < 0.25 && nightFactor < 0.5) {
    // When user explicitly picks Golden Sunset without moving time slider, goldenFactor is already ~0.95,
    // so this keeps daylight sunset locked warm if timeOfDayHours drifts slightly.
    hdrEnvKey = 'sunset';
  }

  const elevRad = (sunElevationDeg * Math.PI) / 180;
  const azimRad = (sunAzimuthDeg * Math.PI) / 180;
  const sunDirX = Math.cos(elevRad) * Math.sin(azimRad);
  const sunDirY = Math.sin(elevRad);
  const sunDirZ = Math.cos(elevRad) * Math.cos(azimRad);

  const starIntensity =
    clamp01((nightFactor - 0.32) / 0.68) * (1 - sandStorm * 0.9) * (1 - rainIntensity * 0.95);

  const autoHeadlightStrength = clamp01(
    Math.max(
      0.14,
      nightFactor * 1.05,
      goldenFactor * 0.72,
      sandStorm * 0.9,
      rainIntensity * 0.88
    )
  );

  return {
    timeOfDayHours: h,
    sunElevationDeg,
    sunAzimuthDeg,
    sunDirX,
    sunDirY,
    sunDirZ,
    isMoonlit,
    skyTopHex,
    skyMidHex,
    skyHorizonHex,
    sunGlowHex,
    fogHex,
    fogDensity,
    sunColorHex,
    sunIntensity,
    bounceColorHex,
    bounceIntensity,
    hemiSkyHex,
    hemiGroundHex,
    hemiIntensity,
    envIntensity,
    hdrEnvKey,
    cloudCoverage,
    cloudTintHex,
    starIntensity,
    sandStorm,
    rainIntensity,
    nightFactor,
    autoHeadlightStrength,
    exposure,
    windSpeedMs,
    windAngleDeg,
    gradeSaturation,
    gradeContrast,
    gradeWarmth,
    gradeTintHex,
    gradeTintStrength,
    vignetteStrength,
    bloomStrength,
    bloomThreshold,
  };
}

// ============================================================================
// Procedural HDR Desert Environment Map Bank (PMREM IBL — Zero External Files)
// ============================================================================

export interface DesertHdrEnvironmentBank {
  getTexture: (key: HdrEnvKey) => THREE.Texture;
  dispose: () => void;
}

interface HdrDomeSpec {
  skyTop: number;
  skyHorizon: number;
  groundColor: number;
  sunColor: number;
  sunPos: [number, number, number];
  sunGain: number; // HDR emissive gain > 1.0 for authentic specular highlights
  skyGain: number;
  bounceGain: number;
  studioStripColor: number;
  studioStripGain: number;
}

const HDR_DOME_SPECS: Record<HdrEnvKey, HdrDomeSpec> = {
  sunny: {
    skyTop: 0x2473d6,
    skyHorizon: 0xf7dbb8,
    groundColor: 0xc97b45,
    sunColor: 0xfff5db,
    sunPos: [-9, 11, -10],
    sunGain: 14.0,
    skyGain: 1.55,
    bounceGain: 0.95,
    studioStripColor: 0xfff0d6,
    studioStripGain: 2.2,
  },
  sunset: {
    skyTop: 0x262254,
    skyHorizon: 0xff843d,
    groundColor: 0x994a26,
    sunColor: 0xff8a3b,
    sunPos: [-14, 3.6, -5],
    sunGain: 16.0,
    skyGain: 1.45,
    bounceGain: 0.85,
    studioStripColor: 0xffb37a,
    studioStripGain: 2.4,
  },
  sandstorm: {
    skyTop: 0x9e7144,
    skyHorizon: 0xe3ab70,
    groundColor: 0x8f5a2e,
    sunColor: 0xffcb88,
    sunPos: [-6, 8, -11],
    sunGain: 5.5,
    skyGain: 1.35,
    bounceGain: 0.9,
    studioStripColor: 0xedc08c,
    studioStripGain: 1.5,
  },
  night: {
    skyTop: 0x020512,
    skyHorizon: 0x101c38,
    groundColor: 0x0d0908,
    sunColor: 0xa6c8ff,
    sunPos: [7, 11, -8],
    sunGain: 4.0,
    skyGain: 0.42,
    bounceGain: 0.2,
    studioStripColor: 0x8bb6ed,
    studioStripGain: 1.4,
  },
  rain: {
    skyTop: 0x263647,
    skyHorizon: 0x7c8e9e,
    groundColor: 0x4d3b2d,
    sunColor: 0xd9e8f5,
    sunPos: [-4, 12, -10],
    sunGain: 6.2,
    skyGain: 1.3,
    bounceGain: 0.62,
    studioStripColor: 0xcfe0ef,
    studioStripGain: 2.4,
  },
};

function bakeHdrEnvironment(
  pmrem: THREE.PMREMGenerator,
  spec: HdrDomeSpec
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();

  // HDR gradient sky & desert ground hemisphere dome
  const domeGeo = new THREE.SphereGeometry(24, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(spec.skyTop).multiplyScalar(spec.skyGain) },
      uHorizon: { value: new THREE.Color(spec.skyHorizon).multiplyScalar(spec.skyGain) },
      uGround: { value: new THREE.Color(spec.groundColor).multiplyScalar(spec.bounceGain) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 col = y >= 0.0
          ? mix(uHorizon, uTop, smoothstep(0.0, 0.72, y))
          : mix(uHorizon * 0.85, uGround, smoothstep(0.0, -0.45, y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  // High-dynamic-range solar/lunar specular disc for authentic metallic & clearcoat glints
  const sunGeo = new THREE.SphereGeometry(2.4, 16, 12);
  const sunMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(spec.sunColor).multiplyScalar(spec.sunGain),
  });
  const sunBall = new THREE.Mesh(sunGeo, sunMat);
  sunBall.position.set(spec.sunPos[0], spec.sunPos[1], spec.sunPos[2]);
  envScene.add(sunBall);

  // Soft horizon rim reflection bands (gives crisp automotive paint highlights along vehicle flanks)
  const stripGeo = new THREE.PlaneGeometry(18, 2.8);
  const stripMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(spec.studioStripColor).multiplyScalar(spec.studioStripGain),
    side: THREE.DoubleSide,
  });
  const stripA = new THREE.Mesh(stripGeo, stripMat);
  stripA.position.set(0, 6.5, 16);
  stripA.lookAt(0, 0, 0);
  const stripB = new THREE.Mesh(stripGeo, stripMat);
  stripB.position.set(14, 4.5, -10);
  stripB.lookAt(0, 0, 0);
  envScene.add(stripA, stripB);

  const rt = pmrem.fromScene(envScene, 0.035);

  domeGeo.dispose();
  domeMat.dispose();
  sunGeo.dispose();
  sunMat.dispose();
  stripGeo.dispose();
  stripMat.dispose();

  return rt;
}

/**
 * Generates procedural HDR PMREM cubemaps on demand & caches them per lighting mood,
 * guaranteeing instant zero-hitch weather switching and zero external HDR file fetches.
 */
export function createDesertHdrEnvironmentBank(
  renderer: THREE.WebGLRenderer
): DesertHdrEnvironmentBank {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const cache = new Map<HdrEnvKey, THREE.WebGLRenderTarget>();

  const getTexture = (key: HdrEnvKey): THREE.Texture => {
    let rt = cache.get(key);
    if (!rt) {
      rt = bakeHdrEnvironment(pmrem, HDR_DOME_SPECS[key]);
      cache.set(key, rt);
    }
    return rt.texture;
  };

  // Pre-warm Sunny environment immediately so initial render has full HDR reflections
  getTexture('sunny');

  return {
    getTexture,
    dispose() {
      for (const rt of cache.values()) {
        rt.dispose();
      }
      cache.clear();
      pmrem.dispose();
    },
  };
}
