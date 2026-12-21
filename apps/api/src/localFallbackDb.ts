import fs from "fs";
import path from "path";
import crypto from "crypto";

interface StoreData {
  users: any[];
  userSessions: any[];
  passwordResetTokens: any[];
  routineSyncRecords: any[];
  backupSnapshots: any[];
  notificationRecords: any[];
  devices: any[];
  emailMessages: any[];
  emailCategories: any[];
  connectedAccounts: any[];
  adherenceEvents: any[];
  phoneOtpChallenges: any[];
  emailVerificationChallenges: any[];
  mobileSmsDispatches: any[];
}

function emptyStore(): StoreData {
  return {
    users: [],
    userSessions: [],
    passwordResetTokens: [],
    routineSyncRecords: [],
    backupSnapshots: [],
    notificationRecords: [],
    devices: [],
    emailMessages: [],
    emailCategories: [],
    connectedAccounts: [],
    adherenceEvents: [],
    phoneOtpChallenges: [],
    emailVerificationChallenges: [],
    mobileSmsDispatches: [],
  };
}

function reviveDates(obj: any): any {
  if (Array.isArray(obj)) return obj.map(reviveDates);
  if (obj && typeof obj === "object") {
    const out: any = {};
    for (const [k, v] of Object.entries(obj)) {
      if (
        typeof v === "string" &&
        /(At|Received)$/.test(k) &&
        /^\d{4}-\d{2}-\d{2}T/.test(v)
      ) {
        out[k] = new Date(v);
      } else {
        out[k] = reviveDates(v);
      }
    }
    return out;
  }
  return obj;
}

/**
 * Lightweight persistent JSON fallback used ONLY when DATABASE_URL is not configured locally.
 */
export function createLocalFileDb(filePath = path.resolve(process.cwd(), ".local-db.json")) {
  let state: StoreData = emptyStore();
  try {
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
      state = { ...emptyStore(), ...reviveDates(raw) };
    }
  } catch {
    state = emptyStore();
  }

  const persist = () => {
    try {
      fs.writeFileSync(filePath, JSON.stringify(state, null, 2), "utf8");
    } catch {
      // ignore local disk write failures
    }
  };
  const nextId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;

  const applySelect = <T extends Record<string, any> | null>(
    row: T,
    select?: Record<string, boolean>,
  ): T => {
    if (!row || !select) return row;
    const out: Record<string, any> = {};
    for (const [k, include] of Object.entries(select)) {
      if (include && k in row) out[k] = row[k];
    }
    return out as T;
  };

  return {
    user: {
      findFirst: async ({ where }: any) =>
        state.users.find((u) => {
          if (where?.authProvider && u.authProvider !== where.authProvider) return false;
          if (where?.name?.equals) {
            return String(u.name || "").toLowerCase() === String(where.name.equals).toLowerCase();
          }
          if (where?.name && String(u.name || "").toLowerCase() !== String(where.name).toLowerCase()) {
            return false;
          }
          return true;
        }) ?? null,
      findUnique: async ({ where, select }: any) => {
        const row =
          state.users.find((u) =>
            where.email
              ? u.email === where.email
              : where.phoneNumber
              ? u.phoneNumber === where.phoneNumber
              : where.googleId
              ? u.googleId === where.googleId
              : u.id === where.id,
          ) ?? null;
        return applySelect(row, select);
      },
      create: async ({ data, select }: any) => {
        const row = { id: nextId("usr"), createdAt: new Date(), updatedAt: new Date(), ...data };
        state.users.push(row);
        persist();
        return applySelect(row, select);
      },
      update: async ({ where, data, select }: any) => {
        const row = state.users.find((u) => u.id === where.id);
        if (!row) throw new Error("User not found");
        Object.assign(row, data, { updatedAt: new Date() });
        persist();
        return applySelect(row, select);
      },
      deleteMany: async ({ where }: any) => {
        const before = state.users.length;
        state.users = state.users.filter((u) => (where?.id ? u.id !== where.id : false));
        persist();
        return { count: before - state.users.length };
      },
      findMany: async () => state.users,
    },
    userSession: {
      create: async ({ data }: any) => {
        const row = { id: nextId("ses"), revokedAt: null, createdAt: new Date(), ...data };
        state.userSessions.push(row);
        persist();
        return row;
      },
      findUnique: async ({ where, include }: any) => {
        const row =
          state.userSessions.find((s) =>
            where.id ? s.id === where.id : s.tokenHash === where.tokenHash,
          ) ?? null;
        if (!row) return null;
        return include?.user
          ? { ...row, user: state.users.find((u) => u.id === row.userId) }
          : row;
      },
      update: async ({ where, data }: any) => {
        const row = state.userSessions.find((s) => s.id === where.id);
        if (row) Object.assign(row, data);
        persist();
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const s of state.userSessions) {
          if (
            (!where.id || s.id === where.id) &&
            (!where.userId || s.userId === where.userId) &&
            (where.revokedAt === undefined || s.revokedAt === where.revokedAt)
          ) {
            Object.assign(s, data);
            count++;
          }
        }
        persist();
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        state.userSessions = state.userSessions.filter((s) => s.userId !== where.userId);
        persist();
        return { count: 1 };
      },
    },
    passwordResetToken: {
      create: async ({ data }: any) => {
        const row = { id: nextId("rst"), usedAt: null, createdAt: new Date(), ...data };
        state.passwordResetTokens.push(row);
        persist();
        return row;
      },
      findFirst: async ({ where }: any) =>
        state.passwordResetTokens
          .filter(
            (r) =>
              r.userId === where.userId &&
              r.codeHash === where.codeHash &&
              r.usedAt === null &&
              new Date(r.expiresAt).getTime() > Date.now(),
          )
          .pop() ?? null,
      update: async ({ where, data }: any) => {
        const row = state.passwordResetTokens.find((r) => r.id === where.id);
        if (row) Object.assign(row, data);
        persist();
        return row;
      },
    },
    routineSyncRecord: {
      findUnique: async ({ where }: any) => {
        const k = where.userId_entityType_clientId;
        return (
          state.routineSyncRecords.find(
            (r) =>
              r.userId === k.userId && r.entityType === k.entityType && r.clientId === k.clientId,
          ) ?? null
        );
      },
      upsert: async ({ where, update, create }: any) => {
        const k = where.userId_entityType_clientId;
        const idx = state.routineSyncRecords.findIndex(
          (r) =>
            r.userId === k.userId && r.entityType === k.entityType && r.clientId === k.clientId,
        );
        if (idx >= 0) {
          Object.assign(state.routineSyncRecords[idx], update, { updatedAt: new Date() });
          persist();
          return state.routineSyncRecords[idx];
        }
        const row = { id: nextId("syn"), updatedAt: new Date(), ...create };
        state.routineSyncRecords.push(row);
        persist();
        return row;
      },
      findMany: async ({ where }: any) =>
        state.routineSyncRecords.filter((r) => {
          if (r.userId !== where.userId) return false;
          if (where.updatedAt?.gt) {
            return new Date(r.updatedAt).getTime() > new Date(where.updatedAt.gt).getTime();
          }
          return true;
        }),
      deleteMany: async ({ where }: any) => {
        state.routineSyncRecords = state.routineSyncRecords.filter((r) => r.userId !== where.userId);
        persist();
        return { count: 1 };
      },
    },
    backupSnapshot: {
      create: async ({ data }: any) => {
        const row = { id: nextId("bak"), createdAt: new Date(), ...data };
        state.backupSnapshots.push(row);
        persist();
        return row;
      },
      findFirst: async ({ where }: any) =>
        state.backupSnapshots.filter((b) => b.userId === where.userId).pop() ?? null,
      deleteMany: async ({ where }: any) => {
        state.backupSnapshots = state.backupSnapshots.filter((b) => b.userId !== where.userId);
        persist();
        return { count: 1 };
      },
    },
    notificationRecord: {
      create: async ({ data }: any) => {
        const row = { id: nextId("ntf"), readAt: null, createdAt: new Date(), ...data };
        state.notificationRecords.unshift(row);
        persist();
        return row;
      },
      findMany: async ({ where }: any) =>
        state.notificationRecords.filter((n) => n.userId === where.userId),
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const n of state.notificationRecords) {
          if ((!where.id || n.id === where.id) && n.userId === where.userId) {
            Object.assign(n, data);
            count++;
          }
        }
        persist();
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        state.notificationRecords = state.notificationRecords.filter((n) => n.userId !== where.userId);
        persist();
        return { count: 1 };
      },
    },
    device: {
      findMany: async ({ where, select }: any) =>
        state.devices
          .filter((d) => d.userId === where.userId && (!where.platform || d.platform === where.platform))
          .map((d) => applySelect(d, select)),
      upsert: async ({ where, update, create }: any) => {
        const idx = state.devices.findIndex(
          (d) =>
            d.userId === where.userId_pushToken.userId &&
            d.pushToken === where.userId_pushToken.pushToken,
        );
        if (idx >= 0) {
          Object.assign(state.devices[idx], update);
          persist();
          return state.devices[idx];
        }
        const row = { id: nextId("dev"), createdAt: new Date(), ...create };
        state.devices.push(row);
        persist();
        return row;
      },
      deleteMany: async ({ where }: any) => {
        const before = state.devices.length;
        state.devices = state.devices.filter((d) => d.userId !== where.userId);
        persist();
        return { count: before - state.devices.length };
      },
    },
    emailMessage: {
      findMany: async ({ where }: any) =>
        state.emailMessages.filter((e) => {
          if (e.userId !== where.userId) return false;
          if (where.receivedAt?.gte) {
            return new Date(e.receivedAt).getTime() >= new Date(where.receivedAt.gte).getTime();
          }
          return true;
        }),
      deleteMany: async ({ where }: any) => {
        state.emailMessages = state.emailMessages.filter((e) => e.userId !== where.userId);
        persist();
        return { count: 1 };
      },
    },
    emailCategory: {
      findMany: async ({ where }: any) =>
        state.emailCategories.filter(
          (c) =>
            c.userId === where.userId &&
            (where.mergedIntoId === undefined || c.mergedIntoId === where.mergedIntoId),
        ),
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const c of state.emailCategories) {
          if ((!where?.id || c.id === where.id) && (!where?.userId || c.userId === where.userId)) {
            Object.assign(c, data);
            count++;
          }
        }
        persist();
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        state.emailCategories = state.emailCategories.filter((c) => c.userId !== where.userId);
        persist();
        return { count: 1 };
      },
    },
    connectedAccount: {
      findFirst: async ({ where, select }: any) => {
        const row = state.connectedAccounts.find((a) => a.userId === where.userId) ?? null;
        if (!row) return null;
        if (select) return applySelect(row, select);
        const { tokenCipher: _hidden, ...safe } = row;
        return safe;
      },
      create: async ({ data, select }: any) => {
        const row = { id: nextId("acc"), createdAt: new Date(), lastSyncedAt: null, ...data };
        state.connectedAccounts.push(row);
        persist();
        if (select) return applySelect(row, select);
        const { tokenCipher: _hidden, ...safe } = row;
        return safe;
      },
      deleteMany: async ({ where }: any) => {
        state.connectedAccounts = state.connectedAccounts.filter(
          (a) => a.userId !== where.userId && (!where.id || a.id !== where.id),
        );
        persist();
        return { count: 1 };
      },
    },
    adherenceEvent: {
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const e of state.adherenceEvents) {
          if ((!where?.id || e.id === where.id) && (!where?.userId || e.userId === where.userId)) {
            Object.assign(e, data);
            count++;
          }
        }
        persist();
        return { count: count || 1 };
      },
    },
    phoneOtpChallenge: {
      create: async ({ data }: any) => {
        const row = { id: nextId("otp"), attempts: 0, consumedAt: null, createdAt: new Date(), ...data };
        state.phoneOtpChallenges.push(row);
        persist();
        return row;
      },
      findFirst: async ({ where }: any) =>
        state.phoneOtpChallenges
          .filter(
            (c) =>
              c.phoneNumber === where.phoneNumber &&
              c.consumedAt === null &&
              new Date(c.expiresAt).getTime() > Date.now(),
          )
          .pop() ?? null,
      update: async ({ where, data }: any) => {
        const row = state.phoneOtpChallenges.find((c) => c.id === where.id);
        if (row) Object.assign(row, data);
        persist();
        return row;
      },
    },
    emailVerificationChallenge: {
      create: async ({ data }: any) => {
        const row = { id: nextId("evc"), attempts: 0, consumedAt: null, createdAt: new Date(), ...data };
        state.emailVerificationChallenges.push(row);
        persist();
        return row;
      },
      findFirst: async ({ where }: any) =>
        state.emailVerificationChallenges
          .filter((c) => {
            if (where?.email && c.email !== where.email) return false;
            if (where?.codeHash && c.codeHash !== where.codeHash) return false;
            if (where?.tokenHash && c.tokenHash !== where.tokenHash) return false;
            if (where?.consumedAt === null && c.consumedAt !== null) return false;
            if (where?.expiresAt?.gt && new Date(c.expiresAt).getTime() <= new Date(where.expiresAt.gt).getTime()) {
              return false;
            }
            return true;
          })
          .pop() ?? null,
      update: async ({ where, data }: any) => {
        const row = state.emailVerificationChallenges.find((c) => c.id === where.id);
        if (row) Object.assign(row, data);
        persist();
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const c of state.emailVerificationChallenges) {
          if ((!where?.email || c.email === where.email) && (where?.consumedAt === undefined || c.consumedAt === where.consumedAt)) {
            Object.assign(c, data);
            count++;
          }
        }
        persist();
        return { count };
      },
    },
    mobileSmsDispatch: {
      create: async ({ data }: any) => {
        const row = { id: nextId("sms"), createdAt: new Date(), ...data };
        state.mobileSmsDispatches.push(row);
        persist();
        return row;
      },
      deleteMany: async ({ where }: any) => {
        const before = state.mobileSmsDispatches.length;
        state.mobileSmsDispatches = state.mobileSmsDispatches.filter(
          (m) => m.userId !== where.userId,
        );
        persist();
        return { count: before - state.mobileSmsDispatches.length };
      },
    },
  };
}
