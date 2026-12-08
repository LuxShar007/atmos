import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  getFirebaseAuth,
  isFirebaseClientConfigured,
  refreshFirebaseUser,
  signOutFirebase,
} from "@/lib/firebaseClient";

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  configured: boolean;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  configured: false,
  getIdToken: async () => null,
  refreshUser: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isFirebaseClientConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(configured);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const getIdToken = async (forceRefresh = false) => {
    const auth = getFirebaseAuth();
    const cur = auth?.currentUser ?? user;
    if (!cur) return null;
    return cur.getIdToken(forceRefresh);
  };

  const refreshUser = async () => {
    const auth = getFirebaseAuth();
    const cur = auth?.currentUser ?? user;
    if (!cur) return;
    await refreshFirebaseUser(cur);
    // Trigger state update after reload
    setUser(auth?.currentUser ? ({ ...auth.currentUser } as User) : null);
  };

  const signOut = async () => {
    await signOutFirebase();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        configured,
        getIdToken,
        refreshUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
