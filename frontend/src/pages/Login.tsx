import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("teacher@ewd.edu");
  const [password, setPassword] = useState("Teacher@123");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-navy p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-sm font-semibold">EW</div>
          <div>
            <p className="font-semibold">Early Warning</p>
            <p className="text-sm text-slate-300">At-risk learners</p>
          </div>
        </div>
        <div className="max-w-md">
          <h1 className="text-4xl font-semibold leading-tight">See the slide before the final exam.</h1>
          <p className="mt-4 text-sm leading-7 text-slate-300">
            Attendance, missing work, and recent tests are scored in the open. Teachers can read why a student was flagged, offer support, and look at what changed afterwards.
          </p>
          <ol className="mt-8 space-y-3 text-sm text-slate-200">
            <li>1. A four-week window produces a score from 0 to 100.</li>
            <li>2. The score explains itself. It is not a prediction of failure.</li>
            <li>3. Support is recorded, then compared with later weeks.</li>
          </ol>
        </div>
        <p className="text-xs text-slate-400">Staff access only. Do not show risk labels to students.</p>
      </section>
      <section className="flex items-center justify-center px-6 py-16">
        <form className="w-full max-w-sm" onSubmit={(event) => void submit(event)}>
          <h2 className="text-2xl font-semibold text-ink">Sign in</h2>
          <p className="mt-2 text-sm text-slate-500">Use a staff account. The demo passwords are on this screen so the walkthrough can start immediately.</p>
          <label className="mt-6 grid gap-1 text-sm">
            Email
            <input className="field" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="mt-3 grid gap-1 text-sm">
            Password
            <input className="field" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
          <Button className="mt-5 w-full" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
          <div className="mt-6 grid gap-2">
            <button type="button" className="rounded-xl border border-slate-200 px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => { setEmail("teacher@ewd.edu"); setPassword("Teacher@123"); }}>
              <span className="font-medium">Teacher</span>
              <span className="mt-0.5 block text-xs text-slate-500">teacher@ewd.edu · Teacher@123</span>
            </button>
            <button type="button" className="rounded-xl border border-slate-200 px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => { setEmail("admin@ewd.edu"); setPassword("Admin@123"); }}>
              <span className="font-medium">Administrator</span>
              <span className="mt-0.5 block text-xs text-slate-500">admin@ewd.edu · Admin@123</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
