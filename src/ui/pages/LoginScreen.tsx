import { useState } from 'react';
import { LogIn, LogOut, RotateCcw, ShieldAlert } from 'lucide-react';
import { storage } from '../../storage';
import { BubbleBackground } from '../components/widgets';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BubbleBackground />
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
        <div className="mb-6 flex items-center justify-center gap-3">
          <img src="./icon.svg" alt="" className="size-14 rounded-2xl shadow" />
          <span className="text-2xl font-extrabold">Schoonmaakschema</span>
        </div>
        <div className="card p-6">{children}</div>
      </main>
    </>
  );
}

export function LoginScreen({ onSignedIn }: { onSignedIn: (email: string) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Shell>
      <h1 className="mb-1 text-xl font-extrabold">Inloggen</h1>
      <p className="mb-4 text-sm text-ink-soft">Log in om jullie gedeelde schema te zien. Je blijft daarna ingelogd op dit apparaat.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await storage.auth!.signIn(email, password);
            onSignedIn(email.trim());
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
        className="space-y-3"
      >
        <div>
          <label className="label" htmlFor="login-email">
            E-mailadres
          </label>
          <input
            id="login-email"
            className="field"
            type="email"
            autoComplete="username"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="login-pw">
            Wachtwoord
          </label>
          <input
            id="login-pw"
            className="field"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={error ? 'login-error' : undefined}
          />
        </div>
        {error && (
          <p id="login-error" role="alert" className="text-sm font-bold text-red-800">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          <LogIn size={16} aria-hidden="true" /> {busy ? 'Bezig…' : 'Inloggen'}
        </button>
      </form>
    </Shell>
  );
}

export function AccessProblem({
  message,
  email,
  onRetry,
  onSignOut,
}: {
  message: string;
  email: string | null;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  return (
    <Shell>
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-1 shrink-0 text-red-800" aria-hidden="true" />
        <div>
          <h1 className="text-xl font-extrabold">Er ging iets mis</h1>
          <p role="alert" className="mt-1 text-ink-soft">
            {message}
          </p>
          {email && <p className="mt-2 text-sm text-ink-soft">Ingelogd als {email}.</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={onRetry}>
          <RotateCcw size={16} aria-hidden="true" /> Opnieuw proberen
        </button>
        <button type="button" className="btn-ghost" onClick={onSignOut}>
          <LogOut size={16} aria-hidden="true" /> Uitloggen
        </button>
      </div>
    </Shell>
  );
}
