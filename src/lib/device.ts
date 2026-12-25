const DEVICE_ID_KEY = 'sppu_bed_device_id';
const VISITOR_NAME_KEY = 'sppu_bed_visitor_name';
const RESUME_PASS_KEY = 'sppu_bed_resume_pass';

function hashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `dev_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function getDeviceId(): string {
  if (typeof window === 'undefined') return 'dev_ssr';

  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;

    let canvasSig = 'no-canvas';
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 180;
      canvas.height = 40;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.textBaseline = 'top';
        ctx.font = '14px sans-serif';
        ctx.fillStyle = '#5C6E6C';
        ctx.fillText('SPPU-BEd-Portfolio', 4, 4);
        canvasSig = canvas.toDataURL().slice(-48);
      }
    } catch {
      canvasSig = 'canvas-blocked';
    }

    const raw = [
      navigator.userAgent || 'ua',
      `${window.screen?.width || 0}x${window.screen?.height || 0}`,
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      canvasSig,
    ].join('|');

    const computed = hashString(raw);
    window.localStorage.setItem(DEVICE_ID_KEY, computed);
    return computed;
  } catch {
    return 'dev_anonymous';
  }
}

export function getCachedVisitorName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(VISITOR_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function setCachedVisitorName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VISITOR_NAME_KEY, name.trim());
  } catch {
    // Ignore storage quota errors
  }
}

export interface StoredResumePass {
  passToken: string;
  requesterName: string;
  organization: string;
  email: string;
  expiresAt: string;
}

export function getStoredResumePass(): StoredResumePass | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RESUME_PASS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredResumePass;
    if (!parsed.passToken || !parsed.expiresAt) return null;
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      window.localStorage.removeItem(RESUME_PASS_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setStoredResumePass(pass: StoredResumePass): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RESUME_PASS_KEY, JSON.stringify(pass));
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredResumePass(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RESUME_PASS_KEY);
  } catch {
    // Ignore
  }
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
