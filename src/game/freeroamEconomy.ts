import type { FreeRoamRevenueSnapshot } from './types';

export interface FreeRoamTickInput {
  dt: number;
  stepDistMeters: number;
  speedKmh: number;
  isDrifting: boolean;
  airTimeSec: number;
  groundedWheels: number;
  nowMs: number;
}

export interface FreeRoamPayoutEvent {
  amount: number;
  label: string;
  category: 'drive' | 'drift' | 'air' | 'speed';
}

export interface FreeRoamRevenueState {
  sessionEarnedCr: number;
  distanceEarnedCr: number;
  driftEarnedCr: number;
  airEarnedCr: number;
  speedEarnedCr: number;
  comboMultiplier: number;
  comboTimerSec: number;
  // Continuous unbanked fractional accumulators
  distBankAccum: number;
  driftBankAccum: number;
  speedBankAccum: number;
  // Air jump tracking
  peakAirThisJump: number;
  wasAirborne: boolean;
  // Top speed milestone tracking (highest bracket index achieved this session)
  nextSpeedMilestoneIdx: number;
  // Live callout banner
  recentEvent: {
    label: string;
    amount: number;
    category: 'drive' | 'drift' | 'air' | 'speed';
    timestamp: number;
  } | null;
}

export const FREE_ROAM_SPEED_MILESTONES: { speedKmh: number; bonusCr: number }[] = [
  { speedKmh: 100, bonusCr: 100 },
  { speedKmh: 140, bonusCr: 175 },
  { speedKmh: 180, bonusCr: 250 },
  { speedKmh: 220, bonusCr: 350 },
  { speedKmh: 260, bonusCr: 500 },
  { speedKmh: 300, bonusCr: 750 },
];

export const FREE_ROAM_DRIVE_CR_PER_METER = 0.22; // ~220 CR per km driven at base speed
export const FREE_ROAM_DRIFT_CR_PER_SEC = 26; // Base CR/sec while drifting
export const FREE_ROAM_AIR_MIN_SEC = 0.32; // Minimum airtime for jump payout
export const FREE_ROAM_AIR_CR_PER_SEC = 68; // Base CR/sec of airtime
export const FREE_ROAM_HIGH_SPEED_THRESHOLD_KMH = 105;
export const FREE_ROAM_HIGH_SPEED_CR_PER_SEC = 16;

const DRIVE_PAYOUT_CHUNK = 10;
const DRIFT_PAYOUT_CHUNK = 15;
const SPEED_PAYOUT_CHUNK = 15;
const COMBO_DECAY_SEC = 3.8;
const EVENT_DISPLAY_MS = 2600;

export function createFreeRoamRevenueState(): FreeRoamRevenueState {
  return {
    sessionEarnedCr: 0,
    distanceEarnedCr: 0,
    driftEarnedCr: 0,
    airEarnedCr: 0,
    speedEarnedCr: 0,
    comboMultiplier: 1,
    comboTimerSec: 0,
    distBankAccum: 0,
    driftBankAccum: 0,
    speedBankAccum: 0,
    peakAirThisJump: 0,
    wasAirborne: false,
    nextSpeedMilestoneIdx: 0,
    recentEvent: null,
  };
}

/**
 * Pure deterministic Free Roam revenue engine.
 * Rewards driving distance, drifting, airtime jumps, high-speed runs, and top-speed milestones.
 * Returns total integer credits newly awarded on this tick plus individual events.
 */
export function stepFreeRoamRevenue(
  rev: FreeRoamRevenueState,
  input: FreeRoamTickInput
): { awardedCredits: number; events: FreeRoamPayoutEvent[] } {
  const dt = Math.max(0, Math.min(0.1, input.dt));
  const speed = Math.max(0, input.speedKmh);
  const events: FreeRoamPayoutEvent[] = [];
  let awardedCredits = 0;

  let performedStuntThisStep = false;

  // 1. Combo multiplier progression when drifting, soaring, or blasting at high speed
  const highSpeed = speed >= FREE_ROAM_HIGH_SPEED_THRESHOLD_KMH;
  const activeDrift = input.isDrifting && speed >= 22;
  const activeAir = input.airTimeSec >= 0.2;

  if (activeDrift || activeAir || highSpeed) {
    performedStuntThisStep = true;
    const gainRate = (activeDrift ? 0.22 : 0) + (activeAir ? 0.3 : 0) + (highSpeed ? 0.1 : 0);
    rev.comboMultiplier = Math.min(3.0, rev.comboMultiplier + gainRate * dt);
    rev.comboTimerSec = COMBO_DECAY_SEC;
  } else if (rev.comboTimerSec > 0) {
    rev.comboTimerSec = Math.max(0, rev.comboTimerSec - dt);
    if (rev.comboTimerSec === 0) {
      rev.comboMultiplier = Math.max(1, rev.comboMultiplier - 0.85 * dt);
    }
  } else {
    rev.comboMultiplier = Math.max(1, rev.comboMultiplier - 0.85 * dt);
  }

  const mult = Number(rev.comboMultiplier.toFixed(2));

  const recordPayout = (
    amount: number,
    category: 'drive' | 'drift' | 'air' | 'speed',
    label: string,
    preferHighlight: boolean
  ) => {
    const clean = Math.max(1, Math.round(amount));
    awardedCredits += clean;
    rev.sessionEarnedCr += clean;
    if (category === 'drive') rev.distanceEarnedCr += clean;
    else if (category === 'drift') rev.driftEarnedCr += clean;
    else if (category === 'air') rev.airEarnedCr += clean;
    else rev.speedEarnedCr += clean;

    events.push({ amount: clean, label, category });
    // Keep exciting stunt/milestone highlights from being overwritten immediately by a routine drive tick
    const currentIsMinorDrive =
      !rev.recentEvent ||
      rev.recentEvent.category === 'drive' ||
      input.nowMs - rev.recentEvent.timestamp > 1200;
    if (preferHighlight || currentIsMinorDrive) {
      rev.recentEvent = {
        label,
        amount: clean,
        category,
        timestamp: input.nowMs,
      };
    }
  };

  // 2. Driving Distance Revenue (scales gently with speed + combo)
  if (input.stepDistMeters > 0 && input.stepDistMeters < 15 && speed > 5) {
    const speedFactor = 1 + Math.min(0.8, speed / 180);
    rev.distBankAccum += input.stepDistMeters * FREE_ROAM_DRIVE_CR_PER_METER * speedFactor * Math.min(2.0, mult);
    if (rev.distBankAccum >= DRIVE_PAYOUT_CHUNK) {
      const payout = Math.floor(rev.distBankAccum / DRIVE_PAYOUT_CHUNK) * DRIVE_PAYOUT_CHUNK;
      rev.distBankAccum -= payout;
      recordPayout(payout, 'drive', 'Drive Bonus', false);
    }
  }

  // 3. Drift Revenue (continuous stream while drifting sideways)
  if (activeDrift) {
    const driftSpeedScale = 0.65 + Math.min(1.5, speed / 80);
    rev.driftBankAccum += FREE_ROAM_DRIFT_CR_PER_SEC * driftSpeedScale * mult * dt;
    if (rev.driftBankAccum >= DRIFT_PAYOUT_CHUNK) {
      const payout = Math.floor(rev.driftBankAccum / DRIFT_PAYOUT_CHUNK) * DRIFT_PAYOUT_CHUNK;
      rev.driftBankAccum -= payout;
      recordPayout(payout, 'drift', 'Drift Bonus', true);
    }
  } else if (rev.driftBankAccum >= 5) {
    // Bank any remaining drift earnings when finishing a slide
    const payout = Math.round(rev.driftBankAccum);
    rev.driftBankAccum = 0;
    recordPayout(payout, 'drift', 'Drift Bonus', true);
  }

  // 4. Car in Air / Jump Revenue (tracks peak airtime & pays out cleanly on landing)
  if (input.airTimeSec >= 0.15) {
    rev.wasAirborne = true;
    if (input.airTimeSec > rev.peakAirThisJump) {
      rev.peakAirThisJump = input.airTimeSec;
    }
  } else if (rev.wasAirborne && input.groundedWheels > 0) {
    const jumpSec = rev.peakAirThisJump;
    rev.wasAirborne = false;
    rev.peakAirThisJump = 0;
    if (jumpSec >= FREE_ROAM_AIR_MIN_SEC) {
      // Nonlinear reward: big jumps pay significantly more
      const jumpBonus = Math.round(
        (jumpSec * FREE_ROAM_AIR_CR_PER_SEC + jumpSec * jumpSec * 32) * mult
      );
      recordPayout(jumpBonus, 'air', `Air Time ${jumpSec.toFixed(1)}s`, true);
    }
  }

  // 5. High-Speed Cruise Revenue & Top Speed Milestones
  if (highSpeed) {
    const excessRatio = (speed - FREE_ROAM_HIGH_SPEED_THRESHOLD_KMH) / 70;
    const rate = FREE_ROAM_HIGH_SPEED_CR_PER_SEC * (1 + Math.min(2.2, excessRatio)) * mult;
    rev.speedBankAccum += rate * dt;
    if (rev.speedBankAccum >= SPEED_PAYOUT_CHUNK) {
      const payout = Math.floor(rev.speedBankAccum / SPEED_PAYOUT_CHUNK) * SPEED_PAYOUT_CHUNK;
      rev.speedBankAccum -= payout;
      recordPayout(payout, 'speed', 'Top Speed Run', true);
    }
  }

  while (
    rev.nextSpeedMilestoneIdx < FREE_ROAM_SPEED_MILESTONES.length &&
    speed >= FREE_ROAM_SPEED_MILESTONES[rev.nextSpeedMilestoneIdx].speedKmh
  ) {
    const ms = FREE_ROAM_SPEED_MILESTONES[rev.nextSpeedMilestoneIdx];
    rev.nextSpeedMilestoneIdx++;
    recordPayout(ms.bonusCr, 'speed', `Speed ${ms.speedKmh} km/h!`, true);
  }

  // Expire stale event callout
  if (rev.recentEvent && input.nowMs - rev.recentEvent.timestamp > EVENT_DISPLAY_MS && !performedStuntThisStep) {
    rev.recentEvent = null;
  }

  return { awardedCredits, events };
}

export function buildFreeRoamRevenueSnapshot(
  rev: FreeRoamRevenueState,
  nowMs: number,
  isDrifting: boolean,
  airTimeSec: number,
  speedKmh: number
): FreeRoamRevenueSnapshot {
  const activeEvent =
    rev.recentEvent && nowMs - rev.recentEvent.timestamp <= EVENT_DISPLAY_MS
      ? {
          label: rev.recentEvent.label,
          amount: rev.recentEvent.amount,
          category: rev.recentEvent.category,
        }
      : null;

  let activeActivity: FreeRoamRevenueSnapshot['activeActivity'] = null;
  if (airTimeSec >= 0.25) activeActivity = 'air';
  else if (isDrifting && speedKmh >= 22) activeActivity = 'drift';
  else if (speedKmh >= FREE_ROAM_HIGH_SPEED_THRESHOLD_KMH) activeActivity = 'speed';

  return {
    sessionEarnedCr: rev.sessionEarnedCr,
    distanceEarnedCr: rev.distanceEarnedCr,
    driftEarnedCr: rev.driftEarnedCr,
    airEarnedCr: rev.airEarnedCr,
    speedEarnedCr: rev.speedEarnedCr,
    comboMultiplier: Number(rev.comboMultiplier.toFixed(1)),
    activeActivity,
    recentEvent: activeEvent,
  };
}
