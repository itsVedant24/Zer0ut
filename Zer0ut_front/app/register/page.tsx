"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button, Card, Input } from "@/components/ui";
import { apiFetch, ApiClientError, setAuthToken } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = "Full name must be at least 2 characters";
    if (organizationName.trim().length < 2)
      nextErrors.organizationName = "Organization name must be at least 2 characters";
    if (!email.trim() || !email.includes("@")) nextErrors.email = "Enter a valid work email";
    if (password.length < 8) nextErrors.password = "Password must be at least 8 characters";

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setError("");
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string }>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          organizationName: organizationName.trim(),
          email: email.trim(),
          password,
        }),
      });
      if (data?.token) {
        setAuthToken(data.token);
      }
      toast({
        title: "Workspace created",
        description: `${organizationName.trim()} is ready`,
        variant: "success",
      });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Failed to create workspace";
      setError(msg);
      toast({ title: "Registration failed", description: msg, variant: "error" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#000000] px-4 py-12">
      <div className="mx-auto w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[#262626] bg-[#0a0a0a] font-mono text-sm font-bold text-white">
              z<span className="text-cyan-400">0</span>
            </span>
            <span className="text-xl font-bold tracking-tight text-white">
              zer<span className="text-cyan-400">0</span>ut
            </span>
          </Link>
          <h1 className="text-lg font-semibold text-white">Create your workspace</h1>
          <p className="text-xs text-zinc-400">
            Multi-tenant inventory ledger &amp; alerting in minutes
          </p>
        </div>

        <Card className="p-6 space-y-4">
          {error && (
            <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Full Name
              </label>
              <Input
                placeholder="Aarav Mehta"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {fieldErrors.name && (
                <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.name}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Organization Name
              </label>
              <Input
                placeholder="Deccan Supply Chain Pvt. Ltd."
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
              />
              {fieldErrors.organizationName && (
                <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.organizationName}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Work Email
              </label>
              <Input
                type="email"
                placeholder="aarav@company.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              {fieldErrors.email && (
                <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Password (min 8 chars)
              </label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  className="pr-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.password}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating workspace...
                </>
              ) : (
                <>
                  Create workspace
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>
        </Card>

        <p className="text-center text-xs text-zinc-400">
          Already have an account?{" "}
          <Link href="/login" className="text-cyan-400 hover:text-cyan-300 font-medium">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
