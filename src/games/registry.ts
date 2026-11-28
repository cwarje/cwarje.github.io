import type { LucideIcon } from 'lucide-react';
import { Dice5, Heart, Club, ArrowUpDown, Crown, LayoutGrid, Hexagon, Layers, Flag, Spade, Triangle } from 'lucide-react';
import type { GameType, Player, GameStartOptions, TableEvent, TableEventInput } from '../networking/types';

import { createYahtzeeState, processYahtzeeAction, isYahtzeeOver, runYahtzeeBotTurn, getYahtzeeWinners, getYahtzeeXpPlacementTiers } from './yahtzee/logic';
import { createFarkleState, processFarkleAction, isFarkleOver, runFarkleBotTurn, getFarkleWinners, getFarkleXpPlacementTiers } from './farkle/logic';
import { createHeartsState, processHeartsAction, isHeartsOver, runHeartsBotTurn, getHeartsWinners, getHeartsXpPlacementTiers } from './hearts/logic';
import { createPokerState, processPokerAction, isPokerOver, runPokerBotTurn, getPokerWinners, getPokerXpPlacementTiers } from './poker/logic';
import { createUpRiverState, processUpRiverAction, isUpRiverOver, runUpRiverBotTurn, getUpRiverWinners, getUpRiverXpPlacementTiers } from './up-and-down-the-river/logic';
import {
  createMobilizationState,
  processMobilizationAction,
  isMobilizationOver,
  runMobilizationBotTurn,
  getMobilizationWinners,
  getMobilizationXpPlacementTiers,
} from './mobilization/logic';
import { createTwelveState, processTwelveAction, isTwelveOver, runTwelveBotTurn, getTwelveWinners, getTwelveXpPlacementTiers } from './twelve/logic';
import {
  createSettlerStateFromPlayers,
  processSettlerActionUnknown,
  isSettlerOverUnknown,
  runSettlerBotTurnUnknown,
  getSettlerWinnersUnknown,
  getSettlerXpPlacementTiers,
} from './settler/logic';
import { createCrossCribState, processCrossCribAction, isCrossCribOver, runCrossCribBotTurn, getCrossCribWinners, getCrossCribXpPlacementTiers } from './cross-crib/logic';
import {
  createCribbageState,
  processCribbageAction,
  isCribbageOver,
  runCribbageBotTurn,
  getCribbageWinners,
  getCribbageXpPlacementTiers,
} from './cribbage/logic';
import { createCasinoState, processCasinoAction, isCasinoOver, runCasinoBotTurn, getCasinoWinners, getCasinoXpPlacementTiers } from './casino/logic';
import {
  createCucumberState,
  processCucumberAction,
  isCucumberOver,
  runCucumberBotTurn,
  getCucumberWinners,
  getCucumberXpPlacementTiers,
} from './cucumber/logic';
import {
  createTensState,
  processTensAction,
  isTensOver,
  runTensBotTurn,
  getTensWinners,
  getTensXpPlacementTiers,
} from './tens/logic';
import { createGolfState, processGolfAction, isGolfOver, runGolfBotTurn, getGolfWinners, getGolfXpPlacementTiers } from './golf/logic';
import {
  createMinigolfState,
  processMinigolfAction,
  isMinigolfOver,
  runMinigolfBotTurn,
  getMinigolfWinners,
} from './minigolf/logic';
import {
  createBackgammonState,
  processBackgammonActionUnknown,
  isBackgammonOverUnknown,
  runBackgammonBotTurnUnknown,
  getBackgammonWinnersUnknown,
  getBackgammonXpPlacementTiers,
} from './backgammon/logic';

import YahtzeeBoard from './yahtzee/YahtzeeBoard';
import YahtzeeOptions from './yahtzee/YahtzeeOptions';
import FarkleBoard from './farkle/FarkleBoard';
import HeartsBoard from './hearts/HeartsBoard';
import PokerBoard from './poker/PokerBoard';
import UpAndDownTheRiverBoard from './up-and-down-the-river/UpAndDownTheRiverBoard';
import MobilizationBoard from './mobilization/MobilizationBoard';
import TwelveBoard from './twelve/TwelveBoard';
import SettlerBoard from './settler/SettlerBoard';
import CrossCribBoard from './cross-crib/CrossCribBoard';
import CribbageBoard from './cribbage/CribbageBoard';
import CasinoBoard from './casino/CasinoBoard';
import CucumberBoard from './cucumber/CucumberBoard';
import TensBoard from './tens/TensBoard';
import GolfBoard from './golf/GolfBoard';
import MinigolfBoard from './minigolf/MinigolfBoard';
import BackgammonBoard from './backgammon/BackgammonBoard';
import BackgammonOptions from './backgammon/BackgammonOptions';

import HeartsOptions from './hearts/HeartsOptions';
import FarkleOptions from './farkle/FarkleOptions';
import UpRiverOptions from './up-and-down-the-river/UpRiverOptions';
import TwelveOptions from './twelve/TwelveOptions';
import CasinoOptions from './casino/CasinoOptions';
import CribbageOptions from './cribbage/CribbageOptions';
import MinigolfOptions from './minigolf/MinigolfOptions';

import HeartsTitleExtra from './hearts/HeartsTitleExtra';
import PokerTitleExtra from './poker/PokerTitleExtra';
import CrossCribTitleExtra from './cross-crib/CrossCribTitleExtra';
import CribbageTitleExtra from './cribbage/CribbageTitleExtra';
import CasinoTitleExtra from './casino/CasinoTitleExtra';
import CasinoToolbarExtra from './casino/CasinoToolbarExtra';
import UpRiverToolbarExtra from './up-and-down-the-river/UpRiverToolbarExtra';
import UpRiverTitleExtra from './up-and-down-the-river/UpRiverTitleExtra';
import TwelveTitleExtra from './twelve/TwelveTitleExtra';
import MobilizationTitleExtra from './mobilization/MobilizationTitleExtra';
import CucumberTitleExtra from './cucumber/CucumberTitleExtra';
import TensTitleExtra from './tens/TensTitleExtra';
import GolfTitleExtra from './golf/GolfTitleExtra';
import BackgammonTitleExtra from './backgammon/BackgammonTitleExtra';
import CucumberOptions from './cucumber/CucumberOptions';
import TensOptions from './tens/TensOptions';
import { PigIcon } from '../components/icons/PigIcon';
import { CribbagePegHolesIcon } from '../components/icons/CribbagePegHolesIcon';
import { CucumberIcon } from '../components/icons/CucumberIcon';
import { MinigolfIcon } from '../components/icons/MinigolfIcon';

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export interface HowToPlay {
  goal: string;
  rules: string[];
  howToPlay: string[];
}

export interface GameTheme {
  gradient: string;
  cardBorder: string;
  hoverBorder: string;
  playersTag: string;
  iconColor: string;
  buttonColors: string;
  panelBg: string;
  labelColor: string;
}

export interface BoardProps {
  state: unknown;
  myId: string;
  onAction: (payload: unknown) => void;
  isHost?: boolean;
  isHandZoomed?: boolean;
  onLeave?: () => void;
  sendTableEvent?: (event: TableEventInput) => void;
  lastTableEvent?: TableEvent | null;
  lobbyPlayers?: Player[];
}

export interface GameOptionsPanelProps {
  onChange: (options: Partial<GameStartOptions>) => void;
  labelClass: string;
  playerCount: number;
  botCount: number;
}

export interface GameHudProps {
  state: unknown;
  isHandZoomed?: boolean;
  myId?: string;
}

// ---------------------------------------------------------------------------
// GameDefinition — the single source of truth for every game
// ---------------------------------------------------------------------------

export interface GameDefinition {
  title: string;
  shortDescription: string;
  playersLabel: string;
  minPlayers: number;
  maxPlayers: number;
  info: HowToPlay;
  icon: LucideIcon;
  theme: GameTheme;

  createState: (players: Player[], options?: GameStartOptions) => unknown;
  processAction: (state: unknown, action: unknown, playerId: string) => unknown;
  isOver: (state: unknown) => boolean;
  runBotTurn: (state: unknown) => unknown;
  getWinners: (state: unknown) => string[];
  /** Placement tiers for site-wide XP (1st/2nd); minigolf uses custom awards instead. */
  getXpPlacementTiers?: (state: unknown) => string[][];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Board: React.ComponentType<any>;
  OptionsPanel?: React.ComponentType<GameOptionsPanelProps>;
  TitleExtra?: React.ComponentType<GameHudProps>;
  ToolbarExtra?: React.ComponentType<GameHudProps>;

  fullBoard?: boolean;
  hasHandZoom?: boolean;
  /** When true, the game uses the shared card-dealing animation and dealer speed setting. */
  hasCardDealing?: boolean;
  /** When true, shuffle player seat order at game start (radial seat-pill games). */
  randomizeSeatOrder?: boolean;
  production?: boolean;
  hudTitleLines?: string[];
  /** When true, the floating HUD title is hidden until `isOver(state)` is true. */
  hideHudTitleDuringPlay?: boolean;
  /** Homepage card ribbon. Set on one game at a time; see README "New game badge". */
  showNewBadge?: boolean;
  /** Homepage card ribbon for beta games. Red pill with white text; may coexist with showNewBadge on other games. */
  showBetaBadge?: boolean;
  /** Homepage ribbon on UTC Sat/Sun; doubles placement XP site-wide those days. */
  showDoubleXpWeekendBadge?: boolean;
  /** If set, only these total player counts (humans + bots) are valid. */
  allowedPlayerCounts?: number[];
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export const GAME_REGISTRY: Record<GameType, GameDefinition> = {
  yahtzee: {
    title: 'Yahtzee',
    shortDescription: 'Roll dice, pick categories, and chase that perfect score. Classic dice game for 1-6 players.',
    playersLabel: '1-6 Players',
    minPlayers: 1,
    maxPlayers: 6,
    info: {
      goal: 'Score the most points by rolling five dice to make certain combinations over 13 rounds.',
      rules: [
        'Each turn you get up to 3 rolls of 5 dice.',
        'After each roll, you may hold any dice and re-roll the rest.',
        'At the end of your turn, you must assign your roll to one unused category on the scorecard.',
        'If your dice don\'t match a category, you score 0 for the chosen slot.',
        'The upper section (Ones through Sixes) scores the sum of matching dice. A bonus of 35 points is awarded if the upper section totals 63 or more.',
        'The lower section includes Three of a Kind, Four of a Kind, Full House (25 pts), Small Straight (30 pts), Large Straight (40 pts), Yahtzee (50 pts), and Chance (sum of all dice).',
        'Optional Bonus roll variant: each player may use one extra roll per game after their third roll on a turn.',
      ],
      howToPlay: [
        'Click "Roll" to roll all five dice.',
        'Click individual dice to hold or unhold them before your next roll.',
        'After up to 3 rolls, click a category on the scorecard to lock in your score for that round.',
        'Play continues until all 13 categories are filled. Highest total wins!',
        'Optional: with Bonus roll enabled at game start, each player gets one extra roll per game to use after their 3 normal rolls on any turn.',
      ],
    },
    icon: Dice5,
    theme: {
      gradient: 'from-amber-500/45 to-orange-600/45',
      cardBorder: 'border-amber-500/40',
      hoverBorder: 'hover:border-amber-500/50',
      playersTag: 'bg-amber-500/25 text-amber-200 border border-amber-500/30',
      iconColor: 'text-amber-400',
      buttonColors: 'bg-amber-600 hover:bg-amber-500',
      panelBg: 'bg-amber-950',
      labelColor: 'text-amber-200',
    },
    createState: (players, options) => createYahtzeeState(players, options),
    processAction: processYahtzeeAction,
    isOver: isYahtzeeOver,
    runBotTurn: runYahtzeeBotTurn,
    getWinners: getYahtzeeWinners,
    getXpPlacementTiers: getYahtzeeXpPlacementTiers,
    Board: YahtzeeBoard,
    OptionsPanel: YahtzeeOptions,
    fullBoard: true,
    production: true,
  },

  farkle: {
    title: 'Farkle',
    shortDescription: 'Push your luck with six dice. Keep scoring combos, avoid a farkle, and bank at the right time.',
    playersLabel: '2-6 Players',
    minPlayers: 2,
    maxPlayers: 6,
    info: {
      goal: 'Be the first player to reach 10,000 points by rolling six dice and banking your turn score.',
      rules: [
        'On your turn, roll all available dice and set aside at least one scoring die or combo.',
        'Single 1s score 100 and single 5s score 50.',
        'Three of a kind scores face value × 100, except three 1s score 1000.',
        'Four/five/six of a kind score 1000/2000/3000 respectively.',
        'A straight (1-2-3-4-5-6) scores 1500, three pairs score 1500, and two triplets score 2500.',
        'If a roll has no scoring dice, you farkle: your unbanked turn points are lost and your turn ends.',
        'If you score with all six dice (hot dice), you may bank those points and end your turn, or roll all six again to try to add more—but a farkle on that roll loses the whole turn.',
        'You must bank at least 500 points in a single turn to get on the board for your first score.',
      ],
      howToPlay: [
        'Click Roll to roll all available dice.',
        'When scoring dice appear, select the dice you want to keep and click Set Aside.',
        'After keeping dice, choose to keep pushing with Roll or secure points with Bank.',
        'If you farkle, your turn score resets to 0 and the next player starts.',
        'Use risk management: large turn totals are tempting, but one bad roll loses the whole turn.',
      ],
    },
    icon: Dice5,
    theme: {
      gradient: 'from-violet-500/45 to-purple-600/45',
      cardBorder: 'border-violet-500/40',
      hoverBorder: 'hover:border-violet-500/50',
      playersTag: 'bg-violet-500/25 text-violet-200 border border-violet-500/30',
      iconColor: 'text-violet-400',
      buttonColors: 'bg-violet-600 hover:bg-violet-500',
      panelBg: 'bg-violet-950',
      labelColor: 'text-violet-200',
    },
    createState: (players, options) =>
      createFarkleState(players, { targetScore: options?.farkleTargetScore }),
    processAction: processFarkleAction,
    isOver: isFarkleOver,
    runBotTurn: runFarkleBotTurn,
    getWinners: getFarkleWinners,
    getXpPlacementTiers: getFarkleXpPlacementTiers,
    Board: FarkleBoard,
    OptionsPanel: FarkleOptions,
    fullBoard: true,
    production: true,
  },

  hearts: {
    title: 'Hearts',
    shortDescription: 'Avoid tricks with hearts and the dreaded Queen of Spades. Or shoot the moon!',
    playersLabel: '4-5 Players',
    minPlayers: 4,
    maxPlayers: 5,
    info: {
      goal: 'Have the fewest points when any player reaches 100. Hearts are worth 1 point each, and the Queen of Spades is worth 13.',
      rules: [
        'With 4 players, a standard 52-card deck is dealt 13 cards each. With 5 players, the 2 of Clubs and 2 of Diamonds are removed and 10 cards are dealt to each player.',
        'Each round, players pass cards to another player. With 4 players, pass 3 cards in rotation: left, right, across, then no pass. With 5 players, pass 2 cards in rotation: left, right, across left, across right, then no pass.',
        'The player with the lowest club leads the first trick: the 2 of Clubs with 4 players, or the 3 of Clubs with 5 players.',
        'You must follow the lead suit if you can. If you can\'t, you may play any card.',
        'Hearts cannot be led until a heart has been "broken" (played on a previous trick).',
        'The player who plays the highest card of the lead suit takes the trick and all its point cards.',
        'If one player takes ALL hearts and the Queen of Spades in a round, they "Shoot the Moon" — they score 0 and everyone else gets 26 points.',
      ],
      howToPlay: [
        'Select the cards to pass at the start of each round (3 with 4 players, 2 with 5 players), then click Pass.',
        'When it\'s your turn, click a valid card from your hand to play it.',
        'Try to avoid winning tricks that contain hearts or the Queen of Spades.',
        'The round ends when all cards are played. A new round begins until someone hits 100 points.',
      ],
    },
    icon: Heart,
    theme: {
      gradient: 'from-rose-500/45 to-pink-600/45',
      cardBorder: 'border-rose-500/40',
      hoverBorder: 'hover:border-rose-500/50',
      playersTag: 'bg-rose-500/25 text-rose-200 border border-rose-500/30',
      iconColor: 'text-rose-400',
      buttonColors: 'bg-rose-600 hover:bg-rose-500',
      panelBg: 'bg-rose-950',
      labelColor: 'text-rose-200',
    },
    createState: (players, options) => createHeartsState(players, { targetScore: options?.targetScore }),
    processAction: processHeartsAction,
    isOver: isHeartsOver,
    runBotTurn: runHeartsBotTurn,
    getWinners: getHeartsWinners,
    getXpPlacementTiers: getHeartsXpPlacementTiers,
    Board: HeartsBoard,
    OptionsPanel: HeartsOptions,
    TitleExtra: HeartsTitleExtra,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
  },

  poker: {
    title: 'Poker',
    shortDescription: 'Texas Hold\'em with blinds, betting rounds, and side pots. Bluff your way to the chips!',
    playersLabel: '2-8 Players',
    minPlayers: 2,
    maxPlayers: 8,
    info: {
      goal: 'Win chips by having the best 5-card hand or by making all other players fold.',
      rules: [
        'Each player is dealt 2 hole cards (face down). Five community cards are dealt face up over three stages: the Flop (3 cards), the Turn (1 card), and the River (1 card).',
        'Make the best 5-card hand from any combination of your 2 hole cards and the 5 community cards.',
        'Hand rankings from highest to lowest: Royal Flush, Straight Flush, Four of a Kind, Full House, Flush, Straight, Three of a Kind, Two Pair, One Pair, High Card.',
        'Two players post forced bets (blinds) each round to create action.',
        'There is a betting round after each deal stage. Players can Check, Bet, Call, Raise, or Fold.',
        'If all but one player folds, the remaining player wins the pot without showing cards.',
        'If multiple players remain after the River, cards are revealed and the best hand wins.',
      ],
      howToPlay: [
        'You\'re dealt 2 cards face down. Check your hand.',
        'Use the action buttons to Fold, Check/Call, or Raise during each betting round.',
        'Watch the community cards appear: Flop (3), Turn (1), River (1).',
        'After the final betting round, the best hand wins the pot. Play continues until one player has all the chips!',
      ],
    },
    icon: Club,
    theme: {
      gradient: 'from-red-500/45 to-red-700/45',
      cardBorder: 'border-red-500/40',
      hoverBorder: 'hover:border-red-500/50',
      playersTag: 'bg-red-500/25 text-red-200 border border-red-500/30',
      iconColor: 'text-red-400',
      buttonColors: 'bg-red-600 hover:bg-red-500',
      panelBg: 'bg-red-950',
      labelColor: 'text-red-200',
    },
    createState: createPokerState,
    processAction: processPokerAction,
    isOver: isPokerOver,
    runBotTurn: runPokerBotTurn,
    getWinners: getPokerWinners,
    getXpPlacementTiers: getPokerXpPlacementTiers,
    Board: PokerBoard,
    TitleExtra: PokerTitleExtra,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
  },

  'up-and-down-the-river': {
    title: 'Up and Down the River',
    shortDescription: 'Bid your exact tricks as rounds rise and fall between 1 and 7 cards. Choose 1-7-1 or 7-1-7 and nail your bids to rack up points.',
    playersLabel: '4-6 Players',
    minPlayers: 4,
    maxPlayers: 6,
    info: {
      goal: 'Score the most points by exactly matching your trick bid each round.',
      rules: [
        'Played with a standard 52-card deck among 4-6 players.',
        'At game start, choose a round order: 1,2,3,4,5,6,7,7,6,5,4,3,2,1 or 7,6,5,4,3,2,1,1,2,3,4,5,6,7 cards per player.',
        'Each round, one card is turned face up after dealing to set the trump suit.',
        'Starting left of the dealer, each player bids how many tricks they expect to win.',
        'When "Allow perfect bids" is off, the dealer cannot bid so that total bids equal tricks available.',
        'You must follow the lead suit if possible. If you cannot, you may play any card, including trump.',
        'A trump card beats non-trump cards. If no trump is played, highest card of the lead suit wins.',
        'Exact bid scores 10 plus tricks won. Missing your bid scores 0.',
      ],
      howToPlay: [
        'When the host starts the game, pick either Up and Down (1-7-1) or Down and Up (7-1-7), and choose whether perfect bids are allowed.',
        'Review your hand and the trump suit, then place your bid when it is your turn.',
        'When a trick starts, click a legal card to play.',
        'Track each player\'s bid and tricks won to gauge risk as the round progresses.',
        'After each round, scores are added and the dealer rotates.',
        'After the final 1-card round, highest total score wins.',
      ],
    },
    icon: ArrowUpDown,
    theme: {
      gradient: 'from-teal-500/45 to-sky-600/45',
      cardBorder: 'border-teal-500/40',
      hoverBorder: 'hover:border-teal-500/50',
      playersTag: 'bg-teal-500/25 text-teal-200 border border-teal-500/30',
      iconColor: 'text-teal-300',
      buttonColors: 'bg-teal-600 hover:bg-teal-500',
      panelBg: 'bg-teal-950',
      labelColor: 'text-teal-200',
    },
    createState: (players, options) => createUpRiverState(players, {
      upRiverStartMode: options?.upRiverStartMode,
      upRiverBiddingStyle: options?.upRiverBiddingStyle,
      allowPerfectBids: options?.allowPerfectBids,
    }),
    processAction: processUpRiverAction,
    isOver: isUpRiverOver,
    runBotTurn: runUpRiverBotTurn,
    getWinners: getUpRiverWinners,
    getXpPlacementTiers: getUpRiverXpPlacementTiers,
    Board: UpAndDownTheRiverBoard,
    OptionsPanel: UpRiverOptions,
    TitleExtra: UpRiverTitleExtra,
    ToolbarExtra: UpRiverToolbarExtra,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
    hudTitleLines: ['Up and Down', 'the River'],
  },

  mobilization: {
    title: 'Mobilization',
    shortDescription:
      'Six rounds of trick-taking and a solitaire grid: dodge penalties, survive the pig, then cash in on positive tricks.',
    playersLabel: '4-6 Players',
    minPlayers: 4,
    maxPlayers: 6,
    info: {
      goal: 'Finish six varied rounds with the highest total score. Many rounds penalize you for taking the wrong cards or tricks.',
      rules: [
        '4–6 players with a 52-card deck; when the count does not divide evenly, low-priority cards are removed each round (shown in the HUD).',
        'Ace is high in trick-taking. There is no trump; follow the lead suit when you can.',
        'Round 1: −2pts for each trick you take.',
        'Round 2: −2pts for each Club card in tricks you win.',
        'Round 3: −5pts for each Queen in tricks you win.',
        'Round 4: −5pts if you capture the King of Clubs in a trick you win, and −5pts if you take the last trick (both can apply).',
        'Round 5 (Solitaire): shared 4×3 grid — middle row only accepts 7s; then build down to ace above and up to king below in that suit. Pass if you cannot play and you take the pig. First to empty their hand gains +5; pig holder −5; everyone −2 per card left in hand.',
        'Round 6: +2pts for each trick you take. Highest total score wins.',
      ],
      howToPlay: [
        'Play proceeds like Up and Down the River for seating and trick layout.',
        'On your turn in a trick round, choose a legal card that follows suit when possible.',
        'In Solitaire, tap a card then a highlighted cell, or play automatically when only one placement exists. Use Pass when you have no legal play.',
        'After each round, scores update; the game ends after round six with final rankings.',
      ],
    },
    icon: PigIcon,
    theme: {
      gradient: 'from-pink-500/45 to-pink-600/45',
      cardBorder: 'border-pink-500/40',
      hoverBorder: 'hover:border-pink-500/50',
      playersTag: 'bg-pink-500/25 text-pink-200 border border-pink-500/30',
      iconColor: 'text-pink-400',
      buttonColors: 'bg-pink-600 hover:bg-pink-500',
      panelBg: 'bg-pink-950',
      labelColor: 'text-pink-200',
    },
    createState: createMobilizationState,
    processAction: processMobilizationAction,
    isOver: isMobilizationOver,
    runBotTurn: runMobilizationBotTurn,
    getWinners: getMobilizationWinners,
    getXpPlacementTiers: getMobilizationXpPlacementTiers,
    Board: MobilizationBoard,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
    hudTitleLines: ['Mobilization'],
    TitleExtra: MobilizationTitleExtra,
  },

  twelve: {
    title: 'Tolva',
    shortDescription: 'Trick-taking with table piles, optional trump, and race-to-12 scoring.',
    playersLabel: '2-4 Players',
    minPlayers: 2,
    maxPlayers: 4,
    info: {
      goal: 'Reach 12 game points by timing trump and tjog calls, winning round points, and taking the last trick.',
      rules: [
        'Play uses a 36-card deck: 6 through Ace in each suit (2-5 removed). Rank order is 6-9, J, Q, K, 10, A (Aces high).',
        'At round start, choose 0–6 table piles per player (0 deals the full deck to hand). With piles, each pile is one face-down card with one face-up card on top; remaining cards go to hand.',
        'On your turn, play either a hand card or, if you have piles, the exposed top card from one of your table piles.',
        'You must follow suit if able (from either hand or exposed pile cards). If you cannot and trump is set, you must play trump if possible; otherwise you may play any card.',
        'If trump is set, highest trump wins the trick; otherwise highest card of the lead suit wins.',
        'When a top pile card is played, any newly exposed face-down card flips face up at the start of the next trick.',
        'With 4 players, opposite seats form fixed teams. Teams share their score toward 12, and captured card points are combined at the end of each round. After winning a trick, you may ask your teammate to set trump if they have a royal pair (K+Q same suit).',
        'Tjog is pronounced like "chog" (soft \'tj\' sound).',
      ],
      howToPlay: [
        'Choose the pile count at launch (0 for hand-only), then review your hand and any table piles.',
        'If it is your turn and you have a royal pair (K+Q same suit), you may set trump (+2) unless your score is 10 or more. In 4-player teams you can also ask your partner to set trump for the same +2 (partner must have the royal pair and score under 10).',
        'After trump is set, you may call tjog (+1 each suit) for each royal pair suit you have; at 11 you cannot call tjog.',
        'Round points from captured cards: J=2, Q=3, K=4, 10=10, A=11, 6-9=0 (total 120).',
        'End of round: +1 for most round points (if unique), +1 for last trick. First to 12 wins; if multiple hit 12 in one round, most round points breaks the tie.',
      ],
    },
    icon: Crown,
    theme: {
      gradient: 'from-blue-500/45 to-indigo-600/45',
      cardBorder: 'border-blue-500/40',
      hoverBorder: 'hover:border-blue-500/50',
      playersTag: 'bg-blue-500/25 text-blue-200 border border-blue-500/30',
      iconColor: 'text-blue-300',
      buttonColors: 'bg-blue-600 hover:bg-blue-500',
      panelBg: 'bg-blue-950',
      labelColor: 'text-blue-200',
    },
    createState: (players, options) => createTwelveState(players, { pileCount: options?.pileCount }),
    processAction: processTwelveAction,
    isOver: isTwelveOver,
    runBotTurn: runTwelveBotTurn,
    getWinners: getTwelveWinners,
    getXpPlacementTiers: getTwelveXpPlacementTiers,
    Board: TwelveBoard,
    OptionsPanel: TwelveOptions,
    TitleExtra: TwelveTitleExtra,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
  },

  settler: {
    title: 'Settler',
    shortDescription: 'Settle the island, grow your road network, and race to 10 victory points.',
    playersLabel: '3-4 Players',
    minPlayers: 3,
    maxPlayers: 4,
    info: {
      goal: 'Reach 10 victory points first by building settlements/cities, developing roads, and using development cards.',
      rules: [
        'The game starts with two setup rounds: each player places one settlement and one connected road per round.',
        'On your turn, roll dice to produce resources from matching number tokens, unless a 7 is rolled.',
        'If a 7 is rolled, players with more than 7 resource cards discard half, then the active player moves the robber.',
        'Build roads, settlements, and cities by paying resources; cities upgrade your own settlements.',
        'You can buy and play development cards (one per turn), use maritime trade at 4:1, and compete for Longest Road/Largest Army.',
      ],
      howToPlay: [
        'In setup, click highlighted vertices to place settlements and highlighted edges for roads.',
        'During your turn, roll dice, then click build buttons and place pieces on highlighted legal spots.',
        'Use the bottom action bar for core turn actions and the right panel for trade/development tools.',
        'Watch VP totals in the player strip; first to 10 wins.',
      ],
    },
    icon: Hexagon,
    theme: {
      gradient: 'from-amber-500/45 to-yellow-600/45',
      cardBorder: 'border-amber-500/40',
      hoverBorder: 'hover:border-amber-500/50',
      playersTag: 'bg-amber-500/25 text-amber-200 border border-amber-500/30',
      iconColor: 'text-amber-300',
      buttonColors: 'bg-amber-600 hover:bg-amber-500',
      panelBg: 'bg-amber-950',
      labelColor: 'text-amber-200',
    },
    createState: createSettlerStateFromPlayers,
    processAction: processSettlerActionUnknown,
    isOver: isSettlerOverUnknown,
    runBotTurn: runSettlerBotTurnUnknown,
    getWinners: getSettlerWinnersUnknown,
    getXpPlacementTiers: getSettlerXpPlacementTiers,
    Board: SettlerBoard,
    fullBoard: true,
    production: true,
  },

  'cross-crib': {
    title: 'Cross Crib',
    shortDescription:
      'Score points by forming cribbage hands in a 5×5 grid. Rows vs columns over 4 rounds; the dealer’s crib also scores as a 5-card hand with the starter.',
    playersLabel: '2 / 4 Players',
    minPlayers: 2,
    maxPlayers: 4,
    allowedPlayerCounts: [2, 4],
    info: {
      goal:
        'Score the most points from cribbage hands in rows and columns and from the dealer’s crib (with the starter) over 4 rounds.',
      rules: [
        '2-player or 4-player (teams of 2, partners sit across). Standard 52-card deck.',
        '5×5 grid with one card dealt face-up to the center as the starter (used in both its row and column).',
        '2 players: 14 cards each (then choose 2 for the crib). 4 players: 7 cards each (then choose 1 for the crib).',
        'The crib is four cards face down under the dealer’s name (2p) or dealer team (4p). After the grid is full, crib cards flip one at a time; the crib scores as a 5-card cribbage hand with the starter, and those points go to the dealer’s side.',
        'Players take turns placing one card into any empty space. Card fades in from your seat direction.',
        'Each row, each column, and the dealer’s crib are scored as 5-card cribbage hands with the starter: 15s (2 pts each), pairs (2/6/12), runs, flush (5 pts), knobs (Jack matching starter suit).',
        'You count points in the column direction (the columns in front of you). Your opponents count the rows. In 4-player, your team counts columns; the other team counts rows.',
        '4 rounds. Highest total wins.',
      ],
      howToPlay: [
        'Everyone selects cards for the crib, then confirm. Place one card from your hand per turn.',
        'Row scores appear to the right, column scores above. Both update live.',
        'After all 24 plays fill the grid, the crib reveals and scores; then a summary shows round totals.',
        'After 4 rounds, the highest score wins.',
      ],
    },
    icon: LayoutGrid,
    theme: {
      gradient: 'from-emerald-500/45 to-teal-600/45',
      cardBorder: 'border-emerald-500/40',
      hoverBorder: 'hover:border-emerald-500/50',
      playersTag: 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/30',
      iconColor: 'text-emerald-300',
      buttonColors: 'bg-emerald-600 hover:bg-emerald-500',
      panelBg: 'bg-emerald-950',
      labelColor: 'text-emerald-200',
    },
    createState: createCrossCribState,
    processAction: processCrossCribAction,
    isOver: isCrossCribOver,
    runBotTurn: runCrossCribBotTurn,
    getWinners: getCrossCribWinners,
    getXpPlacementTiers: getCrossCribXpPlacementTiers,
    Board: CrossCribBoard,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
    hudTitleLines: ['Cross Crib'],
    TitleExtra: CrossCribTitleExtra,
  },

  cribbage: {
    title: 'Cribbage',
    shortDescription:
      'Classic cribbage: crib discard, cut for starter, pegging to 31, then count hands and crib. 2–4 players; 4p is partnerships (across the table).',
    playersLabel: '2–4 Players',
    minPlayers: 2,
    maxPlayers: 4,
    allowedPlayerCounts: [2, 3, 4],
    info: {
      goal: 'Be first to 121 (or 61 in a short game) — individually in 2–3p, or as a team in 4p partnerships.',
      rules: [
        '2 players: six cards each, discard two to the dealer’s crib (four crib cards). 3 players: five each plus one card to the crib before discards, then each discards one to the crib. 4 players (partners): five each, each discards one to the crib; partners sit across (seats 0 & 2 vs 1 & 3).',
        'The player left of the dealer (pone) cuts the stock; the card at the chosen index becomes the starter. If the starter is a Jack, the dealer scores two (heels).',
        'Pegging: play cards in turn; running total may not exceed 31. Score fifteens and thirty-ones for two, pairs and runs as in standard cribbage, then reset the count when needed. Say go when you cannot play.',
        'Show: each hand (four cards plus starter) scores in order clockwise from the pone; the dealer scores the crib last. Crib points go to the dealer, or to the dealer’s team in 4p.',
        'Flushes: four in hand same suit (starter may differ) scores four; all five same suit scores five. Crib flush only if all five match.',
      ],
      howToPlay: [
        'Select crib discards and confirm. As pone, pick a cut index on the stock and cut.',
        'Play a legal card from your hand when it is your pegging turn, or tap Go if you cannot play.',
        'The host advances the counting steps automatically after pegging; you can use Next (manual) if you are the host.',
      ],
    },
    icon: CribbagePegHolesIcon,
    theme: {
      gradient: 'from-cyan-500/45 to-blue-600/45',
      cardBorder: 'border-cyan-500/40',
      hoverBorder: 'hover:border-cyan-500/50',
      playersTag: 'bg-cyan-500/25 text-cyan-200 border border-cyan-500/30',
      iconColor: 'text-cyan-400',
      buttonColors: 'bg-cyan-600 hover:bg-cyan-500',
      panelBg: 'bg-cyan-950',
      labelColor: 'text-cyan-200',
    },
    createState: (players, options) => createCribbageState(players, options),
    processAction: processCribbageAction,
    isOver: isCribbageOver,
    runBotTurn: runCribbageBotTurn,
    getWinners: getCribbageWinners,
    getXpPlacementTiers: getCribbageXpPlacementTiers,
    Board: CribbageBoard,
    OptionsPanel: CribbageOptions,
    TitleExtra: CribbageTitleExtra,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
    hudTitleLines: ['Cribbage'],
  },

  casino: {
    title: 'Casino',
    shortDescription:
      'Take cards from the table by matching, summing, or building. Play to 11, to 21, or one full deal per player — highest score wins.',
    playersLabel: '2-4 Players',
    minPlayers: 2,
    maxPlayers: 4,
    info: {
      goal: 'Score points by taking cards and earning bonuses. Choose a match length: first to 11, first to 21, or one scoring round per player (each deals once); highest total wins.',
      rules: [
        'Standard 52-card deck. Ace = 1, 2-10 = face value, J/Q/K = rank only (no numerical value for sums). 4 players play in teams of 2 (partners sit opposite). 2 or 3 players play individually.',
        'Deal 4 cards to each player and 4 face-up to the table. When all hands are empty, deal 4 more cards to each player (no new table cards) until the deck is exhausted.',
        'On your turn, play one card and either Take, Build, or Trail.',
        'Take: Match your played card to table cards by rank, or to groups of numeric cards (A-10) that sum to your card\'s value. Face cards only take by matching rank.',
        'Build: combine a hand card with table cards to form a build with a declared total value (2-10). You must hold a card that can take the build later.',
        'Extend Build: add a card from your hand to an existing build, increasing its declared value. Any player may extend or take any build.',
        'Trail: place a card face-up on the table if you cannot or choose not to take or build. You cannot trail if you own a build on the table.',
        'Clean table: taking all cards from the table scores 1 bonus point. After the last play, remaining table cards go to the last player who took.',
        'Ties: if two or more players/teams tie for most cards or most spades, no one receives those points.',
      ],
      howToPlay: [
        'Click a card in your hand to select it, then click table cards to select what to take or build with.',
        'Use the action buttons (Take, Build, Trail) that appear based on your selection.',
        'Building groups table cards with your played card into a combined unit — take it later with a matching-value card.',
        'Score points at round end: most cards (1), most spades (2), 10 of diamonds (2), 2 of spades (1), each Ace (1), each clean table (1), last trick (1).',
      ],
    },
    icon: Layers,
    theme: {
      gradient: 'from-lime-500/45 to-green-600/45',
      cardBorder: 'border-lime-500/40',
      hoverBorder: 'hover:border-lime-500/50',
      playersTag: 'bg-lime-500/25 text-lime-200 border border-lime-500/30',
      iconColor: 'text-lime-400',
      buttonColors: 'bg-lime-600 hover:bg-lime-500',
      panelBg: 'bg-lime-950',
      labelColor: 'text-lime-200',
    },
    createState: (players, options) =>
      createCasinoState(players, { matchLength: options?.casinoMatchLength }),
    processAction: processCasinoAction,
    isOver: isCasinoOver,
    runBotTurn: runCasinoBotTurn,
    getWinners: getCasinoWinners,
    getXpPlacementTiers: getCasinoXpPlacementTiers,
    Board: CasinoBoard,
    OptionsPanel: CasinoOptions,
    TitleExtra: CasinoTitleExtra,
    ToolbarExtra: CasinoToolbarExtra,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
    hudTitleLines: ['Casino'],
  },

  minigolf: {
    title: 'Mini Golf',
    shortDescription: 'Putt through randomly generated holes at the same time as your friends — lowest total strokes wins.',
    playersLabel: '1-8 Players',
    minPlayers: 1,
    maxPlayers: 8,
    info: {
      goal: 'Finish every hole in the fewest strokes — lowest total after the course wins.',
      rules: [
        'The host picks 3, 9, or 18 holes (default 9); every hole is randomly generated with walls and hazards.',
        'Choose a course theme — Classic or Random — that affects look, friction, and hazard types.',
        'Each hole has a par from 2 to 5 based on how tricky the layout is.',
        'Everyone putts at the same time. By default balls pass through each other; enable ball collisions in game options to bounce off other players.',
        'Sink your ball in the cup to finish the hole; your stroke count is your score for that hole.',
        'Landing in a water hazard sinks your ball and returns it to the tee with a penalty stroke. Desert courses may have sand traps that slow the ball without sinking it.',
        'If you reach par + 4 strokes without holing out, the hole scores double par and you move on.',
        'After everyone finishes a hole, a scorecard appears briefly before the next hole starts.',
        'Lowest total strokes after the final hole wins.',
      ],
      howToPlay: [
        'Wait for your ball to stop, then press and drag back from it to aim — like a slingshot.',
        'Drag further for more power; the arrow shows your shot direction.',
        'Release to putt. Banks off walls are your friend.',
      ],
    },
    icon: MinigolfIcon,
    theme: {
      gradient: 'from-purple-300/55 to-violet-400/45',
      cardBorder: 'border-purple-300/50',
      hoverBorder: 'hover:border-purple-300/65',
      playersTag: 'bg-purple-400/30 text-purple-50 border border-purple-300/45',
      iconColor: 'text-purple-200',
      buttonColors: 'bg-purple-400 hover:bg-purple-300',
      panelBg: 'bg-purple-950',
      labelColor: 'text-purple-100',
    },
    createState: createMinigolfState,
    processAction: processMinigolfAction,
    isOver: isMinigolfOver,
    runBotTurn: runMinigolfBotTurn,
    getWinners: getMinigolfWinners,
    Board: MinigolfBoard,
    OptionsPanel: MinigolfOptions,
    fullBoard: true,
    production: true,
    showDoubleXpWeekendBadge: true,
    hudTitleLines: ['Mini Golf'],
    hideHudTitleDuringPlay: true,
  },

  cucumber: {
    title: 'Cucumber',
    shortDescription: 'Avoid the last trick — or get pickled at 30 or 50 points.',
    playersLabel: '3–6 Players',
    minPlayers: 3,
    maxPlayers: 6,
    info: {
      goal: 'Have the fewest penalty points when someone reaches the loss threshold (30 or 50).',
      rules: [
        'Each hand deals 7 cards. Suits do not matter — only rank.',
        'On each trick you must play a card equal to or higher than the highest card in the trick, or your lowest card. You can always choose to play your lowest card.',
        'When an Ace is in the trick, every following player must play their lowest card — you cannot put an Ace on an Ace.',
        'The highest card wins the trick; tied ranks go to the last card played.',
        'Only the 7th trick scores: penalty points equal the card rank (Ace = 14, King = 13, Queen = 12, Jack = 11, number cards = face value).',
        'The game ends when any player reaches 30 or 50 penalty points. Lowest score wins.',
      ],
      howToPlay: [
        'Play high cards early so you can keep a low card for the final trick.',
        'Watch the penalty scores — players near the threshold become desperate to dump the last trick.',
        'When an Ace is played, everyone after must sacrifice their lowest card.',
      ],
    },
    icon: CucumberIcon,
    theme: {
      gradient: 'from-green-500/45 to-emerald-600/45',
      cardBorder: 'border-green-500/40',
      hoverBorder: 'hover:border-green-500/50',
      playersTag: 'bg-green-500/25 text-green-200 border border-green-500/30',
      iconColor: 'text-green-400',
      buttonColors: 'bg-green-600 hover:bg-green-500',
      panelBg: 'bg-green-950',
      labelColor: 'text-green-200',
    },
    createState: createCucumberState,
    processAction: processCucumberAction,
    isOver: isCucumberOver,
    runBotTurn: runCucumberBotTurn,
    getWinners: getCucumberWinners,
    getXpPlacementTiers: getCucumberXpPlacementTiers,
    Board: CucumberBoard,
    OptionsPanel: CucumberOptions,
    TitleExtra: CucumberTitleExtra,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
    hudTitleLines: ['Cucumber'],
  },

  tens: {
    title: '10s',
    shortDescription: 'Clear the center pile with sets of four — but tens in your hand at the end cost 25.',
    playersLabel: '3–10 Players',
    minPlayers: 3,
    maxPlayers: 10,
    info: {
      goal: 'Go out first each round with the lowest total score when someone reaches the game threshold.',
      rules: [
        'Each player gets 20 cards: four face-down table piles with a face-up card on each, plus twelve in hand.',
        'On your turn, play one or more cards of the same rank from your hand or exposed pile tops.',
        'The next player must play equal or lower rank (Ace low, King high). Playing higher takes the entire center pile into your hand.',
        'Four or more cards of the same rank in the center clears the pile and earns an extra turn.',
        'Tens are wild: play a ten anytime to clear the center pile and take another turn. Tens left in your hand at round end score 25 points each.',
        'When a pile top is played, the face-down card beneath flips and must be played before your turn ends.',
      ],
      howToPlay: [
        'Select matching cards in your hand or on your piles, then tap Play.',
        'Dump high cards early, but watch the tens — they are powerful and expensive if you get stuck holding them.',
      ],
    },
    icon: Spade,
    theme: {
      gradient: 'from-rose-500/45 to-red-700/45',
      cardBorder: 'border-rose-500/40',
      hoverBorder: 'hover:border-rose-500/50',
      playersTag: 'bg-rose-500/25 text-rose-100 border border-rose-500/30',
      iconColor: 'text-rose-300',
      buttonColors: 'bg-rose-600 hover:bg-rose-500',
      panelBg: 'bg-rose-950',
      labelColor: 'text-rose-200',
    },
    createState: createTensState,
    processAction: processTensAction,
    isOver: isTensOver,
    runBotTurn: runTensBotTurn,
    getWinners: getTensWinners,
    getXpPlacementTiers: getTensXpPlacementTiers,
    Board: TensBoard,
    OptionsPanel: TensOptions,
    TitleExtra: TensTitleExtra,
    fullBoard: true,
    hasHandZoom: true,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
    hudTitleLines: ['10s'],
  },

  backgammon: {
    title: 'Backgammon',
    shortDescription: 'Race your fifteen checkers home — hit blots, block points, and bear off first to win.',
    playersLabel: '2 Players',
    minPlayers: 2,
    maxPlayers: 2,
    allowedPlayerCounts: [2],
    info: {
      goal: 'Bear off all fifteen checkers before your opponent.',
      rules: [
        'Two players alternate turns rolling two dice and moving checkers toward their home board.',
        'A checker moves the number of pips shown on a die along your direction. Doubles grant four moves of that value.',
        'Landing on a point with a single opponent checker hits it to the bar; that checker must re-enter before other moves.',
        'Two or more checkers on a point block it. You must use both dice when possible; if only one die can be played, you must use the higher one.',
        'Once all your checkers are in your home board, you may bear them off. First to bear off all fifteen wins.',
      ],
      howToPlay: [
        'Tap Roll dice on your turn, then tap a highlighted checker and a destination point.',
        'Tap the bar to move checkers that were hit. Tap the bear-off tray when bearing off is legal.',
        'Green highlights show valid destinations; gold shows your selected checker.',
      ],
    },
    icon: Triangle,
    theme: {
      gradient: 'from-amber-800/50 to-stone-700/50',
      cardBorder: 'border-amber-700/40',
      hoverBorder: 'hover:border-amber-600/50',
      playersTag: 'bg-amber-800/30 text-amber-100 border border-amber-600/30',
      iconColor: 'text-amber-200',
      buttonColors: 'bg-amber-700 hover:bg-amber-600',
      panelBg: 'bg-stone-950',
      labelColor: 'text-amber-100',
    },
    createState: (players, options) => createBackgammonState(players, options),
    processAction: processBackgammonActionUnknown,
    isOver: isBackgammonOverUnknown,
    runBotTurn: runBackgammonBotTurnUnknown,
    getWinners: getBackgammonWinnersUnknown,
    getXpPlacementTiers: getBackgammonXpPlacementTiers,
    Board: BackgammonBoard,
    TitleExtra: BackgammonTitleExtra,
    OptionsPanel: BackgammonOptions,
    fullBoard: true,
    production: true,
    hudTitleLines: ['Backgammon'],
  },

  golf: {
    title: 'Golf',
    shortDescription: 'Six table cards, draw and swap, column pairs cancel — lowest score after 9 holes wins.',
    playersLabel: '2-6 Players',
    minPlayers: 2,
    maxPlayers: 6,
    info: {
      goal: 'Finish 9 holes with the lowest total score on your six table cards.',
      rules: [
        'Each player has six cards arranged in two rows of three on the table — no hand of cards.',
        'At the start of each hole, each player flips two table cards in turn before play begins. Other cards stay face down until flipped by a swap or after discarding a stock draw.',
        'On your turn, draw from the stock or take the top discard. After drawing from stock, either discard that card or swap it with one of your table cards (the replaced card goes to the discard pile). If you discard a stock draw, you may flip one face-down table card before ending your turn. After taking the discard, you must swap it with a table card.',
        'Matching ranks in the same column score zero for that column (e.g. two 7s in one column). Otherwise: Ace = 1, 2 = -2, 3–10 = face value, Jack/Queen = 10, King = 0. A 2×2 block of four matching ranks scores -20.',
        'When one player has all six cards face up, every other player gets one final turn, then the hole is scored.',
        'Play nine holes; lowest cumulative total wins.',
      ],
      howToPlay: [
        'At the start of each hole, tap two face-down table cards when it is your turn.',
        'Tap Draw or Take discard in the bottom HUD on your turn.',
        'After drawing, tap a table card to swap, or Discard drawn if you drew from stock.',
        'After discarding a stock draw, tap a face-down card to flip it, or tap Skip beside the HUD text.',
        'Watch the running totals in the title bar and seat pills.',
      ],
    },
    icon: Flag,
    theme: {
      gradient: 'from-orange-500/50 to-orange-700/50',
      cardBorder: 'border-orange-500/50',
      hoverBorder: 'hover:border-orange-400/60',
      playersTag: 'bg-orange-500/30 text-orange-100 border border-orange-400/40',
      iconColor: 'text-orange-400',
      buttonColors: 'bg-orange-600 hover:bg-orange-500',
      panelBg: 'bg-orange-950',
      labelColor: 'text-orange-100',
    },
    createState: createGolfState,
    processAction: processGolfAction,
    isOver: isGolfOver,
    runBotTurn: runGolfBotTurn,
    getWinners: getGolfWinners,
    getXpPlacementTiers: getGolfXpPlacementTiers,
    Board: GolfBoard,
    TitleExtra: GolfTitleExtra,
    fullBoard: true,
    hasHandZoom: false,
    hasCardDealing: true,
    randomizeSeatOrder: true,
    production: true,
    hudTitleLines: ['Golf'],
  },
};

export function gameHasCardDealing(gameType: GameType | null): boolean {
  return gameType != null && GAME_REGISTRY[gameType].hasCardDealing === true;
}

/** All registered game types */
export const ALL_GAME_TYPES: GameType[] = [
  'yahtzee',
  'hearts',
  'minigolf',
  'up-and-down-the-river',
  'cucumber',
  'golf',
  'cribbage',
  'mobilization',
  'casino',
  'tens',
  'twelve',
  'farkle',
  'cross-crib',
  'backgammon',
  'settler',
  'poker',
];

/** Game types shown in production (homepage order) */
export const PRODUCTION_GAME_TYPES: GameType[] = [
  'yahtzee',
  'hearts',
  'minigolf',
  'up-and-down-the-river',
  'cucumber',
  'golf',
  'cribbage',
  'mobilization',
  'casino',
  'tens',
  'twelve',
  'farkle',
  'cross-crib',
  'backgammon',
  'settler',
  'poker',
];
