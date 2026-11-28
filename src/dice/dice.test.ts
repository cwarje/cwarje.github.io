import { describe, it, expect, beforeEach } from 'vitest';
import {
  DICE_CATALOG,
  SELECTED_DICE_STORAGE_KEY,
  countUnlockedDiceThemes,
  getDiceHeldFaceBackground,
  getLobbyPlayerSanitizedDiceId,
  isDiceUnlocked,
  readSelectedDice,
  sanitizeSelectedDice,
  writeSelectedDice,
} from './dice';

describe('dice', () => {
  beforeEach(() => {
    localStorage.removeItem(SELECTED_DICE_STORAGE_KEY);
  });

  it('unlocks classic at any level and tier themes every 10 levels', () => {
    expect(isDiceUnlocked('classic', 0)).toBe(true);
    expect(isDiceUnlocked('classic', 1)).toBe(true);
    expect(isDiceUnlocked('ruby', 9)).toBe(false);
    expect(isDiceUnlocked('ruby', 10)).toBe(true);
    expect(isDiceUnlocked('sapphire', 19)).toBe(false);
    expect(isDiceUnlocked('sapphire', 20)).toBe(true);
    expect(isDiceUnlocked('emerald', 30)).toBe(true);
    expect(isDiceUnlocked('amethyst', 39)).toBe(false);
    expect(isDiceUnlocked('amethyst', 40)).toBe(true);
    expect(isDiceUnlocked('amber', 50)).toBe(true);
    expect(isDiceUnlocked('coral', 59)).toBe(false);
    expect(isDiceUnlocked('coral', 60)).toBe(true);
    expect(isDiceUnlocked('obsidian', 99)).toBe(false);
    expect(isDiceUnlocked('obsidian', 100)).toBe(true);
  });

  it('counts unlocked themes at representative levels', () => {
    expect(countUnlockedDiceThemes(1)).toBe(1);
    expect(countUnlockedDiceThemes(49)).toBe(5);
    expect(countUnlockedDiceThemes(50)).toBe(6);
    expect(countUnlockedDiceThemes(100)).toBe(DICE_CATALOG.length);
  });

  it('uses neutral gray held face for classic and darkened tint for colored themes', () => {
    expect(getDiceHeldFaceBackground('classic', '#ffffff')).toBe('#9ca3af');
    expect(getDiceHeldFaceBackground('ruby', '#fecaca')).toBe(
      'color-mix(in srgb, #fecaca 72%, #000000)',
    );
  });

  it('sanitizes locked selections to classic', () => {
    expect(sanitizeSelectedDice('emerald', 10)).toBe('classic');
    expect(sanitizeSelectedDice('emerald', 30)).toBe('emerald');
    expect(sanitizeSelectedDice(undefined, 1)).toBe('classic');
  });

  it('persists selected dice in localStorage', () => {
    expect(readSelectedDice()).toBe('classic');
    writeSelectedDice('ruby');
    expect(readSelectedDice()).toBe('ruby');
  });

  it('resolves lobby player dice for humans and bots', () => {
    const lobby = [
      { id: 'human', xp: 3500, selectedDice: 'emerald' as const },
      { id: 'bot', isBot: true, xp: 5000, selectedDice: 'ruby' as const },
    ];
    expect(getLobbyPlayerSanitizedDiceId('human', lobby)).toBe('emerald');
    expect(getLobbyPlayerSanitizedDiceId('bot', lobby)).toBe('classic');
    expect(getLobbyPlayerSanitizedDiceId('missing', lobby)).toBe('classic');
    expect(getLobbyPlayerSanitizedDiceId(undefined, lobby)).toBe('classic');
  });

  it('sanitizes locked lobby dice selections', () => {
    const lobby = [{ id: 'p1', xp: 5, selectedDice: 'emerald' as const }];
    expect(getLobbyPlayerSanitizedDiceId('p1', lobby)).toBe('classic');
  });
});