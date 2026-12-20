import React, { useEffect, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { tokens } from "@routine/shared";
import {
  Badge,
  BrandCrest,
  Button,
  Card,
  Chip,
  FocusedInput,
  OfflineBanner,
  Row,
  useAppTheme,
  useThemedType,
} from "../components/ui";
import { useAppStore } from "../store/useAppStore";

const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function GoogleBrandMark() {
  if (Platform.OS === "web") {
    return React.createElement(
      "svg",
      {
        width: 18,
        height: 18,
        viewBox: "0 0 24 24",
        style: { flexShrink: 0 },
        "aria-hidden": true,
      },
      React.createElement("path", {
        fill: "#4285F4",
        d: "M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z",
      }),
      React.createElement("path", {
        fill: "#34A853",
        d: "M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z",
      }),
      React.createElement("path", {
        fill: "#FBBC05",
        d: "M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z",
      }),
      React.createElement("path", {
        fill: "#EA4335",
        d: "M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z",
      }),
    );
  }
  return (
    <View
      style={{
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "#DADCE0",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontSize: 13, fontWeight: "800", color: "#4285F4" }}>G</Text>
    </View>
  );
}

export function LoginDashboardScreen() {
  const { colors, resolved } = useAppTheme();
  const ty = useThemedType();
  const isDark = resolved === "dark";

  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const mobileNumber = useAppStore((s) => s.mobileNumber);
  const pendingOtp = useAppStore((s) => s.pendingOtp);
  const pendingEmailVerification = useAppStore((s) => s.pendingEmailVerification);
  const authRedirectBusy = useAppStore((s) => s.authRedirectBusy);
  const authBannerMessage = useAppStore((s) => s.authBannerMessage);

  const requestMobileOtp = useAppStore((s) => s.requestMobileOtp);
  const verifyMobileOtp = useAppStore((s) => s.verifyMobileOtp);
  const loginAccount = useAppStore((s) => s.loginAccount);
  const registerAccount = useAppStore((s) => s.registerAccount);
  const verifyEmailCode = useAppStore((s) => s.verifyEmailCode);
  const resendEmailVerification = useAppStore((s) => s.resendEmailVerification);
  const clearPendingEmailVerification = useAppStore((s) => s.clearPendingEmailVerification);
  const clearAuthBanner = useAppStore((s) => s.clearAuthBanner);
  const startGoogleSignIn = useAppStore((s) => s.startGoogleSignIn);
  const requestPasswordReset = useAppStore((s) => s.requestPasswordReset);
  const confirmPasswordReset = useAppStore((s) => s.confirmPasswordReset);

  const [authChannel, setAuthChannel] = useState<"email" | "phone">("email");
  const [emailMode, setEmailMode] = useState<"login" | "register" | "reset">("login");

  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState(pendingEmailVerification?.email || "");
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailOtpInput, setEmailOtpInput] = useState("");
  const [resetCodeInput, setResetCodeInput] = useState("");
  const [resetSent, setResetSent] = useState(false);

  const [phoneInput, setPhoneInput] = useState(mobileNumber || "");
  const [otpInput, setOtpInput] = useState("");

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  useEffect(() => {
    if (!pendingEmailVerification?.nextResendAt) {
      setCooldownLeft(0);
      return;
    }
    const updateTimer = () => {
      const sec = Math.max(0, Math.ceil((pendingEmailVerification.nextResendAt - Date.now()) / 1000));
      setCooldownLeft(sec);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [pendingEmailVerification?.nextResendAt]);

  const emailTrimmed = emailInput.trim();
  const emailLooksValid = !emailTrimmed || EMAIL_FORMAT_RE.test(emailTrimmed);

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    clearAuthBanner();
    try {
      const res = await startGoogleSignIn();
      if (!res.ok) {
        setErrorMsg(res.message || "Google Sign-In could not be started.");
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleEmailAuth = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    clearAuthBanner();

    if (!EMAIL_FORMAT_RE.test(emailTrimmed)) {
      setErrorMsg("Enter a valid email address (for example: name@gmail.com).");
      return;
    }

    setBusy(true);
    try {
      if (emailMode === "register") {
        if (passwordInput.length < 8) {
          setErrorMsg("Password must be at least 8 characters long.");
          return;
        }
        const res = await registerAccount(emailTrimmed, passwordInput, nameInput.trim() || undefined);
        if (res.ok) {
          setStatusMsg(res.message);
          setPasswordInput("");
        } else {
          setErrorMsg(res.message);
        }
      } else if (emailMode === "login") {
        if (!passwordInput) {
          setErrorMsg("Enter your password.");
          return;
        }
        const res = await loginAccount(emailTrimmed, passwordInput);
        if (!res.ok) {
          if (res.requiresVerification) {
            setStatusMsg(res.message);
          } else {
            setErrorMsg(res.message);
          }
        }
      } else if (!resetSent && !resetCodeInput.trim()) {
        const res = await requestPasswordReset(emailTrimmed);
        if (res.ok) {
          setResetSent(true);
          setStatusMsg(res.message);
        } else {
          setErrorMsg(res.message);
        }
      } else {
        if (passwordInput.length < 8) {
          setErrorMsg("New password must be at least 8 characters long.");
          return;
        }
        const res = await confirmPasswordReset(emailTrimmed, resetCodeInput.trim(), passwordInput);
        if (res.ok) {
          setStatusMsg(res.message);
          setResetSent(false);
          setResetCodeInput("");
          setPasswordInput("");
          setEmailMode("login");
        } else {
          setErrorMsg(res.message);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    const targetEmail = pendingEmailVerification?.email || emailTrimmed;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await verifyEmailCode(targetEmail, emailOtpInput);
      if (!res.ok) {
        setErrorMsg(res.message);
      } else {
        setStatusMsg(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    const targetEmail = pendingEmailVerification?.email || emailTrimmed;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await resendEmailVerification(targetEmail);
      if (res.ok) {
        setStatusMsg(res.message);
      } else {
        setErrorMsg(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendSmsOtp = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await requestMobileOtp(phoneInput, nameInput.trim() || undefined);
      if (res.ok) {
        setStatusMsg(res.message);
      } else {
        setErrorMsg(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySmsOtp = async () => {
    const targetPhone = pendingOtp?.phoneNumber || phoneInput;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await verifyMobileOtp(targetPhone, otpInput, nameInput.trim() || undefined);
      if (!res.ok) {
        setErrorMsg(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const activeBanner =
    errorMsg
      ? { tone: "error" as const, text: errorMsg }
      : statusMsg
      ? { tone: "success" as const, text: statusMsg }
      : authBannerMessage;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <OfflineBanner />
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.container}>
            {/* Top Status & Theme Row */}
            <Row style={{ justifyContent: "space-between" }}>
              <Badge label="SECURE SIGN IN" icon="shield" tone="primary" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                onPress={() => setThemeMode(isDark ? "light" : "dark")}
                style={[
                  styles.themeToggle,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.lineStrong,
                  },
                ]}
              >
                <Feather name={isDark ? "sun" : "moon"} size={14} color={colors.primaryStrong} />
                <Text style={[ty.caption, { fontWeight: "700", color: colors.ink }]}>
                  {isDark ? "Light" : "Dark"}
                </Text>
              </Pressable>
            </Row>

            {/* Brand Hero */}
            <Card variant="cyan" style={{ gap: tokens.space[12] }}>
              <BrandCrest size="lg" />
              <Text style={ty.title}>Sign In to Day-to-Dech</Text>
              <Text style={ty.caption}>
                Continue in one tap with your verified Google account, register with verified
                email ownership, or verify via mobile OTP.
              </Text>
            </Card>

            {authRedirectBusy ? (
              <Card variant="silver" style={{ alignItems: "center", gap: tokens.space[12] }}>
                <ActivityIndicator color={colors.primaryStrong} />
                <Text style={[ty.body, { fontWeight: "700" }]}>
                  Completing secure verification...
                </Text>
                <Text style={ty.caption}>
                  Validating your token on the server and opening your workspace.
                </Text>
              </Card>
            ) : pendingEmailVerification ? (
              /* Dedicated Email Verification Screen */
              <Card variant="silver" style={{ gap: tokens.space[12] }}>
                <SectionHeader title="Verify Your Email Address" icon="mail" />
                <Text style={ty.caption}>
                  Your account stays locked until email ownership is confirmed. Enter the 6-digit
                  verification code or open the link sent to{" "}
                  <Text style={{ fontWeight: "700", color: colors.ink }}>
                    {pendingEmailVerification.email}
                  </Text>
                  .
                </Text>

                <Text style={ty.label}>6-Digit Email Verification Code</Text>
                <FocusedInput
                  value={emailOtpInput}
                  onChangeText={(v) => {
                    setEmailOtpInput(v.replace(/\D/g, "").slice(0, 6));
                    setErrorMsg(null);
                  }}
                  placeholder="Enter 6-digit code"
                  keyboardType="numeric"
                  maxLength={6}
                  accessibilityLabel="Email verification code"
                />

                <Button
                  label={busy ? "Verifying Email..." : "Verify Email & Continue"}
                  icon="check-circle"
                  tone="primary"
                  disabled={emailOtpInput.trim().length !== 6 || busy}
                  onPress={handleVerifyEmailOtp}
                />

                <Row style={{ gap: tokens.space[8] }}>
                  <Button
                    label={
                      cooldownLeft > 0
                        ? `Resend in ${cooldownLeft}s`
                        : "Resend Verification Email"
                    }
                    icon="refresh-cw"
                    tone="secondary"
                    size="sm"
                    style={{ flex: 1 }}
                    disabled={busy || cooldownLeft > 0}
                    onPress={handleResendVerification}
                  />
                  <Button
                    label="Change Email"
                    tone="ghost"
                    size="sm"
                    onPress={() => {
                      clearPendingEmailVerification();
                      setEmailOtpInput("");
                      setErrorMsg(null);
                      setStatusMsg(null);
                    }}
                  />
                </Row>

                {activeBanner ? (
                  <FeedbackBanner tone={activeBanner.tone} text={activeBanner.text} />
                ) : null}
              </Card>
            ) : (
              /* Main Auth Card: Google OAuth + Email Verification + Mobile OTP */
              <Card variant="silver" style={{ gap: tokens.space[12] }}>
                {/* Official Continue with Google Button */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Continue with Google"
                  disabled={busy || googleBusy}
                  onPress={handleGoogleSignIn}
                  style={({ pressed }) => [
                    styles.googleBtn,
                    {
                      backgroundColor: isDark ? "#FFFFFF" : "#FFFFFF",
                      borderColor: colors.lineStrong,
                      opacity: busy || googleBusy ? 0.65 : pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  {googleBusy ? (
                    <ActivityIndicator size="small" color="#1F1F1F" />
                  ) : (
                    <GoogleBrandMark />
                  )}
                  <Text style={styles.googleBtnText}>
                    {googleBusy ? "Connecting to Google..." : "Continue with Google"}
                  </Text>
                </Pressable>

                {/* Divider */}
                <Row style={{ gap: tokens.space[12], alignItems: "center" }}>
                  <View style={[styles.dividerLine, { backgroundColor: colors.line }]} />
                  <Text style={[ty.caption, { fontSize: 11, fontWeight: "700" }]}>
                    OR USE CREDENTIALS
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: colors.line }]} />
                </Row>

                {/* Channel Switcher: Email vs Mobile OTP */}
                <Row style={{ gap: tokens.space[8] }}>
                  <Chip
                    label="Email & Password"
                    selected={authChannel === "email"}
                    onPress={() => {
                      setAuthChannel("email");
                      setErrorMsg(null);
                      setStatusMsg(null);
                    }}
                  />
                  <Chip
                    label="Mobile + OTP"
                    selected={authChannel === "phone"}
                    onPress={() => {
                      setAuthChannel("phone");
                      setErrorMsg(null);
                      setStatusMsg(null);
                    }}
                  />
                </Row>

                {authChannel === "email" ? (
                  <>
                    <Row style={{ gap: tokens.space[8] }}>
                      <Chip
                        label="Sign In"
                        selected={emailMode === "login"}
                        onPress={() => {
                          setEmailMode("login");
                          setResetSent(false);
                          setErrorMsg(null);
                          setStatusMsg(null);
                        }}
                      />
                      <Chip
                        label="Create Account"
                        selected={emailMode === "register"}
                        onPress={() => {
                          setEmailMode("register");
                          setResetSent(false);
                          setErrorMsg(null);
                          setStatusMsg(null);
                        }}
                      />
                      <Chip
                        label="Forgot Password"
                        selected={emailMode === "reset"}
                        onPress={() => {
                          setEmailMode("reset");
                          setErrorMsg(null);
                          setStatusMsg(null);
                        }}
                      />
                    </Row>

                    {emailMode === "register" ? (
                      <>
                        <Text style={ty.label}>Full Name</Text>
                        <FocusedInput
                          value={nameInput}
                          onChangeText={setNameInput}
                          placeholder="e.g. Sivagurubalan"
                          accessibilityLabel="Full name"
                        />
                      </>
                    ) : null}

                    <Text style={ty.label}>Email Address</Text>
                    <FocusedInput
                      value={emailInput}
                      onChangeText={(v) => {
                        setEmailInput(v);
                        setErrorMsg(null);
                      }}
                      placeholder="name@example.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoComplete="email"
                      accessibilityLabel="Email address"
                    />
                    {!emailLooksValid ? (
                      <Text style={[ty.caption, { color: colors.critical }]}>
                        Enter a valid email format (e.g. name@domain.com).
                      </Text>
                    ) : null}

                    {emailMode === "reset" && resetSent ? (
                      <>
                        <Text style={ty.label}>Recovery Code</Text>
                        <FocusedInput
                          value={resetCodeInput}
                          onChangeText={setResetCodeInput}
                          placeholder="6-digit code from recovery email"
                          keyboardType="numeric"
                          accessibilityLabel="Recovery code"
                        />
                      </>
                    ) : null}

                    {emailMode !== "reset" || resetSent ? (
                      <>
                        <Row style={{ justifyContent: "space-between", alignItems: "center" }}>
                          <Text style={ty.label}>
                            {emailMode === "reset" ? "New Password" : "Password"}
                          </Text>
                          {emailMode === "login" ? (
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => {
                                setEmailMode("reset");
                                setErrorMsg(null);
                                setStatusMsg(null);
                              }}
                            >
                              <Text
                                style={[
                                  ty.caption,
                                  { color: colors.primaryStrong, fontWeight: "700" },
                                ]}
                              >
                                Forgot Password?
                              </Text>
                            </Pressable>
                          ) : null}
                        </Row>

                        <View style={styles.passwordWrap}>
                          <View style={{ flex: 1 }}>
                            <FocusedInput
                              value={passwordInput}
                              onChangeText={(v) => {
                                setPasswordInput(v);
                                setErrorMsg(null);
                              }}
                              placeholder={
                                emailMode === "register"
                                  ? "Create password (min 8 chars)"
                                  : emailMode === "reset"
                                  ? "New password (min 8 chars)"
                                  : "Enter your password"
                              }
                              secureTextEntry={!showPassword}
                              autoCapitalize="none"
                              accessibilityLabel="Password"
                            />
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                            onPress={() => setShowPassword((v) => !v)}
                            style={[
                              styles.eyeButton,
                              {
                                backgroundColor: colors.surfaceRaised,
                                borderColor: colors.lineStrong,
                              },
                            ]}
                          >
                            <Feather
                              name={showPassword ? "eye-off" : "eye"}
                              size={16}
                              color={colors.ink}
                            />
                          </Pressable>
                        </View>
                      </>
                    ) : null}

                    <Button
                      label={
                        busy
                          ? "Please wait..."
                          : emailMode === "register"
                          ? "Register & Send Verification Email"
                          : emailMode === "login"
                          ? "Sign In"
                          : resetSent
                          ? "Confirm New Password"
                          : "Send Password Reset Email"
                      }
                      icon={emailMode === "reset" ? "key" : "lock"}
                      tone="primary"
                      disabled={!emailTrimmed || !emailLooksValid || busy}
                      onPress={handleEmailAuth}
                    />
                  </>
                ) : (
                  /* Mobile Number + Strict SMS OTP Login */
                  <>
                    <SectionHeader
                      title={pendingOtp ? "Confirm 6-Digit Device OTP" : "Mobile Number Login"}
                      icon={pendingOtp ? "shield" : "phone"}
                    />

                    {!pendingOtp ? (
                      <>
                        <Text style={ty.label}>Your Name (Optional)</Text>
                        <FocusedInput
                          value={nameInput}
                          onChangeText={setNameInput}
                          placeholder="e.g. Karthik"
                        />
                        <Text style={ty.label}>Mobile Number (with country code)</Text>
                        <FocusedInput
                          value={phoneInput}
                          onChangeText={(v) => {
                            setPhoneInput(v);
                            setErrorMsg(null);
                          }}
                          placeholder="+91 98765 43210"
                          keyboardType="phone-pad"
                        />
                        <Button
                          label={busy ? "Sending OTP..." : "Send OTP to Confirm Device"}
                          icon="send"
                          tone="primary"
                          disabled={phoneInput.replace(/\D/g, "").length < 7 || busy}
                          onPress={handleSendSmsOtp}
                        />
                      </>
                    ) : (
                      <>
                        <Text style={ty.caption}>
                          Enter the 6-digit OTP sent via{" "}
                          <Text style={{ fontWeight: "700", color: colors.ink }}>
                            {pendingOtp.deliveredVia === "supabase" ? "Supabase SMS" : "SMS"}
                          </Text>{" "}
                          to{" "}
                          <Text style={{ fontWeight: "700", color: colors.ink }}>
                            {pendingOtp.phoneNumber}
                          </Text>
                          :
                        </Text>

                        <FocusedInput
                          value={otpInput}
                          onChangeText={(v) => {
                            setOtpInput(v.replace(/\D/g, "").slice(0, 6));
                            setErrorMsg(null);
                          }}
                          placeholder="Enter 6-digit OTP from SMS"
                          keyboardType="numeric"
                          maxLength={6}
                        />
                        <Button
                          label={busy ? "Verifying..." : "Confirm OTP & Open Dashboard"}
                          icon="check-circle"
                          tone="primary"
                          disabled={otpInput.trim().length !== 6 || busy}
                          onPress={handleVerifySmsOtp}
                        />
                        <Row style={{ gap: tokens.space[8] }}>
                          <Button
                            label="Resend OTP"
                            icon="refresh-cw"
                            tone="secondary"
                            size="sm"
                            style={{ flex: 1 }}
                            disabled={busy}
                            onPress={handleSendSmsOtp}
                          />
                          <Button
                            label="Change Number"
                            tone="ghost"
                            size="sm"
                            style={{ flex: 1 }}
                            onPress={() => {
                              useAppStore.setState({ pendingOtp: null });
                              setOtpInput("");
                              setErrorMsg(null);
                            }}
                          />
                        </Row>
                      </>
                    )}
                  </>
                )}

                {activeBanner ? (
                  <FeedbackBanner tone={activeBanner.tone} text={activeBanner.text} />
                ) : null}
              </Card>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function FeedbackBanner({ tone, text }: { tone: "success" | "error"; text: string }) {
  const { colors } = useAppTheme();
  const isErr = tone === "error";
  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: isErr ? colors.criticalSubtle : colors.accentSubtle,
          borderColor: isErr ? colors.criticalBorder : colors.accentBorder,
        },
      ]}
    >
      <Feather
        name={isErr ? "alert-circle" : "check-circle"}
        size={15}
        color={isErr ? colors.critical : colors.success}
      />
      <Text
        style={{
          flex: 1,
          fontSize: 12,
          lineHeight: 17,
          fontWeight: "600",
          color: isErr ? colors.critical : colors.success,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

function SectionHeader({ title, icon }: { title: string; icon: "phone" | "shield" | "mail" }) {
  const { colors } = useAppTheme();
  const ty = useThemedType();
  return (
    <Row style={{ gap: tokens.space[8] }}>
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: tokens.radius.pill,
          backgroundColor: colors.primarySubtle,
          borderWidth: 1,
          borderColor: colors.primaryBorder,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Feather name={icon} size={14} color={colors.primaryStrong} />
      </View>
      <Text style={[ty.title, { fontSize: 18 }]}>{title}</Text>
    </Row>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: tokens.space[16],
  },
  container: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    gap: tokens.space[16],
  },
  themeToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
  },
  googleBtn: {
    minHeight: 48,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleBtnText: {
    color: "#1F1F1F",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.1,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  passwordWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  eyeButton: {
    width: 44,
    height: 44,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 10,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
  },
});
