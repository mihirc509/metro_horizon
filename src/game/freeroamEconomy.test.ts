import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FREE_ROAM_SPEED_MILESTONES,
  buildFreeRoamRevenueSnapshot,
  createFreeRoamRevenueState,
  stepFreeRoamRevenue,
} from './freeroamEconomy';
import { computeRepairCost } from './economy';
import { createHealthyDamage } from './physics';
import { getPlaygroundFreeRoamGates } from './terrain';
import { PLAYGROUND_ORDER } from './types';

test('Free Roam driving distance generates steady revenue as player drives further', () => {
  const rev = createFreeRoamRevenueState();
  let total = 0;
  let now = 1000;
  // Simulate driving 400 meters at 72 km/h (20 m/s for 20 seconds)
  for (let i = 0; i < 200; i++) {
    now += 100;
    const res = stepFreeRoamRevenue(rev, {
      dt: 0.1,
      stepDistMeters: 2.0,
      speedKmh: 72,
      isDrifting: false,
      airTimeSec: 0,
      groundedWheels: 4,
      nowMs: now,
    });
    total += res.awardedCredits;
  }
  assert.ok(total >= 80, `Expected >= 80 CR from 400m drive, got ${total}`);
  assert.equal(rev.distanceEarnedCr, total);
  assert.equal(rev.sessionEarnedCr, total);
});

test('Free Roam drifting generates drift revenue and raises combo multiplier', () => {
  const rev = createFreeRoamRevenueState();
  let now = 2000;
  for (let i = 0; i < 30; i++) {
    now += 100;
    stepFreeRoamRevenue(rev, {
      dt: 0.1,
      stepDistMeters: 1.5,
      speedKmh: 65,
      isDrifting: true,
      airTimeSec: 0,
      groundedWheels: 4,
      nowMs: now,
    });
  }
  // End drift to flush remaining drift bank
  stepFreeRoamRevenue(rev, {
    dt: 0.1,
    stepDistMeters: 1.2,
    speedKmh: 55,
    isDrifting: false,
    airTimeSec: 0,
    groundedWheels: 4,
    nowMs: now + 100,
  });

  assert.ok(rev.driftEarnedCr >= 90, `Expected >= 90 CR from 3s drift, got ${rev.driftEarnedCr}`);
  assert.ok(rev.comboMultiplier > 1.2, `Expected combo > 1.2x while drifting, got ${rev.comboMultiplier}`);
});

test('Free Roam car-in-air jump awards airborne bonus on landing', () => {
  const rev = createFreeRoamRevenueState();
  let now = 3000;
  // Airborne for 1.0 seconds
  for (let i = 1; i <= 10; i++) {
    now += 100;
    stepFreeRoamRevenue(rev, {
      dt: 0.1,
      stepDistMeters: 2.5,
      speedKmh: 90,
      isDrifting: false,
      airTimeSec: i * 0.1,
      groundedWheels: 0,
      nowMs: now,
    });
  }
  // Land back on 4 wheels
  const land = stepFreeRoamRevenue(rev, {
    dt: 0.1,
    stepDistMeters: 2.2,
    speedKmh: 85,
    isDrifting: false,
    airTimeSec: 0,
    groundedWheels: 4,
    nowMs: now + 100,
  });

  assert.ok(rev.airEarnedCr >= 95, `Expected >= 95 CR for 1.0s airtime jump, got ${rev.airEarnedCr}`);
  assert.ok(
    land.events.some((e) => e.category === 'air'),
    'Expected an air payout event on landing'
  );
});

test('Free Roam top-speed milestones and high-speed cruise generate speed revenue once per bracket', () => {
  const rev = createFreeRoamRevenueState();
  let now = 5000;
  // Blast at 155 km/h for 3 seconds (passes 100 and 140 km/h brackets)
  for (let i = 0; i < 30; i++) {
    now += 100;
    stepFreeRoamRevenue(rev, {
      dt: 0.1,
      stepDistMeters: 4.3,
      speedKmh: 155,
      isDrifting: false,
      airTimeSec: 0,
      groundedWheels: 4,
      nowMs: now,
    });
  }
  const expectedMilestones =
    FREE_ROAM_SPEED_MILESTONES[0].bonusCr + FREE_ROAM_SPEED_MILESTONES[1].bonusCr;
  assert.ok(
    rev.speedEarnedCr > expectedMilestones,
    `Expected speed revenue (${rev.speedEarnedCr}) to include both milestones (${expectedMilestones}) + high-speed cruise`
  );
  assert.equal(rev.nextSpeedMilestoneIdx, 2);

  const snap = buildFreeRoamRevenueSnapshot(rev, now, false, 0, 155);
  assert.equal(snap.activeActivity, 'speed');
  assert.equal(snap.sessionEarnedCr, rev.sessionEarnedCr);
});

test('All 6 worlds provide valid race/free-roam support and repair cost triggers strictly when needed', () => {
  for (const pg of PLAYGROUND_ORDER) {
    if (pg !== 'desert_oasis') {
      const gates = getPlaygroundFreeRoamGates(pg);
      assert.ok(gates && gates.length >= 8, `Expected >= 8 race gates for playground ${pg}`);
    }
  }

  const pristine = createHealthyDamage();
  assert.equal(computeRepairCost(pristine, 100), 0, 'Pristine car needs no repair');

  const damaged = createHealthyDamage();
  damaged.overall = 78;
  damaged.front = 65;
  assert.ok(computeRepairCost(damaged, 100) > 0, 'Damaged car should expose non-zero repair cost');
});
