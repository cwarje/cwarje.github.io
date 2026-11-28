import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { Player, RoomContextValue, RoomState } from '../networking/types';
import LobbyMenu from './LobbyMenu';

const mockUseRoomContext = vi.fn();
const mockToast = vi.fn();
const mockNavigate = vi.fn();

vi.mock('../networking/roomStore', () => ({
  useRoomContext: () => mockUseRoomContext(),
}));

vi.mock('./Toast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function createPlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'player-1',
    name: 'Cam',
    color: 'blue',
    isBot: false,
    isHost: true,
    connected: true,
    ...overrides,
  };
}

function createRoomState(overrides: Partial<RoomState> = {}): RoomState {
  return {
    roomCode: 'ABCD',
    gameType: null,
    players: [createPlayer()],
    phase: 'lobby',
    hostId: 'player-1',
    wins: {},
    dealerSpeed: 'medium',
    ...overrides,
  };
}

function createRoomContext(overrides: Partial<RoomContextValue> = {}): RoomContextValue {
  return {
    room: createRoomState(),
    gameState: null,
    isHost: true,
    myId: 'player-1',
    myPlayer: createPlayer(),
    createLobby: vi.fn().mockResolvedValue('ABCD'),
    joinRoom: vi.fn().mockResolvedValue(undefined),
    updateProfile: vi.fn(),
    rejoinRoom: vi.fn().mockResolvedValue(undefined),
    leaveRoom: vi.fn(),
    removePlayer: vi.fn(),
    addBot: vi.fn(),
    removeBot: vi.fn(),
    startGame: vi.fn(),
    sendAction: vi.fn(),
    returnToLobby: vi.fn(),
    endGame: vi.fn(),
    setDealerSpeed: vi.fn(),
    updatePlayerXp: vi.fn(),
    updateSelectedHat: vi.fn(),
    updateSelectedDice: vi.fn(),
    error: null,
    clearError: vi.fn(),
    connecting: false,
    reconnecting: false,
    ...overrides,
  };
}

function renderHomeLobbyMenu(contextOverrides: Partial<RoomContextValue> = {}) {
  mockUseRoomContext.mockReturnValue(createRoomContext(contextOverrides));

  render(
    <MemoryRouter>
      <LobbyMenu />
    </MemoryRouter>,
  );
}

function renderOpenLobbyMenu(contextOverrides: Partial<RoomContextValue> = {}) {
  renderHomeLobbyMenu(contextOverrides);
  fireEvent.click(screen.getByRole('button', { name: 'Open lobby' }));
}

function renderOpenProfileMenu(contextOverrides: Partial<RoomContextValue> = {}) {
  renderHomeLobbyMenu(contextOverrides);
  fireEvent.click(screen.getByRole('button', { name: 'Profile' }));
}

function renderOpenLevelMenu(contextOverrides: Partial<RoomContextValue> = {}) {
  renderHomeLobbyMenu(contextOverrides);
  fireEvent.click(screen.getByRole('button', { name: 'Level progress' }));
}

describe('LobbyMenu host leave button', () => {
  beforeEach(() => {
    mockToast.mockClear();
    mockNavigate.mockClear();
  });

  it('shows Reset Lobby with a rotate icon when host is the only human', () => {
    renderOpenLobbyMenu({
      room: createRoomState({
        players: [
          createPlayer(),
          createPlayer({ id: 'bot-1', name: 'Bot', isBot: true, isHost: false }),
        ],
      }),
    });

    const resetButton = screen.getByRole('button', { name: 'Reset Lobby' });
    expect(resetButton).toBeInTheDocument();
    expect(resetButton.querySelector('.lucide-rotate-ccw')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close Lobby' })).not.toBeInTheDocument();
  });

  it('shows Close Lobby with an X icon when another human is present', () => {
    renderOpenLobbyMenu({
      room: createRoomState({
        players: [
          createPlayer(),
          createPlayer({ id: 'player-2', name: 'Friend', isHost: false }),
        ],
      }),
    });

    const closeButton = screen.getByRole('button', { name: 'Close Lobby' });
    expect(closeButton).toBeInTheDocument();
    expect(closeButton.querySelector('.lucide-x')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset Lobby' })).not.toBeInTheDocument();
  });

  it('shows Lobby reset. toast when solo human host leaves', () => {
    renderOpenLobbyMenu();

    fireEvent.click(screen.getByRole('button', { name: 'Reset Lobby' }));

    expect(mockToast).toHaveBeenCalledWith('Lobby reset.', 'info');
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });
});

describe('LobbyMenu dealer speed', () => {
  beforeEach(() => {
    mockToast.mockClear();
    mockNavigate.mockClear();
  });

  it('shows dealer speed for host in a card-dealing game', () => {
    renderOpenLobbyMenu({
      room: createRoomState({
        gameType: 'hearts',
        phase: 'playing',
      }),
    });

    expect(screen.getByText('Dealer speed')).toBeInTheDocument();
  });

  it('hides dealer speed for host in a non-card game', () => {
    renderOpenLobbyMenu({
      room: createRoomState({
        gameType: 'yahtzee',
        phase: 'playing',
      }),
    });

    expect(screen.queryByText('Dealer speed')).not.toBeInTheDocument();
  });

  it('hides dealer speed in lobby before a game starts', () => {
    renderOpenLobbyMenu({
      room: createRoomState({
        gameType: null,
        phase: 'lobby',
      }),
    });

    expect(screen.queryByText('Dealer speed')).not.toBeInTheDocument();
  });
});

describe('LobbyMenu favorite bots', () => {
  beforeEach(() => {
    mockToast.mockClear();
    vi.stubGlobal('crypto', {
      randomUUID: () => 'new-bot-id',
    });
    window.localStorage.setItem('favoriteBots', '[]');
  });

  afterEach(() => {
    window.localStorage.removeItem('favoriteBots');
    vi.unstubAllGlobals();
  });

  it('lists My Bots after Players in the lobby panel', () => {
    renderOpenLobbyMenu();

    const playersHeading = screen.getByText(/Players \(\d+\)/);
    const botsHeading = screen.getByText('My Bots');
    expect(playersHeading.compareDocumentPosition(botsHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('adds a bot and persists it to localStorage', () => {
    renderOpenLobbyMenu();

    fireEvent.click(screen.getByRole('button', { name: 'Add bot' }));
    fireEvent.change(screen.getByPlaceholderText('New bot name'), { target: { value: 'R2-D2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(mockToast).toHaveBeenCalledWith('Bot added.', 'success');
    const stored = JSON.parse(window.localStorage.getItem('favoriteBots') ?? '[]') as { name: string }[];
    expect(stored.some((b) => b.name === 'R2-D2')).toBe(true);
    expect(screen.getByText('R2-D2')).toBeInTheDocument();
  });

  it('hides My Bots on the game page', () => {
    mockUseRoomContext.mockReturnValue(createRoomContext());

    render(
      <MemoryRouter initialEntries={['/game/ABCD']}>
        <LobbyMenu variant="icon" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Lobby' }));

    expect(screen.queryByText('My Bots')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add bot' })).not.toBeInTheDocument();
  });
});

describe('LobbyMenu homepage split triggers', () => {
  it('shows Profile, Level, and lobby triggers on the homepage', () => {
    renderHomeLobbyMenu();

    const profileButton = screen.getByRole('button', { name: 'Profile' });
    expect(profileButton).toBeInTheDocument();
    expect(profileButton).toHaveTextContent('Profile');
    expect(screen.queryByText('Cam')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Level progress' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open lobby' })).toBeInTheDocument();
  });

  it('keeps lobby content out of the profile panel', () => {
    renderOpenProfileMenu();

    expect(screen.getByPlaceholderText('Your name')).toBeInTheDocument();
    expect(screen.queryByText('Lobby Code')).not.toBeInTheDocument();
  });
});

describe('LobbyMenu hats', () => {
  it('shows the equipped hat on the Change hat button', () => {
    renderOpenProfileMenu({
      myPlayer: createPlayer({ selectedHat: 'party', xp: 500 }),
    });

    expect(
      screen.getByRole('button', { name: 'Change Hat, currently Party hat' }),
    ).toBeInTheDocument();
  });

  it('opens hat shop dialog from Change hat on the homepage', () => {
    renderOpenProfileMenu();

    fireEvent.click(screen.getByRole('button', { name: /Change Hat/i }));

    expect(screen.getByRole('dialog', { name: 'Choose a hat' })).toBeInTheDocument();
    expect(screen.getByRole('listbox', { name: 'Choose a hat' })).toBeInTheDocument();
  });

  it('hides Change hat on the game page', () => {
    mockUseRoomContext.mockReturnValue(createRoomContext());

    render(
      <MemoryRouter initialEntries={['/game/ABCD']}>
        <LobbyMenu variant="icon" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Lobby' }));

    expect(screen.queryByRole('button', { name: 'Change Hat' })).not.toBeInTheDocument();
  });
});

describe('LobbyMenu dice', () => {
  it('shows the equipped dice on the Change dice button', () => {
    renderOpenProfileMenu({
      myPlayer: createPlayer({ selectedDice: 'ruby', xp: 1500 }),
    });

    expect(
      screen.getByRole('button', { name: 'Change Dice, currently Ruby' }),
    ).toBeInTheDocument();
  });

  it('opens dice shop dialog from Change dice on the homepage', () => {
    renderOpenProfileMenu();

    fireEvent.click(screen.getByRole('button', { name: /Change Dice/i }));

    expect(screen.getByRole('dialog', { name: 'Choose dice' })).toBeInTheDocument();
    expect(screen.getByRole('listbox', { name: 'Choose dice' })).toBeInTheDocument();
  });

  it('hides Change dice on the game page', () => {
    mockUseRoomContext.mockReturnValue(createRoomContext());

    render(
      <MemoryRouter initialEntries={['/game/ABCD']}>
        <LobbyMenu variant="icon" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Lobby' }));

    expect(screen.queryByRole('button', { name: /Change Dice/i })).not.toBeInTheDocument();
  });
});

describe('LobbyMenu level progress', () => {
  it('shows level progress on the homepage menu', () => {
    renderOpenLevelMenu({
      myPlayer: createPlayer({ xp: 250 }),
    });

    expect(screen.getByText('Level')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Level 3 progress' })).toBeInTheDocument();
    expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();
  });

  it('hides level progress on the game page menu', () => {
    mockUseRoomContext.mockReturnValue(
      createRoomContext({
        myPlayer: createPlayer({ xp: 250 }),
      }),
    );

    render(
      <MemoryRouter initialEntries={['/game/ABCD']}>
        <LobbyMenu variant="icon" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Lobby' }));

    expect(screen.queryByText('Level')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Level 3 progress' })).not.toBeInTheDocument();
  });
});
