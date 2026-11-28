import { describe, it, expect } from 'vitest';
import {
  createYahtzeeState,
  processYahtzeeAction,
  runYahtzeeBotTurn,
  willYahtzeeBotScore,
} from './logic';
import type { Player } from '../../networking/types';
import type { YahtzeeState } from './types';

function humanPlayer(id = 'human'): Player {
  return {
    id,
    name: 'Human',
    color: 'blue',
    isBot: false,
    isHost: true,
    connected: true,
  };
}

describe('createYahtzeeState bonus roll', () => {
  it('disables bonus roll by default', () => {
    const state = createYahtzeeState([humanPlayer()]) as YahtzeeState;
    expect(state.bonusRollEnabled).toBe(false);
    expect(state.bonusRollUsed).toEqual({});
  });

  it('enables bonus roll when requested in options', () => {
    const state = createYahtzeeState([humanPlayer()], { yahtzeeBonusRoll: true }) as YahtzeeState;
    expect(state.bonusRollEnabled).toBe(true);
  });
});

describe('processYahtzeeAction use-bonus-roll', () => {
  function baseState(overrides: Partial<YahtzeeState> = {}): YahtzeeState {
    return {
      players: [
        {
          id: 'human',
          name: 'Human',
          color: 'blue',
          isBot: false,
          scorecard: {
            ones: null,
            twos: null,
            threes: null,
            fours: null,
            fives: null,
            sixes: null,
            threeOfAKind: null,
            fourOfAKind: null,
            fullHouse: null,
            smallStraight: null,
            largeStraight: null,
            yahtzee: null,
            chance: null,
          },
          totalScore: 0,
        },
      ],
      currentPlayerIndex: 0,
      dice: [1, 1, 2, 2, 3],
      held: [false, false, false, false, false],
      botReadyToReroll: false,
      rollsLeft: 0,
      round: 1,
      gameOver: false,
      yahtzeeBonus: {},
      lastScoredCategory: {},
      bonusRollEnabled: true,
      bonusRollUsed: {},
      ...overrides,
    };
  }

  it('grants one roll when eligible', () => {
    const state = baseState();
    const next = processYahtzeeAction(state, { type: 'use-bonus-roll' }, 'human') as YahtzeeState;
    expect(next.rollsLeft).toBe(1);
    expect(next.bonusRollPending).toBe(true);
    expect(next.bonusRollUsed.human).toBeUndefined();
    expect(next.dice).toEqual(state.dice);
  });

  it('rejects when feature disabled', () => {
    const state = baseState({ bonusRollEnabled: false });
    const next = processYahtzeeAction(state, { type: 'use-bonus-roll' }, 'human');
    expect(next).toBe(state);
  });

  it('rejects when rolls remain', () => {
    const state = baseState({ rollsLeft: 1 });
    const next = processYahtzeeAction(state, { type: 'use-bonus-roll' }, 'human');
    expect(next).toBe(state);
  });

  it('rejects when bonus already used', () => {
    const state = baseState({ bonusRollUsed: { human: true } });
    const next = processYahtzeeAction(state, { type: 'use-bonus-roll' }, 'human');
    expect(next).toBe(state);
  });

  it('allows roll after bonus is activated', () => {
    const afterBonus = processYahtzeeAction(
      baseState(),
      { type: 'use-bonus-roll' },
      'human',
    ) as YahtzeeState;
    const afterRoll = processYahtzeeAction(afterBonus, { type: 'roll' }, 'human') as YahtzeeState;
    expect(afterRoll.rollsLeft).toBe(0);
    expect(afterRoll.dice).not.toEqual(afterBonus.dice);
    expect(afterRoll.bonusRollUsed.human).toBe(true);
    expect(afterRoll.bonusRollPending).toBe(false);
  });

  it('does not spend bonus when scoring without rolling after activation', () => {
    const afterBonus = processYahtzeeAction(
      baseState(),
      { type: 'use-bonus-roll' },
      'human',
    ) as YahtzeeState;
    const afterScore = processYahtzeeAction(
      afterBonus,
      { type: 'score', category: 'chance' },
      'human',
    ) as YahtzeeState;
    expect(afterScore.bonusRollUsed.human).toBeUndefined();
    expect(afterScore.bonusRollPending).toBe(false);

    const laterTurn = {
      ...afterScore,
      currentPlayerIndex: 0,
      rollsLeft: 0,
      dice: [1, 1, 2, 2, 3],
    } as YahtzeeState;
    const canActivateAgain = processYahtzeeAction(
      laterTurn,
      { type: 'use-bonus-roll' },
      'human',
    ) as YahtzeeState;
    expect(canActivateAgain.rollsLeft).toBe(1);
    expect(canActivateAgain.bonusRollPending).toBe(true);
  });
});

describe('bot bonus roll', () => {
  it('spends bonus on a weak roll instead of scoring immediately', () => {
    const state: YahtzeeState = {
      players: [
        {
          id: 'bot',
          name: 'Bot',
          color: 'red',
          isBot: true,
          scorecard: {
            ones: null,
            twos: null,
            threes: null,
            fours: null,
            fives: null,
            sixes: null,
            threeOfAKind: null,
            fourOfAKind: null,
            fullHouse: null,
            smallStraight: null,
            largeStraight: null,
            yahtzee: null,
            chance: null,
          },
          totalScore: 0,
        },
      ],
      currentPlayerIndex: 0,
      dice: [1, 1, 2, 2, 3],
      held: [false, false, false, false, false],
      botReadyToReroll: false,
      rollsLeft: 0,
      round: 1,
      gameOver: false,
      yahtzeeBonus: {},
      lastScoredCategory: {},
      bonusRollEnabled: true,
      bonusRollUsed: {},
    };

    expect(willYahtzeeBotScore(state)).toBe(false);
    const activated = runYahtzeeBotTurn(state) as YahtzeeState;
    expect(activated.rollsLeft).toBe(1);
    expect(activated.bonusRollPending).toBe(true);
    expect(activated.bonusRollUsed.bot).toBeUndefined();

    const withHolds = runYahtzeeBotTurn(activated) as YahtzeeState;
    const afterRoll = runYahtzeeBotTurn(withHolds) as YahtzeeState;
    expect(afterRoll.bonusRollUsed.bot).toBe(true);
    expect(afterRoll.bonusRollPending).toBe(false);
  });

  it('scores when bonus is disabled', () => {
    const state: YahtzeeState = {
      players: [
        {
          id: 'bot',
          name: 'Bot',
          color: 'red',
          isBot: true,
          scorecard: {
            ones: null,
            twos: null,
            threes: null,
            fours: null,
            fives: null,
            sixes: null,
            threeOfAKind: null,
            fourOfAKind: null,
            fullHouse: null,
            smallStraight: null,
            largeStraight: null,
            yahtzee: null,
            chance: null,
          },
          totalScore: 0,
        },
      ],
      currentPlayerIndex: 0,
      dice: [1, 1, 2, 2, 3],
      held: [false, false, false, false, false],
      botReadyToReroll: false,
      rollsLeft: 0,
      round: 1,
      gameOver: false,
      yahtzeeBonus: {},
      lastScoredCategory: {},
      bonusRollEnabled: false,
      bonusRollUsed: {},
    };

    const next = runYahtzeeBotTurn(state) as YahtzeeState;
    expect(next.rollsLeft).toBe(3);
    expect(next.currentPlayerIndex).toBe(0);
  });
});