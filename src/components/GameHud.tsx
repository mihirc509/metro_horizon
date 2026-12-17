import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Coins,
  Flag,
  Flame,
  Gauge,
  Globe,
  Lightbulb,
  Maximize2,
  Megaphone,
  Minimize2,
  Pause,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import { getLevelById } from '../game/levels';
import {
  CLIMB_ROAD_WAYPOINTS,
  GLACIER_LAKE_CENTER,
  HIGHWAY_SPLINE,
  HILL_CLIMB_SPLINE,
  ICE_PASS_SPLINE,
  JEBEL_SUMMIT,
  LANDMARKS,
  MOUNTAIN_ROAD_SPLINE,
  MUD_HWY_SPINE,
  PLAYABLE_RADIUS,
  PURE_HWY_LOOP,
  PURE_HWY_SPINE,
  REPAIR_BAY,
} from '../game/terrain';
import {
  PLAYGROUND_SPECS,
  type HudSnapshot,
  type SurfaceType,
  type TurnSignalMode,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  isTouchDevice: boolean;
  isFullscreen: boolean;
  activeDrawer: 'none' | 'garage' | 'worlds' | 'weather' | 'audio';
  toastMessage: string | null;
  onToggleDrawer: (drawer: 'garage' | 'worlds' | 'weather' | 'audio') => void;
  onToggleFullscreen: () => void;
  onRecoverRollover: () => void;
  onRepair: () => void;
  onHorn: (active: boolean) => void;
  onCycleWipers: () => void;
  onSetTurnSignal: (mode: TurnSignalMode) => void;
  onCycleHeadlights: () => void;
  onCycleCamera: () => void;
  onToggleTransmission: () => void;
  onShiftGear: (dir: 'up' | 'down') => void;
  onPause: () => void;
  onToggleMute: () => void;
  onTouchControl: (
    field: 'throttle' | 'brake' | 'steer' | 'handbrake' | 'boost',
    value: number | boolean
  ) => void;
}

function integrityColor(val: number): string {
  if (val >= 75) return '#34d399';
  if (val >= 42) return '#f59e0b';
  return '#ef4444';
}

function surfaceLabel(s: SurfaceType): string {
  switch (s) {
    case 'soft_sand':
      return 'Sand';
    case 'compacted_sand':
      return 'Hard Sand';
    case 'gravel':
      return 'Gravel';
    case 'rock':
      return 'Rock';
    case 'wet_sand':
      return 'Wet Sand';
    case 'asphalt':
      return 'Asphalt';
    case 'mud':
      return 'Mud';
    case 'ice':
      return 'Ice';
    case 'snow':
      return 'Snow';
  }
}

function formatRaceTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

const toMapCoord = (v: number) => 50 + (v / PLAYABLE_RADIUS) * 42;
const HIGHWAY_POLY = HIGHWAY_SPLINE.map((p) => `${toMapCoord(p[0]).toFixed(1)},${toMapCoord(p[1]).toFixed(1)}`).join(' ');
const MOUNTAIN_POLY = MOUNTAIN_ROAD_SPLINE.map((p) => `${toMapCoord(p[0]).toFixed(1)},${toMapCoord(p[1]).toFixed(1)}`).join(' ');
const CLIMB_POLY = CLIMB_ROAD_WAYPOINTS.map((p) => `${toMapCoord(p[0]).toFixed(1)},${toMapCoord(p[1]).toFixed(1)}`).join(' ');
const PURE_HWY_SPINE_POLY = PURE_HWY_SPINE.map((p) => `${toMapCoord(p[0]).toFixed(1)},${toMapCoord(p[1]).toFixed(1)}`).join(' ');
const PURE_HWY_LOOP_POLY = PURE_HWY_LOOP.map((p) => `${toMapCoord(p[0]).toFixed(1)},${toMapCoord(p[1]).toFixed(1)}`).join(' ');
const MUD_HWY_POLY = MUD_HWY_SPINE.map((p) => `${toMapCoord(p[0]).toFixed(1)},${toMapCoord(p[1]).toFixed(1)}`).join(' ');
const HILL_CLIMB_POLY = HILL_CLIMB_SPLINE.map((p) => `${toMapCoord(p[0]).toFixed(1)},${toMapCoord(p[1]).toFixed(1)}`).join(' ');
const ICE_PASS_POLY = ICE_PASS_SPLINE.map((p) => `${toMapCoord(p[0]).toFixed(1)},${toMapCoord(p[1]).toFixed(1)}`).join(' ');

export function GameHud({
  hud,
  muted,
  isTouchDevice,
  isFullscreen,
  activeDrawer,
  toastMessage,
  onToggleDrawer,
  onToggleFullscreen,
  onRecoverRollover,
  onRepair,
  onHorn,
  onCycleWipers,
  onSetTurnSignal,
  onCycleHeadlights,
  onCycleCamera,
  onToggleTransmission,
  onShiftGear,
  onPause,
  onToggleMute,
  onTouchControl,
}: GameHudProps) {
  const [cabinControlsOpen, setCabinControlsOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);

  const levelGates = getLevelById(hud.levelId).gates;
  const rpmPct = Math.min(100, Math.max(0, ((hud.rpm - 750) / 6050) * 100));
  const gearLabel = hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : String(hud.gear);
  const shiftLightActive =
    hud.transmissionMode === 'manual' && rpmPct > 84 && hud.gear >= 1 && hud.gear < 6;

  const playerMapX = toMapCoord(hud.x);
  const playerMapY = toMapCoord(hud.z);
  const headingDeg = (-hud.yaw * 180) / Math.PI;
  const aiRivals = hud.race.racers.filter((r) => !r.isPlayer);
  const aiMapX = toMapCoord(hud.race.aiX);
  const aiMapY = toMapCoord(hud.race.aiZ);
  const aiHeadingDeg = (-hud.race.aiYaw * 180) / Math.PI;

  const comps = hud.damage.components;
  const coolantColor =
    hud.damage.coolantTempC >= 108
      ? '#ef4444'
      : hud.damage.coolantTempC >= 100
        ? '#f59e0b'
        : '#38bdf8';
  const fuelColor = hud.fuelPct <= 15 ? '#ef4444' : hud.fuelPct <= 30 ? '#f59e0b' : '#34d399';
  const countdownNum =
    hud.race.active && hud.race.countdownSec > 0 ? Math.ceil(hud.race.countdownSec) : 0;

  const leftSignalLit =
    hud.indicatorBlinkOn && (hud.turnSignal === 'left' || hud.turnSignal === 'hazard');
  const rightSignalLit =
    hud.indicatorBlinkOn && (hud.turnSignal === 'right' || hud.turnSignal === 'hazard');

  const [viewportCompact, setViewportCompact] = useState(false);
  useEffect(() => {
    const syncViewport = () => {
      setViewportCompact(window.innerWidth < 1024 || window.innerHeight <= 500);
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  const showTouchControls = isTouchDevice || viewportCompact;

  const bindHold = (
    field: 'throttle' | 'brake' | 'steer' | 'handbrake' | 'boost',
    downVal: number | boolean,
    upVal: number | boolean
  ) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onTouchControl(field, downVal);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onTouchControl(field, upVal);
    },
    onPointerCancel: () => onTouchControl(field, upVal),
  });

  const isWorldDrawerOpen =
    activeDrawer === 'worlds' || activeDrawer === 'weather' || activeDrawer === 'audio';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-4 landscape-compact-pad">
      {/* TOP BAR: Single Row on Desktop AND Mobile Landscape */}
      <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-1.5 sm:gap-3">
        {/* Top-Left: Mini-Map + World & Credits */}
        {activeDrawer === 'none' ? (
          <div
            className="order-1 flex items-center gap-2 px-2 sm:px-3 py-1.5 rounded-xl min-w-0 shrink-0"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.88)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
            data-testid="minimap-panel"
          >
            <svg
              viewBox="0 0 100 100"
              className="w-9 h-9 sm:w-12 sm:h-12 md:w-14 md:h-14 shrink-0 rounded-full overflow-hidden"
              style={{ backgroundColor: 'rgba(18, 23, 32, 0.96)' }}
              aria-label="Route Mini-Map"
            >
              <defs>
                <clipPath id="hud-minimap-clip">
                  <circle cx="50" cy="50" r="43.5" />
                </clipPath>
              </defs>

              <g clipPath="url(#hud-minimap-clip)">
                {hud.playground === 'metro_city' ? (
                  <>
                    <rect x={toMapCoord(132)} y="4" width={96 - toMapCoord(132)} height="92" fill="#0369a1" opacity="0.55" />
                    <rect x={toMapCoord(-86)} y={toMapCoord(-80)} width={toMapCoord(-10) - toMapCoord(-86)} height={toMapCoord(-10) - toMapCoord(-80)} fill="#15803d" opacity="0.58" rx="1.5" />
                    {[-96, 0, 96].map((ax) => (
                      <line key={`ns_${ax}`} x1={toMapCoord(ax)} y1={toMapCoord(-210)} x2={toMapCoord(ax)} y2={toMapCoord(195)} stroke="#64748b" strokeWidth="2.6" />
                    ))}
                    {[-180, -90, 0, 90, 160].map((az) => (
                      <line key={`ew_${az}`} x1={toMapCoord(-155)} y1={toMapCoord(az)} x2={toMapCoord(125)} y2={toMapCoord(az)} stroke="#64748b" strokeWidth="2.2" />
                    ))}
                    <line x1={toMapCoord(0)} y1={toMapCoord(-210)} x2={toMapCoord(0)} y2={toMapCoord(195)} stroke="#fbbf24" strokeWidth="0.6" strokeDasharray="1.8 1.8" />
                  </>
                ) : hud.playground === 'pure_highway' ? (
                  <>
                    <polyline points={PURE_HWY_LOOP_POLY} fill="none" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
                    <polyline points={PURE_HWY_SPINE_POLY} fill="none" stroke="#64748b" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
                    <polyline points={PURE_HWY_SPINE_POLY} fill="none" stroke="#fbbf24" strokeWidth="0.65" strokeDasharray="1.8 1.8" />
                  </>
                ) : hud.playground === 'mud_highway' ? (
                  <>
                    <polyline points={MUD_HWY_POLY} fill="none" stroke="#475569" strokeWidth="3.0" strokeLinecap="round" strokeLinejoin="round" />
                    <polyline points={MUD_HWY_POLY} fill="none" stroke="#fbbf24" strokeWidth="0.6" strokeDasharray="1.8 1.8" />
                    <circle cx="34" cy="36" r="8" fill="#5c4028" opacity="0.55" />
                    <circle cx="68" cy="64" r="9" fill="#5c4028" opacity="0.55" />
                  </>
                ) : hud.playground === 'mountain_climb' ? (
                  <>
                    <polyline points={HILL_CLIMB_POLY} fill="none" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    <polygon
                      points={`${toMapCoord(0)},${toMapCoord(-162) - 3.4} ${toMapCoord(0) + 2.8},${toMapCoord(-162) + 2.2} ${toMapCoord(0) - 2.8},${toMapCoord(-162) + 2.2}`}
                      fill="#ef4444"
                    />
                  </>
                ) : hud.playground === 'ice_mountain' ? (
                  <>
                    <ellipse
                      cx={toMapCoord(GLACIER_LAKE_CENTER.x)}
                      cy={toMapCoord(GLACIER_LAKE_CENTER.z)}
                      rx="11"
                      ry="8.8"
                      fill="#7dd3fc"
                      opacity="0.58"
                    />
                    <polyline points={ICE_PASS_POLY} fill="none" stroke="#e0f2fe" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round" />
                  </>
                ) : (
                  <>
                    <polyline points={HIGHWAY_POLY} fill="none" stroke="#475569" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                    <polyline points={HIGHWAY_POLY} fill="none" stroke="#fbbf24" strokeWidth="0.6" strokeDasharray="1.8 1.8" />
                    <polyline points={MOUNTAIN_POLY} fill="none" stroke="#9ca3af" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    <polyline points={CLIMB_POLY} fill="none" stroke="#ef4444" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    <polygon
                      points={`${toMapCoord(JEBEL_SUMMIT.x)},${toMapCoord(JEBEL_SUMMIT.z) - 3.2} ${toMapCoord(JEBEL_SUMMIT.x) + 2.6},${toMapCoord(JEBEL_SUMMIT.z) + 2} ${toMapCoord(JEBEL_SUMMIT.x) - 2.6},${toMapCoord(JEBEL_SUMMIT.z) + 2}`}
                      fill="#f87171"
                    />
                    <ellipse cx={toMapCoord(122)} cy={toMapCoord(-48)} rx="5.5" ry="4" fill="#0ea5e9" opacity="0.7" />
                  </>
                )}
                {hud.playground !== 'metro_city' && (
                  <circle cx={toMapCoord(REPAIR_BAY.x)} cy={toMapCoord(REPAIR_BAY.z)} r="2.4" fill="#10b981" />
                )}

                {hud.playground === 'desert_oasis' &&
                  LANDMARKS.map((lm) => (
                    <circle key={lm.id} cx={toMapCoord(lm.x)} cy={toMapCoord(lm.z)} r="1.3" fill="rgba(226,232,240,0.45)" />
                  ))}
                {hud.gameMode === 'race' &&
                  levelGates.map((cp, idx) => {
                    const isTarget = idx === hud.nextGateIndex;
                    return (
                      <g key={cp.id}>
                        {isTarget && (
                          <circle
                            cx={toMapCoord(cp.x)}
                            cy={toMapCoord(cp.z)}
                            r="4.5"
                            fill="none"
                            stroke="#fde047"
                            strokeWidth="1.2"
                          />
                        )}
                        <circle
                          cx={toMapCoord(cp.x)}
                          cy={toMapCoord(cp.z)}
                          r={isTarget ? '2.8' : hud.checkpointStates[idx] ? '1.7' : '2.2'}
                          fill={
                            hud.checkpointStates[idx] ? '#10b981' : isTarget ? '#fde047' : '#f59e0b'
                          }
                        />
                      </g>
                    );
                  })}
                {hud.race.active && aiRivals.length > 0 ? (
                  aiRivals.map((r) => (
                    <g
                      key={r.id}
                      transform={`translate(${toMapCoord(r.x)}, ${toMapCoord(r.z)}) rotate(${(-r.yaw * 180) / Math.PI})`}
                    >
                      <polygon
                        points="0,-4.4 3.0,3.2 0,1.4 -3.0,3.2"
                        fill={r.position <= 3 ? '#f97316' : '#ef4444'}
                        stroke="#0b0e14"
                        strokeWidth="0.8"
                      />
                    </g>
                  ))
                ) : hud.race.active ? (
                  <g transform={`translate(${aiMapX}, ${aiMapY}) rotate(${aiHeadingDeg})`}>
                    <polygon points="0,-5 3.4,3.8 0,1.6 -3.4,3.8" fill="#ef4444" stroke="#0b0e14" strokeWidth="0.9" />
                  </g>
                ) : null}
                <g transform={`translate(${playerMapX}, ${playerMapY}) rotate(${headingDeg})`}>
                  <polygon points="0,-5.4 3.6,4 0,1.8 -3.6,4" fill="#f8fafc" stroke="#0b0e14" strokeWidth="0.9" />
                </g>
              </g>

              <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
              <text x="50" y="9.5" textAnchor="middle" fill="#cbd5e1" fontSize="7" fontWeight="700" fontFamily="Oxanium">
                N
              </text>
            </svg>

            <div className="min-w-0 leading-tight">
              <div className="font-display text-[11px] sm:text-xs font-bold text-[#f8fafc] truncate max-w-[96px] sm:max-w-[144px]">
                {PLAYGROUND_SPECS[hud.playground].shortName}
                {hud.gameMode === 'race' ? ` · S${hud.levelNumber}` : ''}
              </div>
              <div className="mt-0.5 flex items-center gap-1 font-mono-tech text-[10px] sm:text-[11px] text-[#fbbf24] font-bold" data-testid="hud-credits">
                <Coins className="w-3 h-3 shrink-0" />
                <span>{hud.credits.toLocaleString()}</span>
              </div>
            </div>
          </div>
        ) : (
          <div />
        )}

        {/* Top-Center: Race Rank + Route Arrow OR Free Roam Live Coins */}
        <div className="order-3 sm:order-2 mx-auto flex flex-col items-center gap-1 min-w-0">
          {activeDrawer === 'none' && hud.race.active && (
            <div
              className="flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-1.5 rounded-xl"
              style={{
                backgroundColor: 'rgba(10, 13, 19, 0.88)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
              }}
              data-testid="direction-hud"
            >
              <div className="flex items-baseline gap-1">
                <Flag className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f59e0b] self-center" />
                <span
                  className={`font-display text-base sm:text-xl font-extrabold leading-none font-mono-tech ${
                    hud.race.playerPosition === 1
                      ? 'text-[#fbbf24]'
                      : hud.race.playerPosition <= 3
                        ? 'text-[#34d399]'
                        : 'text-[#f87171]'
                  }`}
                  data-testid="race-position"
                >
                  P{hud.race.playerPosition}
                </span>
                <span className="text-[10px] sm:text-xs font-mono-tech text-[#94a3b8]">
                  /{hud.race.totalRacers}
                </span>
              </div>

              <div className="w-px h-5 bg-white/15" aria-hidden="true" />

              <div className="flex items-center gap-1.5">
                <div
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.16)',
                    border: '1px solid rgba(251, 191, 36, 0.5)',
                  }}
                  aria-label={`Direction to ${hud.nextGateName}: ${hud.nextGateDistanceM} meters`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-75"
                    style={{ transform: `rotate(${hud.nextGateArrowDeg}deg)` }}
                  >
                    <path
                      d="M12 2.5 L19.5 19.5 L12 15.6 L4.5 19.5 Z"
                      fill="#fbbf24"
                      stroke="#0b0e14"
                      strokeWidth="1.2"
                    />
                  </svg>
                </div>

                <div className="leading-tight font-mono-tech text-[10px] sm:text-[11px]">
                  <span className="text-[#f59e0b] font-bold">
                    {hud.race.playerGateIndex + 1}/{hud.checkpointsTotal}
                  </span>
                  <span className="text-white/25 mx-1">·</span>
                  <span className="font-bold text-[#f8fafc]">{hud.nextGateDistanceM}m</span>
                </div>
              </div>

              <div className="hidden md:block w-px h-5 bg-white/15" aria-hidden="true" />
              <span className="hidden md:inline font-mono-tech text-xs font-bold text-[#f8fafc]" data-testid="race-timer">
                {formatRaceTime(hud.race.elapsedSec)}
              </span>
              <span
                className={`hidden lg:inline font-mono-tech text-[10px] font-semibold ${
                  hud.race.gapMeters >= 0 ? 'text-[#34d399]' : 'text-[#f87171]'
                }`}
                data-testid="ai-distance"
              >
                {hud.race.gapMeters >= 0 ? `+${hud.race.gapMeters}m` : `${hud.race.gapMeters}m`}
              </span>
            </div>
          )}

          {activeDrawer === 'none' && !hud.race.active && (
            <div className="flex flex-col items-center gap-1">
              <div
                className="flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-1.5 rounded-xl"
                style={{
                  backgroundColor: 'rgba(10, 13, 19, 0.88)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                }}
                data-testid="freeroam-revenue-hud"
              >
                <div className="flex items-center gap-1 font-mono-tech">
                  <Coins className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
                  <span
                    className="font-display text-sm sm:text-base font-extrabold text-[#fbbf24] leading-none"
                    data-testid="freeroam-earned-cr"
                  >
                    +{hud.freeRoam.sessionEarnedCr.toLocaleString()}
                  </span>
                  {hud.freeRoam.comboMultiplier >= 1.2 && (
                    <span className="text-[10px] font-extrabold text-[#38bdf8]">
                      x{hud.freeRoam.comboMultiplier.toFixed(1)}
                    </span>
                  )}
                </div>

                <div className="w-px h-4 bg-white/15" aria-hidden="true" />

                <div className="flex items-center gap-2 font-mono-tech text-[10px] sm:text-[11px] text-[#cbd5e1]">
                  <span>{hud.distanceKm.toFixed(1)}km</span>
                  <span className="hidden sm:inline text-[#38bdf8]">
                    D+{hud.freeRoam.driftEarnedCr}
                  </span>
                  <span className="hidden md:inline text-[#fde68a]">
                    A+{hud.freeRoam.airEarnedCr}
                  </span>
                  <span className="hidden sm:inline text-[#f8fafc]">{hud.topSpeedKmh}km/h</span>
                </div>
              </div>

              {hud.freeRoam.recentEvent && (
                <div
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg font-mono-tech text-[10px] font-bold shadow-lg"
                  style={{
                    backgroundColor: 'rgba(10, 13, 19, 0.92)',
                    border: '1px solid rgba(251, 191, 36, 0.5)',
                    color: '#fde68a',
                  }}
                  data-testid="freeroam-bonus-flash"
                >
                  {hud.freeRoam.recentEvent.category === 'drift' ? (
                    <Flame className="w-3 h-3 shrink-0" />
                  ) : hud.freeRoam.recentEvent.category === 'air' ? (
                    <Wind className="w-3 h-3 shrink-0" />
                  ) : hud.freeRoam.recentEvent.category === 'speed' ? (
                    <Gauge className="w-3 h-3 shrink-0" />
                  ) : (
                    <Coins className="w-3 h-3 shrink-0" />
                  )}
                  <span>
                    +{hud.freeRoam.recentEvent.amount} {hud.freeRoam.recentEvent.label}
                  </span>
                </div>
              )}
            </div>
          )}

          {toastMessage && (
            <div
              className="hidden sm:block relative z-40 px-3 py-1 rounded-lg text-[11px] font-semibold text-[#f8fafc]"
              style={{
                backgroundColor: 'rgba(10, 13, 19, 0.94)',
                border: '1px solid rgba(245, 158, 11, 0.5)',
              }}
            >
              {toastMessage}
            </div>
          )}
        </div>

        {/* Top-Right: Clean Visual Action Icons */}
        <div className="order-2 sm:order-3 flex items-center gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            title="Garage (G)"
            aria-label="Garage"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDrawer('garage');
            }}
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeDrawer === 'garage'
                ? 'bg-[#f59e0b] text-[#090c12]'
                : 'text-[#f8fafc] hover:bg-white/15'
            }`}
            style={
              activeDrawer === 'garage'
                ? undefined
                : {
                    backgroundColor: 'rgba(10, 13, 19, 0.88)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                  }
            }
          >
            <Car className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">Garage</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="open-graphics-btn"
            title="Worlds, Weather & Radio (V)"
            aria-label="Worlds Weather and Radio"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDrawer('worlds');
            }}
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isWorldDrawerOpen
                ? 'bg-[#f59e0b] text-[#090c12]'
                : 'text-[#f8fafc] hover:bg-white/15'
            }`}
            style={
              isWorldDrawerOpen
                ? undefined
                : {
                    backgroundColor: 'rgba(10, 13, 19, 0.88)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                  }
            }
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">Worlds</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="cycle-camera-btn"
            aria-label="Switch Camera"
            title="Camera (C)"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl flex items-center justify-center gap-1 text-xs font-semibold text-[#e2e8f0] hover:bg-white/15 transition-colors cursor-pointer"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.88)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline">Camera</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            title={muted ? 'Unmute (M)' : 'Mute (M)'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-[#e2e8f0] hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.88)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-fullscreen-btn"
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-[#e2e8f0] hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.88)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause Game"
            title="Pause (Esc)"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-[#e2e8f0] hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.88)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* MIDDLE: Race Countdown / Rollover Recovery Only */}
      <div className="relative flex-1 flex items-start justify-between my-1 pointer-events-none">
        <div className="flex-1 flex justify-start">
          {hud.race.active && activeDrawer === 'none' && hud.race.racers.length > 0 && (
            <div
              className="hidden lg:flex flex-col gap-0.5 w-[176px] px-2.5 py-2 rounded-xl font-mono-tech text-[11px]"
              style={{
                backgroundColor: 'rgba(10, 13, 19, 0.78)',
                border: '1px solid rgba(255, 255, 255, 0.10)',
              }}
              data-testid="race-standings-strip"
            >
              {hud.race.racers.map((r) => (
                <div
                  key={r.id}
                  className={`flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded ${
                    r.isPlayer
                      ? 'bg-[#f59e0b]/25 text-[#fde68a] font-bold'
                      : r.position <= 3
                        ? 'text-[#e2e8f0]'
                        : 'text-[#94a3b8]'
                  }`}
                >
                  <span className="truncate">
                    <span className={r.position <= 3 ? 'text-[#34d399]' : 'text-[#64748b]'}>
                      {r.position}
                    </span>{' '}
                    {r.isPlayer ? 'YOU' : r.name}
                  </span>
                  <span className="shrink-0 text-[10px]">
                    {r.finishSec !== null ? formatRaceTime(r.finishSec) : `${r.speedKmh}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-2">
          {activeDrawer === 'none' && countdownNum > 0 && (
            <div
              className="px-5 py-2.5 rounded-2xl flex items-center gap-3 shadow-2xl atelier-surface"
            >
              <Flag className="w-5 h-5 text-[#f59e0b]" />
              <span className="font-display text-3xl sm:text-4xl font-extrabold text-[#fbbf24] leading-none font-mono-tech">
                {countdownNum}
              </span>
            </div>
          )}

          {hud.isRolledOver && (
            <div
              className="px-3.5 py-2 rounded-xl flex items-center gap-2.5 pointer-events-auto"
              style={{
                backgroundColor: 'rgba(42, 14, 14, 0.94)',
                border: '1px solid rgba(248, 113, 113, 0.65)',
              }}
              data-testid="rollover-banner"
            >
              <AlertTriangle className="w-4 h-4 text-[#fca5a5] shrink-0" />
              <div className="w-24">
                <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#fbbf24] origin-left transition-transform duration-75"
                    style={{ transform: `scaleX(${Math.min(1, Math.max(0, hud.rolloverProgress))})` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={onRecoverRollover}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#f59e0b] text-[#090c12] hover:bg-[#fbbf24] flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Flip
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 flex justify-end" />
      </div>

      {/* BOTTOM ZONE: Mobile Landscape Ergonomic Controls + Compact Gauge Cluster + Direct Repair */}
      {activeDrawer === 'none' && (
        <div className="flex items-end justify-between gap-2">
          {/* Bottom-Left: Repair CTA + Vehicle Status + Mobile Steering Thumb Pads */}
          <div className="flex flex-col gap-1.5 items-start">
            {hud.lastDamageAlert && (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#fecaca]"
                style={{
                  backgroundColor: 'rgba(127, 29, 29, 0.92)',
                  border: '1px solid rgba(248, 113, 113, 0.65)',
                }}
                data-testid="damage-alert"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-[#fca5a5] shrink-0" />
                <span>-{hud.lastDamageAlert.deltaPct}%</span>
              </div>
            )}

            {(hud.repairCost > 0 || hud.inRepairZone) && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRepair();
                }}
                data-testid="repair-bay-pay-btn"
                className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-lg whitespace-nowrap"
                style={
                  hud.repairCost <= 0
                    ? {
                        backgroundColor: 'rgba(16, 68, 52, 0.90)',
                        border: '1px solid rgba(52, 211, 153, 0.45)',
                        color: '#a7f3d0',
                      }
                    : hud.damage.overall < 50 || hud.damage.overheating || hud.fuelPct <= 20
                      ? {
                          backgroundColor: 'rgba(153, 27, 27, 0.94)',
                          border: '1px solid rgba(251, 191, 36, 0.75)',
                          color: '#fef3c7',
                        }
                      : hud.credits >= hud.repairCost
                        ? {
                            backgroundColor: 'rgba(16, 68, 52, 0.94)',
                            border: '1px solid rgba(52, 211, 153, 0.65)',
                            color: '#ecfdf5',
                          }
                        : {
                            backgroundColor: 'rgba(30, 35, 46, 0.92)',
                            border: '1px solid rgba(248, 113, 113, 0.5)',
                            color: '#fca5a5',
                          }
                }
              >
                <Wrench className="w-3.5 h-3.5 shrink-0 text-[#fbbf24]" />
                {hud.repairCost > 0 ? (
                  <span>Repair · {hud.repairCost.toLocaleString()} CR</span>
                ) : (
                  <span>100%</span>
                )}
              </button>
            )}

            {diagnosticsOpen && (
              <div
                className="hidden sm:flex items-center gap-3 px-3 py-2 rounded-xl pointer-events-auto"
                style={{
                  backgroundColor: 'rgba(10, 13, 19, 0.92)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                }}
                data-testid="realtime-damage-panel"
              >
                <svg
                  viewBox="0 0 60 80"
                  className="w-9 h-12 shrink-0"
                  aria-label={`Damage Integrity ${hud.damage.overall}%`}
                >
                  <rect x="2" y="13" width="6" height="15" rx="2" fill={integrityColor(comps.wheels[0])} />
                  <rect x="52" y="13" width="6" height="15" rx="2" fill={integrityColor(comps.wheels[1])} />
                  <rect x="2" y="51" width="6" height="15" rx="2" fill={integrityColor(comps.wheels[2])} />
                  <rect x="52" y="51" width="6" height="15" rx="2" fill={integrityColor(comps.wheels[3])} />
                  <rect x="14" y="3" width="32" height="5" rx="2" fill={integrityColor(comps.frontBumper)} />
                  <rect x="21" y="16.5" width="18" height="10" rx="2" fill={integrityColor(comps.engine)} />
                  <polygon points="17,31 43,31 40,37 20,37" fill={integrityColor(comps.windshield)} opacity="0.9" />
                  <rect x="12" y="31" width="4.5" height="34" rx="1.5" fill={integrityColor(comps.leftDoor)} />
                  <rect x="43.5" y="31" width="4.5" height="34" rx="1.5" fill={integrityColor(comps.rightDoor)} />
                  <rect x="25" y="39" width="10" height="17" rx="2" fill={integrityColor(comps.transmission)} />
                  <rect x="14" y="68" width="32" height="6" rx="2" fill={integrityColor(comps.rearBumper)} />
                </svg>

                <div className="w-[140px] space-y-1.5 font-mono-tech text-[10px]">
                  <div>
                    <div className="flex justify-between mb-0.5">
                      <span className="text-[#94a3b8]">Grip</span>
                      <span className="font-bold text-[#38bdf8]" data-testid="tire-traction-pct">
                        {hud.tireTractionPct}%
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#38bdf8] origin-left"
                        style={{ transform: `scaleX(${hud.tireTractionPct / 100})` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-0.5">
                      <span className="text-[#94a3b8]">Susp</span>
                      <span
                        className="font-bold"
                        style={{ color: integrityColor(hud.suspensionHealthPct) }}
                        data-testid="suspension-status-pct"
                      >
                        {hud.suspensionHealthPct}%
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {hud.wheels.map((w) => (
                        <div key={w.id} className="h-1 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full origin-left"
                            style={{
                              transform: `scaleX(${Math.min(1, w.compressionPct / 100)})`,
                              backgroundColor: w.contact ? '#34d399' : '#f59e0b',
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Compact Status Pill */}
            <div
              className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] pointer-events-auto"
              style={{
                backgroundColor: 'rgba(10, 13, 19, 0.88)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
              }}
            >
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setDiagnosticsOpen((prev) => !prev);
                }}
                title="Vehicle Health"
                className="flex items-center gap-1 font-mono-tech font-bold cursor-pointer"
                style={{ color: integrityColor(hud.damage.overall) }}
                data-testid="overall-damage-pct"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{hud.damage.overall}%</span>
              </button>
              <span className="text-white/20">·</span>
              <span className="text-[#e2e8f0] font-medium" data-testid="surface-readout">
                {surfaceLabel(hud.surface)}
              </span>
              <span className="text-white/20">·</span>
              <span className="font-mono-tech font-bold text-[#fbbf24]">{hud.drivetrain}</span>
            </div>

            {/* Left-Thumb Steering Buttons (Landscape Mobile & Touch Devices) */}
            {showTouchControls && (
              <div
                className="flex items-center gap-1.5 pointer-events-auto select-none touch-none"
                data-testid="mobile-touch-controls"
              >
                <button
                  type="button"
                  aria-label="Steer Left"
                  {...bindHold('steer', 1, 0)}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl font-display font-bold text-lg text-[#f8fafc] active:bg-white/25"
                  style={{
                    backgroundColor: 'rgba(10, 13, 19, 0.90)',
                    border: '1px solid rgba(255, 255, 255, 0.20)',
                  }}
                >
                  ◀
                </button>
                <button
                  type="button"
                  aria-label="Steer Right"
                  {...bindHold('steer', -1, 0)}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl font-display font-bold text-lg text-[#f8fafc] active:bg-white/25"
                  style={{
                    backgroundColor: 'rgba(10, 13, 19, 0.90)',
                    border: '1px solid rgba(255, 255, 255, 0.20)',
                  }}
                >
                  ▶
                </button>
              </div>
            )}
          </div>

          {/* Bottom-Right: Compact Speedometer + Right-Thumb Touch Pedals */}
          <div className="flex flex-col gap-1.5 items-end">
            {cabinControlsOpen && (
              <div
                className="pointer-events-auto flex flex-wrap items-center gap-1 p-1.5 rounded-xl"
                style={{
                  backgroundColor: 'rgba(10, 13, 19, 0.94)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                }}
                data-testid="cabin-controls-bar"
              >
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-left-indicator"
                  aria-label="Left Signal"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSetTurnSignal('left');
                  }}
                  className={`px-2 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    leftSignalLit
                      ? 'bg-[#22c55e] text-[#052e16]'
                      : hud.turnSignal === 'left'
                        ? 'bg-[#22c55e]/25 text-[#86efac]'
                        : 'bg-white/8 text-[#cbd5e1]'
                  }`}
                >
                  ◀
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-hazard-indicator"
                  aria-label="Hazard Lights"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSetTurnSignal('hazard');
                  }}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    hud.turnSignal === 'hazard' && hud.indicatorBlinkOn
                      ? 'bg-[#f59e0b] text-[#090c12]'
                      : hud.turnSignal === 'hazard'
                        ? 'bg-[#f59e0b]/25 text-[#fde68a]'
                        : 'bg-white/8 text-[#cbd5e1]'
                  }`}
                >
                  ⚠
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-right-indicator"
                  aria-label="Right Signal"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSetTurnSignal('right');
                  }}
                  className={`px-2 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    rightSignalLit
                      ? 'bg-[#22c55e] text-[#052e16]'
                      : hud.turnSignal === 'right'
                        ? 'bg-[#22c55e]/25 text-[#86efac]'
                        : 'bg-white/8 text-[#cbd5e1]'
                  }`}
                >
                  ▶
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-horn"
                  aria-label="Horn"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    onHorn(true);
                  }}
                  onPointerUp={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    onHorn(false);
                  }}
                  onPointerCancel={() => onHorn(false)}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    hud.hornActive ? 'bg-[#f59e0b] text-[#090c12]' : 'bg-white/8 text-[#cbd5e1]'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-wipers"
                  aria-label="Wipers"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCycleWipers();
                  }}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    hud.wipersActive ? 'bg-[#38bdf8] text-[#082f49]' : 'bg-white/8 text-[#cbd5e1]'
                  }`}
                >
                  <CloudRain className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-headlights"
                  aria-label="Headlights"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCycleHeadlights();
                  }}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    hud.headlightsOn ? 'bg-[#fde047] text-[#090c12]' : 'bg-white/8 text-[#cbd5e1]'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2">
              {/* Compact Gauge Cluster */}
              <div
                className={`flex flex-col gap-1 px-2.5 py-1.5 sm:py-2 rounded-xl ${
                  showTouchControls
                    ? 'min-w-[144px]'
                    : 'min-w-[148px] sm:min-w-[230px] sm:gap-1.5 sm:px-3.5'
                }`}
                style={{
                  backgroundColor: 'rgba(10, 13, 19, 0.88)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                }}
                data-testid="gauge-cluster"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline">
                    <span
                      className={`font-display font-extrabold text-[#f8fafc] leading-none font-mono-tech ${
                        showTouchControls ? 'text-2xl' : 'text-2xl sm:text-4xl'
                      }`}
                      data-testid="speed-readout"
                    >
                      {hud.speedKmh}
                    </span>
                    <span className="ml-1 text-[9px] sm:text-[10px] font-semibold text-[#94a3b8]">
                      KM/H
                    </span>
                  </div>

                  <div className="flex items-center gap-1 pointer-events-auto">
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="btn-transmission-mode"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleTransmission();
                      }}
                      className={`h-7 px-1.5 rounded-md font-mono-tech text-[10px] font-bold cursor-pointer ${
                        hud.transmissionMode === 'manual'
                          ? 'bg-[#38bdf8] text-[#082f49]'
                          : 'bg-white/10 text-[#cbd5e1]'
                      }`}
                    >
                      {hud.transmissionMode === 'manual' ? 'MT' : 'AT'}
                    </button>

                    {hud.transmissionMode === 'manual' && (
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="btn-shift-down"
                        aria-label="Shift Down"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onShiftGear('down');
                        }}
                        className="w-6 h-7 rounded-md bg-white/10 text-[#f8fafc] font-mono-tech text-xs font-bold cursor-pointer"
                      >
                        −
                      </button>
                    )}

                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center font-display font-extrabold text-sm sm:text-base ${
                        shiftLightActive
                          ? 'bg-[#ef4444] text-white'
                          : 'bg-[#f59e0b] text-[#090c12]'
                      }`}
                      data-testid="gear-readout"
                      aria-label={`Gear ${gearLabel}`}
                    >
                      {gearLabel}
                    </div>

                    {hud.transmissionMode === 'manual' && (
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="btn-shift-up"
                        aria-label="Shift Up"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onShiftGear('up');
                        }}
                        className="w-6 h-7 rounded-md bg-white/10 text-[#f8fafc] font-mono-tech text-xs font-bold cursor-pointer"
                      >
                        +
                      </button>
                    )}
                  </div>
                </div>

                {/* RPM Strip + Icon Toggle */}
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full transition-transform duration-75 origin-left"
                      style={{
                        transform: `scaleX(${rpmPct / 100})`,
                        backgroundColor:
                          rpmPct > 84 ? '#ef4444' : rpmPct > 65 ? '#f59e0b' : '#fbbf24',
                      }}
                    />
                  </div>
                  <span className="hidden sm:inline font-mono-tech text-[10px] text-[#94a3b8]" data-testid="rpm-readout">
                    {hud.rpm}
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="toggle-cabin-controls-btn"
                    aria-label="Toggle Lights and Horn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setCabinControlsOpen((prev) => !prev);
                    }}
                    className="pointer-events-auto flex items-center gap-0.5 text-[#cbd5e1] hover:text-[#fbbf24] cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    {cabinControlsOpen ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronUp className="w-3 h-3" />
                    )}
                  </button>
                </div>

                {/* Boost · Fuel · Temp (Desktop / Non-touch) */}
                <div
                  className={`${
                    showTouchControls ? 'hidden lg:grid' : 'hidden sm:grid'
                  } grid-cols-3 gap-2 pt-1 border-t border-white/10 font-mono-tech text-[10px]`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[#94a3b8]">NOS</span>
                    <span className="text-[#38bdf8] font-bold" data-testid="boost-readout">
                      {hud.boostPct}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#94a3b8]">FUEL</span>
                    <span className="font-bold" style={{ color: fuelColor }} data-testid="fuel-readout">
                      {hud.fuelPct}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#94a3b8]">TEMP</span>
                    <span
                      className="font-bold"
                      style={{ color: coolantColor }}
                      data-testid="coolant-temp-readout"
                    >
                      {hud.damage.coolantTempC}°
                    </span>
                  </div>
                </div>
              </div>

              {/* Right-Thumb Pedals (Landscape Mobile & Touch Devices, >=44px hitboxes) */}
              {showTouchControls && (
                <div className="flex items-center gap-1.5 pointer-events-auto select-none touch-none">
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      aria-label="Turbo Boost"
                      {...bindHold('boost', true, false)}
                      className="w-12 h-11 rounded-xl font-display font-bold text-[11px] text-[#7dd3fc] active:bg-sky-500/30"
                      style={{
                        backgroundColor: 'rgba(10, 22, 34, 0.90)',
                        border: '1px solid rgba(56, 189, 248, 0.45)',
                      }}
                    >
                      NOS
                    </button>
                    <button
                      type="button"
                      aria-label="Drift"
                      {...bindHold('handbrake', true, false)}
                      className="w-12 h-11 rounded-xl font-display font-bold text-[11px] text-[#fde68a] active:bg-amber-500/30"
                      style={{
                        backgroundColor: 'rgba(10, 13, 19, 0.90)',
                        border: '1px solid rgba(245, 158, 11, 0.45)',
                      }}
                    >
                      DRIFT
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label="Brake or Reverse"
                    {...bindHold('brake', 1, 0)}
                    className="w-12 h-16 rounded-xl font-display font-bold text-xs text-[#fca5a5] active:bg-red-500/30"
                    style={{
                      backgroundColor: 'rgba(42, 14, 14, 0.92)',
                      border: '1px solid rgba(239, 68, 68, 0.48)',
                    }}
                  >
                    BRK
                  </button>
                  <button
                    type="button"
                    aria-label="Accelerate"
                    {...bindHold('throttle', 1, 0)}
                    className="w-14 h-16 rounded-xl font-display font-extrabold text-sm text-[#090c12] bg-[#f59e0b] active:bg-[#fbbf24] shadow-lg"
                  >
                    GAS
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
