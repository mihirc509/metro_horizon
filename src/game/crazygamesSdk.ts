/**
 * CrazyGames SDK v3 safe bridge.
 * Initializes window.CrazyGames.SDK once via SDK.init() before touching
 * SDK.game (which throws synchronously in SDK v3 if accessed prior to init),
 * syncs SDK audio mute settings, and gracefully no-ops outside CrazyGames
 * with zero console errors.
 */

interface CrazyGamesSettings {
  muteAudio?: boolean;
}

interface CrazyGamesGameModule {
  loadingStart?: () => void;
  loadingStop?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  happytime?: () => void;
  settings?: CrazyGamesSettings;
  addSettingsChangeListener?: (listener: (key: string, value: unknown) => void) => void;
  removeSettingsChangeListener?: (listener: (key: string, value: unknown) => void) => void;
}

interface CrazyGamesSdkInstance {
  environment?: string;
  init?: () => Promise<void>;
  game?: CrazyGamesGameModule;
}

interface CrazyGamesSdkGlobal {
  SDK?: CrazyGamesSdkInstance;
}

function getSdk(): CrazyGamesSdkInstance | null {
  try {
    if (typeof window === 'undefined') return null;
    const cg = (window as unknown as { CrazyGames?: CrazyGamesSdkGlobal }).CrazyGames;
    return cg?.SDK ?? null;
  } catch {
    return null;
  }
}

let initPromise: Promise<CrazyGamesGameModule | null> | null = null;
let gameplayActive = false;
let loadingFinished = false;

export function ensureCrazyGamesSdkReady(): Promise<CrazyGamesGameModule | null> {
  try {
    const sdk = getSdk();
    if (!sdk || typeof sdk.init !== 'function') {
      return Promise.resolve(null);
    }
    if (!initPromise) {
      initPromise = (async () => {
        try {
          await sdk.init!();
          return sdk.game ?? null;
        } catch {
          return null;
        }
      })();
    }
    return initPromise;
  } catch {
    return Promise.resolve(null);
  }
}

function withGameModule(fn: (game: CrazyGamesGameModule) => void): void {
  void ensureCrazyGamesSdkReady().then((game) => {
    if (!game) return;
    try {
      fn(game);
    } catch {
      // Ignore when running outside CrazyGames
    }
  });
}

export function notifyCrazyGamesLoadingStart(): void {
  withGameModule((game) => game.loadingStart?.());
}

export function notifyCrazyGamesLoadingStop(): void {
  if (loadingFinished) return;
  loadingFinished = true;
  withGameModule((game) => game.loadingStop?.());
}

export function notifyCrazyGamesGameplayStart(): void {
  if (gameplayActive) return;
  gameplayActive = true;
  withGameModule((game) => game.gameplayStart?.());
}

export function notifyCrazyGamesGameplayStop(): void {
  if (!gameplayActive) return;
  gameplayActive = false;
  withGameModule((game) => game.gameplayStop?.());
}

export function notifyCrazyGamesHappytime(): void {
  withGameModule((game) => game.happytime?.());
}

export function subscribeCrazyGamesMuteAudio(
  onMuteChange: (muted: boolean) => void
): () => void {
  let active = true;
  let registeredGame: CrazyGamesGameModule | null = null;
  const listener = (key: string, value: unknown) => {
    if (!active) return;
    if (key === 'muteAudio' && typeof value === 'boolean') {
      onMuteChange(value);
    }
  };

  void ensureCrazyGamesSdkReady().then((game) => {
    if (!active || !game) return;
    registeredGame = game;
    try {
      if (typeof game.settings?.muteAudio === 'boolean' && game.settings.muteAudio) {
        onMuteChange(true);
      }
      game.addSettingsChangeListener?.(listener);
    } catch {
      // Ignore outside CrazyGames
    }
  });

  return () => {
    active = false;
    try {
      registeredGame?.removeSettingsChangeListener?.(listener);
    } catch {
      // Ignore outside CrazyGames
    }
  };
}
