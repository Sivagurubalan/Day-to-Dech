import React, { useEffect, useRef, useState } from "react";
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
  BRAND_LOGO_DARK,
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
import {
  checkApiHealth,
  resolveSecureApiUrl,
  setRuntimeApiUrl,
} from "../services/network";
import { useAppStore } from "../store/useAppStore";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const DASHBOARD_CSS = `
:root{
  --dtd-bg:#05070d; --dtd-navy:#0a1124; --dtd-charcoal:#12161f;
  --dtd-text:#eef2fb; --dtd-muted:#8c97ad; --dtd-line:rgba(255,255,255,.09);
  --dtd-blue:#3b82ff; --dtd-blue2:#6aa4ff; --dtd-ok:#34d399; --dtd-err:#ff6b7a;
  --dtd-font:'Manrope',system-ui,-apple-system,'Segoe UI',sans-serif;
}
.dtd-shell *{box-sizing:border-box;margin:0}
.dtd-shell{
  font-family:var(--dtd-font);
  background:var(--dtd-bg);
  color:var(--dtd-text);
  -webkit-font-smoothing:antialiased;
  overflow-x:hidden;
  overflow-y:auto;
  -webkit-overflow-scrolling:touch;
  display:grid;
  grid-template-columns:1.1fr 1fr;
  grid-template-rows:minmax(max-content,1fr);
  height:100%;
  min-height:100vh;
  width:100%;
}
.dtd-brand{
  position:relative;overflow:hidden;padding:48px 64px;
  display:flex;flex-direction:column;justify-content:space-between;
  background:radial-gradient(120% 90% at 0% 0%,#0d1a3a 0%,var(--dtd-navy) 40%,var(--dtd-bg) 100%);
}
#dtd-fx{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.dtd-orb{position:absolute;border-radius:50%;filter:blur(70px);opacity:.55;will-change:transform;pointer-events:none}
.dtd-orb.a{width:420px;height:420px;background:#1f4fd8;top:-120px;left:-100px;animation:dtd-drift 18s ease-in-out infinite alternate}
.dtd-orb.b{width:320px;height:320px;background:#2a6bff;bottom:-90px;right:-60px;opacity:.35;animation:dtd-drift 22s ease-in-out infinite alternate-reverse}
@keyframes dtd-drift{to{transform:translate(60px,40px) scale(1.12)}}
.dtd-logo{position:relative;display:flex;align-items:center;gap:12px;font-weight:700;font-size:19px;letter-spacing:-.01em;color:var(--dtd-text)}
.dtd-logo i{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;overflow:hidden;
  background:linear-gradient(145deg,var(--dtd-blue2),#1d4ed8);box-shadow:0 0 28px rgba(59,130,255,.55);border:1px solid rgba(255,255,255,.16)}
.dtd-logo-img{width:100%;height:100%;object-fit:cover;display:block}
.dtd-hero{position:relative;max-width:520px}
.dtd-hero h1{font-size:clamp(38px,5.1vw,66px);line-height:1.03;letter-spacing:-.035em;font-weight:800;color:var(--dtd-text)}
.dtd-hero h1 span{display:block;color:transparent;background:linear-gradient(90deg,#cfe0ff,var(--dtd-blue2));-webkit-background-clip:text;background-clip:text}
.dtd-hero p{margin-top:22px;color:var(--dtd-muted);font-size:17px;line-height:1.6;max-width:450px}
.dtd-floaters{position:relative;height:132px}
.dtd-chip{position:absolute;display:flex;align-items:center;gap:10px;padding:12px 16px;border-radius:16px;font-size:13px;font-weight:600;color:var(--dtd-text);
  background:rgba(255,255,255,.055);border:1px solid var(--dtd-line);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
  box-shadow:0 10px 40px rgba(0,0,0,.35);animation:dtd-bob 7s ease-in-out infinite}
.dtd-chip b{width:8px;height:8px;border-radius:50%;background:var(--dtd-ok);box-shadow:0 0 12px var(--dtd-ok)}
.dtd-chip:nth-child(1){left:0;top:10px}
.dtd-chip:nth-child(2){left:214px;top:56px;animation-delay:-2.3s}
.dtd-chip:nth-child(3){left:58px;top:84px;animation-delay:-4.6s}
@keyframes dtd-bob{50%{transform:translateY(-12px)}}

.dtd-auth{display:grid;place-items:center;padding:32px;position:relative;
  background:radial-gradient(70% 60% at 70% 20%,rgba(59,130,255,.12),transparent 70%),var(--dtd-bg)}
.dtd-card{width:100%;max-width:440px;padding:38px 34px;border-radius:28px;
  background:linear-gradient(160deg,rgba(255,255,255,.075),rgba(255,255,255,.025));
  border:1px solid var(--dtd-line);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);
  box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.08)}
.dtd-card h2{font-size:28px;font-weight:700;letter-spacing:-.025em;color:var(--dtd-text)}
.dtd-card .dtd-sub{margin-top:8px;color:var(--dtd-muted);font-size:15px;line-height:1.5}
.dtd-tabs{margin-top:20px;display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:5px;border-radius:14px;
  background:rgba(8,12,22,.68);border:1px solid var(--dtd-line)}
.dtd-tab{height:38px;border:0;border-radius:10px;background:transparent;color:var(--dtd-muted);
  font:600 13.5px var(--dtd-font);cursor:pointer;transition:.18s}
.dtd-tab.active{background:linear-gradient(135deg,rgba(79,141,255,.28),rgba(35,88,230,.36));
  color:var(--dtd-text);border:1px solid rgba(106,164,255,.4);box-shadow:0 4px 16px rgba(35,88,230,.24)}
.dtd-form{margin-top:22px;display:grid;gap:16px}
.dtd-field label{display:block;font-size:13px;font-weight:600;color:#c4cce0;margin-bottom:8px}
.dtd-inp{position:relative}
.dtd-inp input{width:100%;height:50px;padding:0 16px;border-radius:14px;font:500 15px var(--dtd-font);color:var(--dtd-text);
  background:rgba(8,12,22,.7);border:1px solid var(--dtd-line);outline:none;transition:border-color .2s,box-shadow .2s}
.dtd-inp input.has-eye{padding-right:48px}
.dtd-inp input::placeholder{color:#59627a}
.dtd-inp input:focus{border-color:var(--dtd-blue);box-shadow:0 0 0 4px rgba(59,130,255,.18)}
.dtd-field.bad input{border-color:var(--dtd-err);box-shadow:0 0 0 4px rgba(255,107,122,.12)}
.dtd-field.good input{border-color:rgba(52,211,153,.55)}
.dtd-inp .dtd-eye{position:absolute;right:6px;top:6px;width:38px;height:38px;border:0;border-radius:10px;background:none;color:var(--dtd-muted);cursor:pointer;display:grid;place-items:center}
.dtd-inp .dtd-eye:hover{color:var(--dtd-text);background:rgba(255,255,255,.06)}
.dtd-inp .dtd-eye svg{width:20px;height:20px}
.dtd-msg{font-size:12.5px;color:var(--dtd-err);margin-top:6px}
.dtd-row{display:flex;justify-content:space-between;align-items:center;font-size:14px;gap:10px}
.dtd-check{display:flex;align-items:center;gap:10px;color:#c4cce0;cursor:pointer;user-select:none}
.dtd-check input{appearance:none;width:20px;height:20px;border-radius:6px;border:1px solid rgba(255,255,255,.22);background:rgba(8,12,22,.7);display:grid;place-items:center;cursor:pointer;transition:.15s;position:relative}
.dtd-check input:checked{background:var(--dtd-blue);border-color:var(--dtd-blue)}
.dtd-check input:checked::after{content:"";width:5px;height:10px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg) translate(-1px,-1px)}
.dtd-link{color:var(--dtd-blue2);text-decoration:none;font-weight:600;background:none;border:0;padding:0;font:600 14px var(--dtd-font);cursor:pointer}
.dtd-link:hover{text-decoration:underline}
.dtd-btn{height:52px;border-radius:14px;border:0;font:700 15px var(--dtd-font);cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;transition:transform .15s,box-shadow .2s,filter .2s;width:100%}
.dtd-btn:active{transform:scale(.985)}
.dtd-btn.primary{color:#fff;background:linear-gradient(135deg,#4f8dff,#2358e6);box-shadow:0 10px 30px rgba(35,88,230,.45),inset 0 1px 0 rgba(255,255,255,.25)}
.dtd-btn.primary:hover{box-shadow:0 14px 38px rgba(35,88,230,.6);filter:brightness(1.06)}
.dtd-btn.primary[disabled]{cursor:not-allowed;opacity:.68}
.dtd-btn.ghost{color:var(--dtd-text);background:rgba(255,255,255,.05);border:1px solid var(--dtd-line);height:44px;font-size:13.5px}
.dtd-btn.ghost:hover{background:rgba(255,255,255,.09)}
.dtd-btn.ghost[disabled]{cursor:not-allowed;opacity:.55}
.dtd-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(255,255,255,.35);border-top-color:#fff;animation:dtd-rot .7s linear infinite}
@keyframes dtd-rot{to{transform:rotate(360deg)}}
.dtd-alert{padding:13px 16px;border-radius:14px;font-size:13.5px;line-height:1.45;display:flex;align-items:flex-start;gap:10px;animation:dtd-pop .3s ease}
.dtd-alert.err{background:rgba(255,107,122,.1);border:1px solid rgba(255,107,122,.35);color:#ffb3bc}
.dtd-alert.ok{background:rgba(52,211,153,.1);border:1px solid rgba(52,211,153,.35);color:#9af0cb}
@keyframes dtd-pop{from{opacity:0;transform:translateY(-6px)}}
.dtd-shake{animation:dtd-shake .38s}
@keyframes dtd-shake{25%{transform:translateX(-7px)}75%{transform:translateX(7px)}}
.dtd-foot{margin-top:24px;text-align:center;color:var(--dtd-muted);font-size:14px}
@media (max-width:900px){
  .dtd-shell{display:flex;flex-direction:column;grid-template-columns:none;grid-template-rows:none}
  .dtd-brand{flex:0 0 auto;padding:24px 20px 28px;gap:18px}
  .dtd-floaters{display:none}
  .dtd-hero h1{font-size:34px}
  .dtd-hero p{margin-top:12px;font-size:15px;line-height:1.5}
  .dtd-auth{flex:1 0 auto;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:16px 16px 36px}
  .dtd-card{padding:26px 20px}
}
@media (prefers-reduced-motion:reduce){.dtd-shell *{animation:none!important;transition:none!important}}
.dtd-shell :focus-visible{outline:2px solid var(--dtd-blue2);outline-offset:2px}
`;

export function LoginDashboardScreen() {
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
  const [rememberMe, setRememberMe] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [pwTouched, setPwTouched] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);

  const [emailOtpInput, setEmailOtpInput] = useState("");
  const [resetCodeInput, setResetCodeInput] = useState("");
  const [resetSent, setResetSent] = useState(false);

  const [phoneInput, setPhoneInput] = useState(mobileNumber || "");
  const [otpInput, setOtpInput] = useState("");

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  const [serverOpen, setServerOpen] = useState(false);
  const [serverInput, setServerInput] = useState(() => resolveSecureApiUrl());
  const [serverState, setServerState] = useState<{
    checking: boolean;
    ok: boolean;
    url: string;
    detail?: string;
  }>(() => ({ checking: true, ok: true, url: resolveSecureApiUrl() }));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const brandRef = useRef<HTMLElement | null>(null);
  const orbARef = useRef<HTMLDivElement | null>(null);
  const orbBRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Check backend API reachability on mount so users see connection state immediately
  useEffect(() => {
    if (Platform.OS !== "web") return;
    let alive = true;
    checkApiHealth().then((res) => {
      if (!alive) return;
      setServerState({ checking: false, ok: res.ok, url: res.url, detail: res.error });
    });
    return () => {
      alive = false;
    };
  }, []);

  const handleSaveServerUrl = async (candidate?: string) => {
    const nextUrl = setRuntimeApiUrl(candidate ?? serverInput);
    setServerInput(nextUrl);
    setServerState({ checking: true, ok: false, url: nextUrl });
    const res = await checkApiHealth(nextUrl);
    setServerState({ checking: false, ok: res.ok, url: res.url, detail: res.error });
    if (res.ok) {
      setErrorMsg(null);
      setStatusMsg(`Connected to Day-to-Dech server (${res.url}).`);
      setServerOpen(false);
    } else {
      setErrorMsg(
        `Could not reach ${res.url} (${res.error || "unreachable"}). For a phone APK over mobile/Wi-Fi, host apps/api on HTTPS or run "adb reverse tcp:4000 tcp:4000" over USB.`,
      );
    }
  };

  // Load Google Manrope font & remembered email on Web
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (!document.getElementById("dtd-manrope-font")) {
      const link = document.createElement("link");
      link.id = "dtd-manrope-font";
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap";
      document.head.appendChild(link);
    }
    try {
      const saved = window.localStorage?.getItem("rememberedEmail");
      if (saved && !emailInput) {
        setEmailInput(saved);
        setRememberMe(true);
      }
    } catch {
      // ignore storage restriction
    }
  }, []);

  // Countdown for email verification resend
  useEffect(() => {
    if (!pendingEmailVerification?.nextResendAt) {
      setCooldownLeft(0);
      return;
    }
    const tick = () => {
      setCooldownLeft(
        Math.max(0, Math.ceil((pendingEmailVerification.nextResendAt - Date.now()) / 1000)),
      );
    };
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [pendingEmailVerification?.nextResendAt]);

  // Animated particle constellation + subtle orb parallax on left brand panel
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const canvas = canvasRef.current;
    const brand = brandRef.current;
    if (!canvas || !brand) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let particles: Array<{ x: number; y: number; vx: number; vy: number; r: number }> = [];

    const resize = () => {
      const r = brand.getBoundingClientRect();
      w = canvas.width = Math.max(1, r.width);
      h = canvas.height = Math.max(1, r.height);
      const count = Math.min(70, Math.max(16, Math.floor((w * h) / 14000)));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        r: Math.random() * 1.6 + 0.5,
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(150, 190, 255, 0.75)";
        ctx.fill();
      }
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const d = Math.hypot(particles[i].x - particles[j].x, particles[i].y - particles[j].y);
          if (d < 110) {
            ctx.strokeStyle = `rgba(90, 150, 255, ${0.16 * (1 - d / 110)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }
      if (!reduce) raf = window.requestAnimationFrame(draw);
    };

    const onMove = (e: MouseEvent) => {
      if (reduce) return;
      const r = brand.getBoundingClientRect();
      const mx = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
      const my = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
      if (orbARef.current) orbARef.current.style.translate = `${mx * 30}px ${my * 30}px`;
      if (orbBRef.current) orbBRef.current.style.translate = `${mx * -24}px ${my * -24}px`;
    };

    resize();
    draw();
    window.addEventListener("resize", resize);
    brand.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("resize", resize);
      brand.removeEventListener("mousemove", onMove);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  // Re-trigger shake animation cleanly when shakeCount increments
  useEffect(() => {
    if (Platform.OS !== "web" || !cardRef.current || shakeCount === 0) return;
    const el = cardRef.current;
    el.classList.remove("dtd-shake");
    void el.offsetWidth;
    el.classList.add("dtd-shake");
  }, [shakeCount]);

  const emailTrimmed = emailInput.trim();
  const isEmailValid = EMAIL_RE.test(emailTrimmed);
  const isPasswordValid = passwordInput.length >= 8;

  const triggerShake = () => setShakeCount((c) => c + 1);

  const handleEmailSubmit = async (e?: any) => {
    e?.preventDefault?.();
    setErrorMsg(null);
    setStatusMsg(null);
    clearAuthBanner();
    setEmailTouched(true);
    const needsPassword = emailMode !== "reset" || resetSent;
    if (needsPassword) {
      setPwTouched(true);
    }

    if (!isEmailValid || (needsPassword && !isPasswordValid)) {
      triggerShake();
      return;
    }

    setBusy(true);
    try {
      if (emailMode === "login") {
        const res = await loginAccount(emailTrimmed, passwordInput);
        if (res.ok) {
          try {
            if (typeof window !== "undefined" && window.localStorage) {
              if (rememberMe) window.localStorage.setItem("rememberedEmail", emailTrimmed);
              else window.localStorage.removeItem("rememberedEmail");
            }
          } catch {
            // ignore
          }
          setStatusMsg("Signed in. Taking you to your dashboard...");
        } else if (res.requiresVerification) {
          setStatusMsg(res.message);
        } else {
          setErrorMsg(res.message);
          triggerShake();
        }
      } else if (emailMode === "register") {
        const res = await registerAccount(emailTrimmed, passwordInput, nameInput.trim() || undefined);
        if (res.ok) {
          setStatusMsg(res.message);
          setPasswordInput("");
        } else {
          setErrorMsg(res.message);
          triggerShake();
        }
      } else if (!resetSent && !resetCodeInput.trim()) {
        const res = await requestPasswordReset(emailTrimmed);
        if (res.ok) {
          setResetSent(true);
          setStatusMsg(res.message);
        } else {
          setErrorMsg(res.message);
          triggerShake();
        }
      } else {
        const res = await confirmPasswordReset(emailTrimmed, resetCodeInput.trim(), passwordInput);
        if (res.ok) {
          setStatusMsg(res.message);
          setResetSent(false);
          setResetCodeInput("");
          setPasswordInput("");
          setEmailMode("login");
        } else {
          setErrorMsg(res.message);
          triggerShake();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmailOtp = async (e?: any) => {
    e?.preventDefault?.();
    const targetEmail = pendingEmailVerification?.email || emailTrimmed;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await verifyEmailCode(targetEmail, emailOtpInput);
      if (!res.ok) {
        setErrorMsg(res.message);
        triggerShake();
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
      if (res.ok) setStatusMsg(res.message);
      else setErrorMsg(res.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendSmsOtp = async (e?: any) => {
    e?.preventDefault?.();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await requestMobileOtp(phoneInput, nameInput.trim() || undefined);
      if (res.ok) setStatusMsg(res.message);
      else {
        setErrorMsg(res.message);
        triggerShake();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySmsOtp = async (e?: any) => {
    e?.preventDefault?.();
    const targetPhone = pendingOtp?.phoneNumber || phoneInput;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await verifyMobileOtp(targetPhone, otpInput, nameInput.trim() || undefined);
      if (!res.ok) {
        setErrorMsg(res.message);
        triggerShake();
      }
    } finally {
      setBusy(false);
    }
  };

  const activeBanner =
    errorMsg
      ? { tone: "err" as const, text: errorMsg }
      : statusMsg
      ? { tone: "ok" as const, text: statusMsg }
      : authBannerMessage
      ? {
          tone: authBannerMessage.tone === "error" ? ("err" as const) : ("ok" as const),
          text: authBannerMessage.text,
        }
      : null;

  // Web & Capacitor Android View: faithful HTML login dashboard adaptation
  if (Platform.OS === "web") {
    const h = React.createElement;
    const resolvedLogoSrc =
      typeof BRAND_LOGO_DARK === "string"
        ? BRAND_LOGO_DARK
        : (BRAND_LOGO_DARK as any)?.uri || (BRAND_LOGO_DARK as any)?.default || "";

    const emailFieldClass = `dtd-field${
      emailTouched ? (isEmailValid ? " good" : " bad") : ""
    }`;
    const pwFieldClass = `dtd-field${
      pwTouched ? (isPasswordValid ? " good" : " bad") : ""
    }`;

    const rightCardHeading = authRedirectBusy
      ? "Verifying session"
      : pendingEmailVerification
      ? "Verify your email"
      : authChannel === "phone"
      ? pendingOtp
        ? "Confirm SMS OTP"
        : "Mobile login"
      : emailMode === "register"
      ? "Create your account"
      : emailMode === "reset"
      ? "Reset password"
      : "Welcome back";

    const rightCardSub = authRedirectBusy
      ? "Validating your encrypted token and preparing your workspace."
      : pendingEmailVerification
      ? `Enter the 6-digit verification code sent to ${pendingEmailVerification.email}.`
      : authChannel === "phone"
      ? "Verify your device using a 6-digit OTP sent to your mobile number."
      : emailMode === "register"
      ? "Register with verified email ownership to unlock your Day-to-Dech dashboard."
      : emailMode === "reset"
      ? "Enter your email address to receive a recovery code and set a new password."
      : "Sign in to continue to your Day-to-Dech dashboard.";

    return h(
      "div",
      { className: "dtd-shell" },
      h("style", null, DASHBOARD_CSS),

      /* LEFT: Brand + Particle Constellation + Orbs + Floating Chips */
      h(
        "section",
        { className: "dtd-brand", id: "brand", ref: brandRef },
        h("canvas", { id: "dtd-fx", ref: canvasRef, "aria-hidden": true }),
        h("div", { className: "dtd-orb a", ref: orbARef }),
        h("div", { className: "dtd-orb b", ref: orbBRef }),
        h(
          "div",
          { className: "dtd-logo" },
          h(
            "i",
            null,
            resolvedLogoSrc
              ? h("img", {
                  src: resolvedLogoSrc,
                  alt: "Day-to-Dech",
                  className: "dtd-logo-img",
                })
              : h(
                  "svg",
                  {
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "#fff",
                    strokeWidth: "2.2",
                    strokeLinecap: "round",
                    strokeLinejoin: "round",
                    width: 20,
                    height: 20,
                  },
                  h("circle", { cx: 12, cy: 12, r: 3 }),
                  h("path", { d: "M12 3v3M12 18v3M3 12h3M18 12h3" }),
                ),
          ),
          "Day-to-Dech",
        ),
        h(
          "div",
          { className: "dtd-hero" },
          h("h1", null, "One Life.", h("span", null, "One Ecosystem.")),
          h(
            "p",
            null,
            "One environment, one solution application — your daily routines, verified emails, local district news, and AI companion connected and protected in one intelligent ecosystem.",
          ),
        ),
        h(
          "div",
          { className: "dtd-floaters", "aria-hidden": true },
          h("div", { className: "dtd-chip" }, h("b"), "End-to-end encrypted"),
          h("div", { className: "dtd-chip" }, h("b"), "All devices in sync"),
          h("div", { className: "dtd-chip" }, h("b"), "Private by design"),
        ),
      ),

      /* RIGHT: Auth Card */
      h(
        "main",
        { className: "dtd-auth" },
        h(
          "div",
          { className: "dtd-card", id: "card", ref: cardRef },
          h("h2", null, rightCardHeading),
          h("p", { className: "dtd-sub" }, rightCardSub),

          /* Channel Tabs when not in email verification / redirect */
          !authRedirectBusy && !pendingEmailVerification
            ? h(
                "div",
                { className: "dtd-tabs", role: "tablist" },
                h(
                  "button",
                  {
                    type: "button",
                    role: "tab",
                    "aria-selected": authChannel === "email",
                    className: `dtd-tab${authChannel === "email" ? " active" : ""}`,
                    onClick: () => {
                      setAuthChannel("email");
                      setErrorMsg(null);
                      setStatusMsg(null);
                    },
                  },
                  "Email Sign In",
                ),
                h(
                  "button",
                  {
                    type: "button",
                    role: "tab",
                    "aria-selected": authChannel === "phone",
                    className: `dtd-tab${authChannel === "phone" ? " active" : ""}`,
                    onClick: () => {
                      setAuthChannel("phone");
                      setErrorMsg(null);
                      setStatusMsg(null);
                    },
                  },
                  "Mobile + OTP",
                ),
              )
            : null,

          /* Body content */
          authRedirectBusy
            ? h(
                "div",
                { className: "dtd-form", style: { justifyItems: "center", padding: "18px 0" } },
                h("div", { className: "dtd-spin" }),
              )
            : pendingEmailVerification
            ? h(
                "form",
                { className: "dtd-form", noValidate: true, onSubmit: handleVerifyEmailOtp },
                activeBanner
                  ? h(
                      "div",
                      {
                        className: `dtd-alert ${activeBanner.tone}`,
                        role: activeBanner.tone === "err" ? "alert" : "status",
                      },
                      activeBanner.text,
                    )
                  : null,
                h(
                  "div",
                  { className: "dtd-field" },
                  h("label", { htmlFor: "dtd-email-otp" }, "6-Digit Verification Code"),
                  h(
                    "div",
                    { className: "dtd-inp" },
                    h("input", {
                      id: "dtd-email-otp",
                      type: "text",
                      inputMode: "numeric",
                      maxLength: 6,
                      placeholder: "Enter 6-digit code",
                      value: emailOtpInput,
                      onChange: (e: any) => {
                        setEmailOtpInput(String(e.target.value || "").replace(/\D/g, "").slice(0, 6));
                        setErrorMsg(null);
                      },
                    }),
                  ),
                ),
                h(
                  "button",
                  {
                    type: "submit",
                    className: "dtd-btn primary",
                    disabled: busy || emailOtpInput.trim().length !== 6,
                  },
                  busy ? h("span", { className: "dtd-spin" }) : null,
                  h("span", null, busy ? "Verifying..." : "Verify email & open dashboard"),
                ),
                h(
                  "div",
                  { className: "dtd-row", style: { gap: 10 } },
                  h(
                    "button",
                    {
                      type: "button",
                      className: "dtd-btn ghost",
                      disabled: busy || cooldownLeft > 0,
                      onClick: handleResendVerification,
                    },
                    cooldownLeft > 0 ? `Resend in ${cooldownLeft}s` : "Resend verification email",
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "dtd-btn ghost",
                      onClick: () => {
                        clearPendingEmailVerification();
                        setEmailOtpInput("");
                        setErrorMsg(null);
                        setStatusMsg(null);
                      },
                    },
                    "Change email",
                  ),
                ),
              )
            : authChannel === "email"
            ? h(
                "form",
                { className: "dtd-form", id: "form", noValidate: true, onSubmit: handleEmailSubmit },
                activeBanner
                  ? h(
                      "div",
                      {
                        className: `dtd-alert ${activeBanner.tone}`,
                        role: activeBanner.tone === "err" ? "alert" : "status",
                      },
                      activeBanner.text,
                    )
                  : null,
                emailMode === "register"
                  ? h(
                      "div",
                      { className: "dtd-field" },
                      h("label", { htmlFor: "dtd-name" }, "Full name"),
                      h(
                        "div",
                        { className: "dtd-inp" },
                        h("input", {
                          id: "dtd-name",
                          type: "text",
                          autoComplete: "name",
                          placeholder: "e.g. Sivagurubalan",
                          value: nameInput,
                          onChange: (e: any) => setNameInput(e.target.value),
                        }),
                      ),
                    )
                  : null,
                h(
                  "div",
                  { className: emailFieldClass, id: "fe" },
                  h("label", { htmlFor: "email" }, "Email address"),
                  h(
                    "div",
                    { className: "dtd-inp" },
                    h("input", {
                      id: "email",
                      type: "email",
                      autoComplete: "email",
                      placeholder: "you@example.com",
                      value: emailInput,
                      onBlur: () => setEmailTouched(true),
                      onChange: (e: any) => {
                        setEmailInput(e.target.value);
                        setErrorMsg(null);
                      },
                    }),
                  ),
                  emailTouched && !isEmailValid
                    ? h(
                        "div",
                        { className: "dtd-msg" },
                        emailTrimmed
                          ? "Enter a valid email address, like name@example.com."
                          : "Enter your email address.",
                      )
                    : null,
                ),
                emailMode === "reset" && resetSent
                  ? h(
                      "div",
                      { className: "dtd-field" },
                      h("label", { htmlFor: "dtd-reset-code" }, "Recovery code"),
                      h(
                        "div",
                        { className: "dtd-inp" },
                        h("input", {
                          id: "dtd-reset-code",
                          type: "text",
                          inputMode: "numeric",
                          placeholder: "6-digit recovery code",
                          value: resetCodeInput,
                          onChange: (e: any) => setResetCodeInput(e.target.value),
                        }),
                      ),
                    )
                  : null,
                emailMode !== "reset" || resetSent
                  ? h(
                      "div",
                      { className: pwFieldClass, id: "fp" },
                      h(
                        "label",
                        { htmlFor: "pw" },
                        emailMode === "reset" ? "New password" : "Password",
                      ),
                      h(
                        "div",
                        { className: "dtd-inp" },
                        h("input", {
                          id: "pw",
                          className: "has-eye",
                          type: showPassword ? "text" : "password",
                          autoComplete:
                            emailMode === "register" ? "new-password" : "current-password",
                          placeholder:
                            emailMode === "register"
                              ? "Create a password (min 8 chars)"
                              : emailMode === "reset"
                              ? "New password (min 8 chars)"
                              : "Enter your password",
                          value: passwordInput,
                          onBlur: () => setPwTouched(true),
                          onChange: (e: any) => {
                            setPasswordInput(e.target.value);
                            setErrorMsg(null);
                          },
                        }),
                        h(
                          "button",
                          {
                            type: "button",
                            className: "dtd-eye",
                            "aria-label": showPassword ? "Hide password" : "Show password",
                            style: { color: showPassword ? "var(--dtd-blue2)" : undefined },
                            onClick: () => setShowPassword((v) => !v),
                          },
                          h(
                            "svg",
                            {
                              viewBox: "0 0 24 24",
                              fill: "none",
                              stroke: "currentColor",
                              strokeWidth: "1.8",
                              strokeLinecap: "round",
                              strokeLinejoin: "round",
                            },
                            h("path", {
                              d: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z",
                            }),
                            h("circle", { cx: 12, cy: 12, r: 3 }),
                          ),
                        ),
                      ),
                      pwTouched && !isPasswordValid
                        ? h(
                            "div",
                            { className: "dtd-msg" },
                            passwordInput
                              ? "Password must be at least 8 characters."
                              : "Enter your password.",
                          )
                        : null,
                    )
                  : null,
                emailMode === "login"
                  ? h(
                      "div",
                      { className: "dtd-row" },
                      h(
                        "label",
                        { className: "dtd-check" },
                        h("input", {
                          type: "checkbox",
                          checked: rememberMe,
                          onChange: (e: any) => setRememberMe(Boolean(e.target.checked)),
                        }),
                        "Remember me",
                      ),
                      h(
                        "button",
                        {
                          type: "button",
                          className: "dtd-link",
                          onClick: () => {
                            setEmailMode("reset");
                            setResetSent(false);
                            setErrorMsg(null);
                            setStatusMsg(null);
                          },
                        },
                        "Forgot password?",
                      ),
                    )
                  : null,
                h(
                  "button",
                  {
                    type: "submit",
                    className: "dtd-btn primary",
                    id: "go",
                    disabled: busy,
                  },
                  busy ? h("span", { className: "dtd-spin" }) : null,
                  h(
                    "span",
                    null,
                    busy
                      ? "Please wait..."
                      : emailMode === "register"
                      ? "Create account & verify email"
                      : emailMode === "reset"
                      ? resetSent
                        ? "Confirm new password"
                        : "Send recovery code"
                      : "Sign in",
                  ),
                ),
              )
            : /* Mobile + SMS OTP Form */
              h(
                "form",
                {
                  className: "dtd-form",
                  noValidate: true,
                  onSubmit: pendingOtp ? handleVerifySmsOtp : handleSendSmsOtp,
                },
                activeBanner
                  ? h(
                      "div",
                      {
                        className: `dtd-alert ${activeBanner.tone}`,
                        role: activeBanner.tone === "err" ? "alert" : "status",
                      },
                      activeBanner.text,
                    )
                  : null,
                !pendingOtp
                  ? h(
                      React.Fragment,
                      null,
                      h(
                        "div",
                        { className: "dtd-field" },
                        h("label", { htmlFor: "dtd-mob-name" }, "Display name (optional)"),
                        h(
                          "div",
                          { className: "dtd-inp" },
                          h("input", {
                            id: "dtd-mob-name",
                            type: "text",
                            placeholder: "e.g. Karthik",
                            value: nameInput,
                            onChange: (e: any) => setNameInput(e.target.value),
                          }),
                        ),
                      ),
                      h(
                        "div",
                        { className: "dtd-field" },
                        h("label", { htmlFor: "dtd-phone" }, "Mobile number (with country code)"),
                        h(
                          "div",
                          { className: "dtd-inp" },
                          h("input", {
                            id: "dtd-phone",
                            type: "tel",
                            placeholder: "+91 98765 43210",
                            value: phoneInput,
                            onChange: (e: any) => {
                              setPhoneInput(e.target.value);
                              setErrorMsg(null);
                            },
                          }),
                        ),
                      ),
                      h(
                        "button",
                        {
                          type: "submit",
                          className: "dtd-btn primary",
                          disabled: busy || phoneInput.replace(/\D/g, "").length < 7,
                        },
                        busy ? h("span", { className: "dtd-spin" }) : null,
                        h("span", null, busy ? "Sending OTP..." : "Send OTP to confirm device"),
                      ),
                    )
                  : h(
                      React.Fragment,
                      null,
                      h(
                        "div",
                        { className: "dtd-field" },
                        h(
                          "label",
                          { htmlFor: "dtd-sms-otp" },
                          `Enter 6-digit OTP sent to ${pendingOtp.phoneNumber}`,
                        ),
                        h(
                          "div",
                          { className: "dtd-inp" },
                          h("input", {
                            id: "dtd-sms-otp",
                            type: "text",
                            inputMode: "numeric",
                            maxLength: 6,
                            placeholder: "Enter 6-digit SMS OTP",
                            value: otpInput,
                            onChange: (e: any) => {
                              setOtpInput(
                                String(e.target.value || "").replace(/\D/g, "").slice(0, 6),
                              );
                              setErrorMsg(null);
                            },
                          }),
                        ),
                      ),
                      h(
                        "button",
                        {
                          type: "submit",
                          className: "dtd-btn primary",
                          disabled: busy || otpInput.trim().length !== 6,
                        },
                        busy ? h("span", { className: "dtd-spin" }) : null,
                        h("span", null, busy ? "Verifying..." : "Confirm OTP & sign in"),
                      ),
                      h(
                        "div",
                        { className: "dtd-row", style: { gap: 10 } },
                        h(
                          "button",
                          {
                            type: "button",
                            className: "dtd-btn ghost",
                            disabled: busy,
                            onClick: () => handleSendSmsOtp(),
                          },
                          "Resend OTP",
                        ),
                        h(
                          "button",
                          {
                            type: "button",
                            className: "dtd-btn ghost",
                            onClick: () => {
                              useAppStore.setState({ pendingOtp: null });
                              setOtpInput("");
                              setErrorMsg(null);
                            },
                          },
                          "Change number",
                        ),
                      ),
                    ),
              ),

          /* Card Footer Mode Switch */
          !authRedirectBusy && !pendingEmailVerification && authChannel === "email"
            ? h(
                "p",
                { className: "dtd-foot" },
                emailMode === "login"
                  ? "New to Day-to-Dech? "
                  : "Already verified? ",
                h(
                  "button",
                  {
                    type: "button",
                    className: "dtd-link",
                    onClick: () => {
                      setEmailMode(emailMode === "login" ? "register" : "login");
                      setResetSent(false);
                      setErrorMsg(null);
                      setStatusMsg(null);
                    },
                  },
                  emailMode === "login" ? "Create an account" : "Back to sign in",
                ),
              )
            : null,

          /* Live Server Connection Status & URL Override (helpful on Android APK & custom deployments) */
          h(
            "div",
            {
              style: {
                marginTop: 18,
                paddingTop: 14,
                borderTop: "1px solid rgba(255,255,255,.08)",
                fontSize: 12.5,
                color: "var(--dtd-muted)",
              },
            },
            h(
              "div",
              { className: "dtd-row", style: { justifyContent: "space-between", gap: 8 } },
              h(
                "span",
                { style: { display: "inline-flex", alignItems: "center", gap: 7 } },
                h("span", {
                  style: {
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: serverState.checking
                      ? "#fbbf24"
                      : serverState.ok
                      ? "var(--dtd-ok)"
                      : "var(--dtd-err)",
                  },
                }),
                serverState.checking
                  ? "Checking server..."
                  : serverState.ok
                  ? `Server online (${serverState.url.replace(/^https?:\/\//, "")})`
                  : `Server offline (${serverState.url.replace(/^https?:\/\//, "")})`,
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "dtd-link",
                  style: { fontSize: 12.5 },
                  onClick: () => setServerOpen((v) => !v),
                },
                serverOpen ? "Hide" : "Server settings",
              ),
            ),
            serverOpen
              ? h(
                  "div",
                  { style: { marginTop: 12, display: "grid", gap: 8 } },
                  h(
                    "div",
                    { className: "dtd-inp" },
                    h("input", {
                      type: "url",
                      placeholder: "https://your-api-url.com or http://localhost:4000",
                      value: serverInput,
                      onChange: (e: any) => setServerInput(e.target.value),
                      style: { height: 42, fontSize: 13.5 },
                    }),
                  ),
                  h(
                    "div",
                    { className: "dtd-row", style: { gap: 8 } },
                    h(
                      "button",
                      {
                        type: "button",
                        className: "dtd-btn ghost",
                        style: { height: 38, fontSize: 12.5 },
                        onClick: () => handleSaveServerUrl(),
                      },
                      "Save & Test",
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "dtd-btn ghost",
                        style: { height: 38, fontSize: 12.5 },
                        onClick: () => handleSaveServerUrl("http://10.0.2.2:4000"),
                      },
                      "Emulator (10.0.2.2)",
                    ),
                  ),
                )
              : null,
          ),
        ),
      ),
    );
  }

  // Native fallback (non-web React Native runtimes) matching the same dark navy/blue branding
  return <NativeLoginFallback />;
}

function NativeLoginFallback() {
  const ty = useThemedType();
  const pendingEmailVerification = useAppStore((s) => s.pendingEmailVerification);
  const loginAccount = useAppStore((s) => s.loginAccount);
  const registerAccount = useAppStore((s) => s.registerAccount);
  const verifyEmailCode = useAppStore((s) => s.verifyEmailCode);
  const resendEmailVerification = useAppStore((s) => s.resendEmailVerification);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: "#05070d" }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <OfflineBanner />
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.container}>
            <Card variant="cyan" style={{ gap: tokens.space[12] }}>
              <BrandCrest size="lg" />
              <Text style={[ty.display, { color: "#eef2fb" }]}>One Life. One Ecosystem.</Text>
              <Text style={[ty.caption, { color: "#8c97ad" }]}>
                One environment, one solution application — your personal world connected and protected.
              </Text>
            </Card>
            <Card variant="silver" style={{ gap: tokens.space[12] }}>
              {pendingEmailVerification ? (
                <>
                  <Text style={ty.title}>Verify your email</Text>
                  <FocusedInput value={otp} onChangeText={setOtp} placeholder="6-digit code" keyboardType="numeric" maxLength={6} />
                  <Button label={busy ? "Verifying..." : "Verify email"} onPress={async () => { setBusy(true); const r = await verifyEmailCode(pendingEmailVerification.email, otp); setMsg(r.message); setBusy(false); }} />
                  <Button label="Resend verification" tone="secondary" onPress={() => resendEmailVerification(pendingEmailVerification.email)} />
                </>
              ) : (
                <>
                  <Row style={{ gap: tokens.space[8] }}>
                    <Chip label="Sign In" selected={mode === "login"} onPress={() => setMode("login")} />
                    <Chip label="Create Account" selected={mode === "register"} onPress={() => setMode("register")} />
                  </Row>
                  {mode === "register" ? <FocusedInput value={name} onChangeText={setName} placeholder="Full name" /> : null}
                  <FocusedInput value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
                  <FocusedInput value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry />
                  <Button label={busy ? "Please wait..." : mode === "register" ? "Create account" : "Sign in"} onPress={async () => { setBusy(true); const r = mode === "register" ? await registerAccount(email, password, name) : await loginAccount(email, password); setMsg(r.message); setBusy(false); }} />
                </>
              )}
              {msg ? <Text style={[ty.caption, { color: "#6aa4ff" }]}>{msg}</Text> : null}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: "center", padding: tokens.space[16] },
  container: { width: "100%", maxWidth: 460, alignSelf: "center", gap: tokens.space[16] },
});
