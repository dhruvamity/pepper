"use client";

import { useState } from "react";
import { GoogleMark } from "@/components/google-mark";
import { Logo } from "@/components/icons";
import { Button } from "@/components/kit/button";
import { Vinyl } from "@/components/kit/widgets/vinyl";
import { authErrorMessage, useAuth } from "@/lib/client/auth";
import { LAST_COVER } from "@/lib/client/last-cover";
import { useLocalSetting } from "@/lib/client/settings";
import { glowHue } from "@/lib/util";

const input = "field h-12 px-4 text-base";

export default function LoginPage() {
  const auth = useAuth();
  // The page and the record take the colour of the last cover played on this device.
  const [lastCover] = useLocalSetting<string>(LAST_COVER, "");
  const hue = glowHue(lastCover);
  const [mode, setMode] = useState<"welcome" | "login" | "signup" | "reset">("welcome");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const demo = auth.mode === "demo";

  const google = (
    <Button variant="ghost" size="lg" block disabled={busy} onClick={() => run(auth.signInWithGoogle)} icon={<GoogleMark />}>
      Continue with Google
    </Button>
  );

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-chrome text-essential">
      <div aria-hidden className="ow-glow" style={{ "--glow": hue, opacity: 0.36 } as React.CSSProperties} />
      <div aria-hidden className="ow-grain" />
      <main className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-end gap-2 px-6 pb-[max(32px,env(safe-area-inset-bottom))] pt-8 sm:justify-center lg:flex-row lg:gap-16">
        <Vinyl hue={hue} className="w-full max-w-[270px] sm:max-w-[330px] lg:max-w-[480px] lg:flex-1" />
      <div className="flex w-full max-w-sm flex-col lg:shrink-0">
        <div className="mb-8 mt-4 flex flex-col items-center text-center">
          <Logo className="text-[40px]" />
          <h1 className="text-balance mt-6 text-[30px] font-semibold leading-tight tracking-tight sm:text-4xl">Your music, everywhere.</h1>
        </div>

        {demo ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <label className="block text-sm font-semibold" htmlFor="demo-name">
              What should we call you?
            </label>
            <input id="demo-name" className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="nickname" />
            <Button variant="primary" size="lg" block disabled={busy || !name.trim()} onClick={() => run(() => auth.signInDemo(name.trim(), "admin"))}>
              Continue as admin
            </Button>
            <Button variant="ghost" size="lg" block disabled={busy || !name.trim()} onClick={() => run(() => auth.signInDemo(name.trim(), "listener"))}>
              Continue as listener
            </Button>
            <p className="pt-2 text-center text-xs leading-relaxed text-subdued">
              Local demo mode — no Firebase keys configured yet. Add them to <code className="meta text-essential">.env.local</code> to turn on real
              accounts (Google &amp; email).
            </p>
            {!auth.demoLogin && <p className="text-center text-xs text-danger">Demo login is disabled on this server.</p>}
          </form>
        ) : mode === "welcome" ? (
          <div className="space-y-3">
            <Button variant="primary" size="lg" block onClick={() => setMode("signup")}>
              Sign up free
            </Button>
            {google}
            <Button size="lg" block onClick={() => setMode("login")}>
              Log in
            </Button>
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (mode === "login") run(() => auth.signInWithEmail(email, password));
              else if (mode === "signup") run(() => auth.signUpWithEmail(name.trim() || email.split("@")[0], email, password));
              else
                run(async () => {
                  await auth.resetPassword(email);
                  setInfo("Check your inbox for a reset link.");
                });
            }}
          >
            <h2 className="pb-1 text-center text-xl font-semibold">{mode === "login" ? "Log in" : mode === "signup" ? "Sign up to start listening" : "Reset your password"}</h2>
            {mode === "signup" && <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" autoComplete="name" />}
            <input className={input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" aria-label="Email address" autoComplete="email" />
            {mode !== "reset" && (
              <input
                className={input}
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                aria-label="Password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
            )}
            <Button type="submit" variant="primary" size="lg" block disabled={busy}>
              {mode === "login" ? "Log in" : mode === "signup" ? "Sign up" : "Send reset link"}
            </Button>
            {google}
            <div className="flex justify-between gap-3 pt-1 text-sm text-subdued">
              <button type="button" className="hover:text-essential hover:underline" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
                {mode === "login" ? "Create an account" : "I already have an account"}
              </button>
              {mode === "login" && (
                <button type="button" className="hover:text-essential hover:underline" onClick={() => setMode("reset")}>
                  Forgot password?
                </button>
              )}
            </div>
          </form>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-control bg-danger/15 px-3 py-2 text-center text-sm text-danger">
            {error}
          </p>
        )}
        {info && <p className="mt-4 text-center text-sm text-accent">{info}</p>}
      </div>
      </main>
    </div>
  );
}
