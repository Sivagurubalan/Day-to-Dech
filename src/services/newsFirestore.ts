import {getApps, initializeApp} from 'firebase/app';
import {getAuth} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  NewsInterestProfile,
  NewsLocationPrefs,
  NewsSearchScope,
  SmartNewsArticle,
} from '../shared/newsTypes';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const databaseId =
  (firebaseConfig as {firestoreDatabaseId?: string}).firestoreDatabaseId || '(default)';
export const newsDb = getFirestore(app, databaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testNewsFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(newsDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testNewsFirestoreConnection();

function activeVerifiedUid(): string | null {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  return user.uid;
}

export async function syncLocationPrefsToFirestore(prefs: NewsLocationPrefs): Promise<void> {
  const uid = activeVerifiedUid();
  if (!uid) return;
  const path = `users/${uid}/newsLocation/default`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      mode: prefs.mode,
      permissionStatus: prefs.permissionStatus,
      radiusKm: Math.min(500, Math.max(10, Math.round(prefs.radiusKm || 100))),
      updatedAt: serverTimestamp(),
    };
    if (prefs.city) payload.city = prefs.city.slice(0, 120);
    if (prefs.district) payload.district = prefs.district.slice(0, 120);
    if (prefs.state) payload.state = prefs.state.slice(0, 120);
    if (prefs.country) payload.country = prefs.country.slice(0, 120);
    if (prefs.countryCode) payload.countryCode = prefs.countryCode.slice(0, 8);
    if (typeof prefs.latitude === 'number' && Number.isFinite(prefs.latitude)) {
      payload.latitude = prefs.latitude;
    }
    if (typeof prefs.longitude === 'number' && Number.isFinite(prefs.longitude)) {
      payload.longitude = prefs.longitude;
    }
    await setDoc(doc(newsDb, 'users', uid, 'newsLocation', 'default'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncInterestsToFirestore(profile: NewsInterestProfile): Promise<void> {
  const uid = activeVerifiedUid();
  if (!uid) return;
  const path = `users/${uid}/newsInterests/default`;
  try {
    await setDoc(doc(newsDb, 'users', uid, 'newsInterests', 'default'), {
      ownerId: uid,
      preferredCategories: profile.preferredCategories.slice(0, 17),
      followedTopics: profile.followedTopics.slice(0, 25).map((t) => t.slice(0, 120)),
      followedLocations: profile.followedLocations.slice(0, 15).map((l) => l.slice(0, 120)),
      notificationFrequency: profile.notificationFrequency,
      notifyCategories: profile.notifyCategories.slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSavedArticleToFirestore(
  article: SmartNewsArticle,
  saved: boolean,
): Promise<void> {
  const uid = activeVerifiedUid();
  if (!uid) return;
  const safeId = article.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/savedNewsArticles/${safeId}`;
  try {
    const ref = doc(newsDb, 'users', uid, 'savedNewsArticles', safeId);
    if (!saved) {
      await deleteDoc(ref);
      return;
    }
    if (!/^https?:\/\//.test(article.url)) return;
    await setDoc(ref, {
      ownerId: uid,
      articleId: safeId,
      title: article.title.slice(0, 360),
      summary: (article.summary || article.rawSnippet || '').slice(0, 800),
      url: article.url.slice(0, 600),
      source: article.sourceName.slice(0, 120),
      categoryKey: article.categoryKey.slice(0, 40),
      publishedAt: (article.publishedAt || '').slice(0, 64),
      eventLocationLabel: (article.eventLocationLabel || '').slice(0, 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, saved ? OperationType.CREATE : OperationType.DELETE, path);
  }
}

export async function recordSearchHistoryToFirestore(
  queryText: string,
  scope: NewsSearchScope,
): Promise<void> {
  const uid = activeVerifiedUid();
  if (!uid || !queryText.trim()) return;
  const path = `users/${uid}/newsSearchHistory`;
  try {
    await addDoc(collection(newsDb, 'users', uid, 'newsSearchHistory'), {
      ownerId: uid,
      queryText: queryText.trim().slice(0, 160),
      scope,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearSearchHistoryInFirestore(): Promise<void> {
  const uid = activeVerifiedUid();
  if (!uid) return;
  const path = `users/${uid}/newsSearchHistory`;
  try {
    const snap = await getDocs(
      query(collection(newsDb, 'users', uid, 'newsSearchHistory'), where('ownerId', '==', uid), limit(50)),
    );
    if (snap.empty) return;
    const batch = writeBatch(newsDb);
    snap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markNewsNotificationReadInFirestore(
  notificationId: string,
): Promise<void> {
  const uid = activeVerifiedUid();
  if (!uid) return;
  const safeId = notificationId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/newsNotifications/${safeId}`;
  try {
    await updateDoc(doc(newsDb, 'users', uid, 'newsNotifications', safeId), {read: true});
  } catch (error) {
    // Ignore if notification exists only in SQLite cache
    void error;
  }
}
