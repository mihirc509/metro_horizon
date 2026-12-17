import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createVehicleState,
  getSurfaceTireCharacteristics,
  stepVehiclePhysics,
} from './physics';
import {
  AdaptiveResolutionController,
  DEFAULT_WEATHER_TIME_HOURS,
  GRAPHICS_PRESET_CONFIGS,
  computeSolarAtmosphere,
  formatTimeOfDay,
  resolveHeadlightStrength,
} from './rendering';
import { VEHICLE_SPECS } from './types';

test('Graphics presets (LOW, HIGH, ULTRA) scale shadow resolution, anisotropy, LOD, and post-processing monotonically', () => {
  const low = GRAPHICS_PRESET_CONFIGS.low;
  const high = GRAPHICS_PRESET_CONFIGS.high;
  const ultra = GRAPHICS_PRESET_CONFIGS.ultra;

  assert.equal(low.defaultPostProcessing, false);
  assert.equal(high.defaultPostProcessing, true);
  assert.equal(ultra.defaultPostProcessing, true);
  assert.equal(ultra.ssaoEnabled, true);
  assert.equal(low.ssaoEnabled, false);

  assert.ok(low.shadowMapSize < high.shadowMapSize && high.shadowMapSize < ultra.shadowMapSize);
  assert.ok(low.anisotropy < high.anisotropy && high.anisotropy < ultra.anisotropy);
  assert.ok(low.terrainLodScale < high.terrainLodScale && high.terrainLodScale < ultra.terrainLodScale);
  assert.ok(
    low.particleDensityMultiplier < high.particleDensityMultiplier &&
      high.particleDensityMultiplier < ultra.particleDensityMultiplier
  );
  assert.ok(low.pixelRatioCap <= high.pixelRatioCap && high.pixelRatioCap <= ultra.pixelRatioCap);
});

test('AdaptiveResolutionController scales down smoothly under slow frame times and recovers with headroom', () => {
  const ctrl = new AdaptiveResolutionController('high', true);
  assert.equal(ctrl.currentScale, 1.0);

  // Feed slow 34ms (~29 FPS) frames past cooldown to trigger downscale
  let downscaled = false;
  for (let i = 0; i < 60; i++) {
    if (ctrl.recordFrame(34)) downscaled = true;
  }
  assert.ok(downscaled, 'Expected adaptive controller to reduce resolution scale on slow frames');
  assert.ok(ctrl.currentScale < 1.0);
  assert.ok(ctrl.currentScale >= GRAPHICS_PRESET_CONFIGS.high.minAdaptiveScale);

  // Feed fast 8ms (~125 FPS) frames over >2.5s to verify bounded recovery back toward 1.0
  const lowScale = ctrl.currentScale;
  for (let i = 0; i < 360; i++) {
    ctrl.recordFrame(8);
  }
  assert.ok(ctrl.currentScale > lowScale, 'Expected adaptive controller to recover scale with GPU headroom');
  assert.ok(ctrl.currentScale <= 1.0);

  // When disabled, scale resets to preset base and ignores frame jitter
  ctrl.setEnabled(false);
  assert.equal(ctrl.currentScale, GRAPHICS_PRESET_CONFIGS.high.baseResolutionScale);
  assert.equal(ctrl.recordFrame(60), false);
});

test('24-hour Solar Atmosphere solver updates sun arc, fog visibility, lighting, HDR key, and auto-headlights continuously', () => {
  const dawn = computeSolarAtmosphere(6.5, 'clear_sun');
  const noon = computeSolarAtmosphere(12.5, 'clear_sun');
  const sunset = computeSolarAtmosphere(DEFAULT_WEATHER_TIME_HOURS.desert_sunset, 'desert_sunset');
  const midnight = computeSolarAtmosphere(DEFAULT_WEATHER_TIME_HOURS.arabian_night, 'arabian_night');
  const storm = computeSolarAtmosphere(DEFAULT_WEATHER_TIME_HOURS.shamal_sandstorm, 'shamal_sandstorm');
  const rain = computeSolarAtmosphere(DEFAULT_WEATHER_TIME_HOURS.monsoon_rain, 'monsoon_rain');

  assert.ok(noon.sunElevationDeg > dawn.sunElevationDeg, 'Noon sun should sit higher than dawn');
  assert.ok(noon.sunIntensity > sunset.sunIntensity, 'Noon direct sunlight should be stronger than sunset');
  assert.equal(noon.isMoonlit, false);
  assert.equal(noon.hdrEnvKey, 'sunny');
  assert.ok(noon.autoHeadlightStrength < 0.3, 'Bright afternoon should not trigger full headlights');

  assert.equal(sunset.hdrEnvKey, 'sunset');
  assert.ok(sunset.gradeWarmth > noon.gradeWarmth, 'Golden sunset should carry warmer color grading');

  assert.equal(midnight.isMoonlit, true);
  assert.equal(midnight.hdrEnvKey, 'night');
  assert.ok(midnight.starIntensity > 0.7, 'Clear Arabian night should illuminate stars');
  assert.ok(midnight.autoHeadlightStrength >= 0.9, 'Auto headlights must activate at night');

  assert.equal(storm.hdrEnvKey, 'sandstorm');
  assert.ok(storm.fogDensity > noon.fogDensity * 4, 'Sandstorm must heavily reduce desert visibility');
  assert.ok(storm.windSpeedMs >= 18, 'Shamal sandstorm must generate strong wind gusts');

  assert.equal(rain.hdrEnvKey, 'rain');
  assert.ok(rain.rainIntensity === 1 && rain.cloudCoverage > 0.8);
  assert.ok(rain.gradeWarmth < 0, 'Monsoon rain should apply cool storm grading');

  assert.equal(formatTimeOfDay(14.25), '14:15');
  assert.equal(resolveHeadlightStrength(0.14, 'on'), 1.0);
  assert.equal(resolveHeadlightStrength(0.95, 'off'), 0.0);
});

test('Weather physically modifies surface friction, rolling resistance, and aerodynamic crosswind drift', () => {
  const drySand = getSurfaceTireCharacteristics('compacted_sand', 24, 0, 0);
  const wetRain = getSurfaceTireCharacteristics('compacted_sand', 24, 1.0, 0);
  const stormSand = getSurfaceTireCharacteristics('compacted_sand', 24, 0, 1.0);

  assert.ok(wetRain.muPeakLong < drySand.muPeakLong, 'Monsoon rain must reduce tire grip');
  assert.ok(wetRain.rollingResistance > drySand.rollingResistance, 'Monsoon rain must add water drag');
  assert.ok(stormSand.muPeakLong < drySand.muPeakLong, 'Sandstorm drift sand must reduce grip');
  assert.ok(stormSand.rollingResistance > drySand.rollingResistance, 'Sandstorm must add rolling drag');

  // Verify strong Shamal crosswind physically deflects a tall full-size SUV laterally while driving
  const suvSpec = VEHICLE_SPECS.nissan_patrol;
  const calmSuv = createVehicleState('nissan_patrol', suvSpec.defaultTuning, 0, 8, 0);
  const windySuv = createVehicleState('nissan_patrol', suvSpec.defaultTuning, 0, 8, 0);
  const driveInput = { throttle: 0.75, brake: 0, steer: 0, handbrake: false, boost: false };

  for (let i = 0; i < 150; i++) {
    stepVehiclePhysics(calmSuv, 'nissan_patrol', suvSpec.defaultTuning, driveInput, 1 / 60, 0, 0, 0, 0);
    stepVehiclePhysics(
      windySuv,
      'nissan_patrol',
      suvSpec.defaultTuning,
      driveInput,
      1 / 60,
      0,
      1.0,
      24.0,
      0
    );
  }
  assert.ok(
    windySuv.x - calmSuv.x > 0.02,
    `Expected strong +X crosswind to push driving SUV laterally (delta=${windySuv.x - calmSuv.x})`
  );
});
