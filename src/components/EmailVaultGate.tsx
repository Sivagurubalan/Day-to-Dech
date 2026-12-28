import {useState} from 'react';
import {Delete, Lock} from 'lucide-react';
import {useApp} from '../store/AppContext';
import {Button, Card} from './ui';

export function EmailVaultGate({
  title = 'Protected Email Vault',
  subtitle = 'Enter your personal PIN to unlock categorized messages and search.',
}: {
  title?: string;
  subtitle?: string;
}) {
  const {unlockVault, state, showToast} = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const targetLen = state.emailVault.pinLength ?? 4;

  const tryUnlock = (candidate: string) => {
    const ok = unlockVault(candidate);
    if (ok) {
      setError(null);
      setPin('');
      showToast('Email vault unlocked');
    } else {
      setError('Incorrect PIN. Default vault PIN is 2468.');
      setPin('');
    }
  };

  const pushDigit = (d: string) => {
    setError(null);
    if (pin.length >= 8) return;
    const next = pin + d;
    setPin(next);
    if (next.length === targetLen) {
      window.setTimeout(() => tryUnlock(next), 100);
    }
  };

  return (
    <Card className="mx-auto max-w-sm text-center dtd-enter">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#E4E4E7] text-[#09090B] dark:border-[#32323A] dark:bg-[#16161A] dark:text-[#E4E4E7]">
        <Lock className="h-5 w-5" />
      </div>
      <h2 className="text-lg font-semibold text-[#09090B] dark:text-[#E4E4E7]">{title}</h2>
      <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A1AA]">{subtitle}</p>

      <div className="my-5 flex items-center justify-center gap-3">
        {Array.from({length: targetLen}).map((_, idx) => {
          const filled = idx < pin.length;
          return (
            <span
              key={idx}
              className={`h-3 w-3 rounded-full border transition-colors ${
                filled
                  ? 'border-[#09090B] bg-[#09090B] dark:border-white dark:bg-white'
                  : 'border-[#D4D4D8] bg-transparent dark:border-white/55'
              }`}
            />
          );
        })}
      </div>

      {error ? (
        <p className="mb-3 text-xs font-medium text-red-700 dark:text-red-400">{error}</p>
      ) : (
        <p className="mb-3 text-xs text-[#52525B] dark:text-[#A1A1AA]">
          Default PIN: <span className="font-mono-num font-semibold text-[#09090B] dark:text-[#E4E4E7]">2468</span>
        </p>
      )}

      <div className="mx-auto grid max-w-[240px] grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => pushDigit(digit)}
            className="font-mono-num flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] text-base font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] dark:border-[#222228] dark:bg-[#16161A] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPin('')}
          className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-xs font-medium text-[#52525B] hover:bg-[#F4F4F5] dark:border-[#222228] dark:bg-[#0E0E11] dark:text-[#A1A1AA]"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => pushDigit('0')}
          className="font-mono-num flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] text-base font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] dark:border-[#222228] dark:bg-[#16161A] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => setPin((p) => p.slice(0, -1))}
          aria-label="Backspace"
          className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#52525B] hover:bg-[#F4F4F5] dark:border-[#222228] dark:bg-[#0E0E11] dark:text-[#A1A1AA]"
        >
          <Delete className="h-4 w-4" />
        </button>
      </div>

      <Button
        tone="primary"
        className="mt-5 w-full"
        disabled={pin.length === 0}
        onClick={() => tryUnlock(pin)}
      >
        Unlock Vault
      </Button>
    </Card>
  );
}
