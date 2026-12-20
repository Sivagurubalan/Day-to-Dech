import React, { useEffect, useRef, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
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
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  const enterAnim = useRef(new Animated.Value(0)).current;
  const switchAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enterAnim, {
      toValue: 1,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enterAnim, pulseAnim]);

  useEffect(() => {
    switchAnim.setValue(0.84);
    Animated.timing(switchAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [authChannel, emailMode, pendingEmailVerification?.email, switchAnim]);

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

  const containerTranslateY = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [20, 0],
  });
  const containerScale = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.97, 1],
  });
  const auraOrbShift = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-6, 8],
  });

  const glassPillStyle: ViewStyle =
    Platform.OS === "web"
      ? ({
          backdropFilter: "blur(16px) saturate(160%)",
          WebkitBackdropFilter: "blur(16px) saturate(160%)",
          transition: "transform 200ms ease, background-color 200ms ease",
        } as ViewStyle)
      : {};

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
          <Animated.View
            style={[
              styles.container,
              {
                opacity: enterAnim,
                transform: [{ translateY: containerTranslateY }, { scale: containerScale }],
              },
            ]}
          >
            {/* Top Status & Theme Row */}
            <Row style={{ justifyContent: "space-between" }}>
              <Badge label="SECURE LIQUID VAULT" icon="shield" tone="primary" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                onPress={() => setThemeMode(isDark ? "light" : "dark")}
                style={({ pressed }) => [
                  styles.themeToggle,
                  {
                    backgroundColor: isDark
                      ? "rgba(255, 255, 255, 0.10)"
                      : "rgba(255, 255, 255, 0.72)",
                    borderColor: isDark
                      ? "rgba(186, 230, 253, 0.25)"
                      : "rgba(255, 255, 255, 0.90)",
                    transform: [{ scale: pressed ? 0.95 : 1 }],
                  },
                  glassPillStyle,
                ]}
              >
                <Feather name={isDark ? "sun" : "moon"} size={14} color={colors.primaryStrong} />
                <Text style={[ty.caption, { fontWeight: "700", color: colors.ink }]}>
                  {isDark ? "Light" : "Dark"}
                </Text>
              </Pressable>
            </Row>

            {/* Luminous Animated Glass Brand Hero */}
            <Card variant="cyan" style={{ gap: tokens.space[12], overflow: "hidden" }}>
              <Animated.View
                style={[
                  styles.heroAmbientBlob,
                  {
                    pointerEvents: "none",
                    backgroundColor: isDark
                      ? "rgba(56, 189, 248, 0.16)"
                      : "rgba(56, 189, 248, 0.14)",
                    transform: [{ translateY: auraOrbShift }],
                  },
                ]}
              />
              <BrandCrest size="lg" />
              <Text style={ty.title}>Sign In to Day-to-Dech</Text>
              <Text style={ty.caption}>
                Verify your email address or mobile number to unlock your daily workspace, local
                district journal, privacy vault, and Your Companion assistant.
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
              <Animated.View style={{ opacity: switchAnim, transform: [{ scale: switchAnim }] }}>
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
              </Animated.View>
            ) : (
              /* Main Frosted Glass Auth Card: Email Verification + Mobile OTP */
              <Animated.View style={{ opacity: switchAnim, transform: [{ scale: switchAnim }] }}>
                <Card variant="silver" style={{ gap: tokens.space[12] }}>
                  {/* Channel Switcher: Email vs Mobile OTP */}
                  <Row style={{ gap: tokens.space[8] }}>
                    <Chip
                      label="Email & Password"
                      icon="mail"
                      selected={authChannel === "email"}
                      onPress={() => {
                        setAuthChannel("email");
                        setErrorMsg(null);
                        setStatusMsg(null);
                      }}
                    />
                    <Chip
                      label="Mobile + OTP"
                      icon="smartphone"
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
              </Animated.View>
            )}
          </Animated.View>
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
  heroAmbientBlob: {
    position: "absolute",
    top: -36,
    right: -28,
    width: 140,
    height: 140,
    borderRadius: 70,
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
