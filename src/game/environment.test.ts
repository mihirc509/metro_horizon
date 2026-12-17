import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeChunkLod,
  computeTerrainBiomeWeights,
  LocalizedSandDeformer,
} from './terrainChunks';
import { computeWheelDustEmission } from './desertParticles';
import { DestructiblesSimulation, type DestructibleHitEvent } from './destructibles';
import { computeSolarAtmosphere } from './rendering';
import {
  GLACIER_LAKE_CENTER,
  HILL_CLIMB_SPLINE,
  OASIS_CENTER,
  getPlaygroundFreeRoamGates,
  setActivePlayground,
  surfaceTypeAt,
  terrainHeightFast,
} from './terrain';

describe('Dubai Desert Terrain LOD, Biome Blending & Localized Sand Deformation', () => {
  it('selects 3-tier chunk LODs with hysteresis and streams out distant chunks', () => {
    assert.equal(computeChunkLod(50, -1), 0);
    assert.equal(computeChunkLod(125, 0), 0, 'hysteresis keeps LOD0 up to 132m');
    assert.equal(computeChunkLod(125, 1), 1, 'hysteresis prevents thrashing back to LOD0 at 125m');
    assert.equal(computeChunkLod(180, -1), 1);
    assert.equal(computeChunkLod(240, 1), 1, 'hysteresis keeps LOD1 up to 246m');
    assert.equal(computeChunkLod(310, -1), 2);
    assert.equal(computeChunkLod(400, 2), 2, 'hysteresis keeps LOD2 up to 415m');
    assert.equal(computeChunkLod(450, 2), -1, 'chunks beyond 415m stream out');
  });

  it('computes distinct biome weights for oasis shore, Fossil Rock Canyon, rally gravel shoulder, and open red dunes', () => {
    const oasisH = terrainHeightFast(OASIS_CENTER.x, OASIS_CENTER.z);
    const oasisW = computeTerrainBiomeWeights(OASIS_CENTER.x, OASIS_CENTER.z, oasisH, 0.99);
    assert.ok(oasisW.wetSand > 0.6, `expected high wetSand at oasis, got ${oasisW.wetSand}`);

    const canyonH = terrainHeightFast(-135, -55);
    const canyonW = computeTerrainBiomeWeights(-135, -55, canyonH, 0.72);
    assert.ok(canyonW.rock > 0.8, `expected strong rock weight in Fossil Rock Canyon, got ${canyonW.rock}`);

    const openDuneH = terrainHeightFast(40, -210);
    const duneW = computeTerrainBiomeWeights(40, -210, openDuneH, 0.96);
    assert.ok(
      duneW.rock < 0.1 && duneW.wetSand < 0.05 && duneW.compacted < 0.1,
      `expected pure open dune sand at Big Red slope, got ${JSON.stringify(duneW)}`
    );
  });

  it('stamps localized sand tire ruts on soft sand, skips solid rock, and preserves world-anchored ruts across recenter', () => {
    const deformer = new LocalizedSandDeformer(0, 8);

    const rockRut = deformer.stampWheelRut(2, 8, 0.34, 6800, 0.4, 'rock');
    assert.equal(rockRut, 0, 'solid rock must not deform');
    assert.equal(deformer.sampleDepthAt(2, 8), 0);

    const sandRut = deformer.stampWheelRut(3, 10, 0.34, 7200, 0.55, 'soft_sand');
    assert.ok(sandRut > 0.03, `soft sand rut should exceed 3cm, got ${sandRut}`);
    const depthBefore = deformer.sampleDepthAt(3, 10);
    assert.ok(depthBefore > 0.03);
    assert.ok(deformer.activeTexels > 0);

    // Move player 8 meters (> 6m threshold) and verify the rut stays anchored at world (3, 10)
    const shifted = deformer.recenter(8, 16);
    assert.equal(shifted, true);
    const depthAfter = deformer.sampleDepthAt(3, 10);
    assert.ok(
      Math.abs(depthAfter - depthBefore) < 0.005,
      `world-anchored rut depth drifted after recenter: before=${depthBefore}, after=${depthAfter}`
    );

    assert.ok(rockRut === 0);
    const asphaltRut = deformer.stampWheelRut(-68, 22, 0.34, 7200, 0.55, 'asphalt');
    assert.equal(asphaltRut, 0, 'paved asphalt highway must not deform');
  });
});

describe('Physics-Driven 4-Wheel Dust Emission Model', () => {
  const baseInput = {
    contact: true,
    wheelLinearSpeedMs: 14,
    slipRatio: 0.18,
    slipAngleRad: 0.06,
    accelerationMps2: 2.5,
    surface: 'soft_sand' as const,
    vehicleSpeedKmh: 50,
    isDrifting: false,
    handbrake: false,
    windX: 5,
    windZ: -2,
    rainIntensity: 0,
  };

  it('produces zero particles when airborne or stationary', () => {
    const air = computeWheelDustEmission({ ...baseInput, contact: false });
    assert.equal(air.dustCloudRate, 0);
    assert.equal(air.fineSandRate, 0);
    assert.equal(air.sandClodRate, 0);

    const stopped = computeWheelDustEmission({
      ...baseInput,
      wheelLinearSpeedMs: 0,
      vehicleSpeedKmh: 0,
      slipRatio: 0,
      slipAngleRad: 0,
      accelerationMps2: 0,
    });
    assert.equal(stopped.dustCloudRate, 0);
    assert.equal(stopped.fineSandRate, 0);
  });

  it('scales dust clouds, fine sand, clods, and rock chips with slip, acceleration, drifting, terrain material, and wind', () => {
    const cruise = computeWheelDustEmission(baseInput);
    const hardAccel = computeWheelDustEmission({
      ...baseInput,
      slipRatio: 0.75,
      accelerationMps2: 7.0,
    });
    const drift = computeWheelDustEmission({
      ...baseInput,
      slipAngleRad: 0.55,
      isDrifting: true,
      handbrake: true,
    });
    const gravel = computeWheelDustEmission({ ...baseInput, surface: 'gravel' });
    const rock = computeWheelDustEmission({ ...baseInput, surface: 'rock' });
    const asphalt = computeWheelDustEmission({ ...baseInput, surface: 'asphalt', slipRatio: 0.05 });
    const shamalWind = computeWheelDustEmission({ ...baseInput, windX: 18, windZ: 8 });

    assert.ok(hardAccel.dustCloudRate > cruise.dustCloudRate, 'hard acceleration & slip must increase dust clouds');
    assert.ok(hardAccel.sandClodRate > cruise.sandClodRate, 'hard slip must kick up more sand clods');
    assert.ok(drift.driftDustIntensity > 0.75, 'drifting must spike drift dust curtain intensity');
    assert.ok(cruise.dustCloudRate > rock.dustCloudRate * 2, 'soft sand must emit far more dust than solid rock');
    assert.ok(asphalt.sandClodRate === 0 && asphalt.dustCloudRate < rock.dustCloudRate, 'asphalt highway emits minimal dust and zero sand clods');
    assert.ok(gravel.rockDebrisRate > cruise.rockDebrisRate * 8, 'gravel must kick up angular rock debris');
    assert.ok(shamalWind.fineSandRate > cruise.fineSandRate, 'strong wind must lift more fine airborne sand');
    assert.ok(shamalWind.windCarryX > cruise.windCarryX, 'wind advection vector must reflect wind direction');
  });
});

describe('Pooled Destructibles: Bouncing Stones, Breakable Wooden Barriers & Breakaway Gate Wings', () => {
  it('shatters wooden barriers into flying planks, kicks bouncing stones, snaps gate wings, and resets cleanly', () => {
    const sim = new DestructiblesSimulation();
    assert.equal(sim.barriers.length, 18);
    assert.equal(sim.gateWings.length, 16, '8 checkpoints x 2 outer breakaway chevron wings');
    assert.ok(sim.stones.length >= 40, `expected >= 40 bouncing stones, got ${sim.stones.length}`);

    const events: DestructibleHitEvent[] = [];

    // 1. Hit first wooden barrier
    const b0 = sim.barriers[0];
    sim.checkVehicleHits(b0.x, b0.y + 0.8, b0.z, 0, -16, 1.5, events);
    assert.equal(b0.broken, true, 'wooden barrier should shatter on impact');
    assert.equal(events.filter((e) => e.kind === 'barrier').length, 1);
    assert.ok(sim.getStats().activePlanks >= 6, 'shattered wooden barrier should spawn 6 pooled flying planks');

    // 2. Kick first bouncing stone
    events.length = 0;
    const s0 = sim.stones[0];
    const startX = s0.x;
    const startZ = s0.z;
    sim.checkVehicleHits(s0.x - 0.5, s0.y + 0.5, s0.z + 0.5, 10, -14, 1.5, events);
    assert.equal(events.filter((e) => e.kind === 'stone').length, 1);
    assert.equal(s0.moving, true);
    for (let i = 0; i < 40; i++) sim.step(1 / 60);
    assert.ok(
      Math.hypot(s0.x - startX, s0.z - startZ) > 1.5,
      'kicked stone should bounce & travel across desert sand'
    );

    // 3. Snap first breakaway gate wing
    events.length = 0;
    const g0 = sim.gateWings[0];
    sim.checkVehicleHits(g0.x, g0.y + 1.0, g0.z, 0, -18, 1.5, events);
    assert.equal(g0.broken, true, 'breakaway gate wing should snap on vehicle impact');
    assert.equal(events.filter((e) => e.kind === 'gate_wing').length, 1);

    // 4. Reset restores every prop cleanly
    sim.reset();
    const stats = sim.getStats();
    assert.equal(stats.intactBarriers, stats.totalBarriers);
    assert.equal(stats.intactGateWings, stats.totalGateWings);
    assert.equal(stats.movingStones, 0);
    assert.equal(stats.activePlanks, 0);
  });
});

describe('5 Free-Roam Playgrounds & Mixed Sun/Rain Playground Weather', () => {
  it('switches heightfields and surfaces cleanly across pure_highway, mud_highway, mountain_climb, and ice_mountain', () => {
    try {
      setActivePlayground('pure_highway');
      assert.equal(surfaceTypeAt(0, 8), 'asphalt');
      assert.equal(surfaceTypeAt(0, -195), 'asphalt');

      setActivePlayground('mud_highway');
      assert.equal(surfaceTypeAt(0, 8), 'asphalt');
      // Outside the asphalt spine embankment, deep mud basins appear
      let foundMud = false;
      for (let x = -80; x <= 80; x += 20) {
        if (surfaceTypeAt(x, 60) === 'mud') foundMud = true;
      }
      assert.equal(foundMud, true, 'mud_highway must expose deep mud terrain off the spine');

      setActivePlayground('mountain_climb');
      const peak = HILL_CLIMB_SPLINE[HILL_CLIMB_SPLINE.length - 1];
      assert.ok(terrainHeightFast(peak[0], peak[1]) > 42, 'mountain_climb peak must rise above 42m');

      setActivePlayground('ice_mountain');
      assert.equal(
        surfaceTypeAt(GLACIER_LAKE_CENTER.x, GLACIER_LAKE_CENTER.z),
        'ice',
        'Glacier lake center must return ice surface'
      );
      assert.equal(surfaceTypeAt(-60, 40), 'snow', 'Alpine slopes must return snow surface');

      const deformer = new LocalizedSandDeformer(0, 8);
      assert.ok(deformer.stampWheelRut(4, 10, 0.34, 7000, 0.5, 'mud') > 0.04, 'mud must deform deeply');
      assert.ok(deformer.stampWheelRut(6, 10, 0.34, 7000, 0.5, 'snow') > 0.02, 'snow must leave tire tracks');
      assert.equal(deformer.stampWheelRut(8, 10, 0.34, 7000, 0.5, 'ice'), 0, 'solid glacier ice must not rut');
    } finally {
      setActivePlayground('desert_oasis');
    }
  });

  it('blends simultaneous sunlight, cloud cover, and passing rain on mixed_playground weather', () => {
    const phaseA = computeSolarAtmosphere(15.2, 'mixed_playground', 0);
    const phaseB = computeSolarAtmosphere(15.2, 'mixed_playground', 6.5);
    assert.ok(phaseA.sunIntensity > 0.4 && phaseB.sunIntensity > 0.4, 'mixed weather keeps clear daylight');
    assert.ok(
      phaseA.rainIntensity > 0.05 || phaseB.rainIntensity > 0.05,
      'mixed weather introduces active rain showers alongside sun'
    );
    assert.notEqual(
      phaseA.rainIntensity.toFixed(3),
      phaseB.rainIntensity.toFixed(3),
      'mixed weather rain intensity oscillates dynamically across phase'
    );
  });

  it('provides 8 playground-native Free Roam/Circuit waypoints for Metro City & alternate worlds and null for desert_oasis', () => {
    assert.equal(getPlaygroundFreeRoamGates('desert_oasis'), null);
    for (const pg of ['metro_city', 'pure_highway', 'mud_highway', 'mountain_climb', 'ice_mountain'] as const) {
      const gates = getPlaygroundFreeRoamGates(pg);
      assert.ok(gates && gates.length === 8, `${pg} must expose 8 tailored waypoints`);
      for (const g of gates!) {
        assert.equal(Number.isFinite(g.x), true);
        assert.equal(Number.isFinite(g.z), true);
        assert.ok(g.name.length > 0);
      }
    }

    try {
      setActivePlayground('metro_city');
      assert.equal(surfaceTypeAt(0, 8), 'asphalt', 'Metro Horizon Blvd spawn must be asphalt');
      assert.equal(surfaceTypeAt(96, -90), 'asphalt', 'Bayfront intersection must be asphalt');
      assert.ok(
        Math.abs(terrainHeightFast(0, 8) - terrainHeightFast(96, -90)) < 0.05,
        'Downtown Metro Horizon grid must be flat and level'
      );
      assert.ok(terrainHeightFast(170, 0) < 0.5, 'Marina Bay water east of seawall must drop below street level');
      assert.ok(terrainHeightFast(-245, 0) > 20, 'West coastal mountains behind Metro Horizon must rise prominently');
      assert.ok(terrainHeightFast(0, -305) > 20, 'North skyline backdrop mountains must rise prominently');
      assert.ok(terrainHeightFast(305, 0) > 10, 'Across-the-bay coastal mountains must rise above bay water');
    } finally {
      setActivePlayground('desert_oasis');
    }
  });
});
