import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getRuntimeConfig } from './api';

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

export async function getFirebaseClient(): Promise<{
  app: FirebaseApp;
  auth: Auth;
  googleProvider: GoogleAuthProvider;
}> {
  if (!cachedApp) {
    const { firebase } = await getRuntimeConfig();
    if (!firebase?.apiKey || !firebase?.projectId) {
      throw new Error('Firebase configuration is missing from environment.');
    }
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebase);
    if (typeof window !== 'undefined') {
      isSupported()
        .then((supported) => {
          if (supported && cachedApp) getAnalytics(cachedApp);
        })
        .catch(() => {});
    }
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  const googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  return { app: cachedApp, auth: cachedAuth, googleProvider };
}
