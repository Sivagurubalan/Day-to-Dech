import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { AuthSession, tokens } from "@routine/shared";
import {
  BRAND_LOGO_DARK,
  BrandCrest,
  Button,
  Card,
  FocusedInput,
  OfflineBanner,
  Row,
  useThemedType,
} from "../components/ui";
import {
  checkApiHealth,
  isApkLoopbackUrl,
  resolveSecureApiUrl,
  setRuntimeApiUrl,
} from "../services/network";
import { useAppStore } from "../store/useAppStore";

const DASHBOARD_CSS = `
:root{
  --dtd-bg:#05070d; --dtd-navy:#0a1124; --dtd-charcoal:#12161f;
  --dtd-text:#eef2fb; --dtd-muted:#8c97ad; --dtd-line:rgba(255,255,255,.10);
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
  display:grid;
  grid-template-columns:1.05fr 1fr;
  grid-template-rows:minmax(max-content,1fr);
  height:100%;
  min-height:100vh;
  width:100%;
}
.dtd-brand{
  position:relative;overflow:hidden;padding:48px 58px;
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
.dtd-hero h1{font-size:clamp(34px,4.8vw,62px);line-height:1.05;letter-spacing:-.035em;font-weight:800;color:var(--dtd-text)}
.dtd-hero h1 span{display:block;color:transparent;background:linear-gradient(90deg,#cfe0ff,var(--dtd-blue2));-webkit-background-clip:text;background-clip:text}
.dtd-hero p{margin-top:20px;color:var(--dtd-muted);font-size:16.5px;line-height:1.6;max-width:450px}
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
.dtd-card{width:100%;max-width:470px;padding:34px 30px;border-radius:28px;
  background:linear-gradient(160deg,rgba(255,255,255,.085),rgba(255,255,255,.03));
  border:1px solid var(--dtd-line);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);
  box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.08)}

.dtd-conv-head{display:flex;align-items:center;gap:12px;padding-bottom:16px;border-bottom:1px solid rgba(255,255,255,.09)}
.dtd-avatar{width:40px;height:40px;border-radius:14px;background:rgba(79,141,255,.2);border:1px solid rgba(106,164,255,.45);
  display:grid;place-items:center;font-weight:800;font-size:15px;color:#cfe0ff;box-shadow:0 0 22px rgba(59,130,255,.28)}
.dtd-conv-head h2{font-size:19px;font-weight:700;color:var(--dtd-text);margin:0}
.dtd-conv-head p{font-size:12.5px;color:var(--dtd-muted);margin:2px 0 0}

.dtd-thread{margin-top:18px;display:flex;flex-direction:column;gap:11px;min-height:190px}
.dtd-bubble{max-width:90%;padding:13px 16px;border-radius:18px;font-size:14.5px;line-height:1.52;
  animation:dtd-msg-in .42s cubic-bezier(.22,1,.36,1) both}
.dtd-bubble.bot{align-self:flex-start;border-bottom-left-radius:6px;color:var(--dtd-text);
  background:rgba(255,255,255,.065);border:1px solid rgba(255,255,255,.11)}
.dtd-bubble.user{align-self:flex-end;border-bottom-right-radius:6px;color:#fff;font-weight:700;
  background:linear-gradient(135deg,#4f8dff,#2358e6);box-shadow:0 8px 24px rgba(35,88,230,.35)}
.dtd-bubble strong{color:#cfe0ff}
@keyframes dtd-msg-in{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}

.dtd-typing{display:inline-flex;align-items:center;gap:5px;padding:12px 16px;border-radius:18px;border-bottom-left-radius:6px;
  align-self:flex-start;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.1);animation:dtd-msg-in .25s ease both}
.dtd-typing span{width:7px;height:7px;border-radius:50%;background:var(--dtd-blue2);animation:dtd-dot 1.1s infinite ease-in-out}
.dtd-typing span:nth-child(2){animation-delay:.18s}
.dtd-typing span:nth-child(3){animation-delay:.36s}
@keyframes dtd-dot{0%,80%,100%{opacity:.3;transform:scale(.85)}40%{opacity:1;transform:scale(1.12)}}

.dtd-form{margin-top:20px;display:grid;gap:14px}
.dtd-field label{display:block;font-size:13px;font-weight:600;color:#c4cce0;margin-bottom:8px}
.dtd-inp input{width:100%;height:50px;padding:0 16px;border-radius:14px;font:500 15px var(--dtd-font);color:var(--dtd-text);
  background:rgba(8,12,22,.72);border:1px solid var(--dtd-line);outline:none;transition:border-color .2s,box-shadow .2s}
.dtd-inp input::placeholder{color:#59627a}
.dtd-inp input:focus{border-color:var(--dtd-blue);box-shadow:0 0 0 4px rgba(59,130,255,.18)}

.dtd-btn{height:50px;border-radius:14px;border:0;font:700 15px var(--dtd-font);cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;transition:transform .15s,box-shadow .2s,filter .2s;width:100%}
.dtd-btn:active{transform:scale(.985)}
.dtd-btn.primary{color:#fff;background:linear-gradient(135deg,#4f8dff,#2358e6);box-shadow:0 10px 30px rgba(35,88,230,.45),inset 0 1px 0 rgba(255,255,255,.25)}
.dtd-btn.primary:hover{box-shadow:0 14px 38px rgba(35,88,230,.6);filter:brightness(1.06)}
.dtd-btn.primary[disabled]{cursor:not-allowed;opacity:.65}
.dtd-btn.ghost{color:var(--dtd-text);background:rgba(255,255,255,.05);border:1px solid var(--dtd-line);height:42px;font-size:13.5px}
.dtd-btn.ghost:hover{background:rgba(255,255,255,.09)}
.dtd-btn.google{color:#1f2937;background:#fff;border:1px solid rgba(255,255,255,.9);box-shadow:0 6px 20px rgba(0,0,0,.22)}
.dtd-btn.google:hover{background:#f8fafc;filter:brightness(.99)}
.dtd-btn.google[disabled]{cursor:not-allowed;opacity:.68}
.dtd-or{display:flex;align-items:center;gap:12px;color:var(--dtd-muted);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.08em}
.dtd-or::before,.dtd-or::after{content:"";flex:1;height:1px;background:var(--dtd-line)}
.dtd-row{display:flex;justify-content:space-between;align-items:center;font-size:14px;gap:10px}
.dtd-link{color:var(--dtd-blue2);text-decoration:none;font-weight:600;background:none;border:0;padding:0;font:600 13px var(--dtd-font);cursor:pointer}
.dtd-link:hover{text-decoration:underline}
.dtd-alert{padding:12px 14px;border-radius:14px;font-size:13px;line-height:1.45;animation:dtd-msg-in .28s ease}
.dtd-alert.err{background:rgba(255,107,122,.1);border:1px solid rgba(255,107,122,.35);color:#ffb3bc}
.dtd-alert.ok{background:rgba(52,211,153,.1);border:1px solid rgba(52,211,153,.35);color:#9af0cb}
.dtd-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(255,255,255,.35);border-top-color:#fff;animation:dtd-rot .7s linear infinite}
@keyframes dtd-rot{to{transform:rotate(360deg)}}
.dtd-shield{margin-top:14px;padding:10px 12px;border-radius:12px;background:rgba(52,211,153,.08);border:1px solid rgba(52,211,153,.24);
  font-size:12.5px;color:#a7f3d0;display:flex;align-items:center;gap:8px;line-height:1.4}
@media (max-width:900px){
  .dtd-shell{display:flex;flex-direction:column;height:100%;min-height:100vh}
  .dtd-brand{flex:0 0 auto;padding:24px 20px 26px;gap:18px}
  .dtd-floaters{display:none}
  .dtd-hero h1{font-size:34px}
  .dtd-auth{flex:1 0 auto;padding:18px 16px 36px}
  .dtd-card{padding:26px 20px}
}
@media (prefers-reduced-motion:reduce){.dtd-shell *{animation:none!important;transition:none!important}}
.dtd-shell :focus-visible{outline:2px solid var(--dtd-blue2);outline-offset:2px}
`;

export function LoginDashboardScreen() {
  const loginWithName = useAppStore((s) => s.loginWithName);
  const commitNameSession = useAppStore((s) => s.commitNameSession);
  const startGoogleSignIn = useAppStore((s) => s.startGoogleSignIn);

  const [googleBusy, setGoogleBusy] = useState(false);

  const [nameInput, setNameInput] = useState("");
  const [stage, setStage] = useState<"ask" | "chat">("ask");
  const [savedName, setSavedName] = useState("");
  const [isReturningUser, setIsReturningUser] = useState(false);
  const [pendingSession, setPendingSession] = useState<AuthSession | null>(null);
  const [chatStep, setChatStep] = useState(0);
  const [customNote, setCustomNote] = useState("");
  const [userFollowup, setUserFollowup] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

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
    let alive = true;
    checkApiHealth().then((res) => {
      if (!alive) return;
      setServerState({ checking: false, ok: res.ok, url: res.url, detail: res.error });
      if (!res.ok && isApkLoopbackUrl(res.url)) {
        setServerOpen(true);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  // Animated progressive conversation sequence after the user enters their name
  useEffect(() => {
    if (stage !== "chat") {
      setChatStep(0);
      return;
    }
    setChatStep(1);
    const t1 = setTimeout(() => setChatStep(2), 550);
    const t2 = setTimeout(() => setChatStep(3), 1250);
    const t3 = setTimeout(() => setChatStep(4), 1900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [stage]);

  // Animated particle constellation on brand panel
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
      const count = Math.min(65, Math.max(16, Math.floor((w * h) / 14000)));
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

    resize();
    draw();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      if (raf) window.cancelAnimationFrame(raf);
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
      setStatusMsg(`Connected cleanly to ${res.url}.`);
      setServerOpen(false);
    } else {
      setErrorMsg(`Could not reach ${res.url} (${res.error || "unreachable"}).`);
    }
  };

  const handleNameSubmit = async (e?: any) => {
    e?.preventDefault?.();
    const clean = nameInput.trim();
    if (!clean) {
      setErrorMsg("Please tell me your name to open your private space.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await loginWithName(clean, { deferEntry: true });
      if (!res.ok || !res.session) {
        setErrorMsg(res.message);
        if (!serverState.ok) {
          setServerOpen(true);
        }
        return;
      }
      setSavedName(res.session.user.name || clean);
      setIsReturningUser(Boolean(res.isReturning));
      setPendingSession(res.session);
      setStage("chat");
    } finally {
      setBusy(false);
    }
  };

  const handleContinueOffline = async () => {
    const clean = nameInput.trim();
    if (!clean) {
      setErrorMsg("Enter your name above first to open your private offline vault.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await loginWithName(clean, {
        deferEntry: true,
        allowOfflineFallback: true,
      });
      if (!res.ok || !res.session) {
        setErrorMsg(res.message);
        return;
      }
      setSavedName(res.session.user.name || clean);
      setIsReturningUser(false);
      setPendingSession(res.session);
      setStatusMsg(res.message);
      setStage("chat");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await startGoogleSignIn();
      if (!res.ok) {
        setErrorMsg(res.message || "Google Sign-In is not configured on this server yet.");
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleEnterWorkspace = (openingFocus?: string) => {
    if (!pendingSession) return;
    const focus = (openingFocus ?? userFollowup ?? customNote).trim() || undefined;
    commitNameSession(pendingSession, focus);
  };

  if (Platform.OS === "web") {
    const h = React.createElement;
    const logoSrc =
      typeof BRAND_LOGO_DARK === "string"
        ? BRAND_LOGO_DARK
        : (BRAND_LOGO_DARK as any)?.uri ?? "";

    return h(
      "div",
      { className: "dtd-shell" },
      h("style", { dangerouslySetInnerHTML: { __html: DASHBOARD_CSS } }),

      /* Left Animated Brand Panel */
      h(
        "section",
        { className: "dtd-brand", ref: brandRef },
        h("div", { className: "dtd-orb a", ref: orbARef }),
        h("div", { className: "dtd-orb b", ref: orbBRef }),
        h("canvas", { id: "dtd-fx", ref: canvasRef, "aria-hidden": "true" }),

        h(
          "div",
          { className: "dtd-logo" },
          h(
            "i",
            { "aria-hidden": "true" },
            logoSrc
              ? h("img", { src: logoSrc, alt: "Day-to-Dech logo", className: "dtd-logo-img" })
              : "D",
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
            "One environment, one private solution. Just tell Day-to-Dech your name—your notes, inbox, location, and focus stay encrypted inside our database.",
          ),
        ),

        h(
          "div",
          { className: "dtd-floaters", "aria-hidden": "true" },
          h("div", { className: "dtd-chip" }, h("b"), "Encrypted Database"),
          h("div", { className: "dtd-chip" }, h("b"), "Zero External Leaks"),
          h("div", { className: "dtd-chip" }, h("b"), "Your Companion Ready"),
        ),
      ),

      /* Right Conversational Welcome Panel */
      h(
        "main",
        { className: "dtd-auth" },
        h(
          "div",
          { className: "dtd-card" },
          h(
            "div",
            { className: "dtd-conv-head" },
            h("div", { className: "dtd-avatar" }, "YC"),
            h(
              "div",
              null,
              h("h2", null, "Your Companion"),
              h("p", null, "Day-to-Dech Private Assistant"),
            ),
          ),

          /* Live Animated Conversation Thread */
          h(
            "div",
            { className: "dtd-thread" },
            h(
              "div",
              { className: "dtd-bubble bot" },
              "Welcome to ",
              h("strong", null, "Day-to-Dech"),
              ". Everything you save stays locked safely inside our database so nothing leaks out.",
            ),
            h(
              "div",
              { className: "dtd-bubble bot", style: { animationDelay: "120ms" } },
              "First, what name should I save your private space under?",
            ),

            stage === "chat"
              ? h(
                  React.Fragment,
                  null,
                  h("div", { className: "dtd-bubble user" }, savedName),
                  chatStep === 1
                    ? h("div", { className: "dtd-typing", "aria-label": "Typing reply" }, h("span"), h("span"), h("span"))
                    : null,
                  chatStep >= 2
                    ? h(
                        "div",
                        { className: "dtd-bubble bot" },
                        isReturningUser
                          ? h("span", null, "Welcome back, ", h("strong", null, savedName), "! I opened your saved profile cleanly from the database.")
                          : h("span", null, "Nice to meet you, ", h("strong", null, savedName), "! I saved your name securely in our encrypted database."),
                      )
                    : null,
                  chatStep === 2
                    ? h("div", { className: "dtd-typing", "aria-label": "Typing reply" }, h("span"), h("span"), h("span"))
                    : null,
                  chatStep >= 3
                    ? h(
                        "div",
                        { className: "dtd-bubble bot" },
                        "Your notes, routines, emails, and address stay encrypted inside the app with zero external sharing.",
                      )
                    : null,
                  chatStep === 3
                    ? h("div", { className: "dtd-typing", "aria-label": "Typing reply" }, h("span"), h("span"), h("span"))
                    : null,
                  chatStep >= 4
                    ? h(
                        "div",
                        { className: "dtd-bubble bot" },
                        "What are we focusing on today, ",
                        h("strong", null, savedName),
                        "? Share a quick goal below or jump right into your dashboard.",
                      )
                    : null,
                  userFollowup
                    ? h("div", { className: "dtd-bubble user" }, userFollowup)
                    : null,
                )
              : null,
          ),

          errorMsg
            ? h("div", { className: "dtd-alert err", style: { marginTop: 14 }, role: "alert" }, errorMsg)
            : null,
          statusMsg
            ? h("div", { className: "dtd-alert ok", style: { marginTop: 14 }, role: "status" }, statusMsg)
            : null,

          /* Step 1 Input vs Step 2 Conversation Continuation */
          stage === "ask"
            ? h(
                "form",
                { className: "dtd-form", noValidate: true, onSubmit: handleNameSubmit },
                h(
                  "div",
                  { className: "dtd-field" },
                  h("label", { htmlFor: "dtd-name" }, "Your Name"),
                  h(
                    "div",
                    { className: "dtd-inp" },
                    h("input", {
                      id: "dtd-name",
                      type: "text",
                      autoComplete: "name",
                      maxLength: 80,
                      placeholder: "e.g. Siva",
                      value: nameInput,
                      onChange: (e: any) => {
                        setNameInput(e.target.value);
                        setErrorMsg(null);
                      },
                    }),
                  ),
                ),
                h(
                  "button",
                  { type: "submit", className: "dtd-btn primary", disabled: busy || googleBusy },
                  busy ? h("span", { className: "dtd-spin" }) : null,
                  h("span", null, busy ? "Saving to database..." : "Continue →"),
                ),
                h("div", { className: "dtd-or", "aria-hidden": "true" }, "or"),
                h(
                  "button",
                  {
                    type: "button",
                    className: "dtd-btn google",
                    disabled: busy || googleBusy,
                    onClick: handleGoogleLogin,
                    "aria-label": "Continue with Google",
                  },
                  googleBusy
                    ? h("span", {
                        className: "dtd-spin",
                        style: {
                          borderColor: "rgba(31,41,55,.25)",
                          borderTopColor: "#1f2937",
                        },
                      })
                    : h(
                        "svg",
                        { width: 18, height: 18, viewBox: "0 0 24 24", "aria-hidden": "true" },
                        h("path", {
                          fill: "#4285F4",
                          d: "M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z",
                        }),
                        h("path", {
                          fill: "#34A853",
                          d: "M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.8-5H1.2v3.1C3.2 21.4 7.3 24 12 24z",
                        }),
                        h("path", {
                          fill: "#FBBC05",
                          d: "M5.2 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.2C.4 8.2 0 10.1 0 12s.4 3.8 1.2 5.4l4-3.1z",
                        }),
                        h("path", {
                          fill: "#EA4335",
                          d: "M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.2 2.6 1.2 6.6l4 3.1c.9-2.9 3.6-4.9 6.8-4.9z",
                        }),
                      ),
                  h("span", null, googleBusy ? "Connecting Google..." : "Continue with Google"),
                ),
                !serverState.checking && !serverState.ok
                  ? h(
                      "button",
                      {
                        type: "button",
                        className: "dtd-btn ghost",
                        disabled: busy,
                        onClick: handleContinueOffline,
                      },
                      "Continue Offline (Local Encrypted Vault)",
                    )
                  : null,
              )
            : h(
                "form",
                {
                  className: "dtd-form",
                  onSubmit: (e: any) => {
                    e?.preventDefault?.();
                    if (customNote.trim() && !userFollowup) {
                      setUserFollowup(customNote.trim());
                      setCustomNote("");
                    } else {
                      handleEnterWorkspace();
                    }
                  },
                },
                chatStep >= 2
                  ? h(
                      React.Fragment,
                      null,
                      h(
                        "div",
                        { className: "dtd-inp" },
                        h("input", {
                          id: "dtd-opening-focus",
                          type: "text",
                          placeholder: "Optional: reply with today's focus (or continue directly)...",
                          value: customNote,
                          onChange: (e: any) => setCustomNote(e.target.value),
                        }),
                      ),
                      h(
                        "button",
                        {
                          type: "button",
                          className: "dtd-btn primary",
                          onClick: () => handleEnterWorkspace(),
                        },
                        `Enter Workspace as ${savedName} →`,
                      ),
                      h(
                        "div",
                        { className: "dtd-row" },
                        h(
                          "button",
                          {
                            type: "button",
                            className: "dtd-btn ghost",
                            onClick: () => {
                              setStage("ask");
                              setPendingSession(null);
                              setUserFollowup(null);
                              setCustomNote("");
                            },
                          },
                          "Use another name",
                        ),
                      ),
                    )
                  : null,
              ),

          h(
            "div",
            { className: "dtd-shield" },
            "AES-256-GCM database protection · Your data never leaves Day-to-Dech.",
          ),

          /* Server Connection Status & Optional Endpoint Settings */
          h(
            "div",
            {
              style: {
                marginTop: 14,
                paddingTop: 12,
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
                  ? "Checking database server..."
                  : serverState.ok
                  ? `Database server online (${serverState.url.replace(/^https?:\/\//, "")})`
                  : `Database offline (${serverState.url.replace(/^https?:\/\//, "")})`,
              ),
              h(
                "div",
                { style: { display: "inline-flex", alignItems: "center", gap: 12 } },
                typeof window !== "undefined" &&
                  window.location?.hostname !== "localhost" &&
                  window.location?.hostname !== "127.0.0.1"
                  ? h(
                      "a",
                      {
                        href: "/download",
                        className: "dtd-link",
                      },
                      "Get Android APK",
                    )
                  : null,
                h(
                  "button",
                  {
                    type: "button",
                    className: "dtd-link",
                    onClick: () => setServerOpen((v) => !v),
                  },
                  serverOpen ? "Hide" : "Server settings",
                ),
              ),
            ),
            serverOpen
              ? h(
                  "div",
                  { style: { marginTop: 10, display: "grid", gap: 8 } },
                  isApkLoopbackUrl(serverState.url)
                    ? h(
                        "div",
                        {
                          style: {
                            fontSize: 12,
                            lineHeight: 1.45,
                            color: "#fcd34d",
                            background: "rgba(251, 191, 36, 0.09)",
                            border: "1px solid rgba(251, 191, 36, 0.28)",
                            borderRadius: 10,
                            padding: "8px 10px",
                          },
                        },
                        "Android APK note: localhost:4000 points to your phone itself. Enter your live HTTPS server URL below (or tap Continue Offline above).",
                      )
                    : null,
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

  return <NativeNameConversation />;
}

function NativeNameConversation() {
  const ty = useThemedType();
  const loginWithName = useAppStore((s) => s.loginWithName);
  const commitNameSession = useAppStore((s) => s.commitNameSession);
  const startGoogleSignIn = useAppStore((s) => s.startGoogleSignIn);
  const [name, setName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [pendingSession, setPendingSession] = useState<AuthSession | null>(null);
  const [step, setStep] = useState(0);
  const [focusReply, setFocusReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!pendingSession) return;
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, { toValue: 1, duration: 420, useNativeDriver: true }).start();
    const t1 = setTimeout(() => setStep(1), 450);
    const t2 = setTimeout(() => setStep(2), 1100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [pendingSession, fadeAnim]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: "#05070d" }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <OfflineBanner />
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.container}>
            <Card variant="cyan" style={{ gap: tokens.space[12] }}>
              <BrandCrest size="lg" />
              <Text style={[ty.display, { color: "#eef2fb" }]}>One Life. One Ecosystem.</Text>
              <Text style={[ty.caption, { color: "#9fabc6" }]}>
                Tell Your Companion your name—your workspace stays locked securely in our encrypted database.
              </Text>
            </Card>

            <Card variant="silver" style={{ gap: tokens.space[12] }}>
              {!pendingSession ? (
                <>
                  <Text style={ty.title}>What is your name?</Text>
                  <FocusedInput
                    value={name}
                    onChangeText={(v) => {
                      setName(v);
                      setMsg(null);
                    }}
                    placeholder="Enter your name..."
                  />
                  <Button
                    label={busy ? "Saving..." : "Continue →"}
                    onPress={async () => {
                      setBusy(true);
                      const r = await loginWithName(name, { deferEntry: true });
                      setBusy(false);
                      if (r.ok && r.session) {
                        setSavedName(r.session.user.name || name.trim());
                        setPendingSession(r.session);
                      } else {
                        setMsg(r.message);
                      }
                    }}
                  />
                  <Button
                    label="Continue with Google"
                    tone="ghost"
                    onPress={async () => {
                      setBusy(true);
                      setMsg(null);
                      const r = await startGoogleSignIn();
                      setBusy(false);
                      if (!r.ok) {
                        setMsg(r.message || "Google Sign-In is not configured on this server yet.");
                      }
                    }}
                  />
                  <Button
                    label="Continue Offline (Local Vault)"
                    tone="secondary"
                    onPress={async () => {
                      setBusy(true);
                      const r = await loginWithName(name, {
                        deferEntry: true,
                        allowOfflineFallback: true,
                      });
                      setBusy(false);
                      if (r.ok && r.session) {
                        setSavedName(r.session.user.name || name.trim());
                        setPendingSession(r.session);
                      } else {
                        setMsg(r.message);
                      }
                    }}
                  />
                </>
              ) : (
                <Animated.View style={{ opacity: fadeAnim, gap: tokens.space[12] }}>
                  <Text style={ty.title}>Hi {savedName}!</Text>
                  <Text style={ty.body}>
                    I have saved your private Day-to-Dech profile in our encrypted database.
                  </Text>
                  {step >= 1 ? (
                    <Text style={ty.caption}>
                      All your routines, protected emails, notes, and location stay safely locked inside the app.
                    </Text>
                  ) : null}
                  {step >= 2 ? (
                    <>
                      <FocusedInput
                        value={focusReply}
                        onChangeText={setFocusReply}
                        placeholder="Optional: what is today's focus?"
                      />
                      <Button
                        label={`Enter Workspace as ${savedName} →`}
                        onPress={() => commitNameSession(pendingSession, focusReply)}
                      />
                      <Row>
                        <Button
                          label="Change Name"
                          tone="ghost"
                          size="sm"
                          onPress={() => {
                            setPendingSession(null);
                            setStep(0);
                          }}
                        />
                      </Row>
                    </>
                  ) : null}
                </Animated.View>
              )}
              {msg ? <Text style={[ty.caption, { color: "#ff7b89" }]}>{msg}</Text> : null}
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
