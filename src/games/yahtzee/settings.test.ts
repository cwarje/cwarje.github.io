import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_YAHTZEE_HOST_SETTINGS,
  normalizeYahtzeeHostSettings,
  readStoredYahtzeeSettings,
  writeStoredYahtzeeSettings,
} from './settings';

const STORAGE_KEY = 'yahtzeeHostSettings';

describe('yahtzee settings', () => {
  afterEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('normalizeYahtzeeHostSettings returns valid settings unchanged', () => {
    expect(normalizeYahtzeeHostSettings({ yahtzeeBonusRoll: true })).toEqual({
      yahtzeeBonusRoll: true,
    });
  });

  it('normalizeYahtzeeHostSettings defaults invalid or missing fields', () => {
    expect(normalizeYahtzeeHostSettings(null)).toEqual(DEFAULT_YAHTZEE_HOST_SETTINGS);
    expect(normalizeYahtzeeHostSettings({})).toEqual(DEFAULT_YAHTZEE_HOST_SETTINGS);
    expect(normalizeYahtzeeHostSettings({ yahtzeeBonusRoll: 'on' })).toEqual(
      DEFAULT_YAHTZEE_HOST_SETTINGS,
    );
  });

  it('readStoredYahtzeeSettings reads from localStorage', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ yahtzeeBonusRoll: true }));
    expect(readStoredYahtzeeSettings()).toEqual({ yahtzeeBonusRoll: true });
  });

  it('readStoredYahtzeeSettings defaults when localStorage is empty', () => {
    expect(readStoredYahtzeeSettings()).toEqual(DEFAULT_YAHTZEE_HOST_SETTINGS);
  });

  it('readStoredYahtzeeSettings defaults on corrupt JSON', () => {
    window.localStorage.setItem(STORAGE_KEY, '{not json');
    expect(readStoredYahtzeeSettings()).toEqual(DEFAULT_YAHTZEE_HOST_SETTINGS);
  });

  it('writeStoredYahtzeeSettings persists normalized JSON', () => {
    writeStoredYahtzeeSettings({ yahtzeeBonusRoll: true });
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!)).toEqual({
      yahtzeeBonusRoll: true,
    });
  });

  it('writeStoredYahtzeeSettings normalizes invalid values before persisting', () => {
    writeStoredYahtzeeSettings({ yahtzeeBonusRoll: 'yes' as unknown as boolean });
    expect(readStoredYahtzeeSettings()).toEqual(DEFAULT_YAHTZEE_HOST_SETTINGS);
  });
});