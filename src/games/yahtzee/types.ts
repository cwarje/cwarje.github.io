import type { PlayerColor } from '../../networking/types';

export interface YahtzeePlayer {
  id: string;
  name: string;
  color: PlayerColor;
  isBot: boolean;
  scorecard: Scorecard;
  totalScore: number;
}

export interface Scorecard {
  ones: number | null;
  twos: number | null;
  threes: number | null;
  fours: number | null;
  fives: number | null;
  sixes: number | null;
  threeOfAKind: number | null;
  fourOfAKind: number | null;
  fullHouse: number | null;
  smallStraight: number | null;
  largeStraight: number | null;
  yahtzee: number | null;
  chance: number | null;
}

export type ScoreCategory = keyof Scorecard;

export interface YahtzeeState {
  players: YahtzeePlayer[];
  currentPlayerIndex: number;
  dice: number[];
  held: boolean[];
  botReadyToReroll?: boolean; // bot has chosen holds and should reroll on next bot step
  rollsLeft: number;
  round: number;
  gameOver: boolean;
  yahtzeeBonus: Record<string, number>; // player id -> bonus count
  lastScoredCategory: Record<string, ScoreCategory | null>; // player id -> most recently scored category
  bonusRollEnabled: boolean;
  bonusRollUsed: Record<string, boolean>; // player id -> whether one-time bonus roll was spent (actual roll)
  bonusRollPending?: boolean; // bonus activated this turn but extra roll not yet taken
}

export type YahtzeeAction =
  | { type: 'roll' }
  | { type: 'toggle-hold'; index: number }
  | { type: 'score'; category: ScoreCategory }
  | { type: 'use-bonus-roll' };
