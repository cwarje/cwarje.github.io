import React, { createContext, useContext, useCallback, useRef, useState, useEffect } from 'react';
import Peer from 'peerjs';
type DataConnection = ReturnType<Peer['connect']>;
import { createHostPeer, createClientPeer, connectToPeer, destroyPeer, isRetryableJoinError } from './peer';
import { generateRoomCode } from '../utils/roomCode';
import { getDeviceId } from '../utils/deviceId';
import type {
  RoomState,
  RoomContextValue,
  GameType,
  Player,
  ClientMessage,
  HostMessage,
  PlayerColor,
  GameStartOptions,
  TableEvent,
  TableEventInput,
  DealerSpeed,
  HatId,
  DiceId,
} from './types';
import { readStoredDealerSpeed, normalizeDealerSpeed } from './dealerSpeed';
import { normalizePlayerColor } from './playerColors';
import { readFavoriteBots, resolveBotsForCount, type FavoriteBot } from './favoriteBots';
import {
  createInitialGameState,
  processGameAction,
  checkGameOver,
  runSingleBotTurn,
  getGameWinners,
} from '../games/gameEngine';
import { isJoinSessionReady, syncRoomAndGameState } from './syncRoomAndGameState';
import type { HeartsState } from '../games/hearts/types';
import { getHeartsPassCount } from '../games/hearts/logic';
import type { PokerState } from '../games/poker/types';
import type { YahtzeeState } from '../games/yahtzee/types';
import type { FarkleState } from '../games/farkle/types';
import type { UpRiverState } from '../games/up-and-down-the-river/types';
import { isMobilizationDevJumpAction, type MobilizationState } from '../games/mobilization/types';
import { canAskTeammateTrump } from '../games/twelve/logic';
import type { TwelveState } from '../games/twelve/types';
import type { SettlerState } from '../games/settler/types';
import type { MinigolfState } from '../games/minigolf/types';
import type { BackgammonState } from '../games/backgammon/types';
import {
  applySettlerIdleTimeout,
  reconcileSettlerTurnDeadlineAfterAction,
  getSettlerIdleActorId,
} from '../games/settler/logic';
import type { CrossCribState } from '../games/cross-crib/types';
import { cribCardsToSelect } from '../games/cross-crib/types';
import type { CribbageState } from '../games/cribbage/types';
import type { CasinoState } from '../games/casino/types';
import type { CucumberState } from '../games/cucumber/types';
import type { TensState } from '../games/tens/types';
import { tensAnnouncementDelayMs } from '../games/tens/tensAnimMetrics';
import { CARDS_PER_PLAYER } from '../games/tens/types';
import type { GolfState } from '../games/golf/types';
import { dealHoldDurationMs, registerDealHoldExtender } from '../games/shared/dealTiming';
import { willYahtzeeBotScore } from '../games/yahtzee/logic';
import { shouldBotBank } from '../games/farkle/logic';
import { GAME_REGISTRY } from '../games/registry';
import { shufflePlayers } from '../games/shared/shufflePlayers';
import { getLevel, readPlayerXp, writePlayerXp } from '../xp/progress';
import {
  readSelectedHat,
  resolveNetworkSelectedHat,
  sanitizeSelectedHat,
  writeSelectedHat,
} from '../hats/hats';
import {
  readSelectedDice,
  resolveNetworkSelectedDice,
  sanitizeSelectedDice,
  writeSelectedDice,
} from '../dice/dice';

function createBotId(): string {
  return `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function resolveBotName(name: string, usedNames: Set<string>): string {
  if (!usedNames.has(name)) return name;
  const withSuffix = `${name} (bot)`;
  if (!usedNames.has(withSuffix)) return withSuffix;
  let i = 2;
  while (usedNames.has(`${name} (${i})`)) i += 1;
  return `${name} (${i})`;
}

function createBotsFromFavorites(
  favorites: FavoriteBot[],
  existingPlayers: Player[],
): Player[] {
  const usedNames = new Set(existingPlayers.map((p) => p.name));
  return favorites.map((favorite) => {
    const name = resolveBotName(favorite.name, usedNames);
    usedNames.add(name);
    return {
      id: createBotId(),
      name,
      color: favorite.color,
      isBot: true,
      isHost: false,
      connected: true,
    };
  });
}

function isPokerHostControlAction(payload: unknown): payload is { type: 'next-hand' | 'end-session' } {
  if (typeof payload !== 'object' || payload === null) return false;
  const actionType = (payload as { type?: unknown }).type;
  return actionType === 'next-hand' || actionType === 'end-session';
}

function isCasinoStartNextRoundAction(payload: unknown): boolean {
  if (typeof payload !== 'object' || payload === null) return false;
  return (payload as { type?: unknown }).type === 'start-next-round';
}

function isGolfHostControlAction(payload: unknown): boolean {
  if (typeof payload !== 'object' || payload === null) return false;
  const actionType = (payload as { type?: unknown }).type;
  return actionType === 'start-next-hole' || actionType === 'show-final-results';
}

function isBackgammonStartNextGameAction(payload: unknown): boolean {
  if (typeof payload !== 'object' || payload === null) return false;
  return (payload as { type?: unknown }).type === 'start-next-game';
}

function isCribbageAdvanceShowAction(payload: unknown): boolean {
  if (typeof payload !== 'object' || payload === null) return false;
  return (payload as { type?: unknown }).type === 'advance-show';
}

/**
 * For radial-seat card games, identifies the current deal and how many cards it
 * animates so the host can pause turn scheduling until the dealing animation
 * (see useDealAnimation) has finished. The `signature` must change exactly when
 * a fresh deal occurs and mirrors each board's `dealKey`. Returns null for games
 * without a deal animation.
 */
function getRoundDealInfo(gameType: GameType | null, state: unknown): { signature: string; cardCount: number } | null {
  const sumHand = (players: { hand: { length: number }[] | { length: number } }[]): number =>
    players.reduce((total, p) => total + (Array.isArray(p.hand) ? p.hand.length : 0), 0);

  switch (gameType) {
    case 'hearts': {
      const s = state as HeartsState;
      return { signature: `hearts-${s.roundNumber}`, cardCount: sumHand(s.players) };
    }
    case 'up-and-down-the-river': {
      const s = state as UpRiverState;
      return { signature: `river-${s.roundIndex}`, cardCount: sumHand(s.players) };
    }
    case 'mobilization': {
      const s = state as MobilizationState;
      if (s.phase === 'round-end') return null;
      const dealSize =
        s.players.length > 0 && s.cardsPerTrickRound > 0
          ? s.players.length * s.cardsPerTrickRound
          : sumHand(s.players);
      if (dealSize <= 0) return null;
      // Signature is round-only so playing cards mid-round does not re-trigger the deal hold.
      return { signature: `mob-${s.roundIndex}`, cardCount: dealSize };
    }
    case 'cribbage': {
      const s = state as CribbageState;
      return { signature: `crib-${s.dealerIndex}`, cardCount: sumHand(s.players) };
    }
    case 'cross-crib': {
      const s = state as CrossCribState;
      return {
        signature: `xcrib-${s.roundNumber}`,
        cardCount: sumHand(s.players) + (s.starterCard ? 1 : 0),
      };
    }
    case 'casino': {
      const s = state as CasinoState;
      return {
        signature: `casino-${s.roundNumber}-${s.dealNumberInRound}`,
        cardCount: sumHand(s.players) + (s.dealNumberInRound === 1 ? 4 : 0),
      };
    }
    case 'twelve': {
      const s = state as TwelveState;
      const pileCards = s.players.reduce(
        (total, p) =>
          total + p.frontPiles.reduce((sum, pile) => sum + (pile.bottomCard ? 1 : 0) + (pile.topCard ? 1 : 0), 0),
        0,
      );
      return { signature: `twelve-${s.roundNumber}`, cardCount: sumHand(s.players) + pileCards };
    }
    case 'poker': {
      const s = state as PokerState;
      const holeCards = s.players.reduce((total, p) => total + p.holeCards.length, 0);
      return { signature: `poker-${s.handNumber}`, cardCount: holeCards };
    }
    case 'cucumber': {
      const s = state as CucumberState;
      if (s.phase === 'hand-end' && s.gameOver) return null;
      return { signature: `cucumber-${s.handNumber}`, cardCount: sumHand(s.players) };
    }
    case 'tens': {
      const s = state as TensState;
      if (s.phase === 'round-end' && s.gameOver) return null;
      return { signature: `tens-${s.roundNumber}`, cardCount: s.players.length * CARDS_PER_PLAYER };
    }
    case 'golf': {
      const s = state as GolfState;
      if (s.phase === 'game-over') return null;
      return { signature: `golf-${s.holeNumber}`, cardCount: s.players.length * 6 };
    }
    default:
      return null;
  }
}

function shouldTransitionRoomToFinished(gameType: GameType, state: unknown): boolean {
  if (!checkGameOver(gameType, state) || gameType === 'poker') return false;
  if (gameType === 'cribbage') {
    const cribbageState = state as CribbageState;
    return cribbageState.phase === 'game-over';
  }
  if (gameType === 'golf') {
    return (state as GolfState).phase === 'game-over';
  }
  return true;
}

function applyProfileToGameState(
  gameType: GameType,
  state: unknown,
  playerId: string,
  playerName: string,
  playerColor: PlayerColor
): unknown {
  if (!state) return state;

  switch (gameType) {
    case 'yahtzee': {
      const current = state as YahtzeeState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'hearts': {
      const current = state as HeartsState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'farkle': {
      const current = state as FarkleState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'up-and-down-the-river': {
      const current = state as UpRiverState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'cucumber': {
      const current = state as CucumberState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'tens': {
      const current = state as TensState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'golf': {
      const current = state as GolfState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'mobilization': {
      const current = state as MobilizationState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'poker': {
      const current = state as PokerState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'twelve': {
      const current = state as TwelveState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'settler': {
      const current = state as SettlerState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'cross-crib': {
      const current = state as CrossCribState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'backgammon': {
      const current = state as BackgammonState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      }) as BackgammonState['players'];
      return changed ? { ...current, players } : current;
    }
    case 'cribbage': {
      const current = state as CribbageState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'casino': {
      const current = state as CasinoState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    case 'minigolf': {
      const current = state as MinigolfState;
      let changed = false;
      const players = current.players.map((player) => {
        if (player.id !== playerId) return player;
        if (player.name === playerName && player.color === playerColor) return player;
        changed = true;
        return { ...player, name: playerName, color: playerColor };
      });
      return changed ? { ...current, players } : current;
    }
    default:
      return state;
  }
}

const RoomContext = createContext<RoomContextValue | null>(null);

export function useRoomContext(): RoomContextValue {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRoomContext must be inside RoomProvider');
  return ctx;
}

export function RoomProvider({ children }: { children: React.ReactNode }) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [gameState, setGameState] = useState<unknown>(null);
  const [lastTableEvent, setLastTableEvent] = useState<TableEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [myId, setMyId] = useState<string>('');

  const peerRef = useRef<Peer | null>(null);
  // deviceId -> DataConnection (for host tracking clients)
  const connectionsRef = useRef<Map<string, DataConnection>>(new Map());
  // conn.peer -> deviceId (reverse lookup for incoming messages)
  const peerDeviceMapRef = useRef<Map<string, string>>(new Map());
  const roomRef = useRef<RoomState | null>(null);
  const gameStateRef = useRef<unknown>(null);
  const reconnectingRef = useRef(false);
  const roomCodeRef = useRef<string>('');
  const tableEventSequenceRef = useRef(0);
  // Host: grace period timers for disconnected clients (deviceId -> timer)
  const disconnectTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const hostKeepaliveCleanupRef = useRef<(() => void) | null>(null);

  const deviceId = getDeviceId();

  const setupHostKeepalive = useCallback(() => {
    hostKeepaliveCleanupRef.current?.();
    const keepHostAlive = () => {
      const peer = peerRef.current;
      if (!peer || peer.destroyed || roomRef.current?.hostId !== deviceId) return;
      if (!peer.open) {
        peer.reconnect();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        keepHostAlive();
      }
    };
    window.addEventListener('focus', keepHostAlive);
    document.addEventListener('visibilitychange', onVisibilityChange);
    hostKeepaliveCleanupRef.current = () => {
      window.removeEventListener('focus', keepHostAlive);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [deviceId]);

  // Keep refs in sync
  useEffect(() => { roomRef.current = room; }, [room]);
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
  useEffect(() => { roomCodeRef.current = room?.roomCode ?? ''; }, [room?.roomCode]);
  useEffect(() => { reconnectingRef.current = reconnecting; }, [reconnecting]);

  const isHost = room?.hostId === myId;

  const myPlayer = room?.players.find(p => p.id === myId) ?? null;

  // Broadcast to all connected clients
  const broadcast = useCallback((msg: HostMessage) => {
    connectionsRef.current.forEach((conn) => {
      if (conn.open) {
        conn.send(msg);
      }
    });
  }, []);

  const broadcastRoomState = useCallback((rs: RoomState) => {
    broadcast({ type: 'room-state', state: rs });
  }, [broadcast]);

  const broadcastGameState = useCallback((gs: unknown) => {
    broadcast({ type: 'game-state', state: gs });
  }, [broadcast]);

  const publishTableEvent = useCallback((event: TableEvent) => {
    setLastTableEvent(event);
    broadcast({ type: 'table-event', event });
  }, [broadcast]);

  const nextTableEventSequence = useCallback(() => {
    tableEventSequenceRef.current += 1;
    return tableEventSequenceRef.current;
  }, []);

  // Host: handle incoming connection
  const handleConnection = useCallback((conn: DataConnection) => {
    conn.on('data', (data) => {
      const msg = data as ClientMessage;
      const currentRoom = roomRef.current;
      if (!currentRoom) return;

      switch (msg.type) {
        case 'join': {
          const clientDeviceId = msg.deviceId;
          peerDeviceMapRef.current.set(conn.peer, clientDeviceId);

          const existingPlayer = currentRoom.players.find(p => p.id === clientDeviceId);

          if (existingPlayer) {
            // Reconnecting player — cancel any pending grace period disconnect timer
            const pendingTimer = disconnectTimersRef.current.get(clientDeviceId);
            if (pendingTimer) {
              clearTimeout(pendingTimer);
              disconnectTimersRef.current.delete(clientDeviceId);
            }
            // Update connection and mark connected
            connectionsRef.current.set(clientDeviceId, conn);
            const reconnectXp = msg.xp !== undefined ? msg.xp : (existingPlayer.xp ?? 0);
            const reconnectHat = resolveNetworkSelectedHat(
              reconnectXp,
              msg.selectedHat,
              existingPlayer.selectedHat,
            );
            const reconnectDice = resolveNetworkSelectedDice(
              reconnectXp,
              msg.selectedDice,
              existingPlayer.selectedDice,
            );
            const updatedRoom = {
              ...currentRoom,
              players: currentRoom.players.map(p =>
                p.id === clientDeviceId
                  ? {
                      ...p,
                      connected: true,
                      name: msg.playerName,
                      color: msg.playerColor,
                      ...(msg.xp !== undefined ? { xp: msg.xp } : {}),
                      selectedHat: reconnectHat,
                      selectedDice: reconnectDice,
                    }
                  : p
              ),
            };
            setRoom(updatedRoom);
            broadcastRoomState(updatedRoom);

            const currentGs = gameStateRef.current;
            const updatedGs =
              currentRoom.phase !== 'lobby' && currentRoom.gameType && currentGs
                ? applyProfileToGameState(currentRoom.gameType, currentGs, clientDeviceId, msg.playerName, msg.playerColor)
                : currentGs;
            if (updatedGs && updatedGs !== currentGs) {
              setGameState(updatedGs);
              broadcastGameState(updatedGs);
            }

            // If game is in progress, send current game state to this client
            if (currentRoom.phase !== 'lobby' && updatedGs) {
              conn.send({ type: 'game-state', state: updatedGs } as HostMessage);
            }
          } else {
            // New player
            const joinXp = msg.xp ?? 0;
            const newPlayer: Player = {
              id: clientDeviceId,
              name: msg.playerName,
              color: msg.playerColor,
              isBot: false,
              isHost: false,
              connected: true,
              xp: joinXp,
              selectedHat: resolveNetworkSelectedHat(joinXp, msg.selectedHat),
              selectedDice: resolveNetworkSelectedDice(joinXp, msg.selectedDice),
            };
            connectionsRef.current.set(clientDeviceId, conn);
            const updatedRoom = {
              ...currentRoom,
              players: [...currentRoom.players, newPlayer],
            };
            setRoom(updatedRoom);
            broadcastRoomState(updatedRoom);

            const joinGs =
              currentRoom.phase !== 'lobby' && currentRoom.gameType && gameStateRef.current
                ? applyProfileToGameState(
                    currentRoom.gameType,
                    gameStateRef.current,
                    clientDeviceId,
                    msg.playerName,
                    msg.playerColor,
                  )
                : gameStateRef.current;
            if (currentRoom.phase !== 'lobby' && joinGs) {
              conn.send({ type: 'game-state', state: joinGs } as HostMessage);
            }
          }
          break;
        }
        case 'update-profile': {
          const senderDeviceId = peerDeviceMapRef.current.get(conn.peer);
          if (!senderDeviceId || senderDeviceId !== msg.deviceId) return;

          const profilePlayer = currentRoom.players.find((p) => p.id === senderDeviceId);
          const profileXp = msg.xp !== undefined
            ? msg.xp
            : (profilePlayer?.xp ?? 0);
          const profileHat = msg.selectedHat !== undefined
            ? resolveNetworkSelectedHat(profileXp, msg.selectedHat)
            : sanitizeSelectedHat(profilePlayer?.selectedHat, getLevel(profileXp));
          const profileDice = msg.selectedDice !== undefined
            ? resolveNetworkSelectedDice(profileXp, msg.selectedDice)
            : sanitizeSelectedDice(profilePlayer?.selectedDice, getLevel(profileXp));
          const updatedRoom = {
            ...currentRoom,
            players: currentRoom.players.map((player) =>
              player.id === senderDeviceId
                ? {
                    ...player,
                    name: msg.playerName,
                    color: msg.playerColor,
                    ...(msg.xp !== undefined ? { xp: msg.xp } : {}),
                    selectedHat: profileHat,
                    selectedDice: profileDice,
                  }
                : player
            ),
          };
          setRoom(updatedRoom);
          broadcastRoomState(updatedRoom);

          const currentGs = gameStateRef.current;
          const updatedGs =
            currentRoom.phase !== 'lobby' && currentRoom.gameType && currentGs
              ? applyProfileToGameState(currentRoom.gameType, currentGs, senderDeviceId, msg.playerName, msg.playerColor)
              : currentGs;
          if (updatedGs && updatedGs !== currentGs) {
            setGameState(updatedGs);
            broadcastGameState(updatedGs);
          }
          break;
        }
        case 'action': {
          if (!currentRoom.gameType) break;
          const allowDevMobilizationJump =
            import.meta.env.DEV &&
            currentRoom.gameType === 'mobilization' &&
            isMobilizationDevJumpAction(msg.payload);
          if (
            currentRoom.phase !== 'playing' &&
            !(allowDevMobilizationJump && currentRoom.phase === 'finished')
          ) {
            break;
          }
          const mappedDeviceId = peerDeviceMapRef.current.get(conn.peer);
          const claimedDeviceId = typeof msg.deviceId === 'string' ? msg.deviceId : null;
          const senderDeviceId = mappedDeviceId ?? claimedDeviceId;
          if (!senderDeviceId) return;
          if (mappedDeviceId && claimedDeviceId && mappedDeviceId !== claimedDeviceId) return;
          if (!mappedDeviceId) {
            const isKnownPlayer = currentRoom.players.some(player => player.id === senderDeviceId);
            if (!isKnownPlayer) return;
            peerDeviceMapRef.current.set(conn.peer, senderDeviceId);
          }
          if (
            currentRoom.gameType === 'poker'
            && isPokerHostControlAction(msg.payload)
            && senderDeviceId !== currentRoom.hostId
          ) {
            return;
          }
          if (
            currentRoom.gameType === 'casino'
            && isCasinoStartNextRoundAction(msg.payload)
            && senderDeviceId !== currentRoom.hostId
          ) {
            return;
          }
          if (
            currentRoom.gameType === 'cribbage'
            && isCribbageAdvanceShowAction(msg.payload)
            && senderDeviceId !== currentRoom.hostId
          ) {
            return;
          }
          if (
            currentRoom.gameType === 'golf'
            && isGolfHostControlAction(msg.payload)
            && senderDeviceId !== currentRoom.hostId
          ) {
            return;
          }
          if (
            currentRoom.gameType === 'backgammon'
            && isBackgammonStartNextGameAction(msg.payload)
            && senderDeviceId !== currentRoom.hostId
          ) {
            return;
          }
          const currentGs = gameStateRef.current;
          const wasFinished = currentRoom.phase === 'finished';
          const newGs = processGameAction(currentRoom.gameType, currentGs, msg.payload, senderDeviceId);
          if (newGs !== currentGs) {
            setGameState(newGs);
            broadcastGameState(newGs);
            let roomForPhase = roomRef.current ?? currentRoom;
            if (wasFinished && allowDevMobilizationJump) {
              roomForPhase = { ...roomForPhase, phase: 'playing' as const };
              setRoom(roomForPhase);
              broadcastRoomState(roomForPhase);
            }
            // Check for game over (poker stays in 'playing' phase for continuous play)
            if (shouldTransitionRoomToFinished(currentRoom.gameType, newGs)) {
              const finishedRoom = { ...roomForPhase, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
          break;
        }
        case 'table-event': {
          if (!currentRoom.gameType || currentRoom.phase !== 'playing') break;
          const mappedDeviceId = peerDeviceMapRef.current.get(conn.peer);
          const claimedDeviceId = typeof msg.deviceId === 'string' ? msg.deviceId : null;
          const senderDeviceId = mappedDeviceId ?? claimedDeviceId;
          if (!senderDeviceId) return;
          if (mappedDeviceId && claimedDeviceId && mappedDeviceId !== claimedDeviceId) return;
          if (!currentRoom.players.some(player => player.id === senderDeviceId)) return;
          if (typeof msg.event.id !== 'string' || typeof msg.event.kind !== 'string') return;

          const event: TableEvent = {
            ...msg.event,
            gameType: currentRoom.gameType,
            fromPlayerId: senderDeviceId,
            createdAt: nextTableEventSequence(),
          };
          publishTableEvent(event);
          break;
        }
        case 'leave': {
          const leavingDeviceId = peerDeviceMapRef.current.get(conn.peer);
          if (!leavingDeviceId) return;

          // For poker during play, process leave-table action to fold/remove from game state
          if (currentRoom.gameType === 'poker' && currentRoom.phase === 'playing' && gameStateRef.current) {
            const newGs = processGameAction('poker', gameStateRef.current, { type: 'leave-table' }, leavingDeviceId);
            if (newGs !== gameStateRef.current) {
              setGameState(newGs);
              broadcastGameState(newGs);
            }
          }

          const updatedRoom2 = {
            ...currentRoom,
            players: currentRoom.players.filter(p => p.id !== leavingDeviceId),
          };
          setRoom(updatedRoom2);
          broadcastRoomState(updatedRoom2);
          connectionsRef.current.delete(leavingDeviceId);
          peerDeviceMapRef.current.delete(conn.peer);
          break;
        }
      }
    });

    conn.on('close', () => {
      const currentRoom = roomRef.current;
      if (!currentRoom) return;
      const disconnectedDeviceId = peerDeviceMapRef.current.get(conn.peer);
      if (!disconnectedDeviceId) return;

      // Remove stale connection refs immediately (reconnection will re-add them)
      connectionsRef.current.delete(disconnectedDeviceId);
      peerDeviceMapRef.current.delete(conn.peer);

      // Start grace period — give client time to reconnect before marking disconnected
      const GRACE_PERIOD_MS = 15_000;
      const timer = setTimeout(() => {
        disconnectTimersRef.current.delete(disconnectedDeviceId);
        const latestRoom = roomRef.current;
        if (!latestRoom) return;
        // Only mark disconnected if the player hasn't already reconnected
        const player = latestRoom.players.find(p => p.id === disconnectedDeviceId);
        if (player && player.connected) {
          const updatedRoom = {
            ...latestRoom,
            players: latestRoom.players.map(p =>
              p.id === disconnectedDeviceId ? { ...p, connected: false } : p
            ),
          };
          setRoom(updatedRoom);
          broadcastRoomState(updatedRoom);
        }
      }, GRACE_PERIOD_MS);
      disconnectTimersRef.current.set(disconnectedDeviceId, timer);
    });

    // Don't add to connectionsRef here — wait for the 'join' message which has the deviceId
  }, [broadcastRoomState, broadcastGameState, publishTableEvent, nextTableEventSequence]);

  // Client: auto-reconnect on disconnect with exponential backoff
  const attemptReconnect = useCallback(async () => {
    if (reconnectingRef.current) return;
    const currentRoomCode = roomCodeRef.current;
    if (!currentRoomCode) return;

    reconnectingRef.current = true;
    setReconnecting(true);

    const storedName = localStorage.getItem('playerName') || 'Player';
    const storedColor = normalizePlayerColor(localStorage.getItem('playerColor'));
    const MAX_ATTEMPTS = 3;
    const BACKOFF_MS = [1000, 2000, 4000];

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      await new Promise(r => setTimeout(r, BACKOFF_MS[attempt]));

      // Abort if user left the room while waiting
      if (!reconnectingRef.current) return;

      try {
        // Clean up old peer
        destroyPeer(peerRef.current);
        peerRef.current = null;
        connectionsRef.current.clear();
        peerDeviceMapRef.current.clear();

        const peer = await createClientPeer();
        if (!reconnectingRef.current) { destroyPeer(peer); return; }
        peerRef.current = peer;

        const conn = await connectToPeer(peer, currentRoomCode);
        if (!reconnectingRef.current) { destroyPeer(peer); return; }

        // Wait for room-state to confirm reconnection succeeded
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Timeout')), 5000);
          let done = false;
          let latestRoom: RoomState | null = null;

          const tryResolveJoin = () => {
            if (done || !latestRoom) return;
            if (!isJoinSessionReady(latestRoom, gameStateRef.current)) return;
            done = true;
            clearTimeout(timeout);
            resolve();
          };

          conn.on('data', (data) => {
            const msg = data as HostMessage;
            switch (msg.type) {
              case 'room-state': {
                latestRoom = msg.state;
                const synced = syncRoomAndGameState(msg.state, gameStateRef.current);
                setRoom(synced.room);
                if (synced.clearGameState) {
                  gameStateRef.current = null;
                  setGameState(null);
                }
                tryResolveJoin();
                break;
              }
              case 'game-state':
                gameStateRef.current = msg.state;
                setGameState(msg.state);
                tryResolveJoin();
                break;
              case 'error':
                if (!done) { done = true; clearTimeout(timeout); reject(new Error(msg.message)); }
                break;
              case 'host-disconnected':
                roomRef.current = null;
                setError('Host disconnected');
                setRoom(null);
                setGameState(null);
                connectionsRef.current.clear();
                peerDeviceMapRef.current.clear();
                destroyPeer(peerRef.current);
                peerRef.current = null;
                if (!done) { done = true; clearTimeout(timeout); reject(new Error('Host disconnected')); }
                break;
            }
          });

          conn.on('close', () => {
            if (!done) {
              done = true;
              clearTimeout(timeout);
              reject(new Error('Connection closed'));
              return;
            }
            // Disconnected again after successful reconnection — retry
            if (roomRef.current && !reconnectingRef.current) {
              attemptReconnectRef.current();
            } else if (!reconnectingRef.current) {
              setError('Disconnected from host');
              setRoom(null);
              setGameState(null);
            }
          });

          connectionsRef.current.set(conn.peer, conn);
          conn.send({
            type: 'join',
            playerName: storedName,
            playerColor: storedColor,
            deviceId,
            xp: readPlayerXp(),
            selectedHat: sanitizeSelectedHat(
              readSelectedHat(),
              getLevel(readPlayerXp()),
            ),
            selectedDice: sanitizeSelectedDice(
              readSelectedDice(),
              getLevel(readPlayerXp()),
            ),
          } as ClientMessage);
        });

        // Reconnection succeeded
        reconnectingRef.current = false;
        setReconnecting(false);
        return;
      } catch {
        // If host disconnected, don't retry
        if (!roomRef.current) {
          reconnectingRef.current = false;
          setReconnecting(false);
          return;
        }
        // Otherwise continue to next attempt
      }
    }

    // All attempts failed
    reconnectingRef.current = false;
    setReconnecting(false);
    setError('Lost connection to host');
    setRoom(null);
    setGameState(null);
    destroyPeer(peerRef.current);
    peerRef.current = null;
  }, [deviceId]);

  const attemptReconnectRef = useRef(attemptReconnect);
  useEffect(() => { attemptReconnectRef.current = attemptReconnect; }, [attemptReconnect]);

  // Create lobby as host (no game type — game is chosen when starting)
  const createLobby = useCallback(async (playerName: string, playerColor: PlayerColor): Promise<string> => {
    setError(null);
    setConnecting(true);
    try {
      // If already connected, clean up first
      if (peerRef.current) {
        connectionsRef.current.forEach(conn => conn.close());
        connectionsRef.current.clear();
        peerDeviceMapRef.current.clear();
        destroyPeer(peerRef.current);
        peerRef.current = null;
      }

      const roomCode = generateRoomCode();
      const peer = await createHostPeer(roomCode);

      // If another operation (e.g. joinRoom) started while we were awaiting,
      // it will have set peerRef.current to its own peer. Abort this lobby creation.
      if (peerRef.current !== null) {
        destroyPeer(peer);
        return roomCodeRef.current || roomCode;
      }

      peerRef.current = peer;
      setMyId(deviceId);

      const hostXp = readPlayerXp();
      const hostPlayer: Player = {
        id: deviceId,
        name: playerName,
        color: playerColor,
        isBot: false,
        isHost: true,
        connected: true,
        xp: hostXp,
        selectedHat: sanitizeSelectedHat(readSelectedHat(), getLevel(hostXp)),
        selectedDice: sanitizeSelectedDice(readSelectedDice(), getLevel(hostXp)),
      };

      const newRoom: RoomState = {
        roomCode,
        gameType: null,
        players: [hostPlayer],
        phase: 'lobby',
        hostId: deviceId,
        wins: {},
        dealerSpeed: readStoredDealerSpeed(),
      };

      setRoom(newRoom);
      peer.on('connection', handleConnection);

      peer.on('disconnected', () => {
        peer.reconnect();
      });

      setupHostKeepalive();

      return roomCode;
    } catch (err) {
      setError((err as Error).message);
      throw err;
    } finally {
      setConnecting(false);
    }
  }, [handleConnection, deviceId, setupHostKeepalive]);

  // Shared logic for joining a room (used by joinRoom and rejoinRoom)
  const joinRoomInternal = useCallback(async (roomCode: string, playerName: string, playerColor: PlayerColor) => {
    setError(null);
    setConnecting(true);
    const JOIN_MAX_ATTEMPTS = 2;
    const JOIN_BACKOFF_MS = [0, 1500];
    try {
      // If already connected, silently close the old connection first
      if (peerRef.current) {
        const currentRoom = roomRef.current;

        // Null out refs immediately so that conn.on('close') handlers from the
        // old connection won't attempt auto-reconnect to the old room.
        roomRef.current = null;
        roomCodeRef.current = '';
        hostKeepaliveCleanupRef.current?.();
        hostKeepaliveCleanupRef.current = null;

        if (currentRoom && currentRoom.hostId === deviceId) {
          // We're the host — notify clients that we're shutting down
          connectionsRef.current.forEach((conn) => {
            if (conn.open) {
              conn.send({ type: 'host-disconnected' } as HostMessage);
            }
          });
        } else {
          // We're a client — notify host that we're leaving
          connectionsRef.current.forEach((conn) => {
            if (conn.open) {
              conn.send({ type: 'leave' } as ClientMessage);
            }
          });
        }
        connectionsRef.current.forEach(conn => conn.close());
        connectionsRef.current.clear();
        peerDeviceMapRef.current.clear();
        destroyPeer(peerRef.current);
        peerRef.current = null;
        setRoom(null);
        setGameState(null);
      }

      let lastError: Error | null = null;

      for (let attempt = 0; attempt < JOIN_MAX_ATTEMPTS; attempt++) {
        if (attempt > 0) {
          await new Promise((resolve) => setTimeout(resolve, JOIN_BACKOFF_MS[attempt]));
          destroyPeer(peerRef.current);
          peerRef.current = null;
        }

        try {
          const peer = await createClientPeer();
          peerRef.current = peer;
          setMyId(deviceId);

          const conn = await connectToPeer(peer, roomCode);

          // Wait for the first room-state from the host before resolving,
          // so that room is populated before we navigate to the lobby page.
          await new Promise<void>((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Timeout waiting for room state')), 10000);
            let resolved = false;
            let latestRoom: RoomState | null = null;

            const tryResolveJoin = () => {
              if (resolved || !latestRoom) return;
              if (!isJoinSessionReady(latestRoom, gameStateRef.current)) return;
              resolved = true;
              clearTimeout(timeout);
              resolve();
            };

            conn.on('data', (data) => {
              const msg = data as HostMessage;
              switch (msg.type) {
                case 'room-state': {
                  latestRoom = msg.state;
                  const synced = syncRoomAndGameState(msg.state, gameStateRef.current);
                  setRoom(synced.room);
                  if (synced.clearGameState) {
                    gameStateRef.current = null;
                    setGameState(null);
                  }
                  tryResolveJoin();
                  break;
                }
                case 'game-state':
                  gameStateRef.current = msg.state;
                  setGameState(msg.state);
                  tryResolveJoin();
                  break;
                case 'table-event':
                  setLastTableEvent(msg.event);
                  break;
                case 'error':
                  setError(msg.message);
                  if (!resolved) { resolved = true; clearTimeout(timeout); reject(new Error(msg.message)); }
                  break;
                case 'host-disconnected':
                  roomRef.current = null;
                  setError('Host disconnected');
                  setRoom(null);
                  setGameState(null);
                  connectionsRef.current.clear();
                  peerDeviceMapRef.current.clear();
                  destroyPeer(peerRef.current);
                  peerRef.current = null;
                  if (!resolved) { resolved = true; clearTimeout(timeout); reject(new Error('Host disconnected')); }
                  break;
              }
            });

            conn.on('close', () => {
              if (!resolved) {
                resolved = true;
                clearTimeout(timeout);
                reject(new Error('Disconnected from host'));
                return;
              }
              if (roomRef.current && !reconnectingRef.current) {
                attemptReconnectRef.current();
              } else if (!reconnectingRef.current) {
                setError('Disconnected from host');
                setRoom(null);
                setGameState(null);
              }
            });

            connectionsRef.current.set(conn.peer, conn);
            conn.send({
              type: 'join',
              playerName,
              playerColor,
              deviceId,
              xp: readPlayerXp(),
              selectedHat: sanitizeSelectedHat(
                readSelectedHat(),
                getLevel(readPlayerXp()),
              ),
              selectedDice: sanitizeSelectedDice(
                readSelectedDice(),
                getLevel(readPlayerXp()),
              ),
            } as ClientMessage);
          });

          return;
        } catch (err) {
          lastError = err as Error;
          destroyPeer(peerRef.current);
          peerRef.current = null;
          if (!isRetryableJoinError(err) || attempt === JOIN_MAX_ATTEMPTS - 1) {
            throw err;
          }
        }
      }

      throw lastError ?? new Error('Failed to join lobby');
    } catch (err) {
      setError((err as Error).message);
      setRoom(null);
      setGameState(null);
      destroyPeer(peerRef.current);
      peerRef.current = null;
      throw err;
    } finally {
      setConnecting(false);
    }
  }, [deviceId]);

  // Join room as client (called from Home page with user-provided name)
  const joinRoom = useCallback(async (roomCode: string, playerName: string, playerColor: PlayerColor) => {
    await joinRoomInternal(roomCode, playerName, playerColor);
  }, [joinRoomInternal]);

  // Rejoin room (called automatically from Lobby/GamePage with stored name)
  const rejoinRoom = useCallback(async (roomCode: string) => {
    const storedName = localStorage.getItem('playerName') || `Player${Math.floor(Math.random() * 9999)}`;
    const storedColor = normalizePlayerColor(localStorage.getItem('playerColor'));
    await joinRoomInternal(roomCode, storedName, storedColor);
  }, [joinRoomInternal]);

  const updateProfile = useCallback((playerName: string, playerColor: PlayerColor) => {
    const name = playerName.trim() || `Player${Math.floor(Math.random() * 9999)}`;
    const color = normalizePlayerColor(playerColor);
    localStorage.setItem('playerName', name);
    localStorage.setItem('playerColor', color);

    const currentRoom = roomRef.current;
    if (!currentRoom || !myId) return;

    const player = currentRoom.players.find((p) => p.id === myId);
    if (!player || player.isBot) return;
    if (player.name === name && player.color === color) return;

    const updatedRoom = {
      ...currentRoom,
      players: currentRoom.players.map((p) =>
        p.id === myId ? { ...p, name, color } : p
      ),
    };
    setRoom(updatedRoom);

    const currentGs = gameStateRef.current;
    const updatedGs =
      currentRoom.phase !== 'lobby' && currentRoom.gameType && currentGs
        ? applyProfileToGameState(currentRoom.gameType, currentGs, myId, name, color)
        : currentGs;
    if (updatedGs && updatedGs !== currentGs) {
      setGameState(updatedGs);
      if (isHost) {
        broadcastGameState(updatedGs);
      }
    }

    if (isHost) {
      broadcastRoomState(updatedRoom);
      return;
    }

    connectionsRef.current.forEach((conn) => {
      if (conn.open) {
        conn.send({ type: 'update-profile', playerName: name, playerColor: color, deviceId: myId } as ClientMessage);
      }
    });
  }, [myId, isHost, broadcastGameState, broadcastRoomState]);

  const updatePlayerXp = useCallback((xp: number) => {
    const normalized = Math.max(0, Math.floor(xp));
    writePlayerXp(normalized);

    const currentRoom = roomRef.current;
    if (!currentRoom || !myId) return;

    const player = currentRoom.players.find((p) => p.id === myId);
    if (!player || player.isBot) return;
    const sanitizedHat = sanitizeSelectedHat(player.selectedHat, getLevel(normalized));
    const sanitizedDice = sanitizeSelectedDice(player.selectedDice, getLevel(normalized));
    if (
      player.xp === normalized &&
      player.selectedHat === sanitizedHat &&
      player.selectedDice === sanitizedDice
    ) {
      return;
    }

    const updatedRoom = {
      ...currentRoom,
      players: currentRoom.players.map((p) =>
        p.id === myId
          ? { ...p, xp: normalized, selectedHat: sanitizedHat, selectedDice: sanitizedDice }
          : p
      ),
    };
    setRoom(updatedRoom);

    if (isHost) {
      broadcastRoomState(updatedRoom);
      return;
    }

    connectionsRef.current.forEach((conn) => {
      if (conn.open) {
        conn.send({
          type: 'update-profile',
          playerName: player.name,
          playerColor: player.color,
          deviceId: myId,
          xp: normalized,
          selectedHat: sanitizedHat,
          selectedDice: sanitizedDice,
        } as ClientMessage);
      }
    });
  }, [myId, isHost, broadcastRoomState]);

  const updateSelectedHat = useCallback((hatId: HatId) => {
    const normalizedXp = readPlayerXp();
    const sanitized = sanitizeSelectedHat(hatId, getLevel(normalizedXp));
    writeSelectedHat(sanitized);

    const currentRoom = roomRef.current;
    if (!currentRoom || !myId) return;

    const player = currentRoom.players.find((p) => p.id === myId);
    if (!player || player.isBot) return;
    if (player.selectedHat === sanitized) return;

    const updatedRoom = {
      ...currentRoom,
      players: currentRoom.players.map((p) =>
        p.id === myId ? { ...p, selectedHat: sanitized } : p
      ),
    };
    setRoom(updatedRoom);

    if (isHost) {
      broadcastRoomState(updatedRoom);
      return;
    }

    connectionsRef.current.forEach((conn) => {
      if (conn.open) {
        conn.send({
          type: 'update-profile',
          playerName: player.name,
          playerColor: player.color,
          deviceId: myId,
          xp: player.xp ?? normalizedXp,
          selectedHat: sanitized,
          selectedDice: sanitizeSelectedDice(player.selectedDice, getLevel(normalizedXp)),
        } as ClientMessage);
      }
    });
  }, [myId, isHost, broadcastRoomState]);

  const updateSelectedDice = useCallback((diceId: DiceId) => {
    const normalizedXp = readPlayerXp();
    const sanitized = sanitizeSelectedDice(diceId, getLevel(normalizedXp));
    writeSelectedDice(sanitized);

    const currentRoom = roomRef.current;
    if (!currentRoom || !myId) return;

    const player = currentRoom.players.find((p) => p.id === myId);
    if (!player || player.isBot) return;
    if (player.selectedDice === sanitized) return;

    const updatedRoom = {
      ...currentRoom,
      players: currentRoom.players.map((p) =>
        p.id === myId ? { ...p, selectedDice: sanitized } : p
      ),
    };
    setRoom(updatedRoom);

    if (isHost) {
      broadcastRoomState(updatedRoom);
      return;
    }

    connectionsRef.current.forEach((conn) => {
      if (conn.open) {
        conn.send({
          type: 'update-profile',
          playerName: player.name,
          playerColor: player.color,
          deviceId: myId,
          xp: player.xp ?? normalizedXp,
          selectedHat: sanitizeSelectedHat(player.selectedHat, getLevel(normalizedXp)),
          selectedDice: sanitized,
        } as ClientMessage);
      }
    });
  }, [myId, isHost, broadcastRoomState]);

  const setDealerSpeed = useCallback((speed: DealerSpeed) => {
    const normalized = normalizeDealerSpeed(speed);
    localStorage.setItem('dealerSpeed', normalized);

    if (!isHost || !room) return;
    if (room.dealerSpeed === normalized) return;
    const updatedRoom = { ...room, dealerSpeed: normalized };
    setRoom(updatedRoom);
    broadcastRoomState(updatedRoom);
  }, [isHost, room, broadcastRoomState]);

  // Leave room
  const leaveRoom = useCallback(() => {
    // Stop any in-progress reconnection
    reconnectingRef.current = false;
    setReconnecting(false);

    // Update refs immediately so that conn.on('close') handlers
    // (which fire synchronously when we destroy the peer below)
    // won't mistake this intentional leave for an unintentional disconnect
    // and attempt to auto-reconnect.
    roomRef.current = null;
    roomCodeRef.current = '';
    hostKeepaliveCleanupRef.current?.();
    hostKeepaliveCleanupRef.current = null;

    if (isHost) {
      broadcast({ type: 'host-disconnected' });
    } else {
      // Send leave message to host
      connectionsRef.current.forEach((conn) => {
        if (conn.open) {
          conn.send({ type: 'leave' } as ClientMessage);
        }
      });
    }
    connectionsRef.current.clear();
    peerDeviceMapRef.current.clear();
    destroyPeer(peerRef.current);
    peerRef.current = null;
    gameStateRef.current = null;
    setRoom(null);
    setGameState(null);
    setMyId('');
    setError(null);
  }, [isHost, broadcast]);

  // Remove player (host only — works for bots and disconnected humans)
  const removePlayer = useCallback((playerId: string) => {
    if (!isHost || !room) return;
    const updatedRoom = {
      ...room,
      players: room.players.filter(p => p.id !== playerId),
    };
    setRoom(updatedRoom);
    broadcastRoomState(updatedRoom);
    // Clean up connection if it exists
    connectionsRef.current.delete(playerId);
    // Clean up reverse map
    for (const [peerKey, devId] of peerDeviceMapRef.current.entries()) {
      if (devId === playerId) {
        peerDeviceMapRef.current.delete(peerKey);
        break;
      }
    }
  }, [isHost, room, broadcastRoomState]);

  // Add bot (host only)
  const addBot = useCallback(() => {
    if (!isHost || !room) return;
    const favorites = readFavoriteBots();
    const usedNames = new Set(room.players.map((p) => p.name));
    const favorite = favorites.find((f) => !usedNames.has(f.name)) ?? favorites[0];
    if (!favorite) return;

    const bot: Player = {
      id: createBotId(),
      name: resolveBotName(favorite.name, usedNames),
      color: favorite.color,
      isBot: true,
      isHost: false,
      connected: true,
    };

    const updatedRoom = { ...room, players: [...room.players, bot] };
    setRoom(updatedRoom);
    broadcastRoomState(updatedRoom);
  }, [isHost, room, broadcastRoomState]);

  // Remove bot (host only) — kept for backward compatibility, delegates to removePlayer
  const removeBot = useCallback((botId: string) => {
    removePlayer(botId);
  }, [removePlayer]);

  // Start game (host only) — gameType is chosen at start time
  const startGame = useCallback((gameType: GameType, options?: GameStartOptions) => {
    if (!isHost || !room) return;
    const gameDef = GAME_REGISTRY[gameType];
    let players = room.players;

    if (gameDef.minPlayers === gameDef.maxPlayers) {
      // Fixed-count game: auto-fill with bots
      if (players.length > gameDef.maxPlayers) return;
      const botsToAdd = gameDef.maxPlayers - players.length;
      if (botsToAdd > 0) {
        const preferredIds = options?.selectedBots?.map((b) => b.id);
        const resolved = resolveBotsForCount(
          botsToAdd,
          preferredIds,
          players.map((p) => p.name),
        );
        players = [...players, ...createBotsFromFavorites(resolved, players)];
      }
    } else if (options?.botCount && options.botCount > 0) {
      const maxBots = gameDef.maxPlayers - players.length;
      const botsToAdd = Math.min(options.botCount, maxBots);
      if (botsToAdd > 0) {
        const preferredIds = options?.selectedBots?.map((b) => b.id);
        const resolved = resolveBotsForCount(
          botsToAdd,
          preferredIds,
          players.map((p) => p.name),
        );
        players = [...players, ...createBotsFromFavorites(resolved, players)];
      }
    }

    if (gameDef.randomizeSeatOrder && players.length > 1) {
      players = shufflePlayers(players);
    }

    const totalPlayers = players.length;
    if (totalPlayers < 1 || totalPlayers > gameDef.maxPlayers) return;

    const allowed = gameDef.allowedPlayerCounts;
    if (allowed) {
      if (!allowed.includes(totalPlayers)) return;
    } else if (gameDef.minPlayers === gameDef.maxPlayers) {
      if (totalPlayers !== gameDef.maxPlayers) return;
    } else if (totalPlayers < gameDef.minPlayers) {
      return;
    }

    const gs = createInitialGameState(gameType, players, options);
    const startedRoom = { ...room, players, gameType, phase: 'playing' as const };
    setRoom(startedRoom);
    setGameState(gs);
    broadcastGameState(gs);
    broadcastRoomState(startedRoom);
  }, [isHost, room, broadcastRoomState, broadcastGameState]);

  // Send action (client)
  const sendAction = useCallback((payload: unknown) => {
    if (isHost) {
      // Host processes directly
      const currentRoom = roomRef.current;
      if (!currentRoom || !currentRoom.gameType) return;
      const allowDevMobilizationJump =
        import.meta.env.DEV &&
        currentRoom.gameType === 'mobilization' &&
        isMobilizationDevJumpAction(payload);
      if (
        currentRoom.phase !== 'playing' &&
        !(allowDevMobilizationJump && currentRoom.phase === 'finished')
      ) {
        return;
      }
      if (
        currentRoom.gameType === 'poker'
        && isPokerHostControlAction(payload)
        && myId !== currentRoom.hostId
      ) {
        return;
      }
      if (
        currentRoom.gameType === 'casino'
        && isCasinoStartNextRoundAction(payload)
        && myId !== currentRoom.hostId
      ) {
        return;
      }
      if (
        currentRoom.gameType === 'cribbage'
        && isCribbageAdvanceShowAction(payload)
        && myId !== currentRoom.hostId
      ) {
        return;
      }
      if (
        currentRoom.gameType === 'golf'
        && isGolfHostControlAction(payload)
        && myId !== currentRoom.hostId
      ) {
        return;
      }
      if (
        currentRoom.gameType === 'backgammon'
        && isBackgammonStartNextGameAction(payload)
        && myId !== currentRoom.hostId
      ) {
        return;
      }
      const currentGs = gameStateRef.current;
      const wasFinished = currentRoom.phase === 'finished';
      const newGs = processGameAction(currentRoom.gameType, currentGs, payload, myId);
      if (newGs !== currentGs) {
        setGameState(newGs);
        broadcastGameState(newGs);
        let roomForPhase = currentRoom;
        if (wasFinished && allowDevMobilizationJump) {
          roomForPhase = { ...currentRoom, phase: 'playing' as const };
          setRoom(roomForPhase);
          broadcastRoomState(roomForPhase);
        }
        // Poker stays in 'playing' phase for continuous play
        if (shouldTransitionRoomToFinished(currentRoom.gameType, newGs)) {
          const finishedRoom = { ...roomForPhase, phase: 'finished' as const };
          setRoom(finishedRoom);
          broadcastRoomState(finishedRoom);
        }
      }
    } else {
      if (!myId) return;
      connectionsRef.current.forEach((conn) => {
        if (conn.open) {
          conn.send({ type: 'action', payload, deviceId: myId } as ClientMessage);
        }
      });
    }
  }, [isHost, myId, broadcastGameState, broadcastRoomState]);

  const sendTableEvent = useCallback((eventInput: TableEventInput) => {
    const currentRoom = roomRef.current;
    if (!currentRoom || !currentRoom.gameType || currentRoom.phase !== 'playing' || !myId) return;
    if (typeof eventInput.id !== 'string' || typeof eventInput.kind !== 'string') return;

    if (isHost) {
      publishTableEvent({
        ...eventInput,
        gameType: currentRoom.gameType,
        fromPlayerId: myId,
        createdAt: nextTableEventSequence(),
      });
      return;
    }

    connectionsRef.current.forEach((conn) => {
      if (conn.open) {
        conn.send({ type: 'table-event', event: eventInput, deviceId: myId } as ClientMessage);
      }
    });
  }, [isHost, myId, publishTableEvent, nextTableEventSequence]);

  // Return to lobby (host only) — calculates winners, updates wins, resets to lobby
  const returnToLobby = useCallback(() => {
    if (!isHost || !room) return;

    // Calculate winners and update wins
    const updatedWins = { ...room.wins };
    if (room.gameType && gameStateRef.current) {
      const winners = getGameWinners(room.gameType, gameStateRef.current);
      for (const winnerId of winners) {
        updatedWins[winnerId] = (updatedWins[winnerId] || 0) + 1;
      }
    }

    const lobbyRoom: RoomState = {
      ...room,
      gameType: null,
      phase: 'lobby' as const,
      players: room.players.filter(p => !p.isBot),
      wins: updatedWins,
    };
    setRoom(lobbyRoom);
    setGameState(null);
    broadcastRoomState(lobbyRoom);
  }, [isHost, room, broadcastRoomState]);

  // End game without recording winners (host only) — resets to lobby, keeps wins unchanged
  const endGame = useCallback(() => {
    if (!isHost || !room) return;

    const lobbyRoom: RoomState = {
      ...room,
      gameType: null,
      phase: 'lobby' as const,
      players: room.players.filter(p => !p.isBot),
      wins: room.wins,
    };
    setRoom(lobbyRoom);
    setGameState(null);
    broadcastRoomState(lobbyRoom);
  }, [isHost, room, broadcastRoomState]);

  // Clear error
  const clearError = useCallback(() => setError(null), []);

  // --- Bot turn scheduling (host only) ---
  const BOT_PLAY_DELAY = 800;   // ms between each bot card play (Hearts)
  const YAHTZEE_BOT_ROLL_DELAY = 2000;  // ms between each bot roll in Yahtzee
  const YAHTZEE_BOT_HOLD_DELAY = 1200;  // ms to show held dice before bot rerolls in Yahtzee
  const YAHTZEE_BOT_SCORE_DELAY = 4000; // ms to show dice before bot scores
  const BACKGAMMON_DICE_ROLL_MS = 1200; // matches Dice.css .dice-cube.rolling
  const BACKGAMMON_CHECKER_MOVE_MS = 420; // matches AnimatedChecker transition
  const BACKGAMMON_BOT_ROLL_DELAY = 1800;
  const BACKGAMMON_BOT_FIRST_MOVE_DELAY = BACKGAMMON_DICE_ROLL_MS + 800; // ~2000ms
  const BACKGAMMON_BOT_MOVE_DELAY = BACKGAMMON_CHECKER_MOVE_MS + 900; // ~1320ms
  const FARKLE_BOT_DELAY = 900; // ms before bot banks in Farkle
  const FARKLE_BOT_CHOOSE_DELAY = 2000; // ms before bot chooses dice to keep
  const FARKLE_BOT_ROLL_DELAY = 2000; // ms before bot re-rolls
  const FARKLE_FARKLE_DISPLAY_DELAY = 5500; // ms to show farkle roll + message before advancing (animation ~1.2s + 4s message)
  const TRICK_DISPLAY_DELAY = 2000; // ms to show completed trick before collecting
  const HEARTS_MOON_DISPLAY_DELAY = 4000; // ms to show shoot-the-moon announcement before round ends
  const UP_RIVER_BOT_DELAY = 900; // ms between bot bid/card play
  const UP_RIVER_ROUND_END_DELAY = 5000; // ms to show bid result borders before next round
  const UP_RIVER_BID_COUNTDOWN_MS = 1000; // ms per knocking bid countdown tick
  const UP_RIVER_BID_REVEAL_MS = 7000; // ms to show knocking bid reveal before play
  const UP_RIVER_SEQUENTIAL_BID_PAUSE_MS = 2000; // ms to show last sequential bid before play
  const GOLF_BOT_DELAY = 1800; // ms before Golf bot draw/swap/discard steps
  const MOBILIZATION_BOT_DELAY = 900; // ms between Mobilization bot actions
  const MOBILIZATION_SOLITAIRE_REVEAL_DELAY = 3000; // ms to show last Solitaire play / pig pass
  const TWELVE_BOT_DELAY = 900; // ms between bot actions
  const TWELVE_TRUMP_ASK_READ_DELAY = 3000; // ms to read teammate trump-ask HUD before bot acts
  const TWELVE_ANNOUNCEMENT_DELAY = 4000; // ms to show trump/tjog announcement
  const TWELVE_ROUND_END_DELAY = 6500; // ms to show round summary before next round
  const TWELVE_FINAL_RESULTS_DELAY = 6000; // ms to hold final round summary before end screen
  const TENS_BOT_DELAY = 1400;
  const TENS_ROUND_END_DELAY = 6500;
  const TENS_FINAL_RESULTS_DELAY = 6000;
  const CROSS_CRIB_ROUND_END_DELAY = 10000; // ms to show round summary before next round
  const CROSS_CRIB_BOT_DELAY = 900; // ms between bot card placements
  const CROSS_CRIB_CRIB_REVEAL_STEP_MS = 750; // ms between each crib card flip
  const CRIBBAGE_BOT_DELAY = 900;
  const CRIBBAGE_GO_ANNOUNCE_MS = 2000;
  const CRIBBAGE_GO_SCORE_MS = 2000;
  const CRIBBAGE_PEGGING_SCORE_REVEAL_MS = 2000;
  const SETTLER_BOT_DELAY = 900; // ms between bot actions in Settler
  const CASINO_BOT_DELAY = 900; // ms between Casino bot plays
  const CASINO_CAPTURE_PREVIEW_DELAY = 1600; // ms for capture preview overlay before capture resolves
  const CASINO_ACTION_ANNOUNCEMENT_DELAY = 3000; // ms to show last play in heads-up before next turn
  const CASINO_TABLE_REMNANT_DELAY = 3000; // ms to show who takes remaining table cards before scoring
  const CASINO_FINAL_RESULTS_DELAY = 6000; // ms to show final round breakdown before game-over screen
  const botTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settlerIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const minigolfTickIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const MINIGOLF_TICK_MS = 33;
  const dealSignatureRef = useRef<string | null>(null);
  const dealHoldUntilRef = useRef<number>(0);
  const [dealHoldTick, setDealHoldTick] = useState(0);

  useEffect(() => {
    if (!isHost) {
      registerDealHoldExtender(null);
      return;
    }
    registerDealHoldExtender((untilMs) => {
      if (untilMs > dealHoldUntilRef.current) {
        dealHoldUntilRef.current = untilMs;
        setDealHoldTick(tick => tick + 1);
      }
    });
    return () => registerDealHoldExtender(null);
  }, [isHost]);

  useEffect(() => {
    if (!gameState) {
      dealSignatureRef.current = null;
      dealHoldUntilRef.current = 0;
    }
  }, [gameState]);

  useEffect(() => {
    // Clear any pending timer when state changes
    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (settlerIdleTimerRef.current) {
      clearTimeout(settlerIdleTimerRef.current);
      settlerIdleTimerRef.current = null;
    }

    if (!isHost || !room || room.phase !== 'playing' || !gameState) return;

    // Hold turn scheduling until the client-side deal animation has finished, so
    // bots and auto round-advances don't start playing mid-deal.
    const dealInfo = getRoundDealInfo(room.gameType, gameState);
    if (dealInfo && dealInfo.cardCount > 0) {
      if (dealInfo.signature !== dealSignatureRef.current) {
        dealSignatureRef.current = dealInfo.signature;
        dealHoldUntilRef.current = Date.now() + dealHoldDurationMs(dealInfo.cardCount, room.dealerSpeed ?? 'medium');
      }
      const remainingHold = dealHoldUntilRef.current - Date.now();
      if (remainingHold > 0) {
        botTimerRef.current = setTimeout(() => setDealHoldTick(tick => tick + 1), remainingHold + 250);
        return;
      }
    }

    // ── Hearts bot scheduling ──
    if (room.gameType === 'hearts') {
      const hs = gameState as HeartsState;
      if (hs.gameOver) return;

      // If trick is complete (trickWinner set), schedule resolve-trick after delay
      if (hs.trickWinner) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as HeartsState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || !currentGs.trickWinner) return;

          const resolved = processGameAction('hearts', currentGs, { type: 'resolve-trick' }, '');
          if (resolved !== currentGs) {
            setGameState(resolved);
            broadcastGameState(resolved);
            if (checkGameOver('hearts', resolved)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, TRICK_DISPLAY_DELAY);
        return;
      }

      if (hs.moonShooterId) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as HeartsState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || !currentGs.moonShooterId) return;

          const next = processGameAction('hearts', currentGs, { type: 'finish-moon-shot' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('hearts', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, HEARTS_MOON_DISPLAY_DELAY);
        return;
      }

      // During passing phase, run bot selections (bots pass simultaneously, no visible delay needed)
      if (hs.phase === 'passing') {
        const passCount = getHeartsPassCount(hs.players.length);
        const botsNeedToAct = hs.players.some(p => p.isBot && (!hs.passSelections[p.id] || hs.passSelections[p.id].length < passCount || !hs.passConfirmed[p.id]));
        if (botsNeedToAct) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('hearts', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
            }
          }, 100); // Short delay for passing — it's simultaneous and hidden
        }
        return;
      }

      // During playing phase, schedule bot card play if it's a bot's turn
      if (hs.phase === 'playing') {
        const currentPlayer = hs.players[hs.currentPlayerIndex];
        if (currentPlayer && currentPlayer.isBot) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('hearts', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
              if (checkGameOver('hearts', next)) {
                const finishedRoom = { ...currentRoom, phase: 'finished' as const };
                setRoom(finishedRoom);
                broadcastRoomState(finishedRoom);
              }
            }
          }, BOT_PLAY_DELAY);
        }
      }
      return;
    }

    // ── Up and Down the River bot scheduling ──
    if (room.gameType === 'up-and-down-the-river') {
      const urs = gameState as UpRiverState;
      if (urs.gameOver) return;

      if (urs.phase === 'playing' && urs.trickWinner) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as UpRiverState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'playing' || !currentGs.trickWinner) return;

          const resolved = processGameAction('up-and-down-the-river', currentGs, { type: 'resolve-trick' }, '');
          if (resolved !== currentGs) {
            setGameState(resolved);
            broadcastGameState(resolved);
            if (checkGameOver('up-and-down-the-river', resolved)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, TRICK_DISPLAY_DELAY);
        return;
      }

      if (urs.phase === 'round-end') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as UpRiverState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'round-end' || currentGs.gameOver) return;

          const next = processGameAction('up-and-down-the-river', currentGs, { type: 'start-next-round' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, UP_RIVER_ROUND_END_DELAY);
        return;
      }

      if (urs.phase === 'bid-countdown') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as UpRiverState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'bid-countdown') return;

          const next = processGameAction('up-and-down-the-river', currentGs, { type: 'tick-bid-countdown' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, UP_RIVER_BID_COUNTDOWN_MS);
        return;
      }

      if (urs.phase === 'bid-reveal') {
        const bidRevealDelay =
          urs.upRiverBiddingStyle === 'knocking'
            ? UP_RIVER_BID_REVEAL_MS
            : UP_RIVER_SEQUENTIAL_BID_PAUSE_MS;
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as UpRiverState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'bid-reveal') return;

          const next = processGameAction('up-and-down-the-river', currentGs, { type: 'finish-bid-reveal' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, bidRevealDelay);
        return;
      }

      if (urs.phase === 'bidding' && urs.upRiverBiddingStyle === 'knocking') {
        const botsNeedToAct = urs.players.some(
          p => p.isBot && urs.submittedBids[p.id] === undefined,
        );
        if (botsNeedToAct) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('up-and-down-the-river', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
            }
          }, 100);
        }
        return;
      }

      const currentPlayer = urs.players[urs.currentPlayerIndex];
      if (currentPlayer && currentPlayer.isBot) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('up-and-down-the-river', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('up-and-down-the-river', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, UP_RIVER_BOT_DELAY);
      }
      return;
    }

    // ── Cucumber bot scheduling ──
    if (room.gameType === 'cucumber') {
      const cs = gameState as CucumberState;
      if (cs.gameOver) return;

      if (cs.phase === 'playing' && cs.trickWinner) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CucumberState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'playing' || !currentGs.trickWinner) return;

          const resolved = processGameAction('cucumber', currentGs, { type: 'resolve-trick' }, '');
          if (resolved !== currentGs) {
            setGameState(resolved);
            broadcastGameState(resolved);
            if (checkGameOver('cucumber', resolved)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, TRICK_DISPLAY_DELAY);
        return;
      }

      if (cs.phase === 'hand-end') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CucumberState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'hand-end' || currentGs.gameOver) return;

          const next = processGameAction('cucumber', currentGs, { type: 'start-next-hand' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('cucumber', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, UP_RIVER_ROUND_END_DELAY);
        return;
      }

      const currentPlayerId = cs.handPlayerIds[cs.currentPlayerIndex];
      const currentPlayer = cs.players.find(player => player.id === currentPlayerId);
      if (currentPlayer?.isBot) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('cucumber', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('cucumber', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, UP_RIVER_BOT_DELAY);
      }
      return;
    }

    // ── Tens bot scheduling ──
    if (room.gameType === 'tens') {
      const ts = gameState as TensState;
      if (ts.phase === 'game-over') return;

      if (ts.phase === 'announcement') {
        const announcementDelay = tensAnnouncementDelayMs(ts.actionAnnouncement?.outcome ?? 'normal');
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as TensState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'announcement') return;

          const next = processGameAction(
            'tens',
            currentGs,
            { type: 'finish-action-announcement' },
            '',
          );
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, announcementDelay);
        return;
      }

      if (ts.phase === 'round-end') {
        const roundEndAction = ts.gameOver
          ? ({ type: 'show-final-results' } as const)
          : ({ type: 'start-next-round' } as const);
        const roundEndDelay = ts.gameOver ? TENS_FINAL_RESULTS_DELAY : TENS_ROUND_END_DELAY;
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as TensState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'round-end') return;
          if (currentGs.gameOver !== ts.gameOver) return;

          const next = processGameAction('tens', currentGs, roundEndAction, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('tens', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, roundEndDelay);
        return;
      }

      const currentPlayer = ts.players[ts.currentPlayerIndex];
      if (currentPlayer?.isBot) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('tens', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('tens', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          } else {
            setDealHoldTick(tick => tick + 1);
          }
        }, TENS_BOT_DELAY);
      }
      return;
    }

    // ── Golf bot scheduling ──
    if (room.gameType === 'golf') {
      const gs = gameState as GolfState;
      if (gs.phase === 'game-over' || gs.phase === 'hole-end') return;

      const currentPlayer = gs.players[gs.currentPlayerIndex];
      if (currentPlayer?.isBot) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('golf', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('golf', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, GOLF_BOT_DELAY);
      }
      return;
    }

    // ── Mobilization bot scheduling ──
    if (room.gameType === 'mobilization') {
      const ms = gameState as MobilizationState;
      if (ms.gameOver) return;

      if (ms.phase === 'solitaire-reveal') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as MobilizationState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'solitaire-reveal') return;

          const next = processGameAction('mobilization', currentGs, { type: 'solitaire-finish-reveal' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('mobilization', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, MOBILIZATION_SOLITAIRE_REVEAL_DELAY);
        return;
      }

      if (ms.phase === 'playing' && ms.trickWinner) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as MobilizationState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'playing' || !currentGs.trickWinner) return;

          const resolved = processGameAction('mobilization', currentGs, { type: 'resolve-trick' }, '');
          if (resolved !== currentGs) {
            setGameState(resolved);
            broadcastGameState(resolved);
            if (checkGameOver('mobilization', resolved)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, TRICK_DISPLAY_DELAY);
        return;
      }

      if (ms.phase === 'round-depleted') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as MobilizationState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'round-depleted') return;

          const completed = processGameAction('mobilization', currentGs, { type: 'complete-trick-round-depletion' }, '');
          if (completed !== currentGs) {
            setGameState(completed);
            broadcastGameState(completed);
            if (checkGameOver('mobilization', completed)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, TRICK_DISPLAY_DELAY);
        return;
      }

      if (ms.phase === 'round-end') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as MobilizationState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'round-end' || currentGs.gameOver) return;

          const next = processGameAction('mobilization', currentGs, { type: 'start-next-round' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, UP_RIVER_ROUND_END_DELAY);
        return;
      }

      const currentPlayer = ms.players[ms.currentPlayerIndex];
      if (currentPlayer && currentPlayer.isBot) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('mobilization', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('mobilization', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, MOBILIZATION_BOT_DELAY);
      }
      return;
    }

    // ── Twelve bot scheduling ──
    if (room.gameType === 'twelve') {
      const ts = gameState as TwelveState;

      if (ts.phase === 'announcement') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as TwelveState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'announcement') return;

          const next = processGameAction('twelve', currentGs, { type: 'finish-announcement' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, TWELVE_ANNOUNCEMENT_DELAY);
        return;
      }

      if (ts.phase === 'trump-ask') {
        const responder = ts.trumpAsk
          ? ts.players.find(player => player.id === ts.trumpAsk!.responderId)
          : undefined;
        if (responder?.isBot) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('twelve', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
              if (checkGameOver('twelve', next)) {
                const finishedRoom = { ...currentRoom, phase: 'finished' as const };
                setRoom(finishedRoom);
                broadcastRoomState(finishedRoom);
              }
            }
          }, TWELVE_TRUMP_ASK_READ_DELAY);
        }
        return;
      }

      if (ts.phase === 'playing' && ts.trickWinner) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as TwelveState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'playing' || !currentGs.trickWinner) return;

          const resolved = processGameAction('twelve', currentGs, { type: 'resolve-trick' }, '');
          if (resolved !== currentGs) {
            setGameState(resolved);
            broadcastGameState(resolved);
            if (checkGameOver('twelve', resolved)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, TRICK_DISPLAY_DELAY);
        return;
      }

      if (ts.phase === 'flipping') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as TwelveState | null;
          if (!currentGs || currentGs.phase !== 'flipping') return;
          const next = processGameAction('twelve', currentGs, { type: 'flip-exposed' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, 900);
        return;
      }

      if (ts.phase === 'round-end') {
        const roundEndDelay = ts.gameOver ? TWELVE_FINAL_RESULTS_DELAY : TWELVE_ROUND_END_DELAY;
        const roundEndAction = ts.gameOver
          ? ({ type: 'show-final-results' } as const)
          : ({ type: 'start-next-round' } as const);
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as TwelveState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'round-end') return;
          if (currentGs.gameOver !== ts.gameOver) return;

          const next = processGameAction('twelve', currentGs, roundEndAction, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('twelve', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, roundEndDelay);
        return;
      }

      if (ts.phase === 'game-over') {
        return;
      }

      const currentPlayer = ts.players[ts.currentPlayerIndex];
      if (currentPlayer && currentPlayer.isBot) {
        const botDelay =
          canAskTeammateTrump(ts, currentPlayer)
            ? TWELVE_TRUMP_ASK_READ_DELAY
            : TWELVE_BOT_DELAY;
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('twelve', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('twelve', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, botDelay);
      }
      return;
    }

    // ── Cross Crib bot scheduling ──
    if (room.gameType === 'cross-crib') {
      const ccs = gameState as CrossCribState;
      if (ccs.phase === 'game-over') return;

      if (ccs.phase === 'round-end') {
        const roundEndAction = ccs.gameOver
          ? ({ type: 'show-final-results' } as const)
          : ({ type: 'start-next-round' } as const);
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CrossCribState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'round-end') return;
          if (currentGs.gameOver !== ccs.gameOver) return;

          const next = processGameAction('cross-crib', currentGs, roundEndAction, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('cross-crib', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, CROSS_CRIB_ROUND_END_DELAY);
        return;
      }

      if (ccs.phase === 'crib-reveal') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CrossCribState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'crib-reveal') return;

          const next = processGameAction('cross-crib', currentGs, { type: 'advance-crib-reveal' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('cross-crib', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, CROSS_CRIB_CRIB_REVEAL_STEP_MS);
        return;
      }

      if (ccs.phase === 'crib-discard') {
        const need = cribCardsToSelect(ccs.players.length);
        const botsNeedToAct = ccs.players.some((p) => {
          if (!p.isBot) return false;
          const sel = ccs.cribSelections[p.id];
          if (!sel || sel.length !== need) return true;
          return !ccs.cribConfirmed[p.id];
        });
        if (botsNeedToAct) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('cross-crib', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
            }
          }, 100);
        }
        return;
      }

      if (ccs.phase === 'playing') {
        const currentPlayer = ccs.players[ccs.currentPlayerIndex];
        if (currentPlayer?.isBot) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('cross-crib', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
              if (checkGameOver('cross-crib', next)) {
                const finishedRoom = { ...currentRoom, phase: 'finished' as const };
                setRoom(finishedRoom);
                broadcastRoomState(finishedRoom);
              }
            }
          }, CROSS_CRIB_BOT_DELAY);
        }
      }
      return;
    }

    // ── Cribbage bot scheduling ──
    if (room.gameType === 'cribbage') {
      const cs = gameState as CribbageState;
      if (cs.gameOver || cs.phase === 'game-over') return;

      if (cs.peggingGoReveal) {
        const delay =
          cs.peggingGoReveal.stage === 'announce' ? CRIBBAGE_GO_ANNOUNCE_MS : CRIBBAGE_GO_SCORE_MS;
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CribbageState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || !currentGs.peggingGoReveal) return;

          const next = processGameAction('cribbage', currentGs, { type: 'advance-pegging-go-reveal' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (shouldTransitionRoomToFinished('cribbage', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, delay);
        return;
      }

      if (cs.peggingPointsReveal) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CribbageState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || !currentGs.peggingPointsReveal) return;

          const next = processGameAction('cribbage', currentGs, { type: 'advance-pegging-points-reveal' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (shouldTransitionRoomToFinished('cribbage', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, CRIBBAGE_PEGGING_SCORE_REVEAL_MS);
        return;
      }

      if (cs.peggingHandEndReveal) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CribbageState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || !currentGs.peggingHandEndReveal) return;

          const next = processGameAction('cribbage', currentGs, { type: 'advance-pegging-hand-end-reveal' }, '');
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (shouldTransitionRoomToFinished('cribbage', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, CRIBBAGE_PEGGING_SCORE_REVEAL_MS);
        return;
      }

      if (cs.phase === 'cut-starter') {
        const pone = (cs.dealerIndex + 1) % cs.players.length;
        if (cs.players[pone]?.isBot) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('cribbage', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
            }
          }, CRIBBAGE_BOT_DELAY);
        }
        return;
      }

      if (cs.phase === 'crib-discard') {
        const botsNeedToAct = cs.players.some((p) => p.isBot && !cs.cribConfirmed[p.id]);
        if (botsNeedToAct) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('cribbage', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
            }
          }, CRIBBAGE_BOT_DELAY);
        }
        return;
      }

      if (cs.phase === 'pegging') {
        const cur = cs.players[cs.peggingCurrentIndex];
        if (cur?.isBot) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('cribbage', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
              if (shouldTransitionRoomToFinished('cribbage', next)) {
                const finishedRoom = { ...currentRoom, phase: 'finished' as const };
                setRoom(finishedRoom);
                broadcastRoomState(finishedRoom);
              }
            }
          }, CRIBBAGE_BOT_DELAY);
        }
        return;
      }
      return;
    }

    // ── Casino bot scheduling ──
    if (room.gameType === 'casino') {
      const bs = gameState as CasinoState;

      if (bs.pendingCapturePreview) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CasinoState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || !currentGs.pendingCapturePreview) return;

          const next = processGameAction(
            'casino',
            currentGs,
            { type: 'finalize-capture' },
            ''
          );
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, CASINO_CAPTURE_PREVIEW_DELAY);
        return;
      }

      if (bs.phase === 'announcement') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CasinoState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'announcement') return;

          const next = processGameAction(
            'casino',
            currentGs,
            { type: 'finish-action-announcement' },
            ''
          );
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, CASINO_ACTION_ANNOUNCEMENT_DELAY);
        return;
      }

      if (bs.phase === 'table-remnant') {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CasinoState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'table-remnant') return;

          const next = processGameAction(
            'casino',
            currentGs,
            { type: 'finish-table-remnant' },
            ''
          );
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('casino', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, CASINO_TABLE_REMNANT_DELAY);
        return;
      }

      if (bs.phase === 'round-end' && bs.gameOver) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as CasinoState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentGs.phase !== 'round-end' || !currentGs.gameOver) return;

          const next = processGameAction(
            'casino',
            currentGs,
            { type: 'show-final-results' },
            ''
          );
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('casino', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, CASINO_FINAL_RESULTS_DELAY);
        return;
      }

      if (bs.phase !== 'playing' || bs.gameOver) return;

      const currentPlayer = bs.players[bs.currentPlayerIndex];
      if (currentPlayer?.isBot) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('casino', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('casino', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, CASINO_BOT_DELAY);
      }
      return;
    }

    // ── Poker bot scheduling ──
    if (room.gameType === 'poker') {
      const ps = gameState as PokerState;
      if (ps.gameOver || ps.street === 'showdown') return;

      const currentPlayer = ps.players[ps.currentPlayerIndex];
      if (currentPlayer && currentPlayer.isBot && !currentPlayer.folded && !currentPlayer.allIn) {
        const POKER_BOT_DELAY = 1000;
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('poker', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, POKER_BOT_DELAY);
      }
    }

    // ── Yahtzee bot scheduling ──
    if (room.gameType === 'yahtzee') {
      const ys = gameState as YahtzeeState;
      if (ys.gameOver) return;

      const currentPlayer = ys.players[ys.currentPlayerIndex];
      if (currentPlayer && currentPlayer.isBot) {
        const delay = willYahtzeeBotScore(ys)
          ? YAHTZEE_BOT_SCORE_DELAY
          : ys.botReadyToReroll
            ? YAHTZEE_BOT_HOLD_DELAY
            : YAHTZEE_BOT_ROLL_DELAY;
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('yahtzee', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('yahtzee', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, delay);
      }
    }

    // ── Backgammon bot scheduling ──
    if (room.gameType === 'backgammon') {
      const bs = gameState as BackgammonState;
      if (bs.phase === 'finished') return;

      const currentPlayer = bs.players[bs.currentPlayerIndex];
      if (currentPlayer?.isBot) {
        const delay =
          bs.phase === 'pre-roll'
            ? BACKGAMMON_BOT_ROLL_DELAY
            : bs.lastMove
              ? BACKGAMMON_BOT_MOVE_DELAY
              : BACKGAMMON_BOT_FIRST_MOVE_DELAY;
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('backgammon', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('backgammon', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, delay);
      }
    }

    // ── Farkle bot scheduling ──
    if (room.gameType === 'farkle') {
      const fs = gameState as FarkleState;
      if (fs.gameOver) return;

      const currentPlayer = fs.players[fs.currentPlayerIndex];
      if (fs.phase === 'farkle' && currentPlayer?.isBot) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;
          const farkleState = currentGs as FarkleState;
          const player = farkleState.players[farkleState.currentPlayerIndex];
          if (!player || farkleState.phase !== 'farkle') return;

          const next = processGameAction('farkle', currentGs, { type: 'end-farkle' }, player.id);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
          }
        }, FARKLE_FARKLE_DISPLAY_DELAY);
        return;
      }

      if (currentPlayer && currentPlayer.isBot) {
        const delay =
          fs.phase === 'choose'
            ? FARKLE_BOT_CHOOSE_DELAY
            : fs.phase === 'roll-or-bank' && !shouldBotBank(fs)
              ? FARKLE_BOT_ROLL_DELAY
              : FARKLE_BOT_DELAY;
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('farkle', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('farkle', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, delay);
      }
    }

    // ── Settler bot scheduling ──
    if (room.gameType === 'settler') {
      const cs = gameState as SettlerState;
      if (cs.phase === 'finished') return;

      const idlePid = getSettlerIdleActorId(cs);
      const idlePl = idlePid ? cs.players.find((p) => p.id === idlePid) : null;
      if (idlePl && !idlePl.isBot && cs.turnDeadlineAt != null) {
        const expectedDeadline = cs.turnDeadlineAt;
        const delay = Math.max(0, expectedDeadline - Date.now());
        settlerIdleTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current as SettlerState | null;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom || currentRoom.gameType !== 'settler') return;
          if (currentGs.phase === 'finished') return;
          if (currentGs.turnDeadlineAt !== expectedDeadline) return;
          if (getSettlerIdleActorId(currentGs) !== idlePid) return;

          const nextRaw = applySettlerIdleTimeout(currentGs);
          if (nextRaw === currentGs) return;
          const next = reconcileSettlerTurnDeadlineAfterAction(currentGs, nextRaw, Date.now());
          setGameState(next);
          broadcastGameState(next);
          if (checkGameOver('settler', next)) {
            const finishedRoom = { ...currentRoom, phase: 'finished' as const };
            setRoom(finishedRoom);
            broadcastRoomState(finishedRoom);
          }
        }, delay);
      }

      // Discard uses queue order instead of currentPlayerIndex.
      if (cs.phase === 'discard') {
        const discarderId = cs.discardQueue[0];
        const discarder = discarderId ? cs.players.find((p) => p.id === discarderId) : null;
        if (discarder?.isBot) {
          botTimerRef.current = setTimeout(() => {
            const currentGs = gameStateRef.current;
            const currentRoom = roomRef.current;
            if (!currentGs || !currentRoom) return;

            const next = runSingleBotTurn('settler', currentGs);
            if (next !== currentGs) {
              setGameState(next);
              broadcastGameState(next);
              if (checkGameOver('settler', next)) {
                const finishedRoom = { ...currentRoom, phase: 'finished' as const };
                setRoom(finishedRoom);
                broadcastRoomState(finishedRoom);
              }
            }
          }, SETTLER_BOT_DELAY);
        }
        return;
      }

      const currentPlayer = cs.players[cs.currentPlayerIndex];
      if (currentPlayer?.isBot) {
        botTimerRef.current = setTimeout(() => {
          const currentGs = gameStateRef.current;
          const currentRoom = roomRef.current;
          if (!currentGs || !currentRoom) return;

          const next = runSingleBotTurn('settler', currentGs);
          if (next !== currentGs) {
            setGameState(next);
            broadcastGameState(next);
            if (checkGameOver('settler', next)) {
              const finishedRoom = { ...currentRoom, phase: 'finished' as const };
              setRoom(finishedRoom);
              broadcastRoomState(finishedRoom);
            }
          }
        }, SETTLER_BOT_DELAY);
      }
    }
  }, [gameState, isHost, room, broadcastGameState, broadcastRoomState, dealHoldTick]);

  // Minigolf real-time tick — separate effect so gameState updates don't restart the interval.
  useEffect(() => {
    if (!isHost || !room || room.phase !== 'playing' || room.gameType !== 'minigolf') {
      return;
    }

    minigolfTickIntervalRef.current = setInterval(() => {
      const currentGs = gameStateRef.current as MinigolfState | null;
      const currentRoom = roomRef.current;
      if (!currentGs || !currentRoom || currentRoom.gameType !== 'minigolf') return;
      if (currentGs.gameOver) {
        if (currentRoom.phase !== 'finished' && checkGameOver('minigolf', currentGs)) {
          const finishedRoom = { ...currentRoom, phase: 'finished' as const };
          setRoom(finishedRoom);
          broadcastRoomState(finishedRoom);
        }
        return;
      }

      const next = processGameAction('minigolf', currentGs, { type: 'tick', dt: MINIGOLF_TICK_MS }, '');
      if (next !== currentGs) {
        setGameState(next);
        broadcastGameState(next);
        if (checkGameOver('minigolf', next)) {
          const finishedRoom = { ...currentRoom, phase: 'finished' as const };
          setRoom(finishedRoom);
          broadcastRoomState(finishedRoom);
        }
      }
    }, MINIGOLF_TICK_MS);

    return () => {
      if (minigolfTickIntervalRef.current) {
        clearInterval(minigolfTickIntervalRef.current);
        minigolfTickIntervalRef.current = null;
      }
    };
  }, [isHost, room?.phase, room?.gameType, room?.roomCode, broadcastGameState, broadcastRoomState]);

  // Cleanup on unmount
  useEffect(() => {
    const connections = connectionsRef.current;
    const peerDeviceMap = peerDeviceMapRef.current;
    const disconnectTimers = disconnectTimersRef.current;
    return () => {
      if (botTimerRef.current) clearTimeout(botTimerRef.current);
      if (settlerIdleTimerRef.current) clearTimeout(settlerIdleTimerRef.current);
      if (minigolfTickIntervalRef.current) clearInterval(minigolfTickIntervalRef.current);
      disconnectTimers.forEach(timer => clearTimeout(timer));
      disconnectTimers.clear();
      reconnectingRef.current = false;
      connections.forEach(conn => conn.close());
      connections.clear();
      peerDeviceMap.clear();
      destroyPeer(peerRef.current);
    };
  }, []);

  return (
    <RoomContext.Provider
      value={{
        room,
        gameState,
        isHost,
        myId,
        myPlayer,
        createLobby,
        joinRoom,
        updateProfile,
        updatePlayerXp,
        updateSelectedHat,
        updateSelectedDice,
        rejoinRoom,
        leaveRoom,
        removePlayer,
        addBot,
        removeBot,
        startGame,
        sendAction,
        sendTableEvent,
        lastTableEvent,
        returnToLobby,
        endGame,
        setDealerSpeed,
        error,
        clearError,
        connecting,
        reconnecting,
      }}
    >
      {children}
    </RoomContext.Provider>
  );
}
