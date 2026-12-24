import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiClientError } from '@/lib/apiClient';
import { formatTimestamp } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import type { UserAccount } from '@/types/api';
import { Badge, simulatorStatusTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ThemeSwitcher } from '@/components/ui/ThemeSwitcher';
import { useToast } from '@/components/ui/ToastProvider';

export function SettingsPage({
  user,
  onUserUpdated,
}: {
  user: UserAccount;
  onUserUpdated: (user: UserAccount) => void;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const { preference, resolvedTheme } = useTheme();
  const [fullName, setFullName] = useState(user.fullName);

  const simQuery = useQuery({
    queryKey: ['simulator-status'],
    queryFn: () => api.getSimulatorStatus(),
    refetchInterval: 4000,
  });

  const profileMutation = useMutation({
    mutationFn: () => api.updateProfile({ fullName }),
    onSuccess: (updated) => {
      onUserUpdated(updated);
      pushToast({ tone: 'success', title: 'Profile Updated', description: 'Display name saved.' });
    },
    onError: (err: unknown) => {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to update profile.';
      pushToast({ tone: 'error', title: 'Update Failed', description: msg });
    },
  });

  const simMutation = useMutation({
    mutationFn: (action: string) => api.controlSimulator({ action }),
    onSuccess: (status) => {
      void queryClient.invalidateQueries({ queryKey: ['simulator-status'] });
      void queryClient.invalidateQueries({ queryKey: ['instruments'] });
      pushToast({
        tone: 'info',
        title: `Simulator ${status.status}`,
        description: `Tick #${status.tickCount} • Seed ${status.seed}`,
      });
    },
    onError: (err: unknown) => {
      const msg = err instanceof ApiClientError ? err.message : 'Simulator command failed.';
      pushToast({ tone: 'error', title: 'Simulator Control Denied', description: msg });
    },
  });

  const isAdmin = user.role.toUpperCase() === 'ADMIN';
  const sim = simQuery.data;

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Account &amp; Platform Settings</h1>
        <p className="text-xs text-ink-secondary">
          Manage your profile details, theme appearance, and simulation environment parameters.
        </p>
      </div>

      <Card title="Appearance & Theme" subtitle="Matches your system preference by default (Light White / Obsidian Dark)">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-ink-secondary">
            Active mode:{' '}
            <span className="font-semibold text-ink-primary capitalize">{preference}</span>
            {preference === 'system' && (
              <span className="text-ink-muted"> (currently {resolvedTheme})</span>
            )}
          </div>
          <ThemeSwitcher />
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card title="Profile & Account">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              profileMutation.mutate();
            }}
            className="space-y-3.5"
          >
            <Input label="Email Address" value={user.email} disabled />
            <Input
              label="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              minLength={2}
              required
            />
            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div className="rounded-sm border border-border bg-canvas px-3 py-2">
                <div className="text-[10px] uppercase text-ink-muted">Account Code</div>
                <div className="font-mono font-semibold mt-0.5">{user.accountCode}</div>
              </div>
              <div className="rounded-sm border border-border bg-canvas px-3 py-2">
                <div className="text-[10px] uppercase text-ink-muted">Role</div>
                <div className="font-mono font-semibold mt-0.5">{user.role}</div>
              </div>
            </div>
            <Button type="submit" loading={profileMutation.isPending}>
              Save Profile
            </Button>
          </form>
        </Card>

        <Card title="Market Simulator Telemetry" subtitle="Seeded deterministic synthetic feed">
          {sim ? (
            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">Current Status</span>
                <Badge tone={simulatorStatusTone(sim.status)}>{sim.status}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-sm border border-border bg-canvas px-3 py-2">
                  <div className="text-[10px] uppercase text-ink-muted">Deterministic Seed</div>
                  <div className="font-mono mt-0.5">{sim.seed}</div>
                </div>
                <div className="rounded-sm border border-border bg-canvas px-3 py-2">
                  <div className="text-[10px] uppercase text-ink-muted">Tick Count</div>
                  <div className="font-mono mt-0.5">{sim.tickCount}</div>
                </div>
                <div className="rounded-sm border border-border bg-canvas px-3 py-2">
                  <div className="text-[10px] uppercase text-ink-muted">Volatility Multiplier</div>
                  <div className="font-mono mt-0.5">{sim.volatilityMultiplier}x</div>
                </div>
                <div className="rounded-sm border border-border bg-canvas px-3 py-2">
                  <div className="text-[10px] uppercase text-ink-muted">Last Tick</div>
                  <div className="font-mono mt-0.5">{formatTimestamp(sim.lastTickAt)}</div>
                </div>
              </div>

              {isAdmin ? (
                <div className="border-t border-border pt-3 space-y-2">
                  <div className="text-[11px] font-medium text-ink-secondary">Administrator Simulation Controls</div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => simMutation.mutate('START')} loading={simMutation.isPending}>
                      Start / Resume
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => simMutation.mutate('PAUSE')} loading={simMutation.isPending}>
                      Pause
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => simMutation.mutate('STEP')} loading={simMutation.isPending}>
                      Step 1 Tick
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => simMutation.mutate('STOP')} loading={simMutation.isPending}>
                      Stop
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-ink-muted border-t border-border pt-2.5">
                  Simulator start/pause/reset controls are restricted to `ADMIN` accounts.
                </p>
              )}
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
