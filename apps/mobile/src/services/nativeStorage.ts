import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StateStorage } from "zustand/middleware";

const IDB_NAME = "day_to_dech_db";
const IDB_STORE = "kv_store";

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

async function isCapacitorNative(): Promise<boolean> {
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Resilient cross-platform storage adapter:
 * - Web / Capacitor WebView: IndexedDB primary store (avoids 5MB localStorage limit), migrating any prior AsyncStorage item
 * - Native Capacitor Preferences mirror when available
 * - Fallback to AsyncStorage in Node tests / native React Native
 */
export const resilientStateStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (typeof indexedDB !== "undefined") {
      const fromIdb = await idbGet(name);
      if (fromIdb !== null) return fromIdb;
      // Seamless migration from earlier AsyncStorage / localStorage key
      try {
        const legacy = await AsyncStorage.getItem(name);
        if (legacy !== null) {
          await idbSet(name, legacy);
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
        if (typeof res.value === "string") return res.value;
      } catch {
        // ignore
      }
    }
    try {
      return await AsyncStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    if (typeof indexedDB !== "undefined") {
      await idbSet(name, value);
    }
    if (await isCapacitorNative()) {
      try {
        const { Preferences } = await import("@capacitor/preferences");
        // Guard against oversized SharedPreferences strings; IndexedDB stores full payload
        if (value.length < 512_000) {
          await Preferences.set({ key: name, value });
        }
      } catch {
        // ignore
      }
    }
    if (typeof indexedDB === "undefined") {
      await AsyncStorage.setItem(name, value);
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
