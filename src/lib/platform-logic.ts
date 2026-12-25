import type {
  AdminDriveAccount,
  PlatformConfig,
  TemplateId,
  TenantAccount,
} from './saas-types';

export const SUPER_ADMIN_EMAIL = 'rrpandit.in@gmail.com';
export const GRIEVANCE_DEFAULT_EMAIL = 'rrpandit.in@gmail.com';
export const DEFAULT_PRIMARY_DOMAIN = 'rrpandit.online';
export const DEFAULT_FALLBACK_DOMAIN = 'rrpandit.web';
export const DOMAIN_CHANGE_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
export const ADMIN_DRIVE_FAILOVER_THRESHOLD_PERCENT = 75;

const RESERVED_SLUGS = new Set([
  'admin',
  'super-admin',
  'api',
  'apply',
  'login',
  'portal',
  'terms',
  'privacy',
  'acceptable-use',
  'report-abuse',
  'www',
  'edge',
  'mail',
  'u',
  'p',
]);

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  return String(email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function sanitizeSlug(raw: string): string {
  let cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63);

  if (cleaned.length < 2) {
    return '';
  }
  if (RESERVED_SLUGS.has(cleaned)) {
    cleaned = `${cleaned}-portfolio`.slice(0, 63);
  }
  return cleaned;
}

export function normalizeCustomHostname(raw: string): string {
  let host = String(raw || '').trim().toLowerCase();
  host = host.replace(/^https?:\/\//, '');
  host = host.split('/')[0] || '';
  host = host.split(':')[0] || '';
  host = host.replace(/^\.+|\.+$/g, '');
  if (!host || host.length < 4 || host.length > 128) return '';
  if (!/^[a-z0-9.-]+$/.test(host) || !host.includes('.')) return '';
  if (host.includes('..')) return '';
  return host;
}

export function resolvePlatformRootOrigin(
  currentOrigin: string,
  primaryHost = DEFAULT_PRIMARY_DOMAIN,
  fallbackHost = DEFAULT_FALLBACK_DOMAIN,
): string {
  const safeOrigin = String(currentOrigin || '').trim().replace(/\/+$/, '');
  const cleanPrimary = normalizeCustomHostname(primaryHost);
  const cleanFallback = normalizeCustomHostname(fallbackHost);

  try {
    if (safeOrigin) {
      const parsed = new URL(safeOrigin);
      const currentHost = parsed.hostname.toLowerCase();
      if (cleanPrimary && (currentHost === cleanPrimary || currentHost.endsWith(`.${cleanPrimary}`))) {
        return `${parsed.protocol}//${cleanPrimary}`;
      }
      if (cleanFallback && (currentHost === cleanFallback || currentHost.endsWith(`.${cleanFallback}`))) {
        return `${parsed.protocol}//${cleanFallback}`;
      }
      // Automatic live host fallback (e.g., Cloud Run .run.app or preview URL if primary domain expired)
      return parsed.origin;
    }
  } catch {
    // Fall back below
  }

  return cleanPrimary ? `https://${cleanPrimary}` : `https://${cleanFallback || DEFAULT_FALLBACK_DOMAIN}`;
}

export function buildAutoPortfolioUrls(
  slug: string,
  currentOrigin: string,
  config?: Pick<PlatformConfig, 'primaryDomainHost' | 'fallbackDomainHost'>,
) {
  const safeSlug = sanitizeSlug(slug) || 'portfolio';
  const primary = normalizeCustomHostname(config?.primaryDomainHost || '') || DEFAULT_PRIMARY_DOMAIN;
  const fallback = normalizeCustomHostname(config?.fallbackDomainHost || '') || DEFAULT_FALLBACK_DOMAIN;
  const rootOrigin = resolvePlatformRootOrigin(currentOrigin, primary, fallback);

  return {
    pathUrl: `${rootOrigin}/u/${safeSlug}`,
    subdomainPrimaryUrl: `https://${safeSlug}.${primary}`,
    subdomainFallbackUrl: `https://${safeSlug}.${fallback}`,
    primaryHost: `${safeSlug}.${primary}`,
  };
}

export function canChangePrimaryDomain(
  lastDomainChangedAtMs: number | undefined,
  nowMs = Date.now(),
): {
  allowed: boolean;
  nextEligibleAtMs: number;
  remainingDays: number;
} {
  if (!lastDomainChangedAtMs || lastDomainChangedAtMs <= 0) {
    return { allowed: true, nextEligibleAtMs: nowMs, remainingDays: 0 };
  }
  const nextEligibleAtMs = lastDomainChangedAtMs + DOMAIN_CHANGE_COOLDOWN_MS;
  if (nowMs >= nextEligibleAtMs) {
    return { allowed: true, nextEligibleAtMs, remainingDays: 0 };
  }
  const remainingMs = nextEligibleAtMs - nowMs;
  const remainingDays = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  return { allowed: false, nextEligibleAtMs, remainingDays };
}

export function evaluateCustomDomainAllowance(tenant: Pick<
  TenantAccount,
  'status' | 'canUseCustomDomain' | 'canAddMultipleDomains' | 'maxCustomDomains' | 'primaryCustomDomain' | 'extraCustomDomains'
>): {
  canAssignPrimary: boolean;
  canAddExtra: boolean;
  currentCount: number;
  maxAllowed: number;
} {
  if (tenant.status !== 'active' || !tenant.canUseCustomDomain) {
    return { canAssignPrimary: false, canAddExtra: false, currentCount: 0, maxAllowed: 0 };
  }
  const extraCount = tenant.extraCustomDomains?.length || 0;
  const currentCount = (tenant.primaryCustomDomain ? 1 : 0) + extraCount;
  const maxAllowed = tenant.canAddMultipleDomains ? Math.max(2, tenant.maxCustomDomains || 2) : 1;

  return {
    canAssignPrimary: true,
    canAddExtra: tenant.canAddMultipleDomains && currentCount < maxAllowed,
    currentCount,
    maxAllowed,
  };
}

/**
 * Selects the first active Admin Drive account below the 75% usage threshold.
 * Routes automatically to Drive #2, #3, etc. once a drive hits >= 75%.
 */
export function selectAdminDriveForUpload(
  drives: AdminDriveAccount[],
  incomingBytes = 0,
): AdminDriveAccount | null {
  const ordered = [...drives]
    .filter((d) => d.active)
    .sort((a, b) => a.priority - b.priority);

  for (const drive of ordered) {
    const limit = Math.max(1, drive.quotaLimitBytes);
    const currentPercent = (drive.quotaUsedBytes / limit) * 100;
    const projectedPercent = ((drive.quotaUsedBytes + Math.max(0, incomingBytes)) / limit) * 100;
    if (
      drive.usagePercent < ADMIN_DRIVE_FAILOVER_THRESHOLD_PERCENT &&
      currentPercent < ADMIN_DRIVE_FAILOVER_THRESHOLD_PERCENT &&
      projectedPercent <= 98
    ) {
      return drive;
    }
  }
  return null;
}

export function needsPolicyReacceptance(
  tenant: Pick<TenantAccount, 'policyVersionAccepted' | 'mustReacceptTerms'>,
  globalPolicyVersion: string,
): boolean {
  if (tenant.mustReacceptTerms) return true;
  return String(tenant.policyVersionAccepted || '').trim() !== String(globalPolicyVersion || '').trim();
}

export interface TemplateSectionDef {
  key: string;
  label: string;
  description: string;
}

export interface PortfolioTemplateDef {
  id: TemplateId;
  name: string;
  audience: string;
  summary: string;
  defaultHeadline: string;
  defaultCredentialLine: string;
  sections: TemplateSectionDef[];
}

export const PORTFOLIO_TEMPLATES: Record<TemplateId, PortfolioTemplateDef> = {
  bed: {
    id: 'bed',
    name: 'B.Ed Student Portfolio',
    audience: 'Pre-Service Teachers & B.Ed Candidates',
    summary: 'Structured for Semesters I–IV coursework, school internship logs, lesson plans, and marksheets.',
    defaultHeadline: 'Reflective B.Ed Candidate & Pre-Service Educator',
    defaultCredentialLine: 'Bachelor of Education (B.Ed) · Four-Semester Academic Archive',
    sections: [
      { key: 'semesters', label: 'B.Ed Semesters I–IV', description: 'Theory and practical records across all four semesters.' },
      { key: 'lesson_plans', label: 'Academic Records', description: 'Lesson plans, TLM, action research, and SUPW coursework.' },
      { key: 'internship', label: 'School Internships', description: 'Practice teaching observations, hours, and mentor feedback.' },
      { key: 'certificates', label: 'Professional Records', description: 'Certificates, workshops, and teaching awards.' },
    ],
  },
  med: {
    id: 'med',
    name: 'M.Ed Research & Scholar Portfolio',
    audience: 'Postgraduate M.Ed Scholars & Teacher Educators',
    summary: 'Built around dissertation chapters, action research datasets, peer-reviewed papers, and transcripts.',
    defaultHeadline: 'M.Ed Research Scholar & Curriculum Specialist',
    defaultCredentialLine: 'Master of Education (M.Ed) · Educational Research & Pedagogy',
    sections: [
      { key: 'dissertation', label: 'Dissertation & Research', description: 'M.Ed thesis chapters, methodology instruments, and research briefs.' },
      { key: 'publications', label: 'Papers & Seminars', description: 'Conference presentations, UGC-CARE papers, and colloquia.' },
      { key: 'records', label: 'Academic Transcripts', description: 'Undergraduate, B.Ed, and M.Ed semester transcripts.' },
      { key: 'achievements', label: 'Fellowships & Honors', description: 'Scholarly grants, academic awards, and mentorship roles.' },
    ],
  },
  educator: {
    id: 'educator',
    name: 'Educator / Teacher Professional Portfolio',
    audience: 'School Teachers, Lecturers & Faculty',
    summary: 'Showcase classroom philosophy, subjects taught, curriculum projects, student outcomes, and credentials.',
    defaultHeadline: 'Classroom Educator & Pedagogical Practitioner',
    defaultCredentialLine: 'Certified Educator · Subject Instruction & Curriculum Design',
    sections: [
      { key: 'classroom', label: 'Classroom & Lesson Archives', description: 'Subject syllabi, lab guides, and interactive classroom resources.' },
      { key: 'commendations', label: 'Appraisals & Workshops', description: 'Faculty development programs, principal commendations, and FDP certificates.' },
      { key: 'records', label: 'Degrees & Certifications', description: 'TET/CTET, teaching licenses, and university degree records.' },
      { key: 'achievements', label: 'Awards & Community Impact', description: 'Best teacher honors, mentoring milestones, and school initiatives.' },
    ],
  },
};

export function getTemplateDefinition(templateId: TemplateId): PortfolioTemplateDef {
  return PORTFOLIO_TEMPLATES[templateId] || PORTFOLIO_TEMPLATES.bed;
}

export function extractSubdomainSlug(
  hostname: string,
  primaryHost = DEFAULT_PRIMARY_DOMAIN,
  fallbackHost = DEFAULT_FALLBACK_DOMAIN,
): string | null {
  const clean = normalizeCustomHostname(hostname);
  if (!clean) return null;

  for (const base of [primaryHost, fallbackHost]) {
    const normalizedBase = normalizeCustomHostname(base);
    if (!normalizedBase) continue;
    const suffix = `.${normalizedBase}`;
    if (clean.endsWith(suffix)) {
      const sub = clean.slice(0, -suffix.length);
      if (sub && !sub.includes('.') && sub !== 'www' && sub !== 'edge') {
        return sanitizeSlug(sub) || null;
      }
    }
  }
  return null;
}
