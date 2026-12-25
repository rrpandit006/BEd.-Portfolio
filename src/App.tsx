import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, FolderOpen, ShieldCheck } from 'lucide-react';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { LegalPage } from './components/LegalPages';
import { OfflineIndicator } from './components/PWAControls';
import { RouterProvider, useAppRouter } from './components/RouterContext';
import { PublicPortfolioView } from './components/public/PublicPortfolioView';
import { SuperAdminDashboard } from './components/superadmin/SuperAdminDashboard';
import { SuperAdminGate } from './components/superadmin/SuperAdminGate';
import { AccessApplicationFlow } from './components/tenant/AccessApplicationFlow';
import { TenantDashboard } from './components/tenant/TenantDashboard';
import { testFirestoreConnection } from './lib/firebase-client';
import {
  DEFAULT_PLATFORM_CONFIG,
  resolveDomainHostname,
  subscribePlatformConfig,
  subscribeTenantByUid,
} from './lib/firestore-service';
import {
  signInWithGoogleWorkspace,
  signOutWorkspace,
  subscribeWorkspaceAuth,
  type WorkspaceAuthSnapshot,
} from './lib/google-workspace';
import {
  DEFAULT_FALLBACK_DOMAIN,
  DEFAULT_PRIMARY_DOMAIN,
  SUPER_ADMIN_EMAIL,
  extractSubdomainSlug,
  isSuperAdminEmail,
  sanitizeSlug,
} from './lib/platform-logic';
import type { PlatformConfig, TenantAccount } from './lib/saas-types';
import { DirectoryPage } from './pages/DirectoryPage';
import { LandingPortalPage } from './pages/LandingPortalPage';

interface HostContextState {
  checked: boolean;
  isPlatformRoot: boolean;
  resolvedSlug: string | null;
  isCustomDomain: boolean;
}

function isKnownPlatformRootHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().split(':')[0] || '';
  if (!h || h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0') return true;
  if (h.endsWith('.run.app')) return true;
  if (
    h === DEFAULT_PRIMARY_DOMAIN ||
    h === `www.${DEFAULT_PRIMARY_DOMAIN}` ||
    h === DEFAULT_FALLBACK_DOMAIN ||
    h === `www.${DEFAULT_FALLBACK_DOMAIN}`
  ) {
    return true;
  }
  return false;
}

function getInitialHostContext(): HostContextState {
  if (typeof window === 'undefined') {
    return { checked: true, isPlatformRoot: true, resolvedSlug: null, isCustomDomain: false };
  }
  const hostname = window.location.hostname;
  if (isKnownPlatformRootHost(hostname)) {
    return { checked: true, isPlatformRoot: true, resolvedSlug: null, isCustomDomain: false };
  }
  const subSlug = extractSubdomainSlug(hostname, DEFAULT_PRIMARY_DOMAIN, DEFAULT_FALLBACK_DOMAIN);
  if (subSlug) {
    return { checked: true, isPlatformRoot: false, resolvedSlug: subSlug, isCustomDomain: false };
  }
  return { checked: false, isPlatformRoot: true, resolvedSlug: null, isCustomDomain: false };
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] p-6 text-[#1F2421]">
          <div className="w-full max-w-md rounded-2xl border border-[#BB7154]/30 bg-white p-7 text-center shadow-sm">
            <h1 className="font-display text-2xl font-semibold text-[#8A3B21]">
              Unable to Render Workspace
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#525E5A]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-xl bg-[#BB7154] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A35E43]"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function GoogleLoginScreen({
  title,
  subtitle,
  adminHint = false,
}: {
  title: string;
  subtitle: string;
  adminHint?: boolean;
}) {
  const { navigate, showToast } = useAppRouter();
  const [busy, setBusy] = useState(false);

  const handleLogin = async () => {
    setBusy(true);
    try {
      const { user } = await signInWithGoogleWorkspace({
        loginHint: adminHint ? SUPER_ADMIN_EMAIL : undefined,
      });
      if (isSuperAdminEmail(user.email)) {
        navigate(adminHint ? '/admin' : '/');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Sign-In failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] p-6 text-[#1F2421]">
      <div className="w-full max-w-lg rounded-2xl border border-[#5C6E6C]/20 bg-white p-8 shadow-sm">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#525E5A] hover:text-[#BB7154]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Home</span>
        </button>

        <div className="mt-5">
          {adminHint && (
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#5C6E6C]/12 text-[#5C6E6C]">
              <ShieldCheck className="h-5 w-5" />
            </div>
          )}
          <h1 className="font-display text-3xl font-semibold leading-tight text-[#1F2421] sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#525E5A]">{subtitle}</p>
        </div>

        <div className="mt-6">
          {adminHint ? (
            <GoogleSignInButton
              label={busy ? 'Signing in...' : 'Sign in with Google'}
              disabled={busy}
              onClick={() => void handleLogin()}
              className="w-full"
            />
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleLogin()}
              className="inline-flex items-center gap-2.5 rounded-xl bg-[#BB7154] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#A35E43] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FolderOpen className="h-4 w-4 shrink-0" />
              <span>{busy ? 'Signing in...' : 'Get Started with Google'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PlatformRouter() {
  const { pathname, search, navigate } = useAppRouter();
  const [authSnap, setAuthSnap] = useState<WorkspaceAuthSnapshot>({
    user: null,
    accessToken: null,
    connectedDriveEmails: [],
  });
  const [verifiedAdminUid, setVerifiedAdminUid] = useState<string | null>(null);
  const [config, setConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [tenant, setTenant] = useState<TenantAccount | null>(null);
  const [tenantLoaded, setTenantLoaded] = useState(false);
  const [hostContext, setHostContext] = useState<HostContextState>(getInitialHostContext);

  useEffect(() => {
    const user = authSnap.user;
    if (!user || !isSuperAdminEmail(user.email) || pathname !== '/admin') {
      setVerifiedAdminUid(null);
    }
  }, [authSnap.user, pathname]);

  useEffect(() => {
    void testFirestoreConnection();
    const unsubAuth = subscribeWorkspaceAuth(setAuthSnap);
    const unsubCfg = subscribePlatformConfig(setConfig);
    return () => {
      unsubAuth();
      unsubCfg();
    };
  }, []);

  // Resolve host context (custom domain / auto subdomain vs platform root)
  useEffect(() => {
    if (hostContext.checked) return;

    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);

    async function detectHost() {
      try {
        const res = await fetch('/api/platform/host-context', { signal: controller.signal });
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('host context unavailable');
        }
        const data = (await res.json()) as {
          isPlatformRoot?: boolean;
          subdomainSlug?: string | null;
          customDomainHost?: string | null;
        };

        if (data.subdomainSlug) {
          if (!cancelled) {
            setHostContext({
              checked: true,
              isPlatformRoot: false,
              resolvedSlug: data.subdomainSlug,
              isCustomDomain: false,
            });
          }
          return;
        }

        if (data.customDomainHost) {
          const mapping = await resolveDomainHostname(data.customDomainHost);
          if (!cancelled) {
            setHostContext({
              checked: true,
              isPlatformRoot: false,
              resolvedSlug: mapping?.status === 'active' ? mapping.slug : null,
              isCustomDomain: true,
            });
          }
          return;
        }

        if (!cancelled) {
          setHostContext({
            checked: true,
            isPlatformRoot: true,
            resolvedSlug: null,
            isCustomDomain: false,
          });
        }
      } catch {
        if (!cancelled) {
          setHostContext({
            checked: true,
            isPlatformRoot: true,
            resolvedSlug: null,
            isCustomDomain: false,
          });
        }
      } finally {
        window.clearTimeout(timer);
      }
    }
    void detectHost();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hostContext.checked]);

  // Subscribe to current user's tenant record (never for Super Admin email)
  useEffect(() => {
    const u = authSnap.user;
    if (!u || isSuperAdminEmail(u.email)) {
      setTenant(null);
      setTenantLoaded(true);
      return;
    }
    setTenantLoaded(false);
    const unsub = subscribeTenantByUid(u.uid, (doc) => {
      setTenant(doc);
      setTenantLoaded(true);
    });
    return () => unsub();
  }, [authSnap.user]);

  const queryParams = useMemo(() => new URLSearchParams(search), [search]);

  if (!hostContext.checked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] text-xs text-[#525E5A]">
        Loading B.Ed. Portfolio Platform...
      </div>
    );
  }

  // Host-based Custom Domain or Subdomain Direct Portfolio Serving
  if (!hostContext.isPlatformRoot && pathname === '/') {
    return (
      <PublicPortfolioView
        slug={hostContext.resolvedSlug || 'unavailable'}
        config={config}
        isCustomDomain={hostContext.isCustomDomain}
      />
    );
  }

  // Public Legal & Issue Report Pages
  if (pathname === '/terms') return <LegalPage section="terms" config={config} />;
  if (pathname === '/privacy') return <LegalPage section="privacy" config={config} />;
  if (pathname === '/acceptable-use') return <LegalPage section="acceptable-use" config={config} />;
  if (pathname === '/report-abuse') {
    return (
      <LegalPage
        section="report-abuse"
        config={config}
        initialTargetSlug={queryParams.get('slug') || ''}
      />
    );
  }

  if (pathname === '/directory') {
    return (
      <DirectoryPage
        config={config}
        signedInEmail={authSnap.user?.email || null}
      />
    );
  }

  // Public Student Portfolio Route: /portfolio/:slug (and legacy /u/:slug)
  const portfolioMatch = pathname.match(/^\/(?:portfolio|u)\/([^/]+)\/?$/);
  if (portfolioMatch) {
    const slug = sanitizeSlug(decodeURIComponent(portfolioMatch[1])) || 'invalid';
    return (
      <PublicPortfolioView
        slug={slug}
        config={config}
        signedInEmail={authSnap.user?.email || null}
      />
    );
  }

  // Two-Step Admin Route: /admin (1. Google Account Verified -> 2. User ID & Password Required)
  if (pathname === '/admin') {
    const user = authSnap.user;
    if (!user) {
      return (
        <GoogleLoginScreen
          title="Admin Google Sign-In"
          subtitle={`Sign in with the administrator Google account (${SUPER_ADMIN_EMAIL}) before entering your User ID and Password.`}
          adminHint
        />
      );
    }

    if (!isSuperAdminEmail(user.email)) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] p-6 text-[#1F2421]">
          <div className="max-w-md rounded-2xl border border-[#BB7154]/35 bg-white p-8 text-center">
            <h1 className="font-display text-2xl font-semibold text-[#8A3B21]">
              Administrator Account Required
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#3D4744]">
              Signed in as <strong>{user.email}</strong>. Admin access is restricted to{' '}
              <strong>{SUPER_ADMIN_EMAIL}</strong>.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="rounded-xl bg-[#5C6E6C] px-4 py-2 text-xs font-semibold text-white"
              >
                Open Student Dashboard
              </button>
              <button
                type="button"
                onClick={() => void signOutWorkspace()}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
              >
                Switch Account
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (verifiedAdminUid !== user.uid) {
      return <SuperAdminGate onVerified={() => setVerifiedAdminUid(user.uid)} />;
    }

    return <SuperAdminDashboard ownerUid={user.uid} config={config} />;
  }

  // Student Dashboard & Onboarding Routes (/dashboard, /apply, /portal, /login, /register)
  if (
    pathname === '/dashboard' ||
    pathname === '/apply' ||
    pathname === '/portal' ||
    pathname === '/login' ||
    pathname === '/register'
  ) {
    const user = authSnap.user;
    if (!user) {
      return (
        <GoogleLoginScreen
          title="Create Your B.Ed. Portfolio in Minutes"
          subtitle="Sign in with Google, enter your Roll No., Batch, and Pedagogy Subjects, and submit your request for faculty approval. Once approved, start adding your semester grades, lesson plans, and Google Drive document links."
        />
      );
    }

    if (isSuperAdminEmail(user.email)) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] p-6 text-[#1F2421]">
          <div className="max-w-md rounded-2xl border border-[#5C6E6C]/20 bg-white p-8 text-center">
            <h1 className="font-display text-2xl font-semibold text-[#1F2421]">
              Administrator Google Account Recognized
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#525E5A]">
              Signed in as <strong>{SUPER_ADMIN_EMAIL}</strong>. Enter Admin Access (User ID &amp;
              Password required) or return to your home page.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="rounded-xl bg-[#BB7154] px-4 py-2 text-xs font-semibold text-white"
              >
                Admin Access
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#1F2421]"
              >
                Home Page
              </button>
              <button
                type="button"
                onClick={() => void signOutWorkspace()}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
              >
                Switch Account
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!tenantLoaded) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] text-xs text-[#525E5A]">
          Loading your B.Ed. portfolio workspace...
        </div>
      );
    }

    if (tenant && tenant.status === 'active') {
      return <TenantDashboard tenant={tenant} config={config} />;
    }

    return (
      <AccessApplicationFlow
        uid={user.uid}
        email={user.email || ''}
        displayName={user.displayName || ''}
        tenant={tenant}
        config={config}
        initialTemplate="bed"
        referralSource={queryParams.get('ref') || ''}
      />
    );
  }

  // Default Platform Root Landing (/)
  return (
    <LandingPortalPage
      config={config}
      signedInEmail={authSnap.user?.email || null}
    />
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <RouterProvider>
        <PlatformRouter />
        <OfflineIndicator />
      </RouterProvider>
    </AppErrorBoundary>
  );
}
