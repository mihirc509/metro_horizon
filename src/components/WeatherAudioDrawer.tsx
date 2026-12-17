import {
  CheckCircle2,
  Clock,
  CloudRain,
  CloudSun,
  Coins,
  Compass,
  Flag,
  Globe,
  Lightbulb,
  Lock,
  Moon,
  Music,
  Pause,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  Sparkles,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { WORLD_PRICES, isWorldUnlocked } from '../game/economy';
import {
  getCompletedCountForWorld,
  getStagesForWorld,
  isLevelUnlocked,
} from '../game/levels';
import { DEFAULT_WEATHER_TIME_HOURS, formatTimeOfDay } from '../game/rendering';
import {
  ENGINE_SOUND_PROFILES,
  MUSIC_TRACKS,
  PLAYGROUND_ORDER,
  PLAYGROUND_SPECS,
  WEATHER_LABELS,
  type AudioSettings,
  type GameMode,
  type GraphicsSettings,
  type HeadlightMode,
  type LevelId,
  type PlaygroundId,
  type WeatherMode,
} from '../game/types';
import { WORLD_VISUALS } from './worldVisuals';
import { WorldThumbnailImage } from './WorldThumbnailImage';

export type ControlDrawerTab = 'worlds' | 'weather' | 'audio';

interface WeatherAudioDrawerProps {
  mode: ControlDrawerTab;
  gameMode: GameMode;
  playground: PlaygroundId;
  credits: number;
  unlockedWorlds: PlaygroundId[];
  completedLevels: LevelId[];
  selectedLevelId: LevelId;
  weather: WeatherMode;
  autoWeather: boolean;
  audio: AudioSettings;
  graphics: GraphicsSettings;
  liveTimeOfDayHours: number;
  headlightsOn: boolean;
  onSelectMode: (mode: GameMode) => void;
  onSelectPlayground: (id: PlaygroundId) => void;
  onBuyWorld: (id: PlaygroundId) => boolean;
  onSelectLevel: (id: LevelId) => void;
  onSelectWeather: (w: WeatherMode) => void;
  onToggleAutoWeather: (enabled: boolean) => void;
  onUpdateAudio: (next: AudioSettings) => void;
  onUpdateGraphics: (next: GraphicsSettings) => void;
  onSwitchTab: (tab: ControlDrawerTab) => void;
  onClose: () => void;
}

const WEATHER_TILES: {
  id: WeatherMode;
  label: string;
  icon: typeof Sun;
  color: string;
}[] = [
  { id: 'clear_sun', label: 'Sunny', icon: Sun, color: '#fbbf24' },
  { id: 'desert_sunset', label: 'Sunset', icon: Sunset, color: '#fb923c' },
  { id: 'shamal_sandstorm', label: 'Sandstorm', icon: Wind, color: '#d97706' },
  { id: 'arabian_night', label: 'Night', icon: Moon, color: '#93c5fd' },
  { id: 'monsoon_rain', label: 'Rain', icon: CloudRain, color: '#38bdf8' },
  { id: 'mixed_playground', label: 'Dynamic', icon: Sparkles, color: '#34d399' },
];

const HEADLIGHT_MODES: { id: HeadlightMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'on', label: 'On' },
  { id: 'off', label: 'Off' },
];

const ENGINE_TONE_SHORT: Record<string, string> = {
  v8_rumble: 'V8 Deep',
  twin_turbo_v6: 'Twin-Turbo',
  amg_crackle: 'Sport',
  straight_pipe: 'Race',
};

export function WeatherAudioDrawer({
  mode,
  gameMode,
  playground,
  credits,
  unlockedWorlds,
  completedLevels,
  selectedLevelId,
  weather,
  autoWeather,
  audio,
  graphics,
  liveTimeOfDayHours,
  headlightsOn,
  onSelectMode,
  onSelectPlayground,
  onBuyWorld,
  onSelectLevel,
  onSelectWeather,
  onToggleAutoWeather,
  onUpdateAudio,
  onUpdateGraphics,
  onSwitchTab,
  onClose,
}: WeatherAudioDrawerProps) {
  const activeWorldStages = getStagesForWorld(playground);
  const unlockedWorldsCount = PLAYGROUND_ORDER.filter((pg) =>
    isWorldUnlocked(pg, unlockedWorlds, completedLevels)
  ).length;
  const patchAudio = (partial: Partial<AudioSettings>) => {
    onUpdateAudio({ ...audio, ...partial });
  };

  const patchGraphics = (partial: Partial<GraphicsSettings>) => {
    onUpdateGraphics({ ...graphics, ...partial });
  };

  const trackIndex = MUSIC_TRACKS.findIndex((t) => t.id === audio.musicTrack);
  const currentTrack = MUSIC_TRACKS[trackIndex] ?? MUSIC_TRACKS[0];

  const stepTrack = (delta: number) => {
    const nextIdx = (trackIndex + delta + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
    patchAudio({ musicTrack: MUSIC_TRACKS[nextIdx].id, musicPlaying: true });
  };

  const displayTimeHours = graphics.dayNightCycle ? liveTimeOfDayHours : graphics.timeOfDayHours;

  return (
    <div className="fixed inset-x-0 bottom-2 sm:bottom-4 z-30 flex justify-center px-2.5 sm:px-6 pointer-events-none">
      <div
        role="dialog"
        aria-label="Worlds, Weather and Radio"
        className="w-full max-w-[820px] rounded-2xl pointer-events-auto overflow-hidden atelier-surface"
      >
        {/* Clean 3-Tab Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-white/10">
          <div className="flex items-center gap-1 p-0.5 rounded-xl bg-white/5 border border-white/10 overflow-x-auto">
            {(
              [
                { id: 'worlds', label: 'Worlds', icon: Globe, testId: 'tab-worlds' },
                { id: 'weather', label: 'Weather', icon: CloudSun, testId: 'tab-weather' },
                { id: 'audio', label: 'Radio & Sound', icon: Radio, testId: 'tab-audio' },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={t.testId}
                  onClick={() => onSwitchTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    mode === t.id
                      ? 'bg-[#f59e0b] text-[#090c12]'
                      : 'text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-label="Close Drawer"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94a3b8] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-3 sm:p-4 max-h-[54vh] landscape-drawer-body overflow-y-auto ui-scroll">
          <div className={mode === 'worlds' ? 'space-y-3' : 'hidden'} data-testid="drawer-playground-picker">
            {/* Visual Mode Switcher */}
            <div className="flex items-center justify-between gap-2">
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/5 border border-white/10"
                data-testid="drawer-mode-switcher"
              >
                <button
                  type="button"
                  data-mode-btn="race"
                  onClick={() => onSelectMode('race')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    gameMode === 'race'
                      ? 'bg-[#f59e0b] text-[#090c12]'
                      : 'text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5 shrink-0" />
                  Race
                </button>
                <button
                  type="button"
                  data-mode-btn="free_roam"
                  onClick={() => onSelectMode('free_roam')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    gameMode === 'free_roam'
                      ? 'bg-[#f59e0b] text-[#090c12]'
                      : 'text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 shrink-0" />
                  Free Roam
                </button>
              </div>

              <div className="flex items-center gap-2 font-mono-tech text-[11px] text-[#fbbf24]">
                <span className="text-[#94a3b8]">{unlockedWorldsCount}/6</span>
                <span className="flex items-center gap-1 font-bold">
                  <Coins className="w-3.5 h-3.5" />
                  {credits.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Background Image World Cards (Locked / Unlockable via Credits or Progression) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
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
                    data-playground-btn={pg}
                    data-world-unlocked={unlocked ? 'true' : 'false'}
                    onClick={() => {
                      if (unlocked) {
                        onSelectPlayground(pg);
                      } else {
                        onBuyWorld(pg);
                      }
                    }}
                    className={`group relative h-24 sm:h-28 rounded-xl overflow-hidden border transition-all cursor-pointer text-left ${
                      active
                        ? 'border-[#f59e0b] ring-2 ring-[#f59e0b]/45'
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
                            ? 'linear-gradient(180deg, rgba(8,11,16,0.12) 0%, rgba(8,11,16,0.84) 100%)'
                            : 'linear-gradient(180deg, rgba(8,11,16,0.22) 0%, rgba(8,11,16,0.88) 100%)',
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
                        <div className="font-display font-extrabold text-xs sm:text-sm text-[#f8fafc] leading-tight hud-text-stroke truncate">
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

            {gameMode === 'race' && (
              <div className="pt-2 border-t border-white/10">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-display text-[11px] font-bold text-[#f8fafc]">
                    {PLAYGROUND_SPECS[playground].shortName} Stages
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#94a3b8]">
                    {getCompletedCountForWorld(playground, completedLevels)}/7 Completed
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5" data-testid="drawer-stage-strip">
                  {activeWorldStages.map((lvl) => {
                    const stUnlocked = isLevelUnlocked(lvl.id, completedLevels);
                    const stDone = completedLevels.includes(lvl.id);
                    const stSelected = lvl.id === selectedLevelId;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        data-drawer-stage={lvl.id}
                        onClick={() => onSelectLevel(lvl.id)}
                        title={`S${lvl.number}: ${lvl.name}`}
                        className={`h-9 rounded-lg border font-mono-tech text-[11px] font-bold flex items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                          stSelected
                            ? 'bg-[#f59e0b] text-[#090c12] border-[#f59e0b]'
                            : stUnlocked
                              ? 'bg-white/[0.05] text-[#f8fafc] border-white/15 hover:bg-white/[0.12]'
                              : 'bg-white/[0.02] text-[#64748b] border-white/5 opacity-60'
                        }`}
                      >
                        {stUnlocked ? (
                          <>
                            <span>S{lvl.number}</span>
                            {stDone && !stSelected && (
                              <span className="text-[#34d399] text-[10px]">✓</span>
                            )}
                          </>
                        ) : (
                          <Lock className="w-3 h-3" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className={mode === 'weather' ? 'space-y-3' : 'hidden'}>
              {/* Visual Icon Weather Grid */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {WEATHER_TILES.map((tile) => {
                  const Icon = tile.icon;
                  const active = tile.id === weather;
                  const label = WEATHER_LABELS[tile.id]?.name ?? tile.label;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      data-weather-btn={tile.id}
                      onClick={() => {
                        onSelectWeather(tile.id);
                        if (!graphics.dayNightCycle) {
                          patchGraphics({ timeOfDayHours: DEFAULT_WEATHER_TIME_HOURS[tile.id] });
                        }
                      }}
                      title={label}
                      className={`p-2.5 rounded-xl border transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                        active
                          ? 'bg-[#f59e0b]/20 border-[#f59e0b]'
                          : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.09]'
                      }`}
                    >
                      <Icon className="w-5 h-5" style={{ color: active ? '#fbbf24' : tile.color }} />
                      <span className="font-display font-bold text-[11px] text-[#f8fafc] truncate max-w-full">
                        {tile.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Visual Time + Quick Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-center pt-2 border-t border-white/10">
                <label className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-[#fbbf24] shrink-0" />
                  <input
                    type="range"
                    min="0"
                    max="23.75"
                    step="0.25"
                    value={displayTimeHours}
                    aria-label="Time of Day"
                    onChange={(e) =>
                      patchGraphics({
                        timeOfDayHours: parseFloat(e.target.value),
                      })
                    }
                    className="desert-slider flex-1"
                  />
                  <span className="font-mono-tech text-xs text-[#fbbf24] font-bold w-11 text-right">
                    {formatTimeOfDay(displayTimeHours)}
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2 justify-end">
                  <button
                    type="button"
                    data-testid="toggle-day-night"
                    onClick={() =>
                      patchGraphics({
                        dayNightCycle: !graphics.dayNightCycle,
                        timeOfDayHours: displayTimeHours,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                      graphics.dayNightCycle
                        ? 'bg-[#f59e0b] text-[#090c12]'
                        : 'bg-white/8 text-[#cbd5e1] hover:bg-white/14'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    Cycle {graphics.dayNightCycle ? 'On' : 'Off'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleAutoWeather(!autoWeather)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                      autoWeather
                        ? 'bg-[#f59e0b] text-[#090c12]'
                        : 'bg-white/8 text-[#cbd5e1] hover:bg-white/14'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Auto {autoWeather ? 'On' : 'Off'}
                  </button>

                  <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/5 border border-white/10">
                    <Lightbulb
                      className={`w-3.5 h-3.5 mx-1.5 ${
                        headlightsOn ? 'text-[#fde047]' : 'text-[#64748b]'
                      }`}
                    />
                    {HEADLIGHT_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => patchGraphics({ headlightMode: m.id })}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          graphics.headlightMode === m.id
                            ? 'bg-[#f59e0b] text-[#090c12]'
                            : 'text-[#cbd5e1] hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
          </div>

          <div
            className={mode === 'audio' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4' : 'hidden'}
            data-testid="audio-mixer-panel"
          >
              {/* Left: Sleek Visual In-Car Radio Player */}
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#f59e0b]/20 border border-[#f59e0b]/45 flex items-center justify-center shrink-0">
                      <Music className="w-4 h-4 text-[#fbbf24]" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm text-[#f8fafc] truncate">
                        {currentTrack.title}
                      </div>
                      <div className="flex items-end gap-0.5 h-3 mt-1" aria-hidden="true">
                        {[0.55, 0.9, 0.4, 0.85, 0.65].map((h, idx) => (
                          <span
                            key={idx}
                            className={`w-1 rounded-full ${
                              audio.musicPlaying && !audio.muted
                                ? 'bg-[#34d399]'
                                : 'bg-white/20'
                            }`}
                            style={{
                              height: `${
                                audio.musicPlaying && !audio.muted ? Math.round(h * 12) : 3
                              }px`,
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label="Previous Station"
                      onClick={() => stepTrack(-1)}
                      className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center text-[#f8fafc] cursor-pointer"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={audio.musicPlaying ? 'Pause Music' : 'Play Music'}
                      onClick={() => patchAudio({ musicPlaying: !audio.musicPlaying })}
                      className="w-9 h-9 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] flex items-center justify-center text-[#090c12] cursor-pointer"
                    >
                      {audio.musicPlaying ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4 fill-current" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label="Next Station"
                      onClick={() => stepTrack(1)}
                      className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center text-[#f8fafc] cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Clickable Station Pills */}
                <div className="grid grid-cols-3 gap-1.5">
                  {MUSIC_TRACKS.map((tr) => {
                    const active = audio.musicTrack === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => patchAudio({ musicTrack: tr.id, musicPlaying: true })}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold truncate cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#f59e0b] text-[#090c12]'
                            : 'bg-white/[0.05] text-[#cbd5e1] hover:bg-white/10'
                        }`}
                      >
                        {tr.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Clean 3 Sliders + Mute + Engine Sound Selector */}
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="grid grid-cols-4 gap-1 flex-1">
                    {ENGINE_SOUND_PROFILES.map((p) => {
                      const active = audio.engineProfile === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => patchAudio({ engineProfile: p.id })}
                          className={`py-1.5 px-1 rounded-lg text-[10px] font-bold truncate cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#f59e0b] text-[#090c12]'
                              : 'bg-white/[0.06] text-[#cbd5e1] hover:bg-white/12'
                          }`}
                        >
                          {ENGINE_TONE_SHORT[p.id] ?? p.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    aria-label={audio.muted ? 'Unmute All' : 'Mute All'}
                    onClick={() => patchAudio({ muted: !audio.muted })}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0 ${
                      audio.muted
                        ? 'bg-red-500/20 text-[#fca5a5] border border-red-400/40'
                        : 'bg-white/10 text-[#34d399]'
                    }`}
                  >
                    {audio.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>

                {/* 3 Crisp Visual Sliders */}
                <div className="space-y-2">
                  {(
                    [
                      { key: 'engineVolume', attr: 'engine', label: 'Engine' },
                      { key: 'musicVolume', attr: 'music', label: 'Radio' },
                      { key: 'environmentVolume', attr: 'environment', label: 'World' },
                    ] as const
                  ).map((ch) => (
                    <label key={ch.key} className="flex items-center gap-2.5 text-xs">
                      <span className="text-[#cbd5e1] w-12 shrink-0">{ch.label}</span>
                      <input
                        type="range"
                        data-audio-channel={ch.attr}
                        min="0"
                        max="1"
                        step="0.05"
                        value={audio[ch.key] ?? 0.7}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          if (ch.key === 'engineVolume') {
                            patchAudio({
                              engineVolume: val,
                              exhaustVolume: val,
                              turboVolume: val,
                            });
                          } else if (ch.key === 'environmentVolume') {
                            patchAudio({
                              environmentVolume: val,
                              tireVolume: val,
                            });
                          } else {
                            patchAudio({ [ch.key]: val } as Partial<AudioSettings>);
                          }
                        }}
                        className="desert-slider flex-1"
                      />
                      <span className="font-mono-tech text-[11px] text-[#fbbf24] w-9 text-right">
                        {Math.round((audio[ch.key] ?? 0.7) * 100)}%
                      </span>
                    </label>
                  ))}
                </div>
              </div>
          </div>
        </div>
      </div>
    </div>
  );
}
