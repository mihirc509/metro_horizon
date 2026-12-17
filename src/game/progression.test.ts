import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_STAGES,
  LEVELS,
  STAGES_BY_WORLD,
  areAllWorldStagesCompleted,
  computeTrackLengthKm,
  getHighestUnlockedLevelIndex,
  getLevelById,
  getNextLevel,
  getNextWorld,
  getStagesForWorld,
  isLevelUnlocked,
} from './levels';
import {
  FREE_STARTER_VEHICLE,
  INITIAL_CREDITS,
  STARTER_WORLD,
  VEHICLE_PRICES,
  WORLD_PRICES,
  computeRepairCost,
  createInitialOwnedUpgrades,
  formatVehiclePrice,
  getEngineUpgradeRecommendation,
  hasOwnedUpgrade,
  isGameplaySimulationActive,
  isWorldUnlocked,
} from './economy';
import { createHealthyDamageState } from './damage';
import { PHYSICS_FIXED_DT, createVehicleState, stepVehiclePhysics } from './physics';
import { PLAYABLE_RADIUS, REPAIR_BAY } from './terrain';
import {
  PLAYGROUND_ORDER,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
  type InputState,
  type LevelId,
} from './types';
import {
  notifyCrazyGamesGameplayStart,
  notifyCrazyGamesGameplayStop,
  notifyCrazyGamesHappytime,
  notifyCrazyGamesLoadingStart,
  notifyCrazyGamesLoadingStop,
} from './crazygamesSdk';

const IDLE_INPUT: InputState = {
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  boost: false,
};

test('7 levels exist with distinct tracks and computed stage lengths', () => {
  assert.equal(LEVELS.length, 7);

  const ids = new Set(LEVELS.map((l) => l.id));
  assert.equal(ids.size, 7, 'All 7 levels must have unique IDs');

  const routeSignatures = new Set<string>();
  for (const level of LEVELS) {
    assert.ok(
      level.trackLengthKm >= 0.8,
      `Level ${level.id} trackLengthKm (${level.trackLengthKm}) must be >= 0.8 km`
    );
    assert.equal(
      level.trackLengthKm,
      computeTrackLengthKm(level.gates, level.laps),
      `Level ${level.id} trackLengthKm matches computed gate loop * laps`
    );
    assert.ok(level.gates.length >= 6, `Level ${level.id} should have at least 6 waypoints`);
    assert.ok(level.winRewardCredits > level.lossConsolationCredits);

    const sig = level.gates.map((g) => `${g.x},${g.z}`).join('|');
    assert.equal(
      routeSignatures.has(sig),
      false,
      `Level ${level.id} must have a distinct track route`
    );
    routeSignatures.add(sig);
  }
});

test('strict sequential level unlocking: only Level 1 unlocked initially; completing N unlocks N+1', () => {
  const emptyCompleted: LevelId[] = [];
  assert.equal(isLevelUnlocked(LEVELS[0].id, emptyCompleted), true);
  for (let i = 1; i < LEVELS.length; i++) {
    assert.equal(
      isLevelUnlocked(LEVELS[i].id, emptyCompleted),
      false,
      `Level ${LEVELS[i].id} must be locked before previous level is completed`
    );
  }
  assert.equal(getHighestUnlockedLevelIndex(emptyCompleted), 0);

  // Completing Level 1 unlocks ONLY Level 2
  const afterL1: LevelId[] = [LEVELS[0].id];
  assert.equal(isLevelUnlocked(LEVELS[1].id, afterL1), true);
  assert.equal(isLevelUnlocked(LEVELS[2].id, afterL1), false);
  assert.equal(getHighestUnlockedLevelIndex(afterL1), 1);

  // Completing Levels 1..6 unlocks Level 7
  const completedAllButLast = LEVELS.slice(0, 6).map((l) => l.id);
  assert.equal(isLevelUnlocked(LEVELS[6].id, completedAllButLast), true);
  assert.equal(getHighestUnlockedLevelIndex(completedAllButLast), 6);
  assert.equal(getNextLevel(LEVELS[0].id)?.id, LEVELS[1].id);
  assert.equal(getNextLevel(LEVELS[6].id), null);
});

test('vehicle economy: exactly 1 free starter vehicle and 8 locked purchasable vehicles with original IP names', () => {
  assert.equal(FREE_STARTER_VEHICLE, 'land_cruiser');
  assert.equal(VEHICLE_PRICES[FREE_STARTER_VEHICLE], 0);
  assert.ok(INITIAL_CREDITS > 0);
  assert.equal(VEHICLE_ORDER.length, 9);

  const lockedPaidVehicles = VEHICLE_ORDER.filter((id) => id !== FREE_STARTER_VEHICLE);
  assert.equal(lockedPaidVehicles.length, 8);
  const forbiddenBrands = /\b(toyota|nissan|mahindra|scorpio|thar|fortuner|suzuki|swift|bugatti|chiron|bentley|mercedes|amg|g-wagon|defender|wrangler|bronco|dakar)\b/i;
  for (const id of VEHICLE_ORDER) {
    const spec = VEHICLE_SPECS[id];
    assert.equal(forbiddenBrands.test(spec.name), false, `Vehicle name "${spec.name}" must be original IP`);
    assert.equal(forbiddenBrands.test(spec.shortName), false, `Vehicle shortName "${spec.shortName}" must be original IP`);
    assert.equal(forbiddenBrands.test(spec.subtitle), false, `Vehicle subtitle "${spec.subtitle}" must be original IP`);
    if (id !== FREE_STARTER_VEHICLE) {
      assert.ok(
        VEHICLE_PRICES[id] > 0,
        `Vehicle ${id} must have a strictly positive CR price`
      );
    }
  }

  // CrazyGames SDK bridge must safely no-op outside the CrazyGames host environment
  assert.doesNotThrow(() => {
    notifyCrazyGamesLoadingStart();
    notifyCrazyGamesLoadingStop();
    notifyCrazyGamesGameplayStart();
    notifyCrazyGamesGameplayStop();
    notifyCrazyGamesHappytime();
  });
});

test('paid repair cost: 0 when pristine, strictly > 0 when damaged or low on fuel', () => {
  const pristineDamage = createHealthyDamageState();
  assert.equal(computeRepairCost(pristineDamage, 100), 0);
  assert.equal(computeRepairCost(pristineDamage, 99.5), 0);

  // Low fuel only
  const lowFuelCost = computeRepairCost(pristineDamage, 40);
  assert.ok(lowFuelCost > 0, 'Refueling from 40% must not be free');

  // Component & structural damage
  const wrecked = createHealthyDamageState();
  wrecked.overall = 68;
  wrecked.components.engine = 55;
  wrecked.components.radiator = 42;
  wrecked.overheating = true;
  const repairCost = computeRepairCost(wrecked, 75);
  assert.ok(repairCost >= 500, `Expected substantial paid repair cost, got ${repairCost}`);
});

test('allowAutoRepair = false inside Repair Bay keeps repairs paid rather than free', () => {
  const tuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning };
  const state = createVehicleState('land_cruiser', tuning, REPAIR_BAY.x, REPAIR_BAY.z, 0);
  state.damage.overall = 72;
  state.damage.components.frontBumper = 60;
  state.fuelPct = 65;

  const ev = stepVehiclePhysics(
    state,
    'land_cruiser',
    tuning,
    IDLE_INPUT,
    PHYSICS_FIXED_DT,
    0,
    0,
    0,
    0,
    false
  );

  assert.equal(state.inRepairZone, true);
  assert.equal(ev.repaired, false);
  assert.ok(state.damage.overall < 100, 'Damage should not auto-heal when allowAutoRepair=false');
  assert.ok(state.fuelPct < 96, 'Fuel should not auto-refill when allowAutoRepair=false');
});

test('paid engine upgrade recommendation: non-zero cost before purchase, 0 once installed', () => {
  const l2 = getLevelById('l2_highway_sprint');
  const tuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning, engineStage: 1 as const, gearRatio: 'balanced' as const };
  const owned = createInitialOwnedUpgrades();

  const rec = getEngineUpgradeRecommendation(l2, 'land_cruiser', tuning, owned, 50000);
  assert.equal(rec.alreadyInstalled, false);
  assert.equal(rec.targetEngineStage, 2);
  assert.equal(rec.recommendedGearRatio, 'tall');
  assert.ok(rec.cost > 0, 'Recommended engine + gear upgrade must be paid');
  assert.equal(rec.canAfford, true);
  assert.equal(hasOwnedUpgrade(owned, 'land_cruiser', 'engine:2', 2400), false);

  // Simulate purchasing recommended Stage 2 + Tall gear -> next recommendation steps up to Stage 3,
  // and once Stage 3 + Tall gear are installed it reports alreadyInstalled=true, cost=0.
  owned.land_cruiser.push('engine:2', 'engine:3', 'gear:tall');
  const installedTuning = { ...tuning, engineStage: 3 as const, gearRatio: 'tall' as const };
  const recAfter = getEngineUpgradeRecommendation(
    l2,
    'land_cruiser',
    installedTuning,
    owned,
    50000
  );
  assert.equal(recAfter.alreadyInstalled, true);
  assert.equal(recAfter.cost, 0);
});

test('single-source vehicle price formatter preserves exact non-rounded amounts (Armada V8 = 2,200)', () => {
  assert.equal(formatVehiclePrice(VEHICLE_PRICES.nissan_patrol), '2,200');
  assert.equal(formatVehiclePrice(VEHICLE_PRICES.maruti_swift), '2,000');
  assert.equal(formatVehiclePrice(VEHICLE_PRICES.bugatti_chiron), '75,000');
  for (const id of VEHICLE_ORDER) {
    assert.equal(formatVehiclePrice(VEHICLE_PRICES[id]), VEHICLE_PRICES[id].toLocaleString('en-US'));
  }
});

test('attract mode and open menu drawers strictly pause gameplay simulation & credit payouts', () => {
  assert.equal(isGameplaySimulationActive('title', false, false), false);
  assert.equal(isGameplaySimulationActive('title', true, true), false);
  assert.equal(isGameplaySimulationActive('playing', true, false), false);
  assert.equal(isGameplaySimulationActive('playing', false, true), false);
  assert.equal(isGameplaySimulationActive('paused', false, false), false);
  assert.equal(isGameplaySimulationActive('gameover', false, false), false);
  assert.equal(isGameplaySimulationActive('playing', false, false), true);
});

test('42 total stages across all 6 worlds (7 stages per world) with valid track geometry', () => {
  assert.equal(PLAYGROUND_ORDER.length, 6);
  assert.equal(ALL_STAGES.length, 42);

  const uniqueIds = new Set(ALL_STAGES.map((s) => s.id));
  assert.equal(uniqueIds.size, 42, 'All 42 stage IDs must be unique');

  const routeSignatures = new Set<string>();
  for (const worldId of PLAYGROUND_ORDER) {
    const stages = getStagesForWorld(worldId);
    assert.equal(stages.length, 7, `World ${worldId} must have 7 stages`);
    assert.equal(STAGES_BY_WORLD[worldId].length, 7);

    stages.forEach((stage, idx) => {
      assert.equal(stage.playgroundId, worldId);
      assert.equal(stage.number, idx + 1);
      assert.ok(stage.trackLengthKm >= 0.8, `Stage ${stage.id} must be >= 0.8 km`);
      assert.equal(
        stage.trackLengthKm,
        computeTrackLengthKm(stage.gates, stage.laps),
        `Stage ${stage.id} trackLengthKm matches loop * laps`
      );
      assert.ok(stage.gates.length >= 6, `Stage ${stage.id} must have >= 6 gates`);
      assert.ok(
        Math.hypot(stage.spawnX, stage.spawnZ) < PLAYABLE_RADIUS - 15,
        `Stage ${stage.id} spawn point inside playable boundary`
      );
      for (const g of stage.gates) {
        assert.ok(
          Math.hypot(g.x, g.z) < PLAYABLE_RADIUS - 10,
          `Stage ${stage.id} gate "${g.name}" (${g.x},${g.z}) inside playable boundary`
        );
      }

      const sig = `${worldId}:${stage.gates.map((g) => `${g.x},${g.z}`).join('|')}`;
      assert.equal(routeSignatures.has(sig), false, `Stage ${stage.id} must have unique route`);
      routeSignatures.add(sig);
    });

    assert.equal(isLevelUnlocked(stages[0].id, []), true);
    assert.equal(isLevelUnlocked(stages[1].id, []), false);
    assert.equal(getNextLevel(stages[6].id), null);
  }
});

test('world locking: only first world unlocked at start; other 5 unlock via completion OR purchase', () => {
  assert.equal(STARTER_WORLD, 'metro_city');
  assert.equal(WORLD_PRICES.metro_city, 0);

  const initialWorlds = [STARTER_WORLD];
  assert.equal(isWorldUnlocked('metro_city', initialWorlds, []), true);
  for (const worldId of PLAYGROUND_ORDER.slice(1)) {
    assert.equal(
      isWorldUnlocked(worldId, initialWorlds, []),
      false,
      `World ${worldId} must start locked for new players`
    );
    assert.ok(WORLD_PRICES[worldId] > 0, `Locked world ${worldId} must have a CR price`);
  }

  // Completing stages 1..6 of Metro Horizon does NOT unlock Pure Highway yet
  const metroStages = getStagesForWorld('metro_city').map((s) => s.id);
  assert.equal(areAllWorldStagesCompleted('metro_city', metroStages.slice(0, 6)), false);
  assert.equal(isWorldUnlocked('pure_highway', initialWorlds, metroStages.slice(0, 6)), false);

  // Completing all 7 stages of Metro Horizon unlocks Pure Highway automatically (only next world)
  assert.equal(areAllWorldStagesCompleted('metro_city', metroStages), true);
  assert.equal(getNextWorld('metro_city'), 'pure_highway');
  assert.equal(isWorldUnlocked('pure_highway', initialWorlds, metroStages), true);
  assert.equal(isWorldUnlocked('mud_highway', initialWorlds, metroStages), false);

  // Purchasing a later world directly via credits unlocks it even with 0 stages completed
  assert.equal(isWorldUnlocked('desert_oasis', [STARTER_WORLD, 'desert_oasis'], []), true);
});

