import type { CSSProperties } from 'react';
import type { DiceId, Player } from '../networking/types';
import { getLevel } from '../xp/progress';

export const SELECTED_DICE_STORAGE_KEY = 'selectedDice';

export interface DiceThemeDefinition {
  id: DiceId;
  label: string;
  requiredLevel: number;
  faceBg: string;
  border: string;
  pip: string;
}

export const DICE_CATALOG: DiceThemeDefinition[] = [
  {
    id: 'classic',
    label: 'Classic',
    requiredLevel: 0,
    faceBg: '#ffffff',
    border: '#000000',
    pip: '#0f172a',
  },
  {
    id: 'ruby',
    label: 'Ruby',
    requiredLevel: 10,
    faceBg: '#fecaca',
    border: '#991b1b',
    pip: '#450a0a',
  },
  {
    id: 'sapphire',
    label: 'Sapphire',
    requiredLevel: 20,
    faceBg: '#bfdbfe',
    border: '#1e3a8a',
    pip: '#172554',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    requiredLevel: 30,
    faceBg: '#bbf7d0',
    border: '#166534',
    pip: '#14532d',
  },
  {
    id: 'amethyst',
    label: 'Amethyst',
    requiredLevel: 40,
    faceBg: '#e9d5ff',
    border: '#6b21a8',
    pip: '#4c1d95',
  },
  {
    id: 'amber',
    label: 'Amber',
    requiredLevel: 50,
    faceBg: '#fde68a',
    border: '#b45309',
    pip: '#78350f',
  },
  {
    id: 'coral',
    label: 'Coral',
    requiredLevel: 60,
    faceBg: '#fed7aa',
    border: '#c2410c',
    pip: '#7c2d12',
  },
  {
    id: 'cyan',
    label: 'Cyan',
    requiredLevel: 70,
    faceBg: '#a5f3fc',
    border: '#0e7490',
    pip: '#164e63',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    requiredLevel: 80,
    faceBg: '#cbd5e1',
    border: '#0f172a',
    pip: '#020617',
  },
  {
    id: 'rosegold',
    label: 'Rose gold',
    requiredLevel: 90,
    faceBg: '#fce7f3',
    border: '#9d174d',
    pip: '#831843',
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    requiredLevel: 100,
    faceBg: '#1e293b',
    border: '#94a3b8',
    pip: '#f8fafc',
  },
];

const DICE_IDS = new Set<DiceId>(DICE_CATALOG.map((d) => d.id));

export function getPlayerLevelForPlayer(player: Pick<Player, 'xp'>): number {
  return getLevel(player.xp ?? 0);
}

export function isDiceUnlocked(diceId: DiceId, level: number): boolean {
  const def = DICE_CATALOG.find((d) => d.id === diceId);
  if (!def) return false;
  return level >= def.requiredLevel;
}

export function countUnlockedDiceThemes(level: number): number {
  return DICE_CATALOG.filter((d) => isDiceUnlocked(d.id, level)).length;
}

export function normalizeDiceId(raw: unknown): DiceId {
  if (typeof raw === 'string' && DICE_IDS.has(raw as DiceId)) {
    return raw as DiceId;
  }
  return 'classic';
}

export function resolveNetworkSelectedDice(
  xp: number,
  requested: DiceId | undefined,
  existing?: DiceId,
): DiceId {
  const level = getLevel(xp);
  if (requested !== undefined) {
    return sanitizeSelectedDice(requested, level);
  }
  if (existing !== undefined) {
    return sanitizeSelectedDice(existing, level);
  }
  return 'classic';
}

export function sanitizeSelectedDice(diceId: DiceId | undefined, level: number): DiceId {
  const normalized = diceId ?? 'classic';
  return isDiceUnlocked(normalized, level) ? normalized : 'classic';
}

export function readSelectedDice(): DiceId {
  try {
    const raw = localStorage.getItem(SELECTED_DICE_STORAGE_KEY);
    return normalizeDiceId(raw);
  } catch {
    return 'classic';
  }
}

export function writeSelectedDice(diceId: DiceId): void {
  localStorage.setItem(SELECTED_DICE_STORAGE_KEY, diceId);
}

export function getDiceThemeDefinition(diceId: DiceId): DiceThemeDefinition {
  return DICE_CATALOG.find((d) => d.id === diceId) ?? DICE_CATALOG[0];
}

/** Held faces: classic stays neutral gray; colored themes darken the face tint. */
export function getDiceHeldFaceBackground(diceId: DiceId, faceBg: string): string {
  if (diceId === 'classic') {
    return '#9ca3af';
  }
  return `color-mix(in srgb, ${faceBg} 72%, #000000)`;
}

export function getDiceThemeStyle(diceId: DiceId): CSSProperties | undefined {
  const def = getDiceThemeDefinition(diceId);
  return {
    ['--dice-face-bg' as string]: def.faceBg,
    ['--dice-face-border' as string]: def.border,
    ['--dice-pip-color' as string]: def.pip,
    ['--dice-held-face-bg' as string]: getDiceHeldFaceBackground(diceId, def.faceBg),
  };
}

export interface LobbyPlayerDiceLookup {
  id: string;
  isBot?: boolean;
  xp?: number;
  selectedDice?: DiceId;
}

export function getLobbyPlayerSanitizedDiceId(
  playerId: string | undefined,
  lobbyPlayers: LobbyPlayerDiceLookup[] | undefined,
): DiceId {
  if (!playerId) {
    return 'classic';
  }
  const lobbyPlayer = lobbyPlayers?.find((p) => p.id === playerId);
  if (!lobbyPlayer) {
    return 'classic';
  }
  if (lobbyPlayer.isBot) {
    return 'classic';
  }
  const level = getLevel(lobbyPlayer.xp ?? 0);
  return sanitizeSelectedDice(lobbyPlayer.selectedDice, level);
}