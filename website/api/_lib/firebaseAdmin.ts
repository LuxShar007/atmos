import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getHeader, type VercelRequestLike } from "./vercelTypes.js";

export interface FirebaseAdminEnv {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
  provider: string;
  createdAt: string | null;
}

export interface FirebaseTokenVerifier {
  verifyIdToken(idToken: string): Promise<VerifiedFirebaseUser | null>;
}

function resolveServiceAccount(env: FirebaseAdminEnv): {
  projectId: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const rawJson = env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      return null;
    }
  }
  const projectId = env.FIREBASE_PROJECT_ID?.trim() ?? "";
  const clientEmail = env.FIREBASE_CLIENT_EMAIL?.trim() ?? "";
  const privateKey = (env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n").trim();
  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }
  return { projectId, clientEmail, privateKey };
}

export function isFirebaseAdminConfigured(env: FirebaseAdminEnv): boolean {
  return resolveServiceAccount(env) !== null;
}

function getOrInitFirebaseAdminApp(env: FirebaseAdminEnv): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const sa = resolveServiceAccount(env);
  if (!sa) {
    throw new Error("Firebase Admin SDK credentials are not configured on the server.");
  }
  return initializeApp({
    credential: cert({
      projectId: sa.projectId,
      clientEmail: sa.clientEmail,
      privateKey: sa.privateKey,
    }),
  });
}

export function createFirebaseAdminVerifier(env: FirebaseAdminEnv): FirebaseTokenVerifier | null {
  if (!isFirebaseAdminConfigured(env)) return null;
  return {
    async verifyIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
      try {
        const app = getOrInitFirebaseAdminApp(env);
        const auth = getAuth(app);
        const decoded = await auth.verifyIdToken(idToken, true);
        const email = (decoded.email ?? "").trim().toLowerCase();
        if (!decoded.uid || !email) return null;
        let displayName: string | null =
          typeof decoded.name === "string" && decoded.name.trim() ? decoded.name.trim() : null;
        let createdAt: string | null = null;
        try {
          const userRecord = await auth.getUser(decoded.uid);
          if (!displayName && userRecord.displayName) {
            displayName = userRecord.displayName;
          }
          createdAt = userRecord.metadata?.creationTime ?? null;
        } catch {
          // Optional metadata lookup failure is non-fatal when ID token is verified
        }
        return {
          uid: decoded.uid,
          email,
          emailVerified: Boolean(decoded.email_verified),
          displayName,
          provider: decoded.firebase?.sign_in_provider ?? "password",
          createdAt,
        };
      } catch {
        return null;
      }
    },
  };
}

export function extractBearerToken(req: VercelRequestLike): string | null {
  const authHeader = getHeader(req.headers, "authorization").trim();
  if (!authHeader.toLowerCase().startsWith("bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}
