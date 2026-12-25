import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth } from './firebase-client';
import {
  buildApprovalMimeMessage,
  encodeBase64UrlUtf8,
  renderApprovalEmailTemplate,
} from './notification-service';
import { SUPER_ADMIN_EMAIL, isSuperAdminEmail } from './platform-logic';
import type { PlatformConfig, TenantAccount } from './saas-types';

export const ADMIN_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/gmail.send',
] as const;

export const TENANT_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export const PORTFOLIO_DRIVE_FOLDER_NAME = 'Educator Portfolio Archive (RRPandit)';
export const ADMIN_POOL_FOLDER_NAME = 'RRPandit Platform Admin Assets';

// Strictly in-memory token storage (never localStorage or sessionStorage)
let currentFirebaseUser: User | null = null;
let primaryAccessToken: string | null = null;
const multiDriveTokenMap = new Map<string, string>();
let isSigningIn = false;

export interface WorkspaceAuthSnapshot {
  user: User | null;
  accessToken: string | null;
  connectedDriveEmails: string[];
}

type AuthListener = (snapshot: WorkspaceAuthSnapshot) => void;
const listeners = new Set<AuthListener>();

function emitSnapshot() {
  const snap: WorkspaceAuthSnapshot = {
    user: currentFirebaseUser,
    accessToken: primaryAccessToken,
    connectedDriveEmails: Array.from(multiDriveTokenMap.keys()),
  };
  listeners.forEach((fn) => fn(snap));
}

onAuthStateChanged(auth, (user) => {
  currentFirebaseUser = user;
  if (!user && !isSigningIn) {
    primaryAccessToken = null;
    multiDriveTokenMap.clear();
  }
  emitSnapshot();
});

export function subscribeWorkspaceAuth(listener: AuthListener): () => void {
  listeners.add(listener);
  listener({
    user: currentFirebaseUser,
    accessToken: primaryAccessToken,
    connectedDriveEmails: Array.from(multiDriveTokenMap.keys()),
  });
  return () => {
    listeners.delete(listener);
  };
}

export function getPrimaryAccessToken(): string | null {
  return primaryAccessToken;
}

export function getSuperAdminGmailAccessToken(): string | null {
  return multiDriveTokenMap.get(SUPER_ADMIN_EMAIL) || primaryAccessToken;
}

export function getDriveTokenForEmail(email: string): string | null {
  const norm = email.trim().toLowerCase();
  return multiDriveTokenMap.get(norm) || null;
}

/**
 * Signs into the platform using Google Authentication only.
 * Requests Gmail + Drive scopes for Super Admin, or Drive storage scope for regular users.
 */
export async function signInWithGoogleWorkspace(options?: {
  loginHint?: string;
  includeGmailSend?: boolean;
}): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const provider = new GoogleAuthProvider();
    const hint = (options?.loginHint || '').trim();
    const requestAdminScopes = options?.includeGmailSend || isSuperAdminEmail(hint);
    const scopes = requestAdminScopes ? ADMIN_SCOPES : TENANT_SCOPES;
    for (const s of scopes) {
      provider.addScope(s);
    }
    provider.setCustomParameters({
      prompt: 'select_account',
      ...(hint ? { login_hint: hint } : {}),
    });

    let result;
    try {
      result = await signInWithPopup(auth, provider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        throw new Error(
          'Browser popup was blocked. Please tap "Always show" or allow popups for this site in Chrome settings and try again.',
        );
      }
      if (code === 'auth/popup-closed-by-user') {
        throw new Error('Google Sign-In window was closed before completing login.');
      }
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        throw new Error(
          `Google Sign-In is not yet authorized for "${host}". Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      }
      if (code === 'auth/operation-not-supported-in-this-environment') {
        throw new Error(
          'In-app browsers (such as WhatsApp or Instagram) block Google Sign-In popups. Please tap "Open in Chrome" and sign in there.',
        );
      }
      throw err;
    }
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken || '';
    if (!token) {
      throw new Error('Google Sign-In did not return an OAuth access token. Please try again.');
    }

    currentFirebaseUser = result.user;
    primaryAccessToken = token;
    if (result.user.email) {
      multiDriveTokenMap.set(result.user.email.trim().toLowerCase(), token);
    }
    emitSnapshot();
    return { user: result.user, accessToken: token };
  } finally {
    isSigningIn = false;
  }
}

/**
 * Connects an additional Google Drive account into Super Admin's in-memory multi-drive pool
 * without replacing the primary Firebase Auth session.
 */
export async function authorizeAdditionalDriveAccount(hintEmail?: string): Promise<{
  email: string;
  accessToken: string;
  quotaUsedBytes: number;
  quotaLimitBytes: number;
  usagePercent: number;
  folderId: string;
}> {
  const previousUser = auth.currentUser;
  const previousPrimaryEmail = previousUser?.email?.toLowerCase() || '';
  const previousPrimaryToken = primaryAccessToken;

  isSigningIn = true;
  try {
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/drive.file');
    provider.setCustomParameters({
      prompt: 'select_account',
      ...(hintEmail ? { login_hint: hintEmail } : {}),
    });

    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken;
    const driveEmail = (result.user.email || '').trim().toLowerCase();
    if (!token || !driveEmail) {
      throw new Error('Could not authorize this Google Drive account.');
    }

    multiDriveTokenMap.set(driveEmail, token);
    const quota = await fetchDriveStorageQuota(token);
    const folderId = await ensureFolderInDrive(token, ADMIN_POOL_FOLDER_NAME);

    // If user picked a secondary Drive email and signed out of primary Firebase session, keep primary token map if same
    if (previousPrimaryEmail && previousPrimaryToken) {
      multiDriveTokenMap.set(previousPrimaryEmail, previousPrimaryToken);
    }
    emitSnapshot();

    return {
      email: driveEmail,
      accessToken: token,
      quotaUsedBytes: quota.usedBytes,
      quotaLimitBytes: quota.limitBytes,
      usagePercent: quota.usagePercent,
      folderId,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutWorkspace(): Promise<void> {
  primaryAccessToken = null;
  multiDriveTokenMap.clear();
  await signOut(auth);
  currentFirebaseUser = null;
  emitSnapshot();
}

export async function fetchDriveStorageQuota(accessToken: string): Promise<{
  usedBytes: number;
  limitBytes: number;
  usagePercent: number;
  email: string;
}> {
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/about?fields=storageQuota,user(emailAddress)',
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      (err as { error?: { message?: string } }).error?.message ||
        'Could not check Google Drive quota.',
    );
  }
  const data = (await res.json()) as {
    storageQuota?: { usage?: string; limit?: string };
    user?: { emailAddress?: string };
  };
  const usedBytes = Number(data.storageQuota?.usage || 0);
  const limitBytes = Number(data.storageQuota?.limit || 15 * 1024 ** 3);
  const usagePercent = limitBytes > 0 ? Math.min(100, Math.round((usedBytes / limitBytes) * 1000) / 10) : 0;
  return {
    usedBytes,
    limitBytes,
    usagePercent,
    email: (data.user?.emailAddress || '').toLowerCase(),
  };
}

export async function ensureFolderInDrive(
  accessToken: string,
  folderName = PORTFOLIO_DRIVE_FOLDER_NAME,
): Promise<string> {
  const q = encodeURIComponent(
    `name = '${folderName.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!searchRes.ok) {
    throw new Error('Could not query Google Drive folders.');
  }
  const found = (await searchRes.json()) as { files?: Array<{ id: string }> };
  if (found.files && found.files.length > 0) {
    return found.files[0].id;
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) {
    throw new Error('Could not create folder in Google Drive.');
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function uploadFileToUserDrive(params: {
  accessToken: string;
  file: File;
  folderId: string;
  ownerUid: string;
  makeLinkReadable?: boolean;
}): Promise<{ id: string; name: string; mimeType: string; sizeBytes: number }> {
  const metadata = {
    name: params.file.name,
    parents: [params.folderId],
    appProperties: {
      portfolioApp: 'rrpandit-saas',
      ownerUid: params.ownerUid,
    },
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', params.file);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${params.accessToken}` },
      body: form,
    },
  );
  if (!uploadRes.ok) {
    const err = await uploadRes.json().catch(() => ({}));
    throw new Error(
      (err as { error?: { message?: string } }).error?.message ||
        'Google Drive upload failed.',
    );
  }
  const uploaded = (await uploadRes.json()) as {
    id: string;
    name: string;
    mimeType: string;
    size?: string;
  };

  // Mark link-readable so the app's zero-redirect viewer can render files on the public website
  if (params.makeLinkReadable !== false) {
    await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploaded.id)}/permissions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }).catch(() => {});
  }

  return {
    id: uploaded.id,
    name: uploaded.name,
    mimeType: uploaded.mimeType || params.file.type || 'application/octet-stream',
    sizeBytes: Number(uploaded.size || params.file.size || 0),
  };
}

/**
 * Moves a file to Google Drive Trash (recoverable inside Google Drive for 30 days).
 */
export async function moveDriveFileToTrash(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ trashed: true }),
  });
  if (!res.ok && res.status !== 404) {
    throw new Error('Could not move file to Google Drive Trash.');
  }
}

export async function restoreDriveFileFromTrash(
  accessToken: string,
  fileId: string,
): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ trashed: false }),
  });
  if (!res.ok) {
    throw new Error('Could not restore file from Google Drive Trash.');
  }
}

export interface TrashedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
}

export async function listTrashedPortfolioDriveFiles(
  accessToken: string,
): Promise<TrashedDriveFile[]> {
  const q = encodeURIComponent(
    `trashed = true and appProperties has { key='portfolioApp' and value='rrpandit-saas' }`,
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,mimeType,size,modifiedTime)&pageSize=50`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { files?: TrashedDriveFile[] };
  return data.files || [];
}

export interface GmailConnectionStatus {
  connected: boolean;
  email: string;
  hasGmailSendScope: boolean;
  isExpectedAdmin: boolean;
  expiresInSec: number;
  requiresReauth: boolean;
  error?: string;
}

export async function verifyGmailSenderConnection(
  accessToken?: string | null,
): Promise<GmailConnectionStatus> {
  const token = accessToken || getSuperAdminGmailAccessToken();
  if (!token) {
    return {
      connected: false,
      email: '',
      hasGmailSendScope: false,
      isExpectedAdmin: false,
      expiresInSec: 0,
      requiresReauth: true,
      error: 'No active Gmail access token in this browser session.',
    };
  }

  try {
    const res = await fetch('/api/notifications/gmail-verify', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json().catch(() => ({}))) as Partial<GmailConnectionStatus>;
    return {
      connected: Boolean(data.connected),
      email: data.email || '',
      hasGmailSendScope: Boolean(data.hasGmailSendScope),
      isExpectedAdmin: Boolean(data.isExpectedAdmin),
      expiresInSec: Number(data.expiresInSec || 0),
      requiresReauth: Boolean(data.requiresReauth ?? !data.connected),
      error: data.error,
    };
  } catch {
    return {
      connected: false,
      email: '',
      hasGmailSendScope: false,
      isExpectedAdmin: false,
      expiresInSec: 0,
      requiresReauth: true,
      error: 'Unable to check Gmail token status right now.',
    };
  }
}

export class GmailDispatchError extends Error {
  requiresReauth: boolean;
  constructor(message: string, requiresReauth = false) {
    super(message);
    this.name = 'GmailDispatchError';
    this.requiresReauth = requiresReauth;
  }
}

/**
 * Sends an automated approval confirmation email from Super Admin's connected Gmail (rrpandit.in@gmail.com).
 * Uses RFC 2047 UTF-8 headers and multipart/alternative (text + HTML) MIME via backend relay.
 */
export async function sendApprovalEmailViaGmail(params: {
  accessToken: string;
  tenant: Pick<
    TenantAccount,
    'email' | 'fullName' | 'preferredSlug' | 'templateType' | 'institution' | 'statusReason'
  >;
  config: Pick<
    PlatformConfig,
    | 'primaryDomainHost'
    | 'fallbackDomainHost'
    | 'approvalEmailSubject'
    | 'approvalEmailBodyTemplate'
  >;
  origin?: string;
  statusNoteOverride?: string;
}): Promise<{ messageId: string; threadId: string; subject: string; senderEmail: string }> {
  const rendered = renderApprovalEmailTemplate({
    tenant: params.tenant,
    config: params.config,
    origin: params.origin,
    statusNoteOverride: params.statusNoteOverride,
  });

  try {
    const res = await fetch('/api/notifications/send-approval', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        toEmail: rendered.toEmail,
        subject: rendered.subject,
        textBody: rendered.textBody,
        htmlBody: rendered.htmlBody,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      sent?: boolean;
      messageId?: string;
      threadId?: string;
      senderEmail?: string;
      requiresReauth?: boolean;
      error?: string;
    };

    if (!res.ok || !data.sent) {
      throw new GmailDispatchError(
        data.error || 'Gmail API rejected sending the approval confirmation email.',
        Boolean(data.requiresReauth),
      );
    }

    return {
      messageId: data.messageId || '',
      threadId: data.threadId || '',
      subject: rendered.subject,
      senderEmail: data.senderEmail || SUPER_ADMIN_EMAIL,
    };
  } catch (err) {
    if (err instanceof GmailDispatchError) throw err;

    // Fallback directly to Gmail REST API if backend relay is unreachable
    const rawMime = buildApprovalMimeMessage({
      toEmail: rendered.toEmail,
      fromEmail: SUPER_ADMIN_EMAIL,
      subject: rendered.subject,
      textBody: rendered.textBody,
      htmlBody: rendered.htmlBody,
    });

    const directRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        raw: encodeBase64UrlUtf8(rawMime),
      }),
    });

    const directData = (await directRes.json().catch(() => ({}))) as {
      id?: string;
      threadId?: string;
      error?: { message?: string };
    };
    if (!directRes.ok) {
      throw new GmailDispatchError(
        directData.error?.message || 'Gmail API rejected sending the approval email.',
        directRes.status === 401 || directRes.status === 403,
      );
    }
    return {
      messageId: directData.id || '',
      threadId: directData.threadId || '',
      subject: rendered.subject,
      senderEmail: SUPER_ADMIN_EMAIL,
    };
  }
}
