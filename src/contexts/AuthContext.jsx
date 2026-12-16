// ============================================
// AuthContext.jsx - Firebase Auth + live subscription state
//
// Visitors can self-register. A new users/{uid} document always starts
// with approval: 'pending'; only the site owner can change it to
// 'approved' or 'rejected' (Firestore Console or admin/add-member.js).
// Until approved, the person is signed in but only sees My Account.
//
// Accounts created by the owner in the Firebase Console have no
// users/{uid} document yet. ensureProfile() creates it on the first
// successful sign-in.
//
// Exposes:
//   user            Firebase Auth user object (or null)
//   profile         users/{uid} document
//   subscription    subscriptions/{uid} document
//   isActive        true when the subscription is live
//   approval        'pending' | 'approved' | 'rejected' (null when signed out)
//   isApproved      true when the owner approved this account and its full
//                   plan (users/{uid}.planExpiresAt, if any) hasn't ended
//   isPlanExpired   true when the plan ended - My Account offers a renewal
//   loading         true until BOTH auth and the subscription resolve
//
// IMPORTANT: isActive is a UI convenience only. The real gate is the
// Firestore security rules - never rely on this flag for anything secret.
// ============================================
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { apiUrl } from '../utils/apiUrl';

const AuthContext = createContext(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      user: null,
      profile: null,
      subscription: null,
      isActive: false,
      approval: null,
      isApproved: false,
      loading: true,
    };
  }
  return ctx;
};

// Name to greet someone with - never the full email. Accounts without a saved
// name (e.g. older email sign-ups) get the part before the @, capitalised:
// "ofer.waron@gmail.com" -> "Ofer Waron"
export const getUserName = (profile, user) => {
  const name = (profile?.displayName || user?.displayName || '').trim();
  if (name) return name;
  const local = (user?.email || '').split('@')[0];
  const words = local.split(/[._\-+]+/).filter((w) => /[a-z]/i.test(w));
  return words.length
    ? words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
    : 'Member';
};

// ---- one device at a time (optional) --------------------------
// When siteData/adminData.singleSession is true (set by hand in the Firebase
// Console), each sign-in writes a new users/{uid}.sessionId and any other
// device still signed in to the same account is signed out. Off by default.
const SESSION_KEY = (uid) => `sessionId:${uid}`;
const SIGNED_OUT_ELSEWHERE_KEY = 'signedOutElsewhere';
const SESSION_GRACE_MS = 15000; // ignore stale snapshots right after claiming
const memorySessions = {}; // fallback where localStorage is blocked

const readSession = (uid) => {
  try {
    return localStorage.getItem(SESSION_KEY(uid)) || memorySessions[uid] || null;
  } catch {
    return memorySessions[uid] || null;
  }
};
const writeSession = (uid, id) => {
  memorySessions[uid] = id;
  try {
    if (id) localStorage.setItem(SESSION_KEY(uid), id);
    else localStorage.removeItem(SESSION_KEY(uid));
  } catch {
    /* private mode - kept in memory until reload */
  }
};
const newSessionId = () =>
  (window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// Login page shows "signed in on another device" once after a kick-out
export const takeSignedOutElsewhere = () => {
  try {
    const flag = sessionStorage.getItem(SIGNED_OUT_ELSEWHERE_KEY);
    sessionStorage.removeItem(SIGNED_OUT_ELSEWHERE_KEY);
    return Boolean(flag);
  } catch {
    return false;
  }
};

// Name / phone / date of birth typed into the register form, picked up by ensureProfile
// when the new account's auth state fires (so only one place creates the doc).
let pendingRegistration = null;

// Create users/{uid} the first time an account signs in (or registers).
// Never touches subscriptions/{uid} - clients cannot write entitlements,
// and approval always starts as 'pending' (enforced by the rules).
const ensureProfile = async (fbUser) => {
  try {
    const ref = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      const reg = pendingRegistration || {};
      pendingRegistration = null;
      await setDoc(ref, {
        email: fbUser.email,
        displayName: reg.displayName || fbUser.displayName || '',
        whatsapp: '',
        phone: reg.phone || '',
        dateOfBirth: reg.dateOfBirth || '',
        approval: 'pending',
        locale: 'en',
        tvUsername: '',
        tvAccessRequestedAt: null,
        createdAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, { lastSeenAt: serverTimestamp() });
    }
    return true;
  } catch (err) {
    // Non-fatal: the person stays signed in, but without a profile row
    // they are treated as not approved until this succeeds.
    console.warn('Could not sync profile document');
    return false;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [dataResolved, setDataResolved] = useState(false);
  const [profileResolved, setProfileResolved] = useState(false);
  const freshSignIn = useRef(false);

  useEffect(() => {
    let unsubProfile = () => {};
    let unsubSub = () => {};

    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      unsubProfile();
      unsubSub();

      setUser(fbUser);
      setAuthResolved(true);

      if (!fbUser) {
        setProfile(null);
        setSubscription(null);
        setDataResolved(true);
        setProfileResolved(true);
        return;
      }

      setDataResolved(false);
      setProfileResolved(false);
      // If the doc could not be written, stop waiting for it (the account is
      // then treated as not approved)
      ensureProfile(fbUser).then((ok) => {
        if (!ok) setProfileResolved(true);
      });

      // users/{uid} - stays unresolved until the doc exists (ensureProfile
      // creates it), so approval is never guessed from a missing doc
      unsubProfile = onSnapshot(
        doc(db, 'users', fbUser.uid),
        (snap) => {
          setProfile(snap.exists() ? { id: snap.id, ...snap.data() } : null);
          if (snap.exists()) setProfileResolved(true);
        },
        () => {
          setProfile(null);
          setProfileResolved(true);
        }
      );

      // subscriptions/{uid} - created by the owner, read-only here
      unsubSub = onSnapshot(
        doc(db, 'subscriptions', fbUser.uid),
        (snap) => {
          setSubscription(snap.exists() ? { id: snap.id, ...snap.data() } : null);
          setDataResolved(true);
        },
        () => {
          setSubscription(null);
          setDataResolved(true);
        }
      );
    });

    return () => {
      unsubAuth();
      unsubProfile();
      unsubSub();
    };
  }, []);

  // ---- actions -------------------------------------------------

  // A fresh sign-in always claims a new session (one device at a time).
  // Flagged before signing in, so the session check never compares an old id.
  const login = async (email, password) => {
    freshSignIn.current = true;
    try {
      return await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      freshSignIn.current = false;
      throw err;
    }
  };

  const register = async ({ name, phone, dateOfBirth, email, password }) => {
    pendingRegistration = { displayName: name.trim(), phone, dateOfBirth };
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
      // Confirm the email address - shown on My Account and on the owner's
      // approve / reject page. Not fatal if it fails (resend from My Account).
      sendEmailVerification(cred.user).catch(() => {});
      return cred;
    } catch (err) {
      pendingRegistration = null;
      throw err;
    }
  };

  const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim());

  const resendVerification = () =>
    auth.currentUser ? sendEmailVerification(auth.currentUser) : Promise.resolve();

  // After clicking the link in the email: refresh so emailVerified updates
  const [, setVerifiedTick] = useState(0);
  const refreshEmailVerified = async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setVerifiedTick((n) => n + 1);
    return auth.currentUser.emailVerified;
  };

  const logout = () => {
    if (auth.currentUser) writeSession(auth.currentUser.uid, null);
    return signOut(auth);
  };

  // Permanently delete the signed-in account (/delete-account page).
  // Confirms the password first - the server only accepts a sign-in from
  // the last 10 minutes - then /api/delete-account removes the profile,
  // subscription and login, and this device signs out.
  const deleteAccount = async (password) => {
    const current = auth.currentUser;
    if (!current) throw new Error('Please sign in first.');
    await reauthenticateWithCredential(current, EmailAuthProvider.credential(current.email, password));
    const idToken = await current.getIdToken(true);
    const response = await fetch(apiUrl('/api/delete-account'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'Could not delete the account. Please try again.');
    }
    writeSession(current.uid, null);
    await signOut(auth).catch(() => {});
  };

  // ---- one device at a time ------------------------------------
  const [singleSession, setSingleSession] = useState(false);
  const claimedAt = useRef(0);

  useEffect(
    () =>
      onSnapshot(
        doc(db, 'siteData', 'adminData'),
        (snap) => setSingleSession(snap.get('singleSession') === true),
        () => setSingleSession(false)
      ),
    []
  );

  useEffect(() => {
    if (!singleSession || !user || !profile) return;
    if (freshSignIn.current) {
      freshSignIn.current = false;
      writeSession(user.uid, null);
    }
    const mine = readSession(user.uid);

    // No session on this device yet (just signed in / registered, or the
    // setting was just turned on) - claim the account for this device
    if (!mine) {
      const id = newSessionId();
      writeSession(user.uid, id);
      claimedAt.current = Date.now();
      updateDoc(doc(db, 'users', user.uid), { sessionId: id, sessionAt: serverTimestamp() })
        .catch(() => {});
      return;
    }

    // Owner-provisioned / older profile without a session yet - adopt ours
    if (!profile.sessionId) {
      updateDoc(doc(db, 'users', user.uid), { sessionId: mine, sessionAt: serverTimestamp() })
        .catch(() => {});
      return;
    }

    // Someone signed in to this account on another device - sign out here
    if (profile.sessionId !== mine && Date.now() - claimedAt.current > SESSION_GRACE_MS) {
      writeSession(user.uid, null);
      try {
        sessionStorage.setItem(SIGNED_OUT_ELSEWHERE_KEY, '1');
      } catch {
        /* message just won't show */
      }
      signOut(auth);
    }
  }, [singleSession, user, profile]);

  // ---- full plan end -------------------------------------------
  // Locks the member areas the moment the plan ends, even with the page
  // left open. Missing planExpiresAt = member from before the plan, no end.
  // Checked every minute: one long timer would be off after the phone sleeps
  // (and browsers can't time more than ~24 days).
  const planEndsAt = profile?.planExpiresAt?.toMillis?.() ?? null;
  const [, setPlanTick] = useState(false);
  const planEnded = planEndsAt !== null && planEndsAt <= Date.now();

  useEffect(() => {
    if (planEndsAt === null) return undefined;
    const check = () => setPlanTick(planEndsAt <= Date.now());
    check();
    const timer = setInterval(check, 60000);
    return () => clearInterval(timer);
  }, [planEndsAt]);

  // ---- derived -------------------------------------------------

  const expiresAt = subscription?.expiresAt?.toDate
    ? subscription.expiresAt.toDate()
    : null;

  const isActive = Boolean(
    expiresAt &&
      expiresAt > new Date() &&
      ['trial', 'active'].includes(subscription?.status)
  );

  // Profiles created before registration existed have no approval field -
  // those were owner-provisioned members, so they count as approved.
  const approval = profile ? profile.approval || 'approved' : null;
  const isApproved = approval === 'approved' && !planEnded;

  const value = {
    user,
    profile,
    subscription,
    expiresAt,
    isActive,
    approval,
    isApproved,
    isPlanExpired: approval === 'approved' && planEnded,
    loading: !authResolved || !dataResolved || !profileResolved,
    login,
    register,
    resetPassword,
    resendVerification,
    refreshEmailVerified,
    emailVerified: Boolean(user?.emailVerified),
    logout,
    deleteAccount,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthContext;
