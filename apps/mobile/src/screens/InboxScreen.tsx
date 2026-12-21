import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { tokens } from "@routine/shared";
import { EmailVaultGate } from "../components/EmailVaultGate";
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  FocusedInput,
  Row,
  Screen,
  SectionTitle,
  ToastBar,
  useAppNavigation,
  useAppTheme,
  useThemedType,
} from "../components/ui";
import { useAppStore } from "../store/useAppStore";

export function InboxScreen() {
  const nav = useAppNavigation();
  const { colors } = useAppTheme();
  const ty = useThemedType();

  const emails = useAppStore((s) => s.emails);
  const categories = useAppStore((s) => s.emailCategories);
  const account = useAppStore((s) => s.account);
  const digest = useAppStore((s) => s.digest);
  const vaultLocked = useAppStore((s) => s.emailVault.locked);
  const lockEmailVault = useAppStore((s) => s.lockEmailVault);
  const renameCategory = useAppStore((s) => s.renameCategory);
  const mergeCategories = useAppStore((s) => s.mergeCategories);
  const splitToReview = useAppStore((s) => s.splitToReview);
  const assignEmailCategory = useAppStore((s) => s.assignEmailCategory);
  const toggleEmailImportant = useAppStore((s) => s.toggleEmailImportant);
  const checkAndCategorizeEmails = useAppStore((s) => s.checkAndCategorizeEmails);
  const connectMailbox = useAppStore((s) => s.connectMailbox);
  const disconnectMail = useAppStore((s) => s.disconnectMail);

  const [mailProvider, setMailProvider] = useState<"gmail" | "outlook">("gmail");
  const [mailEmailInput, setMailEmailInput] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [checking, setChecking] = useState(false);
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    setToast({ message, onUndo });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const activeCats = useMemo(() => categories.filter((c) => !c.mergedIntoId), [categories]);
  const last24h = useMemo(() => {
    const cut = Date.now() - 24 * 60 * 60 * 1000;
    return emails.filter((e) => new Date(e.receivedAt).getTime() >= cut);
  }, [emails]);

  const importantEmails = useMemo(() => last24h.filter((e) => e.isImportant), [last24h]);

  const byCat = useMemo(() => {
    const map = new Map<string, typeof last24h>();
    for (const mail of last24h) {
      const key = mail.needsReview ? "cat-review" : mail.categoryId ?? "cat-review";
      map.set(key, [...(map.get(key) ?? []), mail]);
    }
    return map;
  }, [last24h]);

  const handleCheckMail = async () => {
    setChecking(true);
    try {
      const res = await checkAndCategorizeEmails();
      showToast(
        res.newCount > 0
          ? `Checked ${res.checked} emails · ${res.newCount} new categorized`
          : `All ${res.checked} emails checked (${res.importantCount} important)`,
      );
    } finally {
      setChecking(false);
    }
  };

  if (!account) {
    return (
      <Screen
        eyebrow="Protected Mail Shield"
        title="AI Inbox"
        subtitle="Connect your personal email to categorize & protect messages"
      >
        <Card variant="cyan">
          <SectionTitle title="Connect Your Email Mailbox" icon="mail" />
          <Text style={ty.caption}>
            Link your Gmail or Outlook address. Messages are classified into categories inside your
            PIN-locked Email Vault.
          </Text>
          <Row>
            {(["gmail", "outlook"] as const).map((prov) => (
              <Chip
                key={prov}
                label={prov === "gmail" ? "Gmail" : "Outlook"}
                selected={mailProvider === prov}
                onPress={() => setMailProvider(prov)}
              />
            ))}
          </Row>
          <FocusedInput
            value={mailEmailInput}
            onChangeText={setMailEmailInput}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Button
            label="Connect Mailbox"
            icon="check"
            tone="primary"
            disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mailEmailInput.trim())}
            onPress={() => {
              connectMailbox(mailProvider, mailEmailInput.trim());
              setMailEmailInput("");
            }}
          />
        </Card>
      </Screen>
    );
  }

  if (vaultLocked) {
    return (
      <Screen
        eyebrow="Protected Mail Shield"
        title="AI Inbox"
        subtitle="Unlock with your PIN to view categorized emails"
        rightAction={<Badge label="LOCKED" icon="lock" tone="silver" />}
      >
        <EmailVaultGate featureName="Categorized Inbox" />
      </Screen>
    );
  }

  return (
    <Screen
      eyebrow="Protected Mail Shield"
      title="AI Inbox"
      subtitle={digest ?? "Categorized 24h mailbox digest"}
      rightAction={
        <Button
          label="Lock"
          icon="lock"
          tone="secondary"
          size="sm"
          onPress={lockEmailVault}
        />
      }
      bottomBar={
        toast ? (
          <ToastBar
            message={toast.message}
            onUndo={toast.onUndo}
            onDismiss={() => setToast(null)}
          />
        ) : undefined
      }
    >
      <Card variant="silver">
        <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[ty.body, { fontWeight: "700" }]} numberOfLines={1}>
              {account.email}
            </Text>
            <Text style={ty.caption}>
              {account.provider.toUpperCase()} · Last checked{" "}
              {account.lastSyncedAt
                ? new Date(account.lastSyncedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "never"}
            </Text>
          </View>
          <Button
            label="Disconnect"
            icon="log-out"
            tone="ghost"
            size="sm"
            onPress={disconnectMail}
          />
        </Row>
        <Row style={{ gap: tokens.space[8] }}>
          <Button
            label={checking ? "Checking..." : "Check & Categorize"}
            icon="refresh-cw"
            tone="primary"
            size="sm"
            disabled={checking}
            style={{ flex: 1 }}
            onPress={handleCheckMail}
          />
          <Button
            label="Email Queries"
            icon="search"
            tone="cyanOutline"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => nav.navigate("Queries")}
          />
        </Row>
      </Card>

      <Card variant="cyan">
        <SectionTitle
          title={`Important Emails (${importantEmails.length})`}
          icon="star"
          right={<Badge label="PRIORITY" tone="critical" />}
        />
        {importantEmails.length === 0 ? (
          <Text style={ty.caption}>No important emails in the last 24 hours.</Text>
        ) : (
          importantEmails.map((mail) => {
            const catName =
              activeCats.find((c) => c.id === mail.categoryId)?.name ?? "Needs Review";
            return (
              <View
                key={mail.id}
                style={[
                  styles.importantRow,
                  { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
                ]}
              >
                <Text style={[ty.subtitle, { color: colors.ink }]}>{mail.subject}</Text>
                <Text style={[ty.caption, { color: colors.primaryStrong, fontWeight: "600" }]}>
                  {catName} · {mail.importanceReason ?? mail.sender}
                </Text>
                <Text style={ty.caption}>{mail.snippet}</Text>
                <View style={{ alignSelf: "flex-start", marginTop: tokens.space[4] }}>
                  <Button
                    label="Starred"
                    icon="star"
                    tone="secondary"
                    size="sm"
                    onPress={() => {
                      toggleEmailImportant(mail.id);
                      showToast("Removed from Important", () => toggleEmailImportant(mail.id));
                    }}
                  />
                </View>
              </View>
            );
          })
        )}
      </Card>

      {activeCats.map((cat) => {
        const list = byCat.get(cat.id) ?? [];
        const isReview = cat.stableKey === "needs_review";
        return (
          <Card
            key={cat.id}
            style={isReview ? { borderColor: colors.reviewBorder } : undefined}
          >
            <SectionTitle
              title={cat.name}
              icon={isReview ? "alert-circle" : "folder"}
              right={<Badge label={`${list.length}`} tone={isReview ? "review" : "primary"} />}
            />

            {list.length === 0 ? (
              <Text style={ty.caption}>No emails in this category over the last 24 hours.</Text>
            ) : (
              <FlatList
                data={list}
                keyExtractor={(mail) => mail.id}
                scrollEnabled={false}
                initialNumToRender={10}
                maxToRenderPerBatch={8}
                windowSize={5}
                renderItem={({ item: mail }) => {
                  const prevCategoryId = mail.categoryId;
                  return (
                    <View style={[styles.mailRow, { borderTopColor: colors.line }]}>
                      <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
                        <Text style={[ty.body, { fontWeight: "700", flex: 1 }]}>
                          {mail.subject}
                        </Text>
                        <Badge
                          label={`${Math.round(mail.confidence * 100)}%`}
                          tone={mail.confidence >= 0.85 ? "primary" : "silver"}
                        />
                      </Row>
                      <Text style={[ty.caption, { color: colors.primaryStrong }]}>
                        {mail.sender}
                      </Text>
                      <Text style={ty.caption}>{mail.snippet}</Text>

                      {isReview ? (
                        <View style={{ gap: 6, marginTop: tokens.space[4] }}>
                          <Text style={[ty.label, { fontSize: 10 }]}>Approve into category:</Text>
                          <Row>
                            {activeCats
                              .filter((c) => c.stableKey !== "needs_review")
                              .slice(0, 4)
                              .map((target) => (
                                <Chip
                                  key={target.id}
                                  label={target.name}
                                  icon="check"
                                  onPress={() => {
                                    assignEmailCategory(mail.id, target.id);
                                    showToast(`Moved to ${target.name}`, () =>
                                      splitToReview(mail.id),
                                    );
                                  }}
                                />
                              ))}
                          </Row>
                        </View>
                      ) : (
                        <Row style={{ gap: tokens.space[8], marginTop: tokens.space[4] }}>
                          <Button
                            label={mail.isImportant ? "Starred" : "Mark Important"}
                            icon="star"
                            tone={mail.isImportant ? "cyanOutline" : "ghost"}
                            size="sm"
                            onPress={() => toggleEmailImportant(mail.id)}
                          />
                          <Button
                            label="Needs Review"
                            icon="corner-up-right"
                            tone="ghost"
                            size="sm"
                            onPress={() => {
                              splitToReview(mail.id);
                              showToast("Moved to Needs Review", () => {
                                if (prevCategoryId) assignEmailCategory(mail.id, prevCategoryId);
                              });
                            }}
                          />
                        </Row>
                      )}
                    </View>
                  );
                }}
              />
            )}

            <Row style={{ marginTop: tokens.space[4] }}>
              <Chip
                label="Rename"
                icon="edit-2"
                onPress={() => {
                  setRenameId(cat.id);
                  setName(cat.name);
                }}
              />
              {activeCats
                .filter((other) => other.id !== cat.id && other.stableKey !== "needs_review")
                .slice(0, 2)
                .map((other) => (
                  <Chip
                    key={other.id}
                    label={`Merge -> ${other.name}`}
                    icon="git-merge"
                    onPress={() => {
                      mergeCategories(cat.id, other.id);
                      showToast(`Merged into ${other.name}`);
                    }}
                  />
                ))}
            </Row>
          </Card>
        );
      })}

      {renameId ? (
        <Card variant="cyan">
          <SectionTitle title="Rename Category" icon="edit-2" />
          <FocusedInput
            value={name}
            onChangeText={setName}
            accessibilityLabel="New category name"
            placeholder="Enter category name (min 2 chars)..."
          />
          <Row style={{ gap: tokens.space[8] }}>
            <Button
              label="Cancel"
              tone="ghost"
              style={{ flex: 1 }}
              onPress={() => setRenameId(null)}
            />
            <Button
              label="Save Name"
              icon="check"
              disabled={name.trim().length < 2}
              style={{ flex: 1 }}
              onPress={() => {
                renameCategory(renameId, name);
                setRenameId(null);
              }}
            />
          </Row>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  importantRow: {
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    gap: 6,
  },
  mailRow: {
    paddingVertical: tokens.space[12],
    borderTopWidth: 1,
    gap: tokens.space[4],
  },
});
