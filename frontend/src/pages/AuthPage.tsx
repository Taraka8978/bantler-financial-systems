import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { api, ApiClientError } from '@/lib/apiClient';
import type { UserAccount } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ErrorBanner } from '@/components/ui/FeedbackStates';

export function AuthPage({
  initialMode,
  onBack,
  onSuccess,
}: {
  initialMode: 'login' | 'register';
  onBack: () => void;
  onSuccess: (user: UserAccount) => void;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<{ code?: string; message: string; fields?: Record<string, string> } | null>(null);

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => api.getHealth(),
    staleTime: 60_000,
  });

  const authMutation = useMutation({
    mutationFn: async () => {
      if (mode === 'login') {
        return api.login({ email, password });
      }
      return api.register({ email, password, fullName });
    },
    onSuccess: (user) => {
      setError(null);
      queryClient.setQueryData(['me'], user);
      onSuccess(user);
    },
    onError: (err: unknown) => {
      if (err instanceof ApiClientError) {
        setError({ code: err.code, message: err.message, fields: err.fieldErrors });
      } else {
        setError({ message: 'Unable to reach authentication service.' });
      }
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    authMutation.mutate();
  };

  const fillLocalDemo = () => {
    setMode('login');
    setEmail('trader@bantler.local');
    setPassword('BantlerDemo!2026');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Bantler Overview
        </button>

        <div className="rounded-lg border border-border-strong bg-surface p-6 space-y-5 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-semibold tracking-tight">
                {mode === 'login' ? 'Sign in to Bantler Markets' : 'Create a simulated account'}
              </h1>
              <p className="text-xs text-ink-secondary mt-0.5">
                {mode === 'login'
                  ? 'Access your paper-trading workspace and portfolio ledger.'
                  : 'Starts with $100,000.00 in synthetic paper-trading funds.'}
              </p>
            </div>
            <div className="h-8 w-8 rounded-md border border-border-strong bg-surface-elevated flex items-center justify-center font-bold text-sm">
              B<span className="text-accent">.</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-md bg-canvas p-1 border border-border">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`h-8 rounded-sm text-xs font-medium transition-colors ${
                mode === 'login' ? 'bg-surface-elevated text-ink-primary' : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`h-8 rounded-sm text-xs font-medium transition-colors ${
                mode === 'register' ? 'bg-surface-elevated text-ink-primary' : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <Input
                label="Full Name"
                type="text"
                required
                minLength={2}
                placeholder="Jordan Vance"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                error={error?.fields?.fullName}
              />
            )}

            <Input
              label="Email Address"
              type="email"
              required
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={error?.fields?.email}
            />

            <Input
              label="Password"
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={error?.fields?.password}
            />

            {error && <ErrorBanner code={error.code} message={error.message} />}

            <Button type="submit" className="w-full" loading={authMutation.isPending}>
              {mode === 'login' ? 'Sign In' : 'Create Simulated Account'}
            </Button>
          </form>

          <div className="border-t border-border pt-4 space-y-2">
            {healthQuery.data?.demoAccountsEnabled && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-ink-muted">Local Dev Demo Account:</span>
                <button
                  type="button"
                  onClick={fillLocalDemo}
                  className="text-accent hover:underline font-medium"
                >
                  Fill Demo Trader Credentials
                </button>
              </div>
            )}
            <p className="text-[11px] text-ink-muted flex items-start gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-accent shrink-0 mt-0.5" />
              <span>
                Authenticated via HTTP-only signed session cookies (<code className="font-mono text-ink-secondary">SameSite=Lax</code>). Email verification and password recovery require an external mail provider (not configured in local mode).
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
