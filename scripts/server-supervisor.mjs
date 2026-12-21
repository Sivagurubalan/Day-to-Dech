import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const API_DIR = path.join(ROOT_DIR, "apps", "api");
const DIST_DIR = path.join(ROOT_DIR, "apps", "mobile", "dist");
const LOG_DIR = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "DayToDech");
const LOG_FILE = path.join(LOG_DIR, "server.log");
const LIVE_URL_FILE = path.join(LOG_DIR, "live-url.txt");

const WEB_PORT = Number(process.env.WEB_PORT ?? 8081);
const API_PORT = Number(process.env.API_PORT ?? 4000);
const HEARTBEAT_MS = 30_000;

fs.mkdirSync(LOG_DIR, { recursive: true });

function logLine(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    // Rotate log if it grows beyond 2 MB
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 2 * 1024 * 1024) {
      fs.renameSync(LOG_FILE, LOG_FILE + ".prev");
    }
    fs.appendFileSync(LOG_FILE, line + "\n");
  } catch {
    // ignore log write errors
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};

const webServer = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  if (urlPath === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "day-to-dech-web", at: new Date().toISOString() }));
    return;
  }

  let filePath = path.join(DIST_DIR, urlPath === "/" ? "index.html" : urlPath);
  const hasFileExt = path.extname(urlPath) !== "";
  const exists =
    filePath.startsWith(DIST_DIR) &&
    fs.existsSync(filePath) &&
    !fs.statSync(filePath).isDirectory();

  if (!exists) {
    if (hasFileExt || urlPath.startsWith("/_expo/") || urlPath.startsWith("/assets/")) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Not found: ${urlPath}`);
      return;
    }
    filePath = path.join(DIST_DIR, "index.html");
  }

  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath);
  const headers = {
    "Content-Type": MIME[ext] || "application/octet-stream",
    ...(base === "index.html" || base === "sw.js"
      ? { "Cache-Control": "no-cache, no-store, must-revalidate" }
      : { "Cache-Control": "public, max-age=31536000, immutable" }),
  };
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
});

let apiChild = null;
let tunnelChild = null;
let restartDelayMs = 1500;
let tunnelRestartMs = 3000;
let missedHeartbeats = 0;
let shuttingDown = false;

function startPublicTunnel() {
  if (shuttingDown) return;
  const knownHosts = path.join(LOG_DIR, "known_hosts");
  const tunnelOut = path.join(LOG_DIR, "tunnel.out");
  const tunnelErr = path.join(LOG_DIR, "tunnel.err");
  try {
    fs.writeFileSync(tunnelOut, "", "utf8");
    fs.writeFileSync(tunnelErr, "", "utf8");
  } catch {}
  const outFd = fs.openSync(tunnelOut, "a");
  const errFd = fs.openSync(tunnelErr, "a");
  logLine(`Starting public HTTPS tunnel (localhost.run) -> http://127.0.0.1:${API_PORT}...`);
  tunnelChild = spawn(
    "ssh",
    [
      "-o",
      "StrictHostKeyChecking=no",
      "-o",
      `UserKnownHostsFile=${knownHosts}`,
      "-o",
      "BatchMode=yes",
      "-o",
      "ServerAliveInterval=30",
      "-o",
      "ExitOnForwardFailure=yes",
      "-R",
      `80:127.0.0.1:${API_PORT}`,
      "nokey@localhost.run",
      "--",
      "--output",
      "json",
    ],
    {
      cwd: ROOT_DIR,
      stdio: ["ignore", outFd, errFd],
      windowsHide: true,
    },
  );
  let lastLoggedUrl = "";
  const urlPoll = setInterval(() => {
    try {
      const txt =
        (fs.existsSync(tunnelOut) ? fs.readFileSync(tunnelOut, "utf8") : "") +
        "\n" +
        (fs.existsSync(tunnelErr) ? fs.readFileSync(tunnelErr, "utf8") : "");
      const matches = txt.match(/https:\/\/[a-z0-9.-]+\.lhr\.life/gi) || [];
      const latest = matches[matches.length - 1];
      if (latest && latest !== lastLoggedUrl) {
        lastLoggedUrl = latest;
        fs.writeFileSync(LIVE_URL_FILE, latest, "utf8");
        logLine(`LIVE PUBLIC HTTPS URL: ${latest}`);
      }
    } catch {}
  }, 1000);
  tunnelChild.on("error", (err) => {
    clearInterval(urlPoll);
    try {
      fs.closeSync(outFd);
      fs.closeSync(errFd);
    } catch {}
    logLine(`Public tunnel unavailable (${err.message}); local ports stay online.`);
  });
  tunnelChild.on("exit", (code) => {
    clearInterval(urlPoll);
    try {
      fs.closeSync(outFd);
      fs.closeSync(errFd);
    } catch {}
    tunnelChild = null;
    if (shuttingDown) return;
    logLine(`Public tunnel exited (code=${code}); restarting in ${tunnelRestartMs}ms...`);
    setTimeout(() => {
      tunnelRestartMs = Math.min(tunnelRestartMs * 2, 15_000);
      startPublicTunnel();
    }, tunnelRestartMs);
  });
}

function startApiProcess() {
  if (shuttingDown) return;
  const tsxCli = path.join(ROOT_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  const hasLocalTsx = fs.existsSync(tsxCli);
  const cmd = hasLocalTsx ? process.execPath : "npx";
  const args = hasLocalTsx ? [tsxCli, "src/index.ts"] : ["tsx", "src/index.ts"];

  logLine(`Starting Day-to-Dech API (${path.basename(cmd)} ${args.join(" ")}) on port ${API_PORT}...`);
  apiChild = spawn(cmd, args, {
    cwd: API_DIR,
    env: { ...process.env, API_PORT: String(API_PORT) },
    stdio: ["ignore", "pipe", "pipe"],
    shell: !hasLocalTsx && process.platform === "win32",
    windowsHide: true,
  });

  apiChild.stdout?.on("data", (chunk) => {
    const txt = chunk.toString().trim();
    if (txt) logLine(`[API] ${txt}`);
  });
  apiChild.stderr?.on("data", (chunk) => {
    const txt = chunk.toString().trim();
    if (txt) logLine(`[API:ERR] ${txt}`);
  });

  apiChild.on("exit", (code, signal) => {
    apiChild = null;
    if (shuttingDown) return;
    logLine(`API exited (code=${code}, signal=${signal}); restarting in ${restartDelayMs}ms...`);
    setTimeout(() => {
      restartDelayMs = Math.min(restartDelayMs * 2, 15_000);
      startApiProcess();
    }, restartDelayMs);
  });
}

async function probeApiHealth() {
  if (shuttingDown || !apiChild) return;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`http://127.0.0.1:${API_PORT}/ping`, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      missedHeartbeats = 0;
      restartDelayMs = 1500;
      return;
    }
  } catch {
    // count failed probe below
  }
  missedHeartbeats++;
  logLine(`API heartbeat missed (${missedHeartbeats}/2)`);
  if (missedHeartbeats >= 2 && apiChild) {
    missedHeartbeats = 0;
    logLine("Recycling unresponsive API child process...");
    try {
      apiChild.kill("SIGTERM");
    } catch {
      // ignore
    }
  }
}

webServer.on("error", (err) => {
  logLine(`Web server error: ${err.message}`);
  process.exit(1);
});

webServer.listen(WEB_PORT, "0.0.0.0", () => {
  logLine(`Day-to-Dech Web server live 24/7 at http://localhost:${WEB_PORT}`);
  startApiProcess();
  startPublicTunnel();
  setInterval(probeApiHealth, HEARTBEAT_MS);
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    shuttingDown = true;
    logLine(`Shutting down supervisor (${sig})...`);
    try {
      apiChild?.kill("SIGTERM");
    } catch {}
    try {
      tunnelChild?.kill("SIGTERM");
    } catch {}
    webServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000);
  });
}
