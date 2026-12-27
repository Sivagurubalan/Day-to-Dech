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
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] text-[#0F172A] dark:border-[#334155] dark:bg-[#182235] dark:text-[#F1F5F9]">
        <Lock className="h-5 w-5" />
      </div>
      <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{title}</h2>
      <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">{subtitle}</p>

      <div className="my-5 flex items-center justify-center gap-3">
        {Array.from({length: targetLen}).map((_, idx) => {
          const filled = idx < pin.length;
          return (
            <span
              key={idx}
              className={`h-3 w-3 rounded-full border transition-colors ${
                filled
                  ? 'border-[#2563EB] bg-[#2563EB] dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                  : 'border-[#CBD5E1] bg-transparent dark:border-[#3B82F6]/55'
              }`}
            />
          );
        })}
      </div>

      {error ? (
        <p className="mb-3 text-xs font-medium text-red-700 dark:text-red-400">{error}</p>
      ) : (
        <p className="mb-3 text-xs text-[#475569] dark:text-[#94A3B8]">
          Default PIN: <span className="font-mono-num font-semibold text-[#0F172A] dark:text-[#F1F5F9]">2468</span>
        </p>
      )}

      <div className="mx-auto grid max-w-[240px] grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => pushDigit(digit)}
            className="font-mono-num flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-base font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#182235] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPin('')}
          className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#94A3B8]"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => pushDigit('0')}
          className="font-mono-num flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-base font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#182235] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => setPin((p) => p.slice(0, -1))}
          aria-label="Backspace"
          className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#94A3B8]"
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
