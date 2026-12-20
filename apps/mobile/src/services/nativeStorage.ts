import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StateStorage } from "zustand/middleware";

const IDB_NAME = "day_to_dech_db";
const IDB_STORE = "kv_store";
const DEVICE_KEY_NAME = "__dtd_vault_k1";
const ENC_PREFIX_GCM = "dtd-gcm-v1:";
const ENC_PREFIX_SEAL = "dtd-seal-v1:";

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function openIndexedDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (cachedDbPromise) return cachedDbPromise;

  cachedDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return cachedDbPromise;
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openIndexedDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === "string" ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: string): Promise<void> {
  const db = await openIndexedDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbRemove(key: string): Promise<void> {
  const db = await openIndexedDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function getDeviceSeed(): string {
  if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
    try {
      let existing = window.localStorage.getItem(DEVICE_KEY_NAME);
      if (!existing) {
        const rand = new Uint8Array(32);
        if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
          crypto.getRandomValues(rand);
        } else {
          for (let i = 0; i < rand.length; i++) rand[i] = (Date.now() + i * 37) & 0xff;
        }
        existing = Array.from(rand, (b) => b.toString(16).padStart(2, "0")).join("");
        window.localStorage.setItem(DEVICE_KEY_NAME, existing);
      }
      return existing;
    } catch {
      // ignore storage quota / private mode
    }
  }
  return "daytodech-ephemeral-device-seed-v1";
}

let cachedCryptoKey: CryptoKey | null = null;
async function getSubtleAesKey(): Promise<CryptoKey | null> {
  if (
    typeof crypto === "undefined" ||
    !crypto.subtle ||
    typeof TextEncoder === "undefined" ||
    typeof btoa === "undefined"
  ) {
    return null;
  }
  if (cachedCryptoKey) return cachedCryptoKey;
  try {
    const rawSeed = new TextEncoder().encode(getDeviceSeed());
    const digest = await crypto.subtle.digest("SHA-256", rawSeed);
    cachedCryptoKey = await crypto.subtle.importKey(
      "raw",
      digest,
      { name: "AES-GCM" },
      false,
      ["encrypt", "decrypt"],
    );
    return cachedCryptoKey;
  } catch {
    return null;
  }
}

function obfuscateFallback(plain: string): string {
  if (typeof TextEncoder === "undefined" || typeof btoa === "undefined") return plain;
  const seed = getDeviceSeed();
  const data = new TextEncoder().encode(plain);
  const masked = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    masked[i] = data[i] ^ seed.charCodeAt(i % seed.length);
  }
  return ENC_PREFIX_SEAL + bytesToBase64(masked);
}

function deobfuscateFallback(encoded: string): string | null {
  try {
    const seed = getDeviceSeed();
    const raw = base64ToBytes(encoded.slice(ENC_PREFIX_SEAL.length));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      out[i] = raw[i] ^ seed.charCodeAt(i % seed.length);
    }
    return new TextDecoder().decode(out);
  } catch {
    return null;
  }
}

async function sealPayload(plainText: string): Promise<string> {
  const key = await getSubtleAesKey();
  if (key) {
    try {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(plainText);
      const cipherBuf = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv as unknown as BufferSource },
        key,
        encoded as unknown as BufferSource,
      );
      return `${ENC_PREFIX_GCM}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuf))}`;
    } catch {
      // fall through
    }
  }
  return obfuscateFallback(plainText);
}

async function unsealPayload(stored: string): Promise<string | null> {
  if (stored.startsWith(ENC_PREFIX_GCM)) {
    const key = await getSubtleAesKey();
    if (!key) return null;
    try {
      const rest = stored.slice(ENC_PREFIX_GCM.length);
      const [ivB64, dataB64] = rest.split(":");
      if (!ivB64 || !dataB64) return null;
      const iv = base64ToBytes(ivB64);
      const data = base64ToBytes(dataB64);
      const plainBuf = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv as unknown as BufferSource },
        key,
        data as unknown as BufferSource,
      );
      return new TextDecoder().decode(plainBuf);
    } catch {
      return null;
    }
  }
  if (stored.startsWith(ENC_PREFIX_SEAL)) {
    return deobfuscateFallback(stored);
  }
  // Transparently migrate older plaintext JSON payloads on next write
  return stored;
}

async function isCapacitorNative(): Promise<boolean> {
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Resilient cross-platform encrypted storage adapter:
 * - Encrypts persisted client state at rest using AES-GCM (Web Crypto) or salted device sealing
 * - Web / Capacitor WebView: IndexedDB primary store, migrating prior unencrypted data cleanly
 * - Native Capacitor Preferences mirror when available
 * - Fallback to AsyncStorage in Node tests / native React Native
 */
export const resilientStateStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (typeof indexedDB !== "undefined") {
      const fromIdb = await idbGet(name);
      if (fromIdb !== null) {
        return unsealPayload(fromIdb);
      }
      try {
        const legacy = await AsyncStorage.getItem(name);
        if (legacy !== null) {
          const sealed = await sealPayload(legacy);
          await idbSet(name, sealed);
          return legacy;
        }
      } catch {
        // ignore fallback read errors
      }
    }
    if (await isCapacitorNative()) {
      try {
        const { Preferences } = await import("@capacitor/preferences");
        const res = await Preferences.get({ key: name });
        if (typeof res.value === "string") return unsealPayload(res.value);
      } catch {
        // ignore
      }
    }
    try {
      const raw = await AsyncStorage.getItem(name);
      return raw ? unsealPayload(raw) : null;
    } catch {
      return null;
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    const sealed = await sealPayload(value);
    if (typeof indexedDB !== "undefined") {
      await idbSet(name, sealed);
    }
    if (await isCapacitorNative()) {
      try {
        const { Preferences } = await import("@capacitor/preferences");
        if (sealed.length < 512_000) {
          await Preferences.set({ key: name, value: sealed });
        }
      } catch {
        // ignore
      }
    }
    if (typeof indexedDB === "undefined") {
      await AsyncStorage.setItem(name, sealed);
    }
  },
  removeItem: async (name: string): Promise<void> => {
    if (typeof indexedDB !== "undefined") {
      await idbRemove(name);
    }
    if (await isCapacitorNative()) {
      try {
        const { Preferences } = await import("@capacitor/preferences");
        await Preferences.remove({ key: name });
      } catch {
        // ignore
      }
    }
    try {
      await AsyncStorage.removeItem(name);
    } catch {
      // ignore
    }
  },
};
