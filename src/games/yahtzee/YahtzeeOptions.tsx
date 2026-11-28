import { useState, useEffect } from 'react';
import type { GameOptionsPanelProps } from '../registry';
import { readStoredYahtzeeSettings, writeStoredYahtzeeSettings } from './settings';

export default function YahtzeeOptions({ onChange, labelClass }: GameOptionsPanelProps) {
  const [bonusRoll, setBonusRoll] = useState(() => readStoredYahtzeeSettings().yahtzeeBonusRoll);

  useEffect(() => {
    const settings = { yahtzeeBonusRoll: bonusRoll };
    writeStoredYahtzeeSettings(settings);
    onChange(settings);
  }, [bonusRoll, onChange]);

  return (
    <div className="space-y-2">
      <p className={`text-sm font-semibold uppercase tracking-wider ${labelClass}`}>Bonus roll</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setBonusRoll(false)}
          className={`flex-1 py-2 px-3 rounded-xl text-sm font-medium transition-colors ${
            !bonusRoll
              ? 'bg-amber-600 text-white'
              : 'bg-white/10 text-gray-300 hover:bg-white/15 border border-white/10'
          }`}
        >
          Off
        </button>
        <button
          type="button"
          onClick={() => setBonusRoll(true)}
          className={`flex-1 py-2 px-3 rounded-xl text-sm font-medium transition-colors ${
            bonusRoll
              ? 'bg-amber-600 text-white'
              : 'bg-white/10 text-gray-300 hover:bg-white/15 border border-white/10'
          }`}
        >
          On
        </button>
      </div>
    </div>
  );
}