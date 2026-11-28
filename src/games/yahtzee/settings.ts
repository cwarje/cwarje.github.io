const STORAGE_KEY = 'yahtzeeHostSettings';

export interface YahtzeeHostSettings {
  yahtzeeBonusRoll: boolean;
}

export const DEFAULT_YAHTZEE_HOST_SETTINGS: YahtzeeHostSettings = {
  yahtzeeBonusRoll: false,
};

function coerceBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function normalizeYahtzeeHostSettings(raw: unknown): YahtzeeHostSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_YAHTZEE_HOST_SETTINGS };
  }

  const record = raw as Record<string, unknown>;
  return {
    yahtzeeBonusRoll: coerceBoolean(
      record.yahtzeeBonusRoll,
      DEFAULT_YAHTZEE_HOST_SETTINGS.yahtzeeBonusRoll,
    ),
  };
}

export function readStoredYahtzeeSettings(): YahtzeeHostSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_YAHTZEE_HOST_SETTINGS };
    return normalizeYahtzeeHostSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_YAHTZEE_HOST_SETTINGS };
  }
}

export function writeStoredYahtzeeSettings(settings: YahtzeeHostSettings): void {
  const normalized = normalizeYahtzeeHostSettings(settings);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
}