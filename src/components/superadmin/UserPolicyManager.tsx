import React, { useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, Search, UserCheck, UserX } from 'lucide-react';
import {
  superAdminUpdateTenantStatusAndPolicies,
  toggleTenantPublicVisibility,
} from '../../lib/firestore-service';
import type { AccessStatus, PlatformConfig, TenantAccount } from '../../lib/saas-types';
import { useAppRouter } from '../RouterContext';

interface UserPolicyManagerProps {
  tenants: TenantAccount[];
  config: PlatformConfig;
  viewMode: 'pending' | 'roster';
}

export function UserPolicyManager({ tenants, config, viewMode }: UserPolicyManagerProps) {
  const { showToast, navigate } = useAppRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<TenantAccount | null>(null);
  const [revokeReason, setRevokeReason] = useState('Access revoked by administrator.');

  const pendingTenants = useMemo(
    () => tenants.filter((t) => t.status === 'pending_verification'),
    [tenants],
  );
  const rosterTenants = useMemo(
    () => tenants.filter((t) => t.status !== 'pending_verification'),
    [tenants],
  );

  const visibleTenants = useMemo(() => {
    const base = viewMode === 'pending' ? pendingTenants : rosterTenants;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((t) =>
      [t.fullName, t.email, t.preferredSlug, t.rollNo || '', t.batch || '']
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [viewMode, pendingTenants, rosterTenants, searchQuery]);

  const handleGrantAccess = async (tenant: TenantAccount) => {
    setBusyUid(tenant.uid);
    try {
      await superAdminUpdateTenantStatusAndPolicies({
        tenant,
        status: 'active',
        statusReason: 'Access approved by administrator.',
        canUseCustomDomain: tenant.canUseCustomDomain,
        canAddMultipleDomains: tenant.canAddMultipleDomains,
        maxCustomDomains: tenant.maxCustomDomains || 1,
        allowVideoUploads: tenant.allowVideoUploads,
        mustReacceptTerms: false,
        templateType: tenant.templateType || 'bed',
        primaryDomainHost: config.primaryDomainHost,
        fallbackDomainHost: config.fallbackDomainHost,
      });
      showToast(`Access granted for ${tenant.fullName}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to grant access.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setBusyUid(revokeTarget.uid);
    try {
      await superAdminUpdateTenantStatusAndPolicies({
        tenant: revokeTarget,
        status: 'revoked',
        statusReason: revokeReason.trim() || 'Access revoked by administrator.',
        canUseCustomDomain: revokeTarget.canUseCustomDomain,
        canAddMultipleDomains: revokeTarget.canAddMultipleDomains,
        maxCustomDomains: revokeTarget.maxCustomDomains || 1,
        allowVideoUploads: revokeTarget.allowVideoUploads,
        mustReacceptTerms: false,
        templateType: revokeTarget.templateType || 'bed',
        primaryDomainHost: config.primaryDomainHost,
        fallbackDomainHost: config.fallbackDomainHost,
      });
      showToast(`Access revoked for ${revokeTarget.fullName}.`, 'neutral');
      setRevokeTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke access.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleVisibility = async (tenant: TenantAccount) => {
    const nextVisible = tenant.isPublicVisible === false;
    setBusyUid(tenant.uid);
    try {
      await toggleTenantPublicVisibility(tenant, nextVisible);
      showToast(
        nextVisible
          ? `${tenant.fullName}'s link is now publicly visible.`
          : `${tenant.fullName}'s link is now hidden from public view.`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update visibility.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#5C6E6C]/15 pb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
              {viewMode === 'pending'
                ? 'Pending Verification'
                : 'User Access & Permissions'}
            </h2>
            <p className="mt-0.5 text-xs text-[#525E5A]">
              {viewMode === 'pending'
                ? 'Verify Google accounts and grant or reject permission to use the platform.'
                : 'Grant access, revoke permission, or toggle public link visibility.'}
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#525E5A]" />
            <input
              type="search"
              aria-label="Search users"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, roll no..."
              className="w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] py-2 pl-8 pr-3 text-xs text-[#1F2421] focus:border-[#BB7154] focus:outline-none"
            />
          </div>
        </div>

        {visibleTenants.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#525E5A]">
            {viewMode === 'pending'
              ? 'No pending verification requests.'
              : 'No processed users found.'}
          </div>
        ) : (
          <div className="divide-y divide-[#5C6E6C]/15">
            {visibleTenants.map((tenant) => {
              const isBusy = busyUid === tenant.uid;
              const isPubliclyVisible =
                tenant.status === 'active' && tenant.isPublicVisible !== false;
              const statusLabel: Record<AccessStatus, string> = {
                pending_verification: 'Pending Verification',
                active: 'Access Granted',
                revoked: 'Access Revoked',
              };

              return (
                <div
                  key={tenant.uid}
                  className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-4 last:pb-1"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <h3 className="font-display text-xl font-semibold text-[#1F2421]">
                        {tenant.fullName}
                      </h3>
                      <span
                        className={`font-mono-tabular font-semibold ${
                          tenant.status === 'active'
                            ? 'text-[#2E6B57]'
                            : tenant.status === 'revoked'
                              ? 'text-[#8A3B21]'
                              : 'text-[#8C682A]'
                        }`}
                      >
                        · {statusLabel[tenant.status]}
                      </span>
                      {tenant.rollNo && (
                        <span className="font-mono-tabular text-[#525E5A]">
                          · Roll {tenant.rollNo}
                        </span>
                      )}
                      {tenant.batch && (
                        <span className="font-mono-tabular text-[#525E5A]">
                          · {tenant.batch}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#3D4744]">
                      {tenant.email} · /portfolio/{tenant.preferredSlug}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {tenant.status === 'pending_verification' ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleGrantAccess(tenant)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#495957] disabled:opacity-50"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>{isBusy ? 'Granting...' : 'Grant Access'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRevokeTarget(tenant);
                            setRevokeReason('Verification request rejected by administrator.');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#BB7154]/45 bg-white px-4 py-2 text-xs font-semibold text-[#8A3B21] hover:bg-[#FAF8F5] disabled:opacity-50"
                        >
                          <UserX className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    ) : (
                      <>
                        {tenant.status === 'active' && (
                          <div className="flex items-center gap-2 rounded-xl border border-[#5C6E6C]/20 bg-[#FAF8F5] px-3 py-1.5">
                            <span className="text-[11px] font-semibold text-[#3D4744]">
                              {isPubliclyVisible ? 'Public: ON' : 'Public: OFF'}
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isPubliclyVisible}
                              aria-label={`Toggle public visibility for ${tenant.fullName}`}
                              disabled={isBusy}
                              onClick={() => void handleToggleVisibility(tenant)}
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                isPubliclyVisible ? 'bg-[#5C6E6C]' : 'bg-[#C4C8C6]'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                  isPubliclyVisible ? 'translate-x-4' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                          </div>
                        )}

                        {tenant.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => navigate(`/portfolio/${tenant.preferredSlug}`)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154]"
                          >
                            <ExternalLink className="h-3.5 w-3.5 text-[#5C6E6C]" />
                            <span>View</span>
                          </button>
                        )}

                        {tenant.status === 'revoked' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleGrantAccess(tenant)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#495957]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Restore Access</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeTarget(tenant);
                              setRevokeReason('Access revoked by administrator.');
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#BB7154]/35 px-3 py-2 text-xs font-semibold text-[#8A3B21] hover:bg-[#FAF8F5]"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>Revoke Access</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {revokeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <form
            onSubmit={handleConfirmRevoke}
            className="w-full max-w-md rounded-2xl border border-[#BB7154]/30 bg-white p-6 shadow-xl"
          >
            <h3 className="font-display text-2xl font-semibold text-[#1F2421]">
              Revoke access for {revokeTarget.fullName}?
            </h3>
            <p className="mt-1 text-xs text-[#525E5A]">
              Their portfolio link will stop loading and editing access will be disabled until
              restored.
            </p>
            <div className="mt-4">
              <label htmlFor="revoke-reason" className="block text-xs font-semibold">
                Note shown to user
              </label>
              <textarea
                id="revoke-reason"
                rows={3}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
              />
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyUid === revokeTarget.uid}
                className="rounded-xl bg-[#8A3B21] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Confirm Revoke
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
