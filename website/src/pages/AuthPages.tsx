import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck, User as UserIcon } from "lucide-react";
import { AtmosMark } from "@/components/AtmosMark";
import { useAuth } from "@/context/AuthContext";
import {
  mapFirebaseAuthError,
  resendVerificationEmail,
  sendResetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "@/lib/firebaseClient";
import type { WebsiteRoute } from "@/pages/HomePage";

interface AuthRouteProps {
  onNavigate: (route: WebsiteRoute) => void;
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
      />
    </svg>
  );
}

function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md py-4 sm:py-8">
      <div className="atmos-stage rounded-3xl p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <AtmosMark className="h-6 w-6 shrink-0" />
          <span className="text-xs font-semibold tracking-[0.16em] text-[#B8A9FF] uppercase">
            {eyebrow}
          </span>
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-white/65 sm:text-sm">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function LoginPage({ onNavigate }: AuthRouteProps) {
  const { configured } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await signInWithEmail(email, password);
      onNavigate(user.emailVerified ? "account" : "verify-email");
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setBusy(true);
    setError(null);
    try {
      const user = await signInWithGoogle();
      onNavigate(user.emailVerified ? "account" : "verify-email");
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Atmos Account"
      title="Sign in to Atmos"
      subtitle="Access your Atmos Peach license keys, registered Windows devices, and purchase history."
    >
      {!configured && (
        <div className="mb-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100">
          Firebase client configuration (`VITE_FIREBASE_*`) is pending in this environment.
        </div>
      )}

      <button
        type="button"
        disabled={!configured || busy}
        onClick={() => void handleGoogleLogin()}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <GoogleIcon />
        Continue with Google
      </button>

      <div className="my-5 flex items-center gap-3 text-[11px] text-white/40 uppercase">
        <div className="h-px flex-1 bg-white/10" />
        <span>or email</span>
        <div className="h-px flex-1 bg-white/10" />
      </div>

      <form onSubmit={(e) => void handleEmailLogin(e)} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium text-white/75">
            Email address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-white/35" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-white/14 bg-black/45 py-2.5 pr-4 pl-10 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#7C5CFF]"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="login-password" className="text-xs font-medium text-white/75">
              Password
            </label>
            <button
              type="button"
              onClick={() => onNavigate("forgot-password")}
              className="text-xs text-[#B8A9FF] hover:underline"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-white/35" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-white/14 bg-black/45 py-2.5 pr-10 pl-10 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#7C5CFF]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-2.5 right-3 text-white/45 hover:text-white"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={!configured || busy}
          className="w-full rounded-xl bg-[#7C5CFF] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-10px_rgba(124,92,255,0.7)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <div className="mt-6 border-t border-white/10 pt-4 text-center text-xs text-white/60">
        New to Atmos?{" "}
        <button
          type="button"
          onClick={() => onNavigate("signup")}
          className="font-medium text-[#B8A9FF] hover:underline"
        >
          Create an Atmos Account
        </button>
      </div>
    </AuthShell>
  );
}

export function SignupPage({ onNavigate }: AuthRouteProps) {
  const { configured } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signUpWithEmail(email, password, displayName);
      onNavigate("verify-email");
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignup = async () => {
    setBusy(true);
    setError(null);
    try {
      const user = await signInWithGoogle();
      onNavigate(user.emailVerified ? "account" : "verify-email");
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Atmos Account"
      title="Create your account"
      subtitle="A verified Atmos Account protects your Atmos Peach license keys and device activations."
    >
      <button
        type="button"
        disabled={!configured || busy}
        onClick={() => void handleGoogleSignup()}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <GoogleIcon />
        Continue with Google
      </button>

      <div className="my-5 flex items-center gap-3 text-[11px] text-white/40 uppercase">
        <div className="h-px flex-1 bg-white/10" />
        <span>or create with email</span>
        <div className="h-px flex-1 bg-white/10" />
      </div>

      <form onSubmit={(e) => void handleSignup(e)} className="space-y-4">
        <div>
          <label htmlFor="signup-name" className="mb-1.5 block text-xs font-medium text-white/75">
            Display name
          </label>
          <div className="relative">
            <UserIcon className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-white/35" />
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="w-full rounded-xl border border-white/14 bg-black/45 py-2.5 pr-4 pl-10 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#7C5CFF]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="signup-email" className="mb-1.5 block text-xs font-medium text-white/75">
            Email address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-white/35" />
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-white/14 bg-black/45 py-2.5 pr-4 pl-10 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#7C5CFF]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="signup-password" className="mb-1.5 block text-xs font-medium text-white/75">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-white/35" />
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl border border-white/14 bg-black/45 py-2.5 pr-10 pl-10 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#7C5CFF]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-2.5 right-3 text-white/45 hover:text-white"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={!configured || busy}
          className="w-full rounded-xl bg-[#7C5CFF] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-10px_rgba(124,92,255,0.7)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Creating account..." : "Create Account"}
        </button>
      </form>

      <div className="mt-6 border-t border-white/10 pt-4 text-center text-xs text-white/60">
        Already have an account?{" "}
        <button
          type="button"
          onClick={() => onNavigate("login")}
          className="font-medium text-[#B8A9FF] hover:underline"
        >
          Sign in
        </button>
      </div>
    </AuthShell>
  );
}

export function VerifyEmailPage({ onNavigate }: AuthRouteProps) {
  const { user, refreshUser, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleResend = async () => {
    if (!user) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await resendVerificationEmail(user);
      setMessage("Verification email sent. Check your inbox and spam folder.");
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    setError(null);
    try {
      await refreshUser();
      setMessage("Account status refreshed.");
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Email Verification"
      title="Verify your email address"
      subtitle="Atmos requires a verified email before purchasing Atmos Peach or accessing license keys."
    >
      {!user ? (
        <div className="space-y-4">
          <p className="text-xs text-white/70">Please sign in first to check or resend email verification.</p>
          <button
            type="button"
            onClick={() => onNavigate("login")}
            className="w-full rounded-xl bg-[#7C5CFF] px-4 py-2.5 text-sm font-semibold text-white"
          >
            Go to Sign In
          </button>
        </div>
      ) : user.emailVerified ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{user.email} is verified and ready.</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onNavigate("account")}
              className="rounded-xl bg-[#7C5CFF] px-4 py-2.5 text-xs font-semibold text-white"
            >
              Open Account
            </button>
            <button
              type="button"
              onClick={() => onNavigate("peach")}
              className="rounded-xl border border-white/15 bg-white/6 px-4 py-2.5 text-xs font-medium text-white hover:bg-white/12"
            >
              Go to Atmos Peach
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#B8A9FF]/30 bg-[#7C5CFF]/10 p-3.5 text-xs text-white/80">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B8A9FF]" />
            <span>
              We sent a verification link to <strong className="text-white">{user.email}</strong>. Click it, then refresh below.
            </span>
          </div>

          {message && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              {message}
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRefresh()}
            className="w-full rounded-xl bg-[#7C5CFF] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            I&apos;ve Verified — Refresh Status
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResend()}
            className="w-full rounded-xl border border-white/15 bg-white/6 px-4 py-2.5 text-xs font-medium text-white hover:bg-white/12 disabled:opacity-50"
          >
            Resend Verification Email
          </button>

          <button
            type="button"
            onClick={() => void signOut().then(() => onNavigate("login"))}
            className="w-full text-center text-xs text-white/50 hover:text-white"
          >
            Sign out
          </button>
        </div>
      )}
    </AuthShell>
  );
}

export function ForgotPasswordPage({ onNavigate }: AuthRouteProps) {
  const { configured } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await sendResetPasswordEmail(email);
      setSent(true);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Password Recovery"
      title="Reset your password"
      subtitle="Enter your Atmos Account email to receive a password reset link."
    >
      <form onSubmit={(e) => void handleReset(e)} className="space-y-4">
        <div>
          <label htmlFor="reset-email" className="mb-1.5 block text-xs font-medium text-white/75">
            Email address
          </label>
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-white/14 bg-black/45 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#7C5CFF]"
          />
        </div>

        {sent && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            If an account exists for that email, a password reset link has been sent.
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={!configured || busy}
          className="w-full rounded-xl bg-[#7C5CFF] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
        >
          {busy ? "Sending..." : "Send Reset Link"}
        </button>
      </form>

      <div className="mt-6 border-t border-white/10 pt-4 text-center text-xs text-white/60">
        Remembered your password?{" "}
        <button
          type="button"
          onClick={() => onNavigate("login")}
          className="font-medium text-[#B8A9FF] hover:underline"
        >
          Back to Sign In
        </button>
      </div>
    </AuthShell>
  );
}
