import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BarChart3, Cpu, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { api, ApiClientError } from '@/lib/apiClient';
import type { UserAccount } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ErrorBanner } from '@/components/ui/FeedbackStates';
import { BantlerLogo, BantlerMark } from '@/components/ui/BantlerLogo';
import { ThemeSwitcher } from '@/components/ui/ThemeSwitcher';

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
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<{ code?: string; message: string; fields?: Record<string, string> } | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode]);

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
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-4xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink-primary transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Bantler Overview
          </button>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-ink-muted hidden sm:inline">
              Simulated Paper-Trading Environment
            </span>
            <ThemeSwitcher compact />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 rounded-lg border border-border-strong bg-surface overflow-hidden shadow-xl">
          {/* Left Architectural Brand Panel (Desktop/Tablet) */}
          <div className="hidden md:flex md:col-span-5 flex-col justify-between border-r border-border bg-canvas/60 p-7">
            <div className="space-y-6">
              <BantlerLogo
                title="Bantler Markets"
                subtitle="Where Markets Meet Intelligence"
                size="md"
              />
              <div className="space-y-2">
                <h2 className="text-lg font-semibold tracking-tight leading-snug">
                  Institutional simulation built on real order-book mechanics.
                </h2>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Every account starts with $100,000.00 in synthetic virtual cash, backed by an append-only ledger and deterministic FIFO execution.
                </p>
              </div>
              <div className="space-y-3 pt-2 text-xs">
                <div className="flex items-start gap-2.5">
                  <Cpu className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-ink-primary">Interactive Supercharts</div>
                    <div className="text-ink-muted">Candles, Hollow &amp; Area views with SMA, EMA, and Bollinger overlays.</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <BarChart3 className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-ink-primary">Bantler Insights</div>
                    <div className="text-ink-muted">Real-time fill rates, execution slippage in bps, and exposure analysis.</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Lock className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-ink-primary">Cookie-Isolated Sessions</div>
                    <div className="text-ink-muted">HTTP-only HMAC-SHA256 cookies and CSRF enforcement.</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-ink-muted border-t border-border pt-4">
              Paper-trading simulation only. No live brokerage or real funds.
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="md:col-span-7 p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-lg font-semibold tracking-tight">
                  {mode === 'login' ? 'Sign in to Bantler Markets' : 'Create a simulated account'}
                </h1>
                <p className="text-xs text-ink-secondary mt-0.5">
                  {mode === 'login'
                    ? 'Access your Superchart workspace, open orders, and portfolio ledger.'
                    : 'Starts with $100,000.00 in synthetic paper-trading funds.'}
                </p>
              </div>
              <BantlerMark className="h-9 w-9 md:hidden" />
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

              <div className="relative">
                <Input
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={error?.fields?.password}
                  className="pr-9"
                />
                <button
                  type="button"
                  aria-label="Reveal or mask input"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-[30px] text-ink-muted hover:text-ink-primary p-1"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>

              {error && <ErrorBanner code={error.code} message={error.message} />}

              <Button type="submit" className="w-full" loading={authMutation.isPending}>
                {mode === 'login' ? 'Sign In' : 'Create Simulated Account'}
              </Button>
            </form>

            <div className="border-t border-border pt-4 space-y-2">
              {healthQuery.data?.demoAccountsEnabled ? (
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
              ) : (
                healthQuery.data &&
                mode === 'login' && (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-ink-muted">No demo account seeded in production.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setError(null);
                      }}
                      className="text-accent hover:underline font-medium"
                    >
                      Register Free Account
                    </button>
                  </div>
                )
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
    </div>
  );
}
