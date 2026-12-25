import React, { useEffect, useState } from 'react';
import { Home, LogOut, Users, UserCheck } from 'lucide-react';
import { subscribeAllTenants } from '../../lib/firestore-service';
import { signOutWorkspace } from '../../lib/google-workspace';
import { SUPER_ADMIN_EMAIL } from '../../lib/platform-logic';
import type { PlatformConfig, TenantAccount } from '../../lib/saas-types';
import { useAppRouter } from '../RouterContext';
import { UserPolicyManager } from './UserPolicyManager';

interface SuperAdminDashboardProps {
  ownerUid: string;
  config: PlatformConfig;
}

type AdminTab = 'pending' | 'roster';

export function SuperAdminDashboard({ config }: SuperAdminDashboardProps) {
  const { navigate } = useAppRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>('pending');
  const [tenants, setTenants] = useState<TenantAccount[]>([]);

  useEffect(() => {
    const unsub = subscribeAllTenants(setTenants);
    return () => unsub();
  }, []);

  const pendingCount = tenants.filter((t) => t.status === 'pending_verification').length;
  const rosterCount = tenants.filter((t) => t.status !== 'pending_verification').length;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421]">
      <header className="sticky top-0 z-30 border-b border-[#5C6E6C]/15 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-6 px-5 py-4 sm:px-6">
          <span className="font-display text-xl font-semibold tracking-tight text-[#1F2421] whitespace-nowrap shrink-0">
            Admin Access
          </span>

          <nav
            aria-label="Admin sections"
            className="hidden items-center gap-6 text-xs font-medium text-[#525E5A] md:flex"
          >
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`whitespace-nowrap shrink-0 ${
                activeTab === 'pending'
                  ? 'font-semibold text-[#BB7154]'
                  : 'hover:text-[#1F2421]'
              }`}
            >
              Pending Verification ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('roster')}
              className={`whitespace-nowrap shrink-0 ${
                activeTab === 'roster'
                  ? 'font-semibold text-[#BB7154]'
                  : 'hover:text-[#1F2421]'
              }`}
            >
              User Access Control ({rosterCount})
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154] whitespace-nowrap shrink-0"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Home</span>
            </button>
            <button
              type="button"
              onClick={() => void signOutWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#8A3B21] hover:border-[#BB7154] whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-5 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#5C6E6C]/20 bg-white p-5">
          <div>
            <p className="font-mono-tabular text-xs text-[#525E5A]">{SUPER_ADMIN_EMAIL}</p>
            <h1 className="mt-0.5 font-display text-2xl font-semibold text-[#1F2421]">
              User Verification &amp; Access Control
            </h1>
          </div>

          <div className="flex flex-wrap gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                activeTab === 'pending'
                  ? 'bg-[#5C6E6C] text-white'
                  : 'bg-[#FAF8F5] text-[#3D4744]'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>Pending ({pendingCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('roster')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                activeTab === 'roster'
                  ? 'bg-[#5C6E6C] text-white'
                  : 'bg-[#FAF8F5] text-[#3D4744]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Users ({rosterCount})</span>
            </button>
          </div>
        </div>

        <UserPolicyManager
          tenants={tenants}
          config={config}
          viewMode={activeTab}
        />
      </main>
    </div>
  );
}
