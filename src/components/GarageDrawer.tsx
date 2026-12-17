import {
  Camera,
  Car,
  Check,
  Coins,
  Gauge,
  Lock,
  Palette,
  Play,
  RotateCcw,
  Shield,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  CUSTOM_PAINT_PRICE,
  ENGINE_STAGE_PRICES,
  SUSPENSION_STAGE_PRICES,
  TIRE_COMPOUND_PRICES,
  VEHICLE_PRICES,
  WHEEL_FINISH_PRICES,
  WHEEL_STYLE_PRICES,
  computeRepairCost,
  formatVehiclePrice,
  hasOwnedUpgrade,
  type OwnedUpgradesMap,
} from '../game/economy';
import type { LevelDefinition } from '../game/levels';
import { computeVehicleStats } from '../game/physics';
import {
  TIRE_COMPOUNDS,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
  WHEEL_FINISHES,
  WHEEL_STYLES,
  type CameraMode,
  type DamageState,
  type VehicleId,
  type VehicleTuning,
} from '../game/types';

export type GarageCameraPreset = 'hero' | 'front' | 'side' | 'rear' | 'cockpit';

interface GarageDrawerProps {
  vehicleId: VehicleId;
  tuning: VehicleTuning;
  damage: DamageState;
  fuelPct: number;
  credits: number;
  isUnlocked: boolean;
  unlockedVehicles: VehicleId[];
  ownedUpgrades: OwnedUpgradesMap;
  activeLevel: LevelDefinition;
  cameraMode: CameraMode;
  onSelectVehicle: (id: VehicleId) => void;
  onBuyVehicle: (id: VehicleId) => boolean;
  onPurchaseUpgrade: (
    items: { key: string; cost: number; label: string }[],
    tuningPatch: Partial<VehicleTuning>
  ) => boolean;
  onUpdateTuning: (next: VehicleTuning) => void;
  onSetCameraPreset: (preset: GarageCameraPreset) => void;
  onResetTuning: () => void;
  onRepair: () => void;
  onClose: () => void;
}

const ENGINE_STAGES: { stage: 1 | 2 | 3; name: string; boost: string }[] = [
  { stage: 1, name: 'Stock', boost: 'Base' },
  { stage: 2, name: 'Sport', boost: '+16%' },
  { stage: 3, name: 'Race', boost: '+32%' },
];

const SUSPENSION_STAGES: { stage: 1 | 2 | 3; name: string; boost: string }[] = [
  { stage: 1, name: 'Factory', boost: 'Base' },
  { stage: 2, name: 'Sport', boost: '+15%' },
  { stage: 3, name: 'Pro', boost: '+30%' },
];

export function GarageDrawer({
  vehicleId,
  tuning,
  damage,
  fuelPct,
  credits,
  isUnlocked,
  unlockedVehicles,
  ownedUpgrades,
  cameraMode,
  onSelectVehicle,
  onBuyVehicle,
  onPurchaseUpgrade,
  onSetCameraPreset,
  onResetTuning,
  onRepair,
  onClose,
}: GarageDrawerProps) {
  const [tab, setTab] = useState<'vehicle' | 'upgrades' | 'style'>('vehicle');

  const spec = VEHICLE_SPECS[vehicleId];
  const stats = computeVehicleStats(vehicleId, tuning);
  const repairCost = computeRepairCost(damage, fuelPct);
  const vehiclePrice = VEHICLE_PRICES[vehicleId];
  const isCockpitView = cameraMode === 'cockpit';

  const activePaint =
    spec.paintOptions.find((p) => p.hex.toLowerCase() === tuning.paintHex.toLowerCase()) ??
    spec.paintOptions[0];

  const renderPriceBadge = (owned: boolean, cost: number, active: boolean) => {
    if (owned || cost <= 0) {
      return (
        <span
          className={`font-mono-tech text-[10px] font-bold ${
            active ? 'text-[#090c12]' : 'text-[#34d399]'
          }`}
        >
          {cost <= 0 ? 'STD' : 'OWNED'}
        </span>
      );
    }
    return (
      <span
        className={`font-mono-tech text-[10px] font-bold ${
          active ? 'text-[#090c12]' : 'text-[#fbbf24]'
        }`}
      >
        {cost.toLocaleString()}
      </span>
    );
  };

  return (
    <div className="fixed inset-x-0 bottom-2 sm:bottom-4 z-30 flex justify-center px-2.5 sm:px-6 pointer-events-none">
      <div
        role="dialog"
        aria-label="Vehicle Garage"
        className="w-full max-w-[920px] rounded-2xl pointer-events-auto overflow-hidden atelier-surface"
      >
        {/* Luxury Atelier Header */}
        <div
          className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2 border-b border-amber-500/20"
          style={{
            background:
              'linear-gradient(90deg, rgba(245,158,11,0.08) 0%, rgba(15,20,29,0.4) 55%, rgba(245,158,11,0.06) 100%)',
          }}
        >
          <div className="flex items-center gap-1 p-0.5 rounded-xl bg-black/40 border border-white/10 min-w-0">
            {(
              [
                { id: 'vehicle', label: 'Garage', icon: Car },
                { id: 'upgrades', label: 'Tune', icon: Gauge },
                { id: 'style', label: 'Paint & Rims', icon: Palette },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-garage-tab={t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-display font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    tab === t.id
                      ? 'bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#090c12] shadow'
                      : 'text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div
              className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 font-mono-tech text-[11px] sm:text-xs font-bold text-[#fbbf24] flex items-center gap-1.5 tabular-nums whitespace-nowrap"
              data-testid="garage-credits"
            >
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span>{credits.toLocaleString()}</span>
            </div>

            {repairCost > 0 && (
              <button
                type="button"
                onClick={onRepair}
                data-testid="garage-field-repair"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  credits >= repairCost
                    ? 'bg-[#10b981] hover:bg-[#34d399] text-[#042f2e]'
                    : 'bg-white/10 text-[#fca5a5] border border-red-400/40'
                }`}
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span>{repairCost.toLocaleString()}</span>
              </button>
            )}

            <button
              type="button"
              data-garage-cam={isCockpitView ? 'hero' : 'cockpit'}
              aria-label={isCockpitView ? 'Exterior View' : 'Inside View'}
              title={isCockpitView ? 'Exterior View' : 'Inside View'}
              onClick={() => onSetCameraPreset(isCockpitView ? 'hero' : 'cockpit')}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                isCockpitView
                  ? 'bg-[#f59e0b] text-[#090c12]'
                  : 'bg-white/5 text-[#cbd5e1] hover:text-white hover:bg-white/12'
              }`}
            >
              <Camera className="w-4 h-4" />
            </button>

            {isUnlocked && tab !== 'vehicle' && (
              <button
                type="button"
                onClick={onResetTuning}
                aria-label="Reset Stock"
                title="Reset Stock"
                className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-[#94a3b8] hover:text-white hover:bg-white/12 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              aria-label="Close Garage"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94a3b8] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Luxury Two-Zone Configurator Body */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_230px] divide-y md:divide-y-0 md:divide-x divide-amber-500/15">
          <div className="p-3 sm:p-4 max-h-[30vh] sm:max-h-[246px] landscape-garage-body overflow-y-auto ui-scroll">
            {tab === 'vehicle' && (
              <div
                className="grid grid-cols-2 lg:grid-cols-3 gap-2"
                data-testid="garage-fleet-grid"
              >
                {VEHICLE_ORDER.map((id) => {
                  const v = VEHICLE_SPECS[id];
                  const active = id === vehicleId;
                  const owned = unlockedVehicles.includes(id);
                  const price = VEHICLE_PRICES[id];
                  const swatch = v.defaultTuning.paintHex;
                  return (
                    <button
                      key={id}
                      type="button"
                      data-garage-vehicle={id}
                      onClick={() => onSelectVehicle(id)}
                      className={`group relative text-left px-2.5 sm:px-3 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 overflow-hidden ${
                        active
                          ? 'bg-gradient-to-br from-amber-500/20 to-amber-500/5 border-[#f59e0b]'
                          : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-6 rounded-full shrink-0 border border-white/20"
                          style={{ backgroundColor: swatch }}
                        />
                        <span className="font-display font-bold text-xs sm:text-[13px] text-[#f8fafc] leading-tight">
                          {v.shortName}
                        </span>
                      </div>
                      {owned ? (
                        <span
                          className={`font-mono-tech text-[10px] font-bold flex items-center gap-0.5 shrink-0 ${
                            active ? 'text-[#fbbf24]' : 'text-[#34d399]'
                          }`}
                        >
                          {active ? <Check className="w-3.5 h-3.5" /> : 'OWNED'}
                        </span>
                      ) : (
                        <span
                          className="font-mono-tech text-[10px] font-bold text-[#fbbf24] flex items-center gap-0.5 shrink-0 tabular-nums"
                          data-testid={`garage-price-badge-${id}`}
                        >
                          <Lock className="w-3 h-3" />
                          {formatVehiclePrice(price)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'upgrades' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Engine */}
                <div className="p-2 rounded-xl bg-white/[0.025] border border-white/8">
                  <div className="text-[11px] font-display font-bold text-[#fbbf24] mb-1.5 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" />
                    Engine
                  </div>
                  <div className="space-y-1">
                    {ENGINE_STAGES.map((st) => {
                      const cost = ENGINE_STAGE_PRICES[st.stage];
                      const key = `engine:${st.stage}`;
                      const owned = hasOwnedUpgrade(ownedUpgrades, vehicleId, key, cost);
                      const active = tuning.engineStage === st.stage;
                      return (
                        <button
                          key={st.stage}
                          type="button"
                          data-engine-stage={st.stage}
                          onClick={() =>
                            onPurchaseUpgrade(
                              [{ key, cost, label: `${st.name} Engine` }],
                              { engineStage: st.stage }
                            )
                          }
                          className={`w-full px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#f59e0b] text-[#090c12]'
                              : 'bg-white/[0.04] hover:bg-white/[0.1] text-[#f8fafc]'
                          }`}
                        >
                          <span className="text-xs font-semibold">
                            {st.name}{' '}
                            <span className="font-mono-tech text-[10px] opacity-75">{st.boost}</span>
                          </span>
                          {renderPriceBadge(owned, cost, active)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Suspension */}
                <div className="p-2 rounded-xl bg-white/[0.025] border border-white/8">
                  <div className="text-[11px] font-display font-bold text-[#fbbf24] mb-1.5 flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5" />
                    Suspension
                  </div>
                  <div className="space-y-1">
                    {SUSPENSION_STAGES.map((st) => {
                      const cost = SUSPENSION_STAGE_PRICES[st.stage];
                      const key = `susp:${st.stage}`;
                      const owned = hasOwnedUpgrade(ownedUpgrades, vehicleId, key, cost);
                      const active = tuning.suspensionStage === st.stage;
                      return (
                        <button
                          key={st.stage}
                          type="button"
                          data-suspension-stage={st.stage}
                          onClick={() =>
                            onPurchaseUpgrade(
                              [{ key, cost, label: `${st.name} Suspension` }],
                              { suspensionStage: st.stage }
                            )
                          }
                          className={`w-full px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#f59e0b] text-[#090c12]'
                              : 'bg-white/[0.04] hover:bg-white/[0.1] text-[#f8fafc]'
                          }`}
                        >
                          <span className="text-xs font-semibold">
                            {st.name}{' '}
                            <span className="font-mono-tech text-[10px] opacity-75">{st.boost}</span>
                          </span>
                          {renderPriceBadge(owned, cost, active)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tires */}
                <div className="p-2 rounded-xl bg-white/[0.025] border border-white/8">
                  <div className="text-[11px] font-display font-bold text-[#fbbf24] mb-1.5 flex items-center gap-1">
                    <Gauge className="w-3.5 h-3.5" />
                    Tires
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-1 gap-1">
                    {TIRE_COMPOUNDS.map((tc) => {
                      const cost = TIRE_COMPOUND_PRICES[tc.id];
                      const key = `tire:${tc.id}`;
                      const owned = hasOwnedUpgrade(ownedUpgrades, vehicleId, key, cost);
                      const active = tuning.tireCompound === tc.id;
                      return (
                        <button
                          key={tc.id}
                          type="button"
                          data-tire-compound={tc.id}
                          onClick={() =>
                            onPurchaseUpgrade(
                              [{ key, cost, label: tc.name }],
                              { tireCompound: tc.id }
                            )
                          }
                          className={`w-full px-2.5 py-1 rounded-lg text-left transition-colors cursor-pointer flex items-center justify-between gap-1 ${
                            active
                              ? 'bg-[#f59e0b] text-[#090c12]'
                              : 'bg-white/[0.04] hover:bg-white/[0.1] text-[#f8fafc]'
                          }`}
                        >
                          <span className="text-[11px] font-semibold truncate">{tc.name}</span>
                          {renderPriceBadge(owned, cost, active)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'style' && (
              <div className="space-y-3">
                {/* Tactile Paint & Rim Finish Swatches */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-2.5 rounded-xl bg-white/[0.025] border border-white/8">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-display font-bold text-[#fbbf24]">Body Paint</span>
                      <span className="font-mono-tech text-[10px] text-[#94a3b8]">
                        {activePaint.name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {spec.paintOptions.map((opt) => {
                        const active = tuning.paintHex.toLowerCase() === opt.hex.toLowerCase();
                        const key = `paint:${opt.hex.toLowerCase()}`;
                        return (
                          <button
                            key={opt.name}
                            type="button"
                            aria-label={`Paint ${opt.name}`}
                            title={opt.name}
                            onClick={() =>
                              onPurchaseUpgrade(
                                [{ key, cost: CUSTOM_PAINT_PRICE, label: `${opt.name} Paint` }],
                                { paintHex: opt.hex }
                              )
                            }
                            className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                              active
                                ? 'ring-2 ring-[#f59e0b] ring-offset-2 ring-offset-[#090c12] scale-110'
                                : 'border border-white/25 hover:scale-105'
                            }`}
                            style={{ backgroundColor: opt.hex }}
                          >
                            {active && (
                              <Check className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/[0.025] border border-white/8">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-display font-bold text-[#fbbf24]">Rim Finish</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      {WHEEL_FINISHES.map((fin) => {
                        const active = tuning.wheelFinish === fin.id;
                        const cost = WHEEL_FINISH_PRICES[fin.id];
                        const key = `wfinish:${fin.id}`;
                        return (
                          <button
                            key={fin.id}
                            type="button"
                            data-wheel-finish={fin.id}
                            aria-label={`Rim finish ${fin.name}`}
                            title={fin.name}
                            onClick={() =>
                              onPurchaseUpgrade(
                                [{ key, cost, label: fin.name }],
                                { wheelFinish: fin.id }
                              )
                            }
                            className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                              active
                                ? 'ring-2 ring-[#f59e0b] ring-offset-2 ring-offset-[#090c12] scale-110'
                                : 'border border-white/25 hover:scale-105'
                            }`}
                            style={{ backgroundColor: fin.hex }}
                          >
                            {active && (
                              <Check className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Wheels Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {WHEEL_STYLES.map((style) => {
                    const active = tuning.wheelStyle === style.id;
                    const cost = WHEEL_STYLE_PRICES[style.id];
                    const key = `wstyle:${style.id}`;
                    const owned = hasOwnedUpgrade(ownedUpgrades, vehicleId, key, cost);
                    return (
                      <button
                        key={style.id}
                        type="button"
                        data-wheel-style={style.id}
                        onClick={() =>
                          onPurchaseUpgrade(
                            [{ key, cost, label: style.name }],
                            { wheelStyle: style.id }
                          )
                        }
                        className={`px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer flex flex-col justify-between gap-1 ${
                          active
                            ? 'bg-[#f59e0b] text-[#090c12]'
                            : 'bg-white/[0.04] hover:bg-white/[0.09] text-[#f8fafc] border border-white/10'
                        }`}
                      >
                        <span className="text-[11px] font-bold truncate">{style.name}</span>
                        {renderPriceBadge(owned, cost, active)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Luxury Spec Summary + Primary Action */}
          <aside
            className="p-3 sm:p-4 flex flex-col justify-between gap-2.5 bg-black/30"
            data-testid="garage-vehicle-stats"
          >
            <div>
              <div className="flex items-center justify-between gap-2 md:block">
                <div className="font-display font-extrabold text-sm sm:text-base text-[#f8fafc] leading-tight truncate">
                  {spec.name}
                </div>
                <div className="md:hidden font-mono-tech text-[11px] text-[#fbbf24] tabular-nums shrink-0">
                  {stats.topSpeedKmh} km/h · {stats.powerHp} HP
                </div>
              </div>

              <div className="hidden md:block space-y-2 mt-3">
                {[
                  {
                    label: 'Speed',
                    display: `${stats.topSpeedKmh}`,
                    pct: Math.min(1, stats.topSpeedKmh / 340),
                    testId: undefined,
                  },
                  {
                    label: 'Power',
                    display: `${stats.powerHp} HP`,
                    pct: Math.min(1, stats.powerHp / 1050),
                    testId: 'stat-power-hp',
                  },
                  {
                    label: 'Grip',
                    display: `${stats.handlingScore}`,
                    pct: Math.min(1, stats.handlingScore / 100),
                    testId: undefined,
                  },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#94a3b8]">{m.label}</span>
                      <span
                        className="font-mono-tech text-[#f8fafc] font-bold tabular-nums"
                        data-testid={m.testId}
                      >
                        {m.display}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#d97706] to-[#fbbf24] origin-left transition-transform duration-150"
                        style={{ transform: `scaleX(${m.pct})` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {!isUnlocked ? (
              <button
                type="button"
                data-testid="garage-buy-vehicle-btn"
                onClick={() => onBuyVehicle(vehicleId)}
                className={`w-full py-2.5 px-4 rounded-xl font-display text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
                  credits >= vehiclePrice
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#090c12]'
                    : 'bg-white/10 text-[#fca5a5] border border-red-400/40'
                }`}
              >
                <Lock className="w-4 h-4 shrink-0" />
                Unlock · {formatVehiclePrice(vehiclePrice)}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] hover:brightness-105 text-[#090c12] font-display text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap shadow-lg"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                Drive
              </button>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
