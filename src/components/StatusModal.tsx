import {
  Car,
  Coins,
  Compass,
  Flag,
  Globe,
  LogOut,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { GameOverReason } from '../game/engine';
import type { LevelDefinition } from '../game/levels';
import {
  PLAYGROUND_SPECS,
  type GameMode,
  type HudSnapshot,
  type LevelId,
  type PlaygroundId,
} from '../game/types';

interface StatusModalProps {
  mode: 'paused' | GameOverReason;
  hud: HudSnapshot;
  isNewBest?: boolean;
  earnedCredits?: number;
  nextLevel?: LevelDefinition | null;
  newlyUnlockedLevelId?: LevelId | null;
  nextWorldId?: PlaygroundId | null;
  newlyUnlockedWorldId?: PlaygroundId | null;
  onResume: () => void;
  onRepairAndContinue: () => void;
  onRestart: () => void;
  onNextLevel?: () => void;
  onEnterNextWorld?: (worldId: PlaygroundId) => void;
  onSwitchMode: (nextMode: GameMode) => void;
  onOpenGarage: () => void;
  onOpenWorlds: () => void;
  onOpenAudio: () => void;
  onReturnTitle: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const t = Math.floor((sec - Math.floor(sec)) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`;
}

export function StatusModal({
  mode,
  hud,
  isNewBest = false,
  earnedCredits = 0,
  nextLevel = null,
  newlyUnlockedLevelId = null,
  nextWorldId = null,
  newlyUnlockedWorldId = null,
  onResume,
  onRepairAndContinue,
  onRestart,
  onNextLevel,
  onEnterNextWorld,
  onSwitchMode,
  onOpenGarage,
  onOpenWorlds,
  onOpenAudio,
  onReturnTitle,
}: StatusModalProps) {
  const isRace = hud.gameMode === 'race';
  const canAffordRepair = hud.credits >= hud.repairCost;

  const title =
    mode === 'paused'
      ? 'Paused'
      : mode === 'race_win'
        ? hud.race.playerPosition === 1
          ? '1st Place Victory'
          : `P${hud.race.playerPosition} Podium`
        : mode === 'race_loss'
          ? `Finished P${hud.race.playerPosition}`
          : mode === 'all_checkpoints'
            ? 'Run Complete'
            : 'Car Damaged';

  const alternateMode: GameMode = isRace ? 'free_roam' : 'race';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(7, 10, 15, 0.84)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-[440px] max-h-[92vh] overflow-y-auto ui-scroll rounded-2xl p-4 sm:p-5 atelier-surface"
      >
        {mode === 'race_win' && isNewBest && (
          <div className="font-mono-tech text-[11px] font-bold text-[#fbbf24] mb-0.5">
            New Best Time
          </div>
        )}
        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#f8fafc] leading-tight">
          {title}
        </h2>

        {mode !== 'paused' &&
          (earnedCredits > 0 ||
            (mode === 'race_win' && newlyUnlockedLevelId && nextLevel) ||
            (mode === 'race_win' && newlyUnlockedWorldId)) && (
          <div className="mt-3 space-y-1.5">
            {earnedCredits > 0 && (
              <div
                className="px-3 py-2 rounded-xl flex items-center justify-between text-xs font-semibold"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.14)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                }}
              >
                <span className="text-[#fde68a] flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[#fbbf24]" />
                  Earned
                </span>
                <span className="font-mono-tech font-bold text-[#fbbf24]">
                  +{earnedCredits.toLocaleString()} CR
                </span>
              </div>
            )}

            {mode === 'race_win' && newlyUnlockedLevelId && nextLevel && (
              <div
                className="px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[#a7f3d0]"
                style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(52, 211, 153, 0.42)',
                }}
              >
                <Sparkles className="w-4 h-4 text-[#34d399] shrink-0" />
                <span>
                  Unlocked Stage {nextLevel.number} · {nextLevel.name}
                </span>
              </div>
            )}

            {mode === 'race_win' && newlyUnlockedWorldId && (
              <div
                className="px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[#fde68a]"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.18)',
                  border: '1px solid rgba(251, 191, 36, 0.55)',
                }}
                data-testid="world-unlocked-banner"
              >
                <Globe className="w-4 h-4 text-[#fbbf24] shrink-0" />
                <span>
                  World Unlocked · {PLAYGROUND_SPECS[newlyUnlockedWorldId].shortName}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Compact Metrics */}
        <div className="grid grid-cols-3 gap-2 my-3 py-2.5 border-y border-white/10">
          <div>
            <div className="text-[11px] text-[#94a3b8]">{isRace ? 'Time' : 'Distance'}</div>
            <div className="font-mono-tech text-base sm:text-lg font-bold text-[#f8fafc]">
              {isRace ? formatTime(hud.race.elapsedSec) : `${hud.distanceKm.toFixed(2)} km`}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#94a3b8]">Top Speed</div>
            <div className="font-mono-tech text-base sm:text-lg font-bold text-[#fbbf24]">
              {hud.topSpeedKmh} km/h
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#94a3b8]">Health</div>
            <div className="font-mono-tech text-base sm:text-lg font-bold text-[#34d399]">
              {hud.damage.overall}%
            </div>
          </div>
        </div>

        {(mode === 'race_win' || mode === 'race_loss') && hud.race.racers.length > 0 && (
          <div
            className="mb-3 rounded-xl p-2.5 bg-white/[0.03] border border-white/10 space-y-0.5 font-mono-tech text-[11px]"
            data-testid="modal-standings-table"
          >
            {hud.race.racers.map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between px-2 py-0.5 rounded ${
                  r.isPlayer
                    ? 'bg-[#f59e0b]/20 text-[#fde68a] font-bold'
                    : r.position <= 3
                      ? 'text-[#f1f5f9]'
                      : 'text-[#94a3b8]'
                }`}
              >
                <span className="truncate">
                  <span className={r.position <= 3 ? 'text-[#34d399]' : 'text-[#64748b]'}>
                    P{r.position}
                  </span>{' '}
                  {r.isPlayer ? `YOU` : r.name}
                </span>
                <span className="shrink-0">
                  {r.finishSec !== null ? formatTime(r.finishSec) : r.position <= 3 ? 'TOP 3' : '—'}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {mode === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#090c12] font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Resume
            </button>
          ) : mode === 'race_win' && nextLevel && onNextLevel ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="w-full py-2.5 rounded-xl bg-[#10b981] hover:bg-[#34d399] text-[#042f2e] font-display font-extrabold text-sm cursor-pointer transition-colors"
            >
              Next Stage · S{nextLevel.number}
            </button>
          ) : mode === 'race_win' && !nextLevel && nextWorldId && onEnterNextWorld ? (
            <button
              type="button"
              data-start="true"
              onClick={() => onEnterNextWorld(nextWorldId)}
              className="w-full py-2.5 rounded-xl bg-[#10b981] hover:bg-[#34d399] text-[#042f2e] font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Globe className="w-4 h-4" />
              Enter {PLAYGROUND_SPECS[nextWorldId].shortName}
            </button>
          ) : mode === 'race_win' || mode === 'race_loss' || mode === 'all_checkpoints' ? (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#090c12] font-display font-extrabold text-sm cursor-pointer transition-colors"
            >
              Play Again
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRepairAndContinue}
              disabled={!canAffordRepair}
              className={`w-full py-2.5 rounded-xl font-display font-extrabold text-sm transition-colors ${
                canAffordRepair
                  ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#090c12] cursor-pointer'
                  : 'bg-white/10 text-[#94a3b8] cursor-not-allowed'
              }`}
            >
              {canAffordRepair
                ? `Repair · ${hud.repairCost.toLocaleString()} CR`
                : `Need ${hud.repairCost.toLocaleString()} CR`}
            </button>
          )}

          {mode === 'paused' && (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onOpenGarage}
                className="py-2 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#f8fafc] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Car className="w-3.5 h-3.5 text-[#f59e0b]" />
                Garage
              </button>
              <button
                type="button"
                onClick={onOpenWorlds}
                className="py-2 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#f8fafc] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#38bdf8]" />
                Worlds
              </button>
              <button
                type="button"
                onClick={onOpenAudio}
                className="py-2 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#f8fafc] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 text-[#34d399]" />
                Radio
              </button>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onSwitchMode(alternateMode)}
              className="py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] text-[#e2e8f0] text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              {alternateMode === 'race' ? (
                <>
                  <Flag className="w-3.5 h-3.5 text-[#f59e0b]" />
                  Race
                </>
              ) : (
                <>
                  <Compass className="w-3.5 h-3.5 text-[#f59e0b]" />
                  Free Roam
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] text-[#e2e8f0] text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#94a3b8]" />
              Restart
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="py-2 rounded-xl border border-white/10 hover:bg-white/6 text-[#cbd5e1] text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-[#94a3b8]" />
              Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
