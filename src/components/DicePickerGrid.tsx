import { Lock } from 'lucide-react';
import type { DiceId } from '../networking/types';
import { useRoomContext } from '../networking/roomStore';
import {
  DICE_CATALOG,
  getPlayerLevelForPlayer,
  isDiceUnlocked,
  sanitizeSelectedDice,
} from '../dice/dice';
import { readPlayerXp } from '../xp/progress';
import { Dice, faceOrientations } from './Dice';

export default function DicePickerGrid() {
  const { myPlayer, updateSelectedDice } = useRoomContext();

  const xp = myPlayer?.xp ?? readPlayerXp();
  const level = getPlayerLevelForPlayer({ xp });
  const equipped = sanitizeSelectedDice(myPlayer?.selectedDice ?? 'classic', level);

  const handleSelect = (diceId: DiceId) => {
    if (!isDiceUnlocked(diceId, level)) return;
    updateSelectedDice(diceId);
  };

  return (
    <div
      className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      role="listbox"
      aria-label="Choose dice"
    >
      {DICE_CATALOG.map((dice) => {
        const unlocked = isDiceUnlocked(dice.id, level);
        const selected = equipped === dice.id;
        const unlockLabel = dice.requiredLevel > 0 ? `Lv ${dice.requiredLevel}` : null;

        return (
          <button
            key={dice.id}
            type="button"
            role="option"
            aria-label={dice.label}
            aria-selected={selected}
            disabled={!unlocked}
            onClick={() => handleSelect(dice.id)}
            className={`relative flex flex-col items-center rounded-xl border px-3 py-3 text-sm font-medium transition-colors ${
              selected
                ? 'border-white/60 bg-white/20 text-white'
                : unlocked
                  ? 'border-white/20 bg-white/5 text-white/90 hover:bg-white/10'
                  : 'border-white/10 bg-black/20 text-white/40 cursor-not-allowed'
            }`}
          >
            {!unlocked && unlockLabel ? (
              <>
                <Lock
                  className="pointer-events-none absolute top-1.5 left-1.5 h-3 w-3 shrink-0 text-white/50"
                  aria-hidden
                />
                <span
                  className="pointer-events-none absolute top-1.5 right-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/50"
                  aria-hidden
                >
                  {unlockLabel}
                </span>
              </>
            ) : null}
            <div className="flex h-16 w-16 items-center justify-center">
              <Dice
                orientation={faceOrientations[1]}
                themeId={dice.id}
                size="2.5rem"
                disabled
                className={unlocked ? '' : 'opacity-40 grayscale'}
              />
            </div>
            <span className="mt-1 text-xs text-white/80">{dice.label}</span>
          </button>
        );
      })}
    </div>
  );
}