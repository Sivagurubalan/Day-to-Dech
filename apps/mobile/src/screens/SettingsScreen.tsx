import React, { useEffect, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { Image, Platform, StyleSheet, Switch, Text, View } from "react-native";
import { BackdropScene, ThemeMode, tokens } from "@routine/shared";
import { LocationPromptCard } from "../components/LocationPromptCard";
import {
  Badge,
  BrandCrest,
  Button,
  Card,
  Chip,
  FocusedInput,
  Row,
  Screen,
  SectionTitle,
  shareText,
  useAppTheme,
  useThemedType,
} from "../components/ui";
import {
  checkBiometricAvailability,
  saveBackupFileToDevice,
} from "../services/capacitorBridge";
import {
  getNotificationPermissionStatus,
  NotificationPermissionState,
  requestNotificationPermission,
} from "../services/notifications";
import { useAppStore } from "../store/useAppStore";

export function SettingsScreen() {
  const { colors, resolved } = useAppTheme();
  const ty = useThemedType();

  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const backdropScene = useAppStore((s) => s.backdropScene);
  const setBackdropScene = useAppStore((s) => s.setBackdropScene);

  const quietHours = useAppStore((s) => s.quietHours);
  const setQuietHours = useAppStore((s) => s.setQuietHours);
  const contacts = useAppStore((s) => s.contacts);
  const addContact = useAppStore((s) => s.addContact);
  const deleteContact = useAppStore((s) => s.deleteContact);
  const syncQueue = useAppStore((s) => s.syncQueue);
  const clearQueue = useAppStore((s) => s.clearQueue);
  const flushQueueWithApi = useAppStore((s) => s.flushQueueWithApi);
  const lastSyncSuccessAt = useAppStore((s) => s.lastSyncSuccessAt);
  const exportBundle = useAppStore((s) => s.exportBundle);
  const importBackupBundle = useAppStore((s) => s.importBackupBundle);
  const deleteAccountAndWipe = useAppStore((s) => s.deleteAccountAndWipe);
  const clearLocalWorkspace = useAppStore((s) => s.clearLocalWorkspace);
  const account = useAppStore((s) => s.account);
  const disconnectMail = useAppStore((s) => s.disconnectMail);
  const mobileNumber = useAppStore((s) => s.mobileNumber);
  const setMobileNumber = useAppStore((s) => s.setMobileNumber);
  const notifyMobileNumber = useAppStore((s) => s.notifyMobileNumber);
  const userLocation = useAppStore((s) => s.userLocation);
  const emailVault = useAppStore((s) => s.emailVault);
  const toggleEmailVaultEnabled = useAppStore((s) => s.toggleEmailVaultEnabled);
  const lockEmailVault = useAppStore((s) => s.lockEmailVault);
  const setEmailVaultPin = useAppStore((s) => s.setEmailVaultPin);
  const authSession = useAppStore((s) => s.authSession);
  const registerAccount = useAppStore((s) => s.registerAccount);
  const loginAccount = useAppStore((s) => s.loginAccount);
  const logoutAccount = useAppStore((s) => s.logoutAccount);
  const requestPasswordReset = useAppStore((s) => s.requestPasswordReset);
  const confirmPasswordReset = useAppStore((s) => s.confirmPasswordReset);
  const appLockEnabled = useAppStore((s) => s.appLockEnabled);
  const setAppLockEnabled = useAppStore((s) => s.setAppLockEnabled);
  const biometricLockEnabled = useAppStore((s) => s.biometricLockEnabled);
  const setBiometricLockEnabled = useAppStore((s) => s.setBiometricLockEnabled);
  const lockApp = useAppStore((s) => s.lockApp);
  const syncCloudBackup = useAppStore((s) => s.syncCloudBackup);
  const restoreLatestCloudBackup = useAppStore((s) => s.restoreLatestCloudBackup);
  const lastBackupReceipt = useAppStore((s) => s.lastBackupReceipt);

  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
  );
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactRelation, setContactRelation] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [notifyCrit, setNotifyCrit] = useState(true);

  const [showPinForm, setShowPinForm] = useState(false);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [exportedJson, setExportedJson] = useState<string | null>(null);
  const [restoreDraft, setRestoreDraft] = useState("");
  const [showRestoreBox, setShowRestoreBox] = useState(false);
  const [dataMsg, setDataMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notifStatus, setNotifStatus] = useState<NotificationPermissionState>(() =>
    getNotificationPermissionStatus(),
  );
  const [notifMsg, setNotifMsg] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register" | "reset">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [biometricStatus, setBiometricStatus] = useState<{ available: boolean; label: string }>({
    available: false,
    label: "Checking biometric hardware...",
  });

  useEffect(() => {
    checkBiometricAvailability().then(setBiometricStatus).catch(() => {});
  }, []);

  const handleSaveContact = () => {
    if (!contactName.trim() || !contactEmail.trim()) return;
    addContact({
      name: contactName.trim(),
      relation: contactRelation.trim() || "Trusted Contact",
      email: contactEmail.trim(),
      phone: contactPhone.trim(),
      notifyOnCritical: notifyCrit,
    });
    setContactName("");
    setContactRelation("");
    setContactEmail("");
    setContactPhone("");
    setShowAddContact(false);
  };

  const handleUpdatePin = () => {
    const ok = setEmailVaultPin(currentPin, newPin);
    if (ok) {
      setPinMsg("Privacy PIN updated.");
      setCurrentPin("");
      setNewPin("");
      setShowPinForm(false);
    } else {
      setPinMsg("Check current PIN and enter a 4–6 digit numeric PIN.");
    }
  };

  const handleFlushQueue = async () => {
    const res = await flushQueueWithApi();
    if (res.flushed > 0) {
      setSyncMsg(`Synced ${res.flushed} mutations (${res.remaining} remaining).`);
    } else {
      setSyncMsg("Backend API offline — mutations remain safely buffered locally.");
    }
  };

  const handleExport = () => {
    const json = exportBundle();
    setExportedJson(json);
    setDataMsg("Backup JSON generated. Download or share it to store safely.");
  };

  const handleDownloadBackup = () => {
    const json = exportBundle();
    setExportedJson(json);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      try {
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `day-to-dech-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setDataMsg("Downloaded .json backup file.");
        return;
      } catch {
        // Fallback to native Share sheet below
      }
    }
    shareText("Day-to-Dech Encrypted Ecosystem Backup", json).then((ok) => {
      setDataMsg(ok ? "Backup shared cleanly." : "Copy the JSON payload below to back up.");
    });
  };

  const handleRestoreBackup = () => {
    const res = importBackupBundle(restoreDraft);
    setDataMsg(res.message);
    if (res.ok) {
      setRestoreDraft("");
      setShowRestoreBox(false);
    }
  };

  const handleRequestNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifStatus(res.status);
    setNotifMsg(res.message);
  };

  const handlePermanentDelete = async () => {
    const res = await deleteAccountAndWipe();
    setConfirmDelete(false);
    setExportedJson(null);
    setDataMsg(res.message);
  };

  const handleAuthSubmit = async () => {
    const cleanEmail = authEmail.trim();
    if (!cleanEmail) return;
    setAuthBusy(true);
    setAuthMsg(null);
    try {
      if (authMode === "register") {
        const res = await registerAccount(cleanEmail, authPassword, authName.trim() || undefined);
        setAuthMsg(res.message);
        if (res.ok) setAuthPassword("");
      } else if (authMode === "login") {
        const res = await loginAccount(cleanEmail, authPassword);
        setAuthMsg(res.message);
        if (res.ok) setAuthPassword("");
      } else if (!resetCode.trim()) {
        const res = await requestPasswordReset(cleanEmail);
        setAuthMsg(res.message);
      } else {
        const res = await confirmPasswordReset(cleanEmail, resetCode.trim(), authPassword);
        setAuthMsg(res.message);
        if (res.ok) {
          setResetCode("");
          setAuthPassword("");
          setAuthMode("login");
        }
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCloudBackup = async () => {
    const res = await syncCloudBackup();
    setDataMsg(res.message);
  };

  const handleCloudRestore = async () => {
    const res = await restoreLatestCloudBackup();
    setDataMsg(res.message);
  };

  const handleSaveDeviceFile = async () => {
    const json = exportBundle();
    setExportedJson(json);
    const filename = `day-to-dech-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const res = await saveBackupFileToDevice(filename, json);
    if (res.ok) {
      setDataMsg(res.message);
    } else {
      handleDownloadBackup();
    }
  };

  return (
    <Screen
      eyebrow="Day-to-Dech · One Life, One Ecosystem"
      title="Settings"
      subtitle="Appearance, address & GPS, email vault, and offline queue"
      showBack
    >
      {/* Day-to-Dech Brand Crest */}
      <Card variant="cyan">
        <BrandCrest size="lg" />
        <Text style={ty.caption}>
          Day-to-Dech unifies your daily journal, local & district news, protected email triage,
          everyday services, and Your Companion AI assistant.
        </Text>
      </Card>

      {/* Account Authentication, Sessions & Biometric App Lock */}
      <Card variant="silver">
        <SectionTitle
          title="Account, Session & App Lock"
          icon="user-check"
          right={
            <Badge
              label={authSession ? "AUTHENTICATED" : "LOCAL MODE"}
              tone={authSession ? "success" : "silver"}
            />
          }
        />
        {authSession ? (
          <View style={{ gap: tokens.space[8] }}>
            <Row style={{ gap: tokens.space[12], alignItems: "center" }}>
              {authSession.user.avatarUrl ? (
                <Image
                  source={{ uri: authSession.user.avatarUrl }}
                  style={{ width: 42, height: 42, borderRadius: 21 }}
                />
              ) : null}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[ty.body, { fontWeight: "700" }]}>
                  {authSession.user.name ||
                    authSession.user.email ||
                    authSession.user.phoneNumber ||
                    authSession.user.id}
                </Text>
                <Text style={ty.caption}>
                  {authSession.user.email || authSession.user.phoneNumber || authSession.user.id} ·{" "}
                  {authSession.user.authProvider === "google"
                    ? "Google Verified"
                    : authSession.user.emailVerified
                    ? "Email Verified"
                    : "Mobile Verified"}
                </Text>
              </View>
            </Row>
            <Text style={ty.caption}>
              Last login:{" "}
              {authSession.user.lastLoginAt
                ? new Date(authSession.user.lastLoginAt).toLocaleString()
                : "Just now"}{" "}
              · Session expires {new Date(authSession.expiresAt).toLocaleTimeString()}
            </Text>
            <Text style={ty.caption}>
              Verified notification mobile: {mobileNumber || authSession.user.phoneNumber || "Not set"}
            </Text>
            <Row style={{ gap: tokens.space[8] }}>
              <Button
                label="Notify Mobile"
                icon="message-square"
                tone="cyanOutline"
                size="sm"
                style={{ flex: 1 }}
                onPress={async () => {
                  const res = await notifyMobileNumber({
                    title: "Day-to-Dech Test Alert",
                    message: "Confirmed mobile notification active with your saved address & tasks",
                    context: "focus",
                  });
                  setAuthMsg(res.message);
                }}
              />
              <Button
                label="Sign Out"
                icon="log-out"
                tone="secondary"
                size="sm"
                style={{ flex: 1 }}
                onPress={() => {
                  logoutAccount();
                  setAuthMsg("Signed out securely and revoked active server session.");
                }}
              />
              {appLockEnabled ? (
                <Button
                  label="Lock App"
                  icon="lock"
                  tone="cyanOutline"
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={lockApp}
                />
              ) : null}
            </Row>
          </View>
        ) : (
          <View style={{ gap: tokens.space[8] }}>
            <Row>
              {(
                [
                  { key: "login", label: "Sign In" },
                  { key: "register", label: "Register" },
                  { key: "reset", label: "Reset Password" },
                ] as const
              ).map((m) => (
                <Chip
                  key={m.key}
                  label={m.label}
                  selected={authMode === m.key}
                  onPress={() => {
                    setAuthMode(m.key);
                    setAuthMsg(null);
                  }}
                />
              ))}
            </Row>
            <FocusedInput
              value={authEmail}
              onChangeText={setAuthEmail}
              placeholder="Email address"
              keyboardType="email-address"
              autoCapitalize="none"
            />
            {authMode === "register" ? (
              <FocusedInput
                value={authName}
                onChangeText={setAuthName}
                placeholder="Display name (optional)"
              />
            ) : null}
            {authMode === "reset" ? (
              <FocusedInput
                value={resetCode}
                onChangeText={setResetCode}
                placeholder="6-digit recovery code (leave empty to request)"
                keyboardType="numeric"
              />
            ) : null}
            {authMode !== "reset" || resetCode.trim().length > 0 ? (
              <FocusedInput
                value={authPassword}
                onChangeText={setAuthPassword}
                placeholder={authMode === "reset" ? "New password (min 8 chars)" : "Password (min 8 chars)"}
                secureTextEntry
              />
            ) : null}
            <Button
              label={
                authBusy
                  ? "Connecting..."
                  : authMode === "register"
                  ? "Create Secure Account"
                  : authMode === "login"
                  ? "Sign In to Sync"
                  : resetCode.trim()
                  ? "Confirm New Password"
                  : "Request Recovery Code"
              }
              icon="lock"
              tone="primary"
              size="sm"
              disabled={!authEmail.trim() || authBusy}
              onPress={handleAuthSubmit}
            />
          </View>
        )}
        {authMsg ? (
          <Text style={[ty.caption, { color: colors.primaryStrong, fontWeight: "600" }]}>
            {authMsg}
          </Text>
        ) : null}

        <Row style={[styles.switchRow, { borderBottomColor: colors.line }]}>
          <View style={{ flex: 1 }}>
            <Text style={[ty.body, { fontWeight: "600" }]}>Optional App Lock on Resume</Text>
            <Text style={ty.caption}>Require biometric or Vault PIN when app returns to foreground</Text>
          </View>
          <Switch
            value={appLockEnabled}
            onValueChange={setAppLockEnabled}
            trackColor={{ false: colors.lineStrong, true: colors.primary }}
          />
        </Row>
        <Row style={[styles.switchRow, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[ty.body, { fontWeight: "600" }]}>Android Biometric Unlock</Text>
            <Text style={ty.caption}>{biometricStatus.label}</Text>
          </View>
          <Switch
            value={biometricLockEnabled}
            onValueChange={setBiometricLockEnabled}
            trackColor={{ false: colors.lineStrong, true: colors.primary }}
          />
        </Row>
      </Card>

      {/* Appearance: Light / Dark / System */}
      <Card variant="silver">
        <SectionTitle
          title="Appearance & Theme"
          icon={resolved === "dark" ? "moon" : "sun"}
          right={<Badge label={resolved.toUpperCase()} tone="primary" />}
        />
        <Text style={ty.caption}>
          Switch between Warm Linen Paper (Light), Midnight Charcoal (Dark), or follow your device:
        </Text>
        <Row>
          {(
            [
              { key: "light", label: "Light Paper", icon: "sun" },
              { key: "dark", label: "Dark Midnight", icon: "moon" },
              { key: "system", label: "System Auto", icon: "smartphone" },
            ] as { key: ThemeMode; label: string; icon: "sun" | "moon" | "smartphone" }[]
          ).map((item) => (
            <Chip
              key={item.key}
              label={item.label}
              icon={item.icon}
              selected={themeMode === item.key}
              onPress={() => setThemeMode(item.key)}
            />
          ))}
        </Row>
      </Card>

      {/* Interactive Backdrop Scene */}
      <Card>
        <SectionTitle
          title="Interactive Workspace & Nature Backdrop"
          icon="image"
          right={<Badge label={backdropScene.toUpperCase()} tone="primary" />}
        />
        <Text style={ty.caption}>
          Choose a dynamic parallax background featuring a laptop desk, accessories, and open-world
          nature that shifts gently as you scroll:
        </Text>
        <Row>
          {(
            [
              { key: "hybrid", label: "Studio Terrace", icon: "monitor" },
              { key: "laptop", label: "Laptop & Desk", icon: "cpu" },
              { key: "nature", label: "Open-World Nature", icon: "sunrise" },
              { key: "minimal", label: "Clean Paper", icon: "layers" },
            ] as { key: BackdropScene; label: string; icon: any }[]
          ).map((item) => (
            <Chip
              key={item.key}
              label={item.label}
              icon={item.icon}
              selected={backdropScene === item.key}
              onPress={() => setBackdropScene(item.key)}
            />
          ))}
        </Row>
      </Card>

      {/* Address & GPS Access */}
      <LocationPromptCard />

      {/* Email Privacy Vault Protection */}
      <Card variant="cyan">
        <SectionTitle
          title="Email Privacy Vault"
          icon="shield"
          right={
            <Badge
              label={emailVault.locked ? "LOCKED" : "UNLOCKED"}
              icon={emailVault.locked ? "lock" : "unlock"}
              tone={emailVault.locked ? "primary" : "success"}
            />
          }
        />
        <Text style={ty.caption}>
          Protect categorized emails, important threads, and email queries behind your personal PIN.
        </Text>

        <Row style={[styles.switchRow, { borderBottomColor: colors.line }]}>
          <View style={{ flex: 1, paddingRight: tokens.space[8] }}>
            <Text style={[ty.body, { fontWeight: "600" }]}>Require PIN for Emails</Text>
            <Text style={ty.caption}>Locks Inbox & Queries automatically across sessions</Text>
          </View>
          <Switch
            value={emailVault.enabled}
            onValueChange={toggleEmailVaultEnabled}
            trackColor={{ false: colors.line, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </Row>

        <Row style={{ gap: tokens.space[8] }}>
          <Button
            label="Lock Vault Now"
            icon="lock"
            tone="secondary"
            size="sm"
            style={{ flex: 1 }}
            onPress={lockEmailVault}
          />
          <Button
            label={showPinForm ? "Cancel PIN" : "Change PIN"}
            icon="key"
            tone="cyanOutline"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => {
              setPinMsg(null);
              setShowPinForm(!showPinForm);
            }}
          />
        </Row>

        {pinMsg ? (
          <Text style={[ty.caption, { color: colors.primaryStrong }]}>{pinMsg}</Text>
        ) : null}

        {showPinForm ? (
          <View
            style={[
              styles.subPanel,
              { backgroundColor: colors.surfaceRaised, borderColor: colors.lineStrong },
            ]}
          >
            <FocusedInput
              value={currentPin}
              onChangeText={setCurrentPin}
              placeholder="Current PIN (default: 2468)"
              keyboardType="number-pad"
              secureTextEntry
            />
            <FocusedInput
              value={newPin}
              onChangeText={setNewPin}
              placeholder="New 4–6 digit PIN"
              keyboardType="number-pad"
              secureTextEntry
            />
            <Button label="Save New PIN" icon="check" onPress={handleUpdatePin} />
          </View>
        ) : null}
      </Card>

      {/* Quiet Hours Settings */}
      <Card>
        <SectionTitle title="Quiet Hours" icon="moon" />
        <Text style={ty.caption}>
          Reminders are silenced during this period, except Critical alerts with bypass enabled.
        </Text>

        <Row style={[styles.switchRow, { borderBottomColor: colors.line }]}>
          <Text style={[ty.body, { fontWeight: "500" }]}>Enable Quiet Hours</Text>
          <Switch
            value={quietHours.enabled}
            onValueChange={(val) => setQuietHours({ enabled: val })}
            trackColor={{ false: colors.line, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </Row>

        <Row style={{ gap: tokens.space[12] }}>
          <View style={{ flex: 1, gap: tokens.space[4] }}>
            <Text style={ty.label}>Start Time (24h)</Text>
            <FocusedInput
              value={quietHours.start}
              onChangeText={(start) => setQuietHours({ start })}
              placeholder="22:00"
            />
          </View>
          <View style={{ flex: 1, gap: tokens.space[4] }}>
            <Text style={ty.label}>End Time (24h)</Text>
            <FocusedInput
              value={quietHours.end}
              onChangeText={(end) => setQuietHours({ end })}
              placeholder="07:00"
            />
          </View>
        </Row>

        <Row style={[styles.switchRow, { borderBottomColor: colors.line }]}>
          <View style={{ flex: 1, paddingRight: tokens.space[8] }}>
            <Text style={[ty.body, { fontWeight: "500" }]}>Critical Bypass</Text>
            <Text style={ty.caption}>Always ring for Critical medical or safety alerts</Text>
          </View>
          <Switch
            value={quietHours.criticalBypass}
            onValueChange={(val) => setQuietHours({ criticalBypass: val })}
            trackColor={{ false: colors.line, true: colors.criticalSolid }}
            thumbColor="#FFFFFF"
          />
        </Row>
      </Card>

      {/* Timezone Configuration */}
      <Card>
        <SectionTitle
          title="Schedule Timezone"
          icon="globe"
          right={<Badge label={timezone} tone="primary" />}
        />
        <Text style={ty.caption}>
          All reminders carry an explicit IANA timezone so travel does not disrupt routine:
        </Text>
        <Row>
          {["America/New_York", "America/Los_Angeles", "Europe/London", "Asia/Kolkata", "UTC"].map(
            (tz) => (
              <Chip
                key={tz}
                label={tz.split("/")[1] || tz}
                selected={timezone === tz}
                onPress={() => setTimezone(tz)}
              />
            ),
          )}
        </Row>
      </Card>

      {/* Trusted Caregivers / Emergency Contacts */}
      <Card>
        <SectionTitle
          title={`Trusted Caregivers (${contacts.length})`}
          icon="users"
          right={
            <Button
              label={showAddContact ? "Close" : "Add"}
              icon={showAddContact ? "x" : "plus"}
              tone="cyanOutline"
              size="sm"
              onPress={() => setShowAddContact(!showAddContact)}
            />
          }
        />
        <Text style={ty.caption}>
          Automatically escalated if Critical alerts remain unacknowledged after 2-minute nudge:
        </Text>

        {contacts.map((c) => (
          <View
            key={c.id}
            style={[styles.contactItem, { borderBottomColor: colors.line }]}
          >
            <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
              <Row style={{ gap: tokens.space[12], flex: 1 }}>
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: colors.primarySubtle, borderColor: colors.primaryBorder },
                  ]}
                >
                  <Text style={[ty.caption, { color: colors.primaryStrong, fontWeight: "700" }]}>
                    {c.name.slice(0, 2).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[ty.body, { fontWeight: "700" }]}>{c.name}</Text>
                  <Text style={ty.caption}>
                    {c.relation} · {c.email} {c.phone ? `· ${c.phone}` : ""}
                  </Text>
                </View>
              </Row>
              <Button
                label="Remove"
                tone="ghost"
                size="sm"
                onPress={() => deleteContact(c.id)}
              />
            </Row>
            {c.notifyOnCritical ? (
              <Badge label="ESCALATE ON CRITICAL" icon="alert-circle" tone="critical" />
            ) : null}
          </View>
        ))}

        {showAddContact ? (
          <View
            style={[
              styles.subPanel,
              { backgroundColor: colors.surfaceRaised, borderColor: colors.lineStrong },
            ]}
          >
            <Text style={ty.subtitle}>New Caregiver Contact</Text>
            <FocusedInput
              placeholder="Full Name (e.g., Dr. Elena Vance)"
              value={contactName}
              onChangeText={setContactName}
            />
            <FocusedInput
              placeholder="Relationship (e.g., Primary Physician)"
              value={contactRelation}
              onChangeText={setContactRelation}
            />
            <FocusedInput
              placeholder="Email address"
              value={contactEmail}
              onChangeText={setContactEmail}
              keyboardType="email-address"
            />
            <FocusedInput
              placeholder="Phone number (optional)"
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
            />
            <Row style={{ justifyContent: "space-between", paddingVertical: tokens.space[4] }}>
              <Text style={[ty.body, { fontWeight: "500" }]}>Notify on Critical Alert</Text>
              <Switch
                value={notifyCrit}
                onValueChange={setNotifyCrit}
                trackColor={{ false: colors.line, true: colors.criticalSolid }}
                thumbColor="#FFFFFF"
              />
            </Row>
            <Row style={{ gap: tokens.space[8], marginTop: tokens.space[4] }}>
              <Button
                label="Cancel"
                tone="ghost"
                style={{ flex: 1 }}
                onPress={() => setShowAddContact(false)}
              />
              <Button
                label="Save Contact"
                icon="check"
                tone="primary"
                disabled={!contactName.trim() || !contactEmail.trim()}
                style={{ flex: 1 }}
                onPress={handleSaveContact}
              />
            </Row>
          </View>
        ) : null}
      </Card>

      {/* Offline Mutation Sync Queue */}
      <Card variant="silver">
        <SectionTitle
          title={`Offline Sync Queue (${syncQueue.length})`}
          icon="refresh-cw"
          right={
            syncQueue.length > 0 ? (
              <Row style={{ gap: 6 }}>
                <Button label="Sync" tone="cyanOutline" size="sm" onPress={handleFlushQueue} />
                <Button label="Clear" tone="ghost" size="sm" onPress={clearQueue} />
              </Row>
            ) : undefined
          }
        />
        <Text style={ty.caption}>
          Mutations buffered in AsyncStorage until Fastify API connection is restored:
        </Text>
        <Text style={[ty.caption, { color: colors.inkMuted }]}>
          Last successful sync:{" "}
          {lastSyncSuccessAt
            ? new Date(lastSyncSuccessAt).toLocaleString()
            : "Pending first server sync (all data saved locally)"}
        </Text>
        {syncMsg ? (
          <Text style={[ty.caption, { color: colors.primaryStrong }]}>{syncMsg}</Text>
        ) : null}
        {syncQueue.length === 0 ? (
          <View
            style={[
              styles.syncOkBanner,
              { backgroundColor: colors.successSubtle, borderColor: colors.successBorder },
            ]}
          >
            <Feather name="check-circle" size={16} color={colors.success} />
            <Text style={[ty.caption, { color: colors.success, fontWeight: "700" }]}>
              Sync queue is empty. All local state synchronized.
            </Text>
          </View>
        ) : (
          syncQueue.slice(0, 5).map((q) => (
            <Row
              key={q.id}
              style={{ justifyContent: "space-between", paddingVertical: tokens.space[4] }}
            >
              <Text style={ty.caption}>
                {q.type} · {new Date(q.createdAt).toLocaleTimeString()}
              </Text>
              <Badge label="BUFFERED" tone="review" />
            </Row>
          ))
        )}
      </Card>

      {/* Android Permissions & App Version */}
      <Card variant="cyan">
        <SectionTitle
          title="Permissions & App Release"
          icon="shield"
          right={<Badge label="v0.2.0" tone="primary" />}
        />
        <Row style={{ justifyContent: "space-between" }}>
          <Text style={ty.caption}>GPS Location Access</Text>
          <Badge
            label={userLocation.permissionStatus.toUpperCase()}
            tone={userLocation.permissionStatus === "granted" ? "success" : "review"}
          />
        </Row>
        <Row style={{ justifyContent: "space-between" }}>
          <Text style={ty.caption}>Notifications & Reminders</Text>
          <Badge
            label={notifStatus.toUpperCase()}
            tone={notifStatus === "granted" ? "success" : "silver"}
          />
        </Row>
        <Text style={ty.caption}>
          Android package: com.daytodech.app · Deep links: daytodech:// · Hardware Back & SafeArea active
        </Text>
        {notifMsg ? (
          <Text style={[ty.caption, { color: colors.primaryStrong }]}>{notifMsg}</Text>
        ) : null}
        <Button
          label="Request Notification Permission"
          icon="bell"
          tone="cyanOutline"
          size="sm"
          onPress={handleRequestNotifications}
        />
      </Card>

      {/* Account Security, Backup & Recovery */}
      <Card>
        <SectionTitle title="Backup, Recovery & Account" icon="database" />
        <Text style={ty.caption}>
          {account
            ? `Connected mailbox: ${account.email} (${account.provider})`
            : "No mailbox currently connected · running local-only profile."}
        </Text>
        {dataMsg ? (
          <Text style={[ty.caption, { color: colors.primaryStrong, fontWeight: "600" }]}>
            {dataMsg}
          </Text>
        ) : null}
        <Row style={{ gap: tokens.space[8] }}>
          <Button
            label="Export JSON"
            icon="file-text"
            tone="secondary"
            size="sm"
            style={{ flex: 1 }}
            onPress={handleExport}
          />
          <Button
            label="Save to Device"
            icon="download"
            tone="primary"
            size="sm"
            style={{ flex: 1 }}
            onPress={handleSaveDeviceFile}
          />
        </Row>
        <Row style={{ gap: tokens.space[8] }}>
          <Button
            label="Cloud Backup"
            icon="upload-cloud"
            tone="cyanOutline"
            size="sm"
            style={{ flex: 1 }}
            onPress={handleCloudBackup}
          />
          <Button
            label="Restore Cloud"
            icon="download-cloud"
            tone="secondary"
            size="sm"
            style={{ flex: 1 }}
            onPress={handleCloudRestore}
          />
        </Row>
        {lastBackupReceipt ? (
          <Text style={[ty.caption, { color: colors.success, fontWeight: "600" }]}>
            Verified cloud backup: {lastBackupReceipt.sizeBytes} bytes · checksum{" "}
            {lastBackupReceipt.checksum.slice(0, 10)} ·{" "}
            {new Date(lastBackupReceipt.confirmedAt).toLocaleString()}
          </Text>
        ) : null}
        <Row style={{ gap: tokens.space[8] }}>
          <Button
            label={showRestoreBox ? "Cancel Restore" : "Restore Backup"}
            icon="upload"
            tone="cyanOutline"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => setShowRestoreBox((v) => !v)}
          />
          {account ? (
            <Button
              label="Logout Mail"
              icon="log-out"
              tone="ghost"
              size="sm"
              style={{ flex: 1 }}
              onPress={() => {
                disconnectMail();
                setDataMsg("Logged out of mailbox & locked Email Vault.");
              }}
            />
          ) : null}
        </Row>
        {showRestoreBox ? (
          <View style={{ gap: tokens.space[8], marginTop: tokens.space[4] }}>
            <Text style={ty.caption}>
              Paste a previously exported Day-to-Dech JSON backup to restore routines & notes:
            </Text>
            <FocusedInput
              value={restoreDraft}
              onChangeText={setRestoreDraft}
              placeholder='{"app":"Day-to-Dech","reminders":[...]}'
              multiline
              numberOfLines={4}
              style={{ minHeight: 90, fontSize: 11 }}
            />
            <Button
              label="Validate & Restore Backup"
              icon="check"
              tone="primary"
              size="sm"
              disabled={!restoreDraft.trim()}
              onPress={handleRestoreBackup}
            />
          </View>
        ) : null}
        <Row style={{ gap: tokens.space[8], marginTop: tokens.space[4] }}>
          <Button
            label="Clear Workspace"
            icon="rotate-ccw"
            tone="secondary"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => {
              clearLocalWorkspace();
              setExportedJson(null);
              setDataMsg("Cleared local tasks, notes, and logs cleanly.");
            }}
          />
          {!confirmDelete ? (
            <Button
              label="Delete Account"
              icon="trash-2"
              tone="critical"
              size="sm"
              style={{ flex: 1 }}
              onPress={() => setConfirmDelete(true)}
            />
          ) : (
            <Button
              label="Confirm Wipe"
              icon="alert-triangle"
              tone="critical"
              size="sm"
              style={{ flex: 1 }}
              onPress={handlePermanentDelete}
            />
          )}
        </Row>
        {exportedJson && (
          <View style={{ marginTop: tokens.space[4], gap: tokens.space[4] }}>
            <Text style={ty.caption}>Exported Payload ({exportedJson.length} bytes):</Text>
            <FocusedInput
              value={exportedJson}
              editable={false}
              multiline
              numberOfLines={6}
              style={{ minHeight: 120, fontSize: 11 }}
            />
          </View>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    justifyContent: "space-between",
    paddingVertical: tokens.space[4],
    borderBottomWidth: 1,
  },
  contactItem: {
    paddingVertical: tokens.space[8],
    borderBottomWidth: 1,
    gap: tokens.space[8],
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  subPanel: {
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    marginTop: tokens.space[4],
    gap: tokens.space[8],
  },
  syncOkBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space[8],
    borderWidth: 1,
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
  },
});
