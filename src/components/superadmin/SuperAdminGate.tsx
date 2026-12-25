import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import {
  fetchSuperAdminVaultStatus,
  initializeSuperAdminVault,
  verifySuperAdminVault,
} from '../../lib/firestore-service';
import { signOutWorkspace } from '../../lib/google-workspace';
import { SUPER_ADMIN_EMAIL } from '../../lib/platform-logic';
import { useAppRouter } from '../RouterContext';

interface SuperAdminGateProps {
  onVerified: (adminUserId: string) => void;
}

export function SuperAdminGate({ onVerified }: SuperAdminGateProps) {
  const { navigate, showToast } = useAppRouter();
  const [loading, setLoading] = useState(true);
  const [vaultInitialized, setVaultInitialized] = useState(false);

  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchSuperAdminVaultStatus()
      .then((res) => {
        setVaultInitialized(res.initialized);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to check Super Admin Vault.');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleInitializeVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (userId.trim().length < 3) {
      setError('Enter a Super Admin User ID (at least 3 characters).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await initializeSuperAdminVault(userId.trim(), password);
      showToast('Super Admin User ID & Password vault initialized securely.', 'success');
      onVerified(userId.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initialize Super Admin vault.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!userId.trim() || !password) {
      setError('Enter both your Super Admin User ID and Password.');
      return;
    }
    setSubmitting(true);
    try {
      const ok = await verifySuperAdminVault(userId.trim(), password);
      if (!ok) {
        setError('Invalid Super Admin User ID or Password.');
        return;
      }
      showToast('Super Admin verified cleanly.', 'success');
      onVerified(userId.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] text-sm text-[#525E5A]">
        Verifying administrator access...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] p-4 text-[#1F2421]">
      <div className="w-full max-w-md rounded-2xl border border-[#5C6E6C]/20 bg-white p-7 shadow-lg">
        <div className="mb-5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525E5A] hover:text-[#BB7154]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>
          <button
            type="button"
            onClick={() => void signOutWorkspace()}
            className="text-xs font-medium text-[#8A3B21] hover:underline"
          >
            Switch Account
          </button>
        </div>

        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#5C6E6C]/12 text-[#5C6E6C]">
            {vaultInitialized ? <Lock className="h-5 w-5" /> : <KeyRound className="h-5 w-5" />}
          </div>
          <div>
            <p className="font-mono-tabular text-[11px] font-semibold text-[#5C6E6C]">
              Google Verified · {SUPER_ADMIN_EMAIL}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#1F2421]">
              {vaultInitialized
                ? 'Admin Access Verification'
                : 'Set Admin User ID & Password'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#525E5A]">
              {vaultInitialized
                ? 'Enter your Admin User ID and Password to open user verification and access controls.'
                : 'Create your private Admin User ID and Password required every time you open Admin Access.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#BB7154]/40 bg-[#BB7154]/10 px-3.5 py-2.5 text-xs font-medium text-[#8A3B21]">
            {error}
          </div>
        )}

        <form
          onSubmit={vaultInitialized ? handleVerifyVault : handleInitializeVault}
          className="mt-5 space-y-4"
        >
          <div>
            <label htmlFor="sa-userid" className="block text-xs font-semibold text-[#1F2421]">
              Super Admin User ID
            </label>
            <input
              id="sa-userid"
              type="text"
              autoComplete="username"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="Enter your custom User ID"
              className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#BB7154] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sa-password" className="block text-xs font-semibold text-[#1F2421]">
              Super Admin Password
            </label>
            <input
              id="sa-password"
              type="password"
              autoComplete={vaultInitialized ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#BB7154] focus:outline-none"
            />
          </div>

          {!vaultInitialized && (
            <div>
              <label htmlFor="sa-confirm" className="block text-xs font-semibold text-[#1F2421]">
                Confirm Password
              </label>
              <input
                id="sa-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#BB7154] focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#BB7154] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#A35E43] disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>
              {submitting
                ? 'Verifying...'
                : vaultInitialized
                  ? 'Unlock Super Admin Console'
                  : 'Save Credentials & Unlock Console'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
