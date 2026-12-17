import { useState } from 'react';
import {
  Car,
  CheckCircle2,
  ChevronRight,
  CloudSun,
  Coins,
  Compass,
  Flag,
  Globe,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Play,
  Volume2,
  X,
} from 'lucide-react';
import { WORLD_PRICES, isWorldUnlocked } from '../game/economy';
import {
  ALL_STAGES,
  getCompletedCountForWorld,
  getLevelById,
  getStagesForWorld,
  isLevelUnlocked,
} from '../game/levels';
import {
  PLAYGROUND_ORDER,
  PLAYGROUND_SPECS,
  VEHICLE_SPECS,
  type AiDifficulty,
  type GameMode,
  type LevelId,
  type PlaygroundId,
  type TransmissionMode,
  type VehicleId,
} from '../game/types';
import { WORLD_VISUALS } from './worldVisuals';
import { WorldThumbnailImage } from './WorldThumbnailImage';

interface TitleOverlayProps {
  selectedVehicle: VehicleId;
  credits: number;
  unlockedWorlds: PlaygroundId[];
  selectedLevelId: LevelId;
  completedLevels: LevelId[];
  playground: PlaygroundId;
  hasActiveRun: boolean;
  isFullscreen: boolean;
  activeMode: GameMode;
  aiDifficulty: AiDifficulty;
  transmissionMode: TransmissionMode;
  bestRaceTimeSec: number | null;
  toastMessage: string | null;
  onContinue: () => void;
  onSelectMode: (mode: GameMode) => void;
  onStartFreeRoam: () => void;
  onStartRace: () => void;
  onOpenGarage: () => void;
  onOpenWorldsWeather: () => void;
  onOpenAudio: () => void;
  onToggleFullscreen: () => void;
  onSelectLevel: (id: LevelId) => void;
  onSelectPlayground: (id: PlaygroundId) => void;
  onBuyWorld: (id: PlaygroundId) => boolean;
  onSelectDifficulty: (diff: AiDifficulty) => void;
  onSelectTransmission: (mode: TransmissionMode) => void;
}

type MapSheetTab = 'worlds' | 'stages';

const DIFFICULTY_OPTIONS: { id: AiDifficulty; label: string }[] = [
  { id: 'casual', label: 'Easy' },
  { id: 'pro', label: 'Pro' },
  { id: 'dakar', label: 'Legend' },
];

export function TitleOverlay({
  selectedVehicle,
  credits,
  unlockedWorlds,
  selectedLevelId,
  completedLevels,
  playground,
  hasActiveRun,
  isFullscreen,
  activeMode,
  aiDifficulty,
  transmissionMode,
  toastMessage,
  onContinue,
  onSelectMode,
  onStartFreeRoam,
  onStartRace,
  onOpenGarage,
  onOpenWorldsWeather,
  onOpenAudio,
  onToggleFullscreen,
  onSelectLevel,
  onSelectPlayground,
  onBuyWorld,
  onSelectDifficulty,
  onSelectTransmission,
}: TitleOverlayProps) {
  const [mapSheetOpen, setMapSheetOpen] = useState(false);
  const [mapTab, setMapTab] = useState<MapSheetTab>('worlds');

  const activeSpec = VEHICLE_SPECS[selectedVehicle];
  const activeLevel = getLevelById(selectedLevelId);
  const activePlayground = PLAYGROUND_SPECS[playground];
  const activeWorldVisual = WORLD_VISUALS[playground];
  const activeWorldStages = getStagesForWorld(playground);
  const activeWorldCompletedCount = getCompletedCountForWorld(playground, completedLevels);
  const unlockedWorldsCount = PLAYGROUND_ORDER.filter((pg) =>
    isWorldUnlocked(pg, unlockedWorlds, completedLevels)
  ).length;

  const handlePrimaryStart = () => {
    if (hasActiveRun) {
      onContinue();
    } else if (activeMode === 'race') {
      onStartRace();
    } else {
      onStartFreeRoam();
    }
  };

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-5 landscape-compact-pad"
      style={{
        background:
          'linear-gradient(180deg, rgba(8,11,16,0.72) 0%, rgba(8,11,16,0.04) 24%, rgba(8,11,16,0.08) 65%, rgba(8,11,16,0.88) 100%)',
      }}
    >
      {/* TOP BAR: Clean Brand Emblem + Visual Quick Icons & Credits */}
      <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-auto select-none flex items-center gap-2 sm:gap-2.5 min-w-0">
          <svg
            viewBox="0 0 36 32"
            className="w-7 h-6 sm:w-9 sm:h-8 shrink-0"
            aria-hidden="true"
          >
            <path d="M2 28 L12 4 L20 4 L10 28 Z" fill="#f59e0b" />
            <path d="M15 28 L25 4 L34 4 L24 28 Z" fill="#f8fafc" />
            <path d="M9 19 L27 19 L25.2 23 L7.2 23 Z" fill="#0b0e14" />
          </svg>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-3xl font-extrabold tracking-tight text-[#f8fafc] leading-none hud-text-stroke truncate">
              METRO <span className="text-[#f59e0b]">HORIZON</span>
            </h1>
            <div className="mt-0.5 text-[11px] sm:text-xs font-medium text-[#cbd5e1] hud-text-stroke truncate">
              {activeSpec.shortName}
            </div>
          </div>
        </div>

        {/* Minimal Visual Action Dock + Credits */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            data-menu-action="garage"
            aria-label="Open Garage"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGarage();
            }}
            className="group h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl text-xs font-semibold text-[#f8fafc] hover:bg-[#f59e0b] hover:text-[#0b0e14] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.90)',
              border: '1px solid rgba(245, 158, 11, 0.32)',
            }}
          >
            <Car className="w-4 h-4 text-[#f59e0b] group-hover:text-[#0b0e14] shrink-0" />
            <span>Garage</span>
          </button>

          <button
            type="button"
            data-menu-action="worlds-weather"
            aria-label="Weather and Time"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenWorldsWeather();
            }}
            className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl text-xs font-semibold text-[#f8fafc] hover:bg-white/15 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.90)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            <CloudSun className="w-4 h-4 text-[#38bdf8] shrink-0" />
            <span className="hidden sm:inline">Weather</span>
          </button>

          <button
            type="button"
            data-menu-action="audio"
            aria-label="Sound and Radio"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenAudio();
            }}
            className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl text-xs font-semibold text-[#f8fafc] hover:bg-white/15 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.90)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            <Volume2 className="w-4 h-4 text-[#34d399] shrink-0" />
            <span className="hidden sm:inline">Radio</span>
          </button>

          <button
            type="button"
            data-menu-action="fullscreen"
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            className="h-9 sm:h-10 w-9 sm:w-10 rounded-xl text-xs font-semibold text-[#f8fafc] hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.90)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-[#fbbf24]" />
            ) : (
              <Maximize2 className="w-4 h-4 text-[#cbd5e1]" />
            )}
          </button>

          <div
            className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl font-mono-tech text-[11px] sm:text-xs font-bold text-[#fbbf24] flex items-center gap-1.5 shrink-0"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.92)',
              border: '1px solid rgba(245, 158, 11, 0.42)',
            }}
            data-testid="title-credits"
          >
            <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>{credits.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* TOAST */}
      {toastMessage && (
        <div className="self-center pointer-events-none">
          <div
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#f8fafc] shadow-xl"
            style={{
              backgroundColor: 'rgba(10, 13, 19, 0.95)',
              border: '1px solid rgba(245, 158, 11, 0.55)',
            }}
          >
            {toastMessage}
          </div>
        </div>
      )}

      {/* BOTTOM SHOWROOM LAUNCH BAR + VISUAL BACKGROUND PICKER */}
      <div className="flex flex-col gap-2">
        {mapSheetOpen && (
          <div
            role="dialog"
            aria-label="Choose World or Stage"
            className="pointer-events-auto w-full max-w-[780px] rounded-2xl overflow-hidden atelier-surface"
          >
            <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-white/10">
              <div
                role="tablist"
                aria-label="Map Browser"
                className="flex items-center gap-1 p-0.5 rounded-lg bg-white/5 border border-white/10"
                data-testid="title-browser-tabs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mapTab === 'worlds'}
                  data-tab="worlds"
                  onClick={() => setMapTab('worlds')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    mapTab === 'worlds'
                      ? 'bg-[#f59e0b] text-[#0b0e14]'
                      : 'text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Worlds ({unlockedWorldsCount}/6)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mapTab === 'stages'}
                  data-tab="stages"
                  onClick={() => setMapTab('stages')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    mapTab === 'stages'
                      ? 'bg-[#f59e0b] text-[#0b0e14]'
                      : 'text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Stages ({activeWorldCompletedCount}/7)
                </button>
              </div>

              <button
                type="button"
                aria-label="Close Map Picker"
                onClick={() => setMapSheetOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94a3b8] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 max-h-[44vh] landscape-drawer-body overflow-y-auto ui-scroll">
              {mapTab === 'worlds' ? (
                <div
                  className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
                  data-testid="title-playground-picker"
                >
                  {PLAYGROUND_ORDER.map((pg, idx) => {
                    const info = PLAYGROUND_SPECS[pg];
                    const vis = WORLD_VISUALS[pg];
                    const active = pg === playground;
                    const unlocked = isWorldUnlocked(pg, unlockedWorlds, completedLevels);
                    const price = WORLD_PRICES[pg];
                    const canAfford = credits >= price;
                    const doneCount = getCompletedCountForWorld(pg, completedLevels);
                    return (
                      <button
                        key={pg}
                        type="button"
                        data-playground-id={pg}
                        data-world-unlocked={unlocked ? 'true' : 'false'}
                        onClick={() => {
                          if (unlocked) {
                            onSelectPlayground(pg);
                            setMapSheetOpen(false);
                          } else {
                            const purchased = onBuyWorld(pg);
                            if (purchased) {
                              setMapSheetOpen(false);
                            }
                          }
                        }}
                        className={`group relative h-24 sm:h-28 rounded-xl overflow-hidden border transition-all cursor-pointer text-left ${
                          active
                            ? 'border-[#f59e0b] ring-2 ring-[#f59e0b]/40'
                            : unlocked
                              ? 'border-white/15 hover:border-white/40'
                              : canAfford
                                ? 'border-[#f59e0b]/45 hover:border-[#f59e0b]'
                                : 'border-white/10 opacity-85 hover:border-white/25'
                        }`}
                      >
                        <WorldThumbnailImage
                          src={vis.image}
                          alt={info.shortName}
                          accent={vis.accent}
                          className={`absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                            unlocked ? '' : 'grayscale-[55%] brightness-75'
                          }`}
                        />
                        <div
                          className="absolute inset-0"
                          style={{
                            background: !unlocked
                              ? 'linear-gradient(180deg, rgba(8,11,16,0.34) 0%, rgba(8,11,16,0.92) 100%)'
                              : active
                                ? 'linear-gradient(180deg, rgba(8,11,16,0.12) 0%, rgba(8,11,16,0.82) 100%)'
                                : 'linear-gradient(180deg, rgba(8,11,16,0.18) 0%, rgba(8,11,16,0.88) 100%)',
                          }}
                        />
                        <div className="relative h-full p-2.5 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-black/60 text-[#cbd5e1] font-mono-tech text-[9px] font-bold border border-white/10">
                              {unlocked ? `${doneCount}/7` : `W${idx + 1}`}
                            </span>
                            {active ? (
                              <span className="px-1.5 py-0.5 rounded bg-[#f59e0b] text-[#090c12] font-mono-tech text-[9px] font-extrabold">
                                ACTIVE
                              </span>
                            ) : !unlocked ? (
                              <span
                                className={`px-1.5 py-0.5 rounded font-mono-tech text-[9px] font-extrabold flex items-center gap-1 ${
                                  canAfford
                                    ? 'bg-[#f59e0b] text-[#090c12]'
                                    : 'bg-black/75 text-[#fca5a5] border border-red-400/35'
                                }`}
                              >
                                <Lock className="w-2.5 h-2.5" />
                                {price.toLocaleString()} CR
                              </span>
                            ) : doneCount === 7 ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                            ) : null}
                          </div>
                          <div>
                            <div className="font-display text-xs sm:text-sm font-extrabold text-[#f8fafc] leading-tight hud-text-stroke truncate">
                              {info.shortName}
                            </div>
                            {!unlocked && (
                              <div className="font-mono-tech text-[9px] text-[#cbd5e1]/85 truncate mt-0.5">
                                {canAfford
                                  ? `Unlock ${price.toLocaleString()} CR`
                                  : `Clear W${idx} 7/7 or ${price.toLocaleString()} CR`}
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                  data-testid="level-selector"
                >
                  {activeWorldStages.map((lvl) => {
                    const unlocked = isLevelUnlocked(lvl.id, completedLevels);
                    const completed = completedLevels.includes(lvl.id);
                    const selected = lvl.id === selectedLevelId;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        data-level-id={lvl.id}
                        data-level-unlocked={unlocked ? 'true' : 'false'}
                        onClick={() => {
                          onSelectLevel(lvl.id);
                          if (unlocked) {
                            onSelectMode('race');
                            setMapSheetOpen(false);
                          }
                        }}
                        className={`relative min-w-0 w-full overflow-hidden text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          selected
                            ? 'bg-[#f59e0b]/18 border-[#f59e0b]'
                            : unlocked
                              ? 'bg-white/[0.04] border-white/12 hover:bg-white/[0.09]'
                              : 'bg-white/[0.02] border-white/5'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`font-mono-tech text-[11px] font-bold shrink-0 ${
                                unlocked ? 'text-[#f59e0b]' : 'text-[#f59e0b]/50'
                              }`}
                            >
                              S{lvl.number}
                            </span>
                            <span
                              className={`font-display text-xs font-bold truncate ${
                                unlocked ? 'text-[#f8fafc]' : 'text-[#94a3b8]/65'
                              }`}
                            >
                              {lvl.name}
                            </span>
                            {completed && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                            )}
                          </div>
                          <div
                            className={`font-mono-tech text-[10px] mt-0.5 truncate ${
                              unlocked ? 'text-[#94a3b8]' : 'text-[#64748b]/80'
                            }`}
                          >
                            {lvl.laps > 1 ? `${lvl.laps}L · ` : ''}
                            +{lvl.winRewardCredits.toLocaleString()} CR
                          </div>
                        </div>
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-[#fca5a5]/55 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Primary Launch Bar (Single Clean Responsive Strip) */}
        <div
          className="pointer-events-auto w-full max-w-[780px] rounded-2xl p-2.5 sm:p-3.5 flex flex-col gap-2.5 atelier-surface"
          data-testid="main-menu-rail"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/5 border border-white/10 shrink-0">
              <button
                type="button"
                data-menu-action="race"
                onClick={() => onSelectMode('race')}
                className={`py-2 px-3 rounded-lg text-xs font-display font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeMode === 'race'
                    ? 'bg-[#f59e0b] text-[#090c12]'
                    : 'text-[#cbd5e1] hover:text-white'
                }`}
              >
                <Flag className="w-3.5 h-3.5 shrink-0" />
                Race
              </button>
              <button
                type="button"
                data-menu-action="free-roam"
                onClick={() => onSelectMode('free_roam')}
                className={`py-2 px-3 rounded-lg text-xs font-display font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeMode === 'free_roam'
                    ? 'bg-[#f59e0b] text-[#090c12]'
                    : 'text-[#cbd5e1] hover:text-white'
                }`}
              >
                <Compass className="w-3.5 h-3.5 shrink-0" />
                Free Roam
              </button>
            </div>

            {/* Visual World & Stage Selector with Background Image Preview */}
            <button
              type="button"
              data-testid="open-map-picker-btn"
              onClick={() => {
                setMapTab(activeMode === 'race' ? 'stages' : 'worlds');
                setMapSheetOpen((prev) => !prev);
              }}
              className="relative flex-1 min-h-[42px] rounded-xl overflow-hidden border border-white/15 hover:border-[#f59e0b]/70 flex items-center justify-between px-3 transition-all cursor-pointer"
            >
              <WorldThumbnailImage
                src={activeWorldVisual.image}
                alt={activePlayground.shortName}
                accent={activeWorldVisual.accent}
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(9,12,18,0.88) 0%, rgba(9,12,18,0.52) 60%, rgba(9,12,18,0.82) 100%)',
                }}
              />
              <div className="relative flex items-center gap-2 min-w-0">
                <Globe className="w-4 h-4 text-[#fbbf24] shrink-0" />
                <span className="font-display text-xs sm:text-sm font-bold text-[#f8fafc] truncate">
                  {activeMode === 'race'
                    ? `${activePlayground.shortName} · S${activeLevel.number} ${activeLevel.name}`
                    : activePlayground.shortName}
                </span>
              </div>
              <ChevronRight className="relative w-4 h-4 text-[#fbbf24] shrink-0" />
            </button>

            {/* Primary CTA */}
            <button
              type="button"
              data-start="true"
              data-menu-action="continue"
              onClick={(e) => {
                e.currentTarget.blur();
                handlePrimaryStart();
              }}
              className="px-5 sm:px-7 py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.98] text-[#090c12] font-display font-extrabold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-lg"
            >
              <Play className="w-4 h-4 fill-current" />
              {hasActiveRun ? 'Resume' : 'Play'}
            </button>
          </div>

          {/* Slim Compact Controls Strip: AI + Gears */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2">
              <div
                className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/5 border border-white/10"
                data-testid="ai-difficulty-picker"
              >
                {DIFFICULTY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectDifficulty(opt.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      aiDifficulty === opt.id
                        ? 'bg-white/18 text-[#f8fafc]'
                        : 'text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div
                className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/5 border border-white/10"
                data-testid="title-transmission-picker"
              >
                <button
                  type="button"
                  data-transmission="auto"
                  onClick={() => onSelectTransmission('auto')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    transmissionMode === 'auto'
                      ? 'bg-white/18 text-[#f8fafc]'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  Auto
                </button>
                <button
                  type="button"
                  data-transmission="manual"
                  onClick={() => onSelectTransmission('manual')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    transmissionMode === 'manual'
                      ? 'bg-white/18 text-[#f8fafc]'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  Manual
                </button>
              </div>
            </div>

            <span className="text-[11px] font-mono-tech text-[#94a3b8] whitespace-nowrap">
              {completedLevels.length}/{ALL_STAGES.length} Stages · {unlockedWorldsCount}/6 Worlds
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
