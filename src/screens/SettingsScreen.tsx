import React, {useState} from 'react';
import {CloudUpload, Lock, LogOut, RefreshCw, Trash2} from 'lucide-react';
import type {ThemeMode} from '../shared';
import {Button, Card, Chip, ScreenHeader, SectionTitle} from '../components/ui';
import {useApp} from '../store/AppContext';

export function SettingsScreen() {
  const {
    session,
    state,
    setThemeMode,
    updateVaultPin,
    lockVault,
    setQuietHours,
    addContact,
    removeContact,
    runEncryptedBackup,
    syncWorkspaceNow,
    signOut,
    showToast,
  } = useApp();

  const [curPin, setCurPin] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [cName, setCName] = useState('');
  const [cRel, setCRel] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [busySync, setBusySync] = useState(false);

  const handlePinUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateVaultPin(curPin, nextPin);
    showToast(res.message);
    if (res.ok) {
      setCurPin('');
      setNextPin('');
    }
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cEmail.trim()) return;
    addContact({
      name: cName.trim(),
      relation: cRel.trim() || 'Trusted contact',
      email: cEmail.trim(),
      notifyOnCritical: true,
    });
    setCName('');
    setCRel('');
    setCEmail('');
    showToast('Added caregiver contact');
  };

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow="Account & Preferences"
        title="Settings"
        subtitle="Manage your session, backups, appearance, vault PIN, and trusted contacts."
      />

      <Card>
        <SectionTitle title="Account & encrypted backup" />
        <dl className="mb-5 divide-y divide-[#E2E8F0] text-sm dark:divide-[#1E293B]">
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-[#475569] dark:text-[#94A3B8]">Signed-in account</dt>
            <dd className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {session?.user.name}
              {session?.user.email ? ` · ${session.user.email}` : ''}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-[#475569] dark:text-[#94A3B8]">Sign-in method</dt>
            <dd className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {session?.user.authProvider === 'password'
                ? 'Account name & password'
                : 'Google Account'}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-[#475569] dark:text-[#94A3B8]">Stay signed in</dt>
            <dd className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              Kept until you sign out here
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-[#475569] dark:text-[#94A3B8]">Last backup</dt>
            <dd className="font-mono-num text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {state.lastBackup
                ? `${state.lastBackup.checksum.slice(0, 8)} · ${state.lastBackup.sizeBytes} bytes`
                : 'None yet'}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-2">
          <Button
            tone="primary"
            size="sm"
            disabled={busySync}
            onClick={async () => {
              setBusySync(true);
              const res = await syncWorkspaceNow();
              setBusySync(false);
              showToast(res.message);
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busySync ? 'animate-spin' : ''}`} />
            Sync workspace
          </Button>
          <Button
            tone="secondary"
            size="sm"
            disabled={busySync}
            onClick={async () => {
              setBusySync(true);
              const res = await runEncryptedBackup();
              setBusySync(false);
              showToast(res.message);
            }}
          >
            <CloudUpload className="h-3.5 w-3.5" />
            Create backup
          </Button>
          <Button tone="danger" size="sm" onClick={() => void signOut()}>
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle title="Appearance" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                <Chip
                  key={mode}
                  label={mode === 'light' ? 'Light' : mode === 'dark' ? 'Dark' : 'System'}
                  selected={state.themeMode === mode}
                  onClick={() => setThemeMode(mode)}
                />
              ))}
            </div>
            <Button
              tone="secondary"
              size="sm"
              onClick={() => window.dispatchEvent(new CustomEvent('dtd:preview-loader'))}
            >
              Preview loader
            </Button>
          </div>
        </Card>

        <Card>
          <SectionTitle title="Quiet hours" />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              <input
                type="checkbox"
                checked={state.quietHours.enabled}
                onChange={(e) => setQuietHours({enabled: e.target.checked})}
                className="accent-[#2563EB]"
              />
              Enabled
            </label>
            <input
              type="time"
              value={state.quietHours.start}
              onChange={(e) => setQuietHours({start: e.target.value})}
              className="font-mono-num h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
            />
            <span className="text-xs text-[#475569]">to</span>
            <input
              type="time"
              value={state.quietHours.end}
              onChange={(e) => setQuietHours({end: e.target.value})}
              className="font-mono-num h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
            />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle
            title="Email vault PIN"
            right={
              <Button tone="ghost" size="sm" onClick={lockVault}>
                <Lock className="h-3.5 w-3.5" />
                Lock now
              </Button>
            }
          />
          <form onSubmit={handlePinUpdate} className="space-y-3">
            <input
              type="password"
              inputMode="numeric"
              value={curPin}
              onChange={(e) => setCurPin(e.target.value)}
              placeholder="Current PIN (default 2468)"
              className="font-mono-num h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
            />
            <input
              type="password"
              inputMode="numeric"
              value={nextPin}
              onChange={(e) => setNextPin(e.target.value)}
              placeholder="New PIN (4 to 8 digits)"
              className="font-mono-num h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
            />
            <Button type="submit" tone="primary" size="sm">
              Update PIN
            </Button>
          </form>
        </Card>

        <Card>
          <SectionTitle title="Trusted contacts" />
          <div className="mb-4 divide-y divide-[#E2E8F0] text-sm dark:divide-[#1E293B]">
            {state.contacts.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0">
                <div className="min-w-0">
                  <div className="truncate font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {c.name}{' '}
                    <span className="font-normal text-[#475569] dark:text-[#94A3B8]">
                      ({c.relation})
                    </span>
                  </div>
                  <div className="truncate text-xs text-[#475569] dark:text-[#94A3B8]">{c.email}</div>
                </div>
                <button
                  type="button"
                  onClick={() => removeContact(c.id)}
                  aria-label={`Remove ${c.name}`}
                  className="cursor-pointer rounded p-1 text-[#475569] hover:text-[#DC2626] dark:text-[#94A3B8] dark:hover:text-[#EF4444]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddContact} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Name"
              className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
            />
            <input
              type="text"
              value={cRel}
              onChange={(e) => setCRel(e.target.value)}
              placeholder="Relation"
              className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
            />
            <input
              type="email"
              value={cEmail}
              onChange={(e) => setCEmail(e.target.value)}
              placeholder="Email"
              className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
            />
            <Button type="submit" tone="secondary" size="sm" className="sm:col-span-3">
              Add contact
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
