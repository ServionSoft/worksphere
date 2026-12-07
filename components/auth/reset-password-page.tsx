"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WorkSphereLogo } from "@/components/layout/logo";
import { passwordStrengthIssues } from "@/lib/developer-registration";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { toast } from "sonner";

export function ResetPasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const portalParam = searchParams.get("portal");
  const loginHref =
    portalParam === "admin" ||
    portalParam === "developer" ||
    portalParam === "client"
      ? `/login?portal=${portalParam}`
      : "/login";

  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      if (!isSupabaseConfigured()) {
        setError("Supabase is not configured.");
        setReady(true);
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setError("Unable to initialize Auth client.");
        setReady(true);
        return;
      }

      let { data } = await supabase.auth.getSession();
      if (cancelled) return;

      if (!data.session) {
        const code = searchParams.get("code");
        if (code) {
          const { data: exchanged, error: exchangeErr } =
            await supabase.auth.exchangeCodeForSession(code);
          if (cancelled) return;
          if (exchangeErr) {
            setError(exchangeErr.message);
            setReady(true);
            return;
          }
          data = { session: exchanged.session };
        }
      }

      if (!data.session) {
        await new Promise<void>((resolve) => {
          const timeout = window.setTimeout(() => resolve(), 1500);
          const {
            data: { subscription },
          } = supabase.auth.onAuthStateChange((_event, session) => {
            if (session) {
              window.clearTimeout(timeout);
              subscription.unsubscribe();
              resolve();
            }
          });
          window.setTimeout(() => subscription.unsubscribe(), 1600);
        });
        if (cancelled) return;
        const again = await supabase.auth.getSession();
        data = again.data;
      }

      setHasSession(Boolean(data.session));
      if (!data.session) {
        setError(
          "Password reset session not found. Open the link from your email again."
        );
      }
      setReady(true);
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const issues = passwordStrengthIssues(password);
    if (issues.length) {
      setError(`Password must include ${issues.join(", ")}.`);
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Auth client unavailable.");
      return;
    }
    setSubmitting(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(updateErr.message);
        return;
      }
      toast.success("Password updated — sign in with your new password");
      // End recovery session so GuestOnly / portal bootstrap don't auto-enter.
      await supabase.auth.signOut();
      router.replace(loginHref);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-svh bg-[radial-gradient(ellipse_at_top,_#eef2ff_0%,_#ffffff_50%,_#f8fafc_100%)]">
      <div className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center px-4 py-10">
        <div className="mb-6 flex flex-col items-center text-center">
          <WorkSphereLogo />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">
            Set a new password
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Choose a strong password for your WorkSphere account.
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
          {!ready ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Checking reset session…
            </div>
          ) : !hasSession ? (
            <div className="flex flex-col gap-3">
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {error ||
                  "Password reset session not found. Open the link from your email again."}
              </div>
              <Button
                variant="outline"
                render={<Link href="/login/forgot-password" />}
                nativeButton={false}
              >
                Request a new link
              </Button>
              <Button
                variant="ghost"
                render={<Link href={loginHref} />}
                nativeButton={false}
              >
                Back to sign in
              </Button>
            </div>
          ) : (
            <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="new-password" className="text-xs font-medium">
                  New password
                </label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    disabled={submitting}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
                    onClick={() => setShowPassword((v) => !v)}
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="confirm-password" className="text-xs font-medium">
                  Confirm password
                </label>
                <Input
                  id="confirm-password"
                  type={showPassword ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  disabled={submitting}
                />
              </div>
              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              ) : null}
              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="animate-spin" data-icon="inline-start" />
                    Saving…
                  </>
                ) : (
                  "Update password"
                )}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
