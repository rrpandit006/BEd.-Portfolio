import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { generateSaltHex, hashSecretPBKDF2, verifySecretPBKDF2 } from './crypto-vault';
import { db, handleFirestoreError, OperationType } from './firebase-client';
import { extractGoogleDriveFileId } from './drive-utils';
import { DEFAULT_BED_SEMESTERS } from './bed-sample-data';
import {
  DEFAULT_FALLBACK_DOMAIN,
  DEFAULT_PRIMARY_DOMAIN,
  GRIEVANCE_DEFAULT_EMAIL,
  SUPER_ADMIN_EMAIL,
  getTemplateDefinition,
  normalizeCustomHostname,
  sanitizeSlug,
} from './platform-logic';
import type {
  AbuseReport,
  AccessStatus,
  AdminAsset,
  AdminDriveAccount,
  ConsentAuditLog,
  DomainMapping,
  EmailNotificationLog,
  PlatformConfig,
  PublicPortfolio,
  PublicPortfolioItem,
  SuperAdminVault,
  TemplateId,
  TenantAccount,
  TenantInquiry,
  TenantPortfolioItem,
} from './saas-types';
import {
  DEFAULT_APPROVAL_EMAIL_BODY,
  DEFAULT_APPROVAL_EMAIL_SUBJECT,
} from './notification-service';

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  registrationOpen: true,
  paidServiceFeeLabel: 'Paid Membership Service (Verified Educator Access)',
  paidServiceInstructions:
    'Complete your application below and keep your payment / UPI reference handy. Once our Super Admin verifies your application, your confirmation email will be sent automatically.',
  policyVersion: '1.0',
  termsSummaryNote:
    'Users retain full responsibility for uploaded marksheets, certificates, and media stored in their own Google Drive. Intermediary takedown applies to unlawful content.',
  primaryDomainHost: DEFAULT_PRIMARY_DOMAIN,
  fallbackDomainHost: DEFAULT_FALLBACK_DOMAIN,
  lovableLandingUrl: '',
  grievanceEmail: GRIEVANCE_DEFAULT_EMAIL,
  autoSendApprovalEmail: true,
  approvalEmailSubject: DEFAULT_APPROVAL_EMAIL_SUBJECT,
  approvalEmailBodyTemplate: DEFAULT_APPROVAL_EMAIL_BODY,
};

// ---------------- PLATFORM CONFIG ----------------

export async function getPlatformConfig(): Promise<PlatformConfig> {
  try {
    const snap = await getDoc(doc(db, 'platformConfig', 'global'));
    if (!snap.exists()) return DEFAULT_PLATFORM_CONFIG;
    return { ...DEFAULT_PLATFORM_CONFIG, ...(snap.data() as PlatformConfig) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'platformConfig/global');
  }
}

export function subscribePlatformConfig(cb: (cfg: PlatformConfig) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'platformConfig', 'global'),
    (snap) => {
      if (snap.exists()) {
        cb({ ...DEFAULT_PLATFORM_CONFIG, ...(snap.data() as PlatformConfig) });
      } else {
        cb(DEFAULT_PLATFORM_CONFIG);
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, 'platformConfig/global');
    },
  );
}

export async function savePlatformConfig(cfg: PlatformConfig): Promise<void> {
  try {
    await setDoc(doc(db, 'platformConfig', 'global'), {
      registrationOpen: cfg.registrationOpen,
      paidServiceFeeLabel: cfg.paidServiceFeeLabel.trim().slice(0, 120),
      paidServiceInstructions: cfg.paidServiceInstructions.trim().slice(0, 1000),
      policyVersion: cfg.policyVersion.trim().slice(0, 40) || '1.0',
      termsSummaryNote: (cfg.termsSummaryNote || '').trim().slice(0, 500),
      primaryDomainHost: normalizeCustomHostname(cfg.primaryDomainHost) || DEFAULT_PRIMARY_DOMAIN,
      fallbackDomainHost: normalizeCustomHostname(cfg.fallbackDomainHost) || DEFAULT_FALLBACK_DOMAIN,
      lovableLandingUrl: (cfg.lovableLandingUrl || '').trim().slice(0, 300),
      grievanceEmail: (cfg.grievanceEmail || GRIEVANCE_DEFAULT_EMAIL).trim().slice(0, 160),
      autoSendApprovalEmail: cfg.autoSendApprovalEmail !== false,
      approvalEmailSubject:
        (cfg.approvalEmailSubject || DEFAULT_APPROVAL_EMAIL_SUBJECT).trim().slice(0, 240) ||
        DEFAULT_APPROVAL_EMAIL_SUBJECT,
      approvalEmailBodyTemplate:
        (cfg.approvalEmailBodyTemplate || DEFAULT_APPROVAL_EMAIL_BODY).trim().slice(0, 3000) ||
        DEFAULT_APPROVAL_EMAIL_BODY,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformConfig/global');
  }
}

// ---------------- SUPER ADMIN VAULT (STEP 2: USER ID & PASSWORD) ----------------

export async function fetchSuperAdminVaultStatus(): Promise<{
  initialized: boolean;
  userIdHint?: string;
}> {
  try {
    const snap = await getDoc(doc(db, 'platformSecrets', 'superAdmin'));
    if (!snap.exists()) return { initialized: false };
    const data = snap.data() as SuperAdminVault;
    return { initialized: true, userIdHint: data.userId };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'platformSecrets/superAdmin');
  }
}

export async function initializeSuperAdminVault(userId: string, password: string): Promise<void> {
  const cleanId = userId.trim();
  if (cleanId.length < 3) throw new Error('Super Admin User ID must be at least 3 characters.');
  if (password.length < 6) throw new Error('Super Admin Password must be at least 6 characters.');

  const salt = generateSaltHex(16);
  const hash = await hashSecretPBKDF2(password, salt);

  try {
    await setDoc(doc(db, 'platformSecrets', 'superAdmin'), {
      ownerEmail: SUPER_ADMIN_EMAIL,
      userId: cleanId.slice(0, 80),
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformSecrets/superAdmin');
  }
}

export async function verifySuperAdminVault(userId: string, password: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'platformSecrets', 'superAdmin'));
    if (!snap.exists()) return false;
    const vault = snap.data() as SuperAdminVault;
    if (vault.userId.trim() !== userId.trim()) return false;
    return await verifySecretPBKDF2(password, vault.passwordSalt, vault.passwordHash);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'platformSecrets/superAdmin');
  }
}

// ---------------- TENANT ONBOARDING, CONSENT LOGS & PUBLIC PROJECTION ----------------

export async function getTenantByUid(uid: string): Promise<TenantAccount | null> {
  try {
    const snap = await getDoc(doc(db, 'tenants', uid));
    return snap.exists() ? (snap.data() as TenantAccount) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `tenants/${uid}`);
  }
}

export function subscribeTenantByUid(
  uid: string,
  cb: (tenant: TenantAccount | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'tenants', uid),
    (snap) => cb(snap.exists() ? (snap.data() as TenantAccount) : null),
    (err) => handleFirestoreError(err, OperationType.GET, `tenants/${uid}`),
  );
}

export async function submitPaidAccessApplication(params: {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  institution: string;
  professionRole?: string;
  rollNo?: string;
  batch?: string;
  pedagogySubjects?: string;
  desiredSlug: string;
  templateType?: TemplateId;
  paymentNote?: string;
  policyVersion: string;
  primaryDomainHost: string;
  fallbackDomainHost: string;
}): Promise<TenantAccount> {
  const slug = sanitizeSlug(params.desiredSlug) || sanitizeSlug(params.fullName) || `user-${params.uid.slice(0, 6)}`;
  const existingPublic = await getDoc(doc(db, 'publicPortfolios', slug));
  const finalSlug =
    existingPublic.exists() && existingPublic.data()?.ownerUid !== params.uid
      ? `${slug}-${params.uid.slice(0, 4).toLowerCase()}`
      : slug;

  const templateType: TemplateId = params.templateType || 'bed';
  const tpl = getTemplateDefinition(templateType);
  const nowIso = new Date().toISOString();

  const tenantDoc: Record<string, unknown> = {
    uid: params.uid,
    email: params.email.trim().toLowerCase(),
    fullName: params.fullName.trim().slice(0, 120),
    phone: (params.phone || '').trim().slice(0, 40),
    institution: params.institution.trim().slice(0, 180),
    professionRole: (params.professionRole || 'B.Ed. Student').trim().slice(0, 120),
    rollNo: (params.rollNo || '').trim().slice(0, 60),
    batch: (params.batch || '').trim().slice(0, 40),
    pedagogySubjects: (params.pedagogySubjects || '').trim().slice(0, 200),
    preferredSlug: finalSlug,
    templateType,
    status: 'pending_verification',
    statusReason: 'B.Ed. portfolio application submitted and awaiting Admin approval.',
    paymentNote: (params.paymentNote || '').trim().slice(0, 300),
    policyVersionAccepted: params.policyVersion,
    consentAcceptedAt: nowIso,
    driveConnectedEmail: params.email.trim().toLowerCase(),
    driveFolderId: '',
    canUseCustomDomain: true,
    canAddMultipleDomains: false,
    maxCustomDomains: 1,
    allowVideoUploads: true,
    mustReacceptTerms: false,
    isPublicVisible: true,
    primaryCustomDomain: '',
    extraCustomDomains: [],
    lastDomainChangedAtMs: 0,
    approvalEmailSent: false,
    approvalEmailStatus: 'not_sent',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'tenants', params.uid), tenantDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tenants/${params.uid}`);
  }

  // Write immutable legal consent audit log
  const logId = `consent_${params.uid}_${Date.now()}`;
  try {
    await setDoc(doc(db, 'consentLogs', logId), {
      uid: params.uid,
      email: params.email.trim().toLowerCase(),
      policyVersion: params.policyVersion,
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedAcceptableUse: true,
      antiForgeryAttested: true,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 300) : 'web',
      acceptedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `consentLogs/${logId}`);
  }

  // Reserve subdomain handles as pending_dns (Super Admin activation activates publicPortfolio)
  for (const host of [`${finalSlug}.${params.primaryDomainHost}`, `${finalSlug}.${params.fallbackDomainHost}`]) {
    const cleanHost = normalizeCustomHostname(host);
    if (!cleanHost) continue;
    try {
      await setDoc(doc(db, 'domainDirectory', cleanHost), {
        hostname: cleanHost,
        ownerUid: params.uid,
        slug: finalSlug,
        status: 'pending_dns',
        txtToken: `auto-${finalSlug}`,
        isPrimary: false,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore duplicate subdomain claim
    }
  }

  return {
    ...(tenantDoc as unknown as TenantAccount),
    status: 'pending_verification',
    preferredSlug: finalSlug,
    headline: tpl.defaultHeadline,
  } as TenantAccount;
}

export async function reacceptTenantPolicyVersion(
  uid: string,
  email: string,
  policyVersion: string,
): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'tenants', uid), {
      policyVersionAccepted: policyVersion,
      consentAcceptedAt: nowIso,
      mustReacceptTerms: false,
      updatedAt: serverTimestamp(),
    });
    const logId = `consent_${uid}_${Date.now()}`;
    await setDoc(doc(db, 'consentLogs', logId), {
      uid,
      email: email.trim().toLowerCase(),
      policyVersion,
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedAcceptableUse: true,
      antiForgeryAttested: true,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 300) : 'web',
      acceptedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tenants/${uid}`);
  }
}

// ---------------- SUPER ADMIN: USER POLICY MANAGER ----------------

export function subscribeAllTenants(cb: (tenants: TenantAccount[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'tenants'),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as TenantAccount);
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'tenants'),
  );
}

export function subscribeAllConsentLogs(cb: (logs: ConsentAuditLog[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'consentLogs'),
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConsentAuditLog, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'consentLogs'),
  );
}

export function subscribeAllAbuseReports(cb: (reports: AbuseReport[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'abuseReports'),
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AbuseReport, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'abuseReports'),
  );
}

export async function superAdminUpdateTenantStatusAndPolicies(params: {
  tenant: TenantAccount;
  status: AccessStatus;
  statusReason: string;
  canUseCustomDomain: boolean;
  canAddMultipleDomains: boolean;
  maxCustomDomains: number;
  allowVideoUploads: boolean;
  mustReacceptTerms: boolean;
  templateType: TemplateId;
  primaryDomainHost: string;
  fallbackDomainHost: string;
  markApprovalEmailSent?: boolean;
  approvalEmailStatus?: 'not_sent' | 'sent' | 'failed';
  approvalEmailMessageId?: string;
  approvalEmailError?: string;
}): Promise<void> {
  const { tenant } = params;
  const uid = tenant.uid;
  const slug = tenant.preferredSlug;
  const tpl = getTemplateDefinition(params.templateType);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tenants', uid), {
      status: params.status,
      statusReason: params.statusReason.trim().slice(0, 400),
      canUseCustomDomain: params.canUseCustomDomain,
      canAddMultipleDomains: params.canAddMultipleDomains,
      maxCustomDomains: params.canAddMultipleDomains ? Math.max(2, Math.min(10, params.maxCustomDomains)) : 1,
      allowVideoUploads: params.allowVideoUploads,
      mustReacceptTerms: params.mustReacceptTerms,
      templateType: params.templateType,
      ...(params.markApprovalEmailSent
        ? {
            approvalEmailSent: true,
            approvalEmailSentAt: new Date().toISOString(),
            approvalEmailStatus: 'sent',
            approvalEmailMessageId: (params.approvalEmailMessageId || '').slice(0, 160),
            approvalEmailError: '',
          }
        : params.approvalEmailStatus
          ? {
              approvalEmailStatus: params.approvalEmailStatus,
              approvalEmailError: (params.approvalEmailError || '').slice(0, 400),
            }
          : {}),
      updatedAt: serverTimestamp(),
    });

    // Keep public portfolio mirror synced synchronously with tenant status
    const pubRef = doc(db, 'publicPortfolios', slug);
    const pubSnap = await getDoc(pubRef);
    const existingPub = pubSnap.exists() ? (pubSnap.data() as Partial<PublicPortfolio>) : {};

    batch.set(pubRef, {
      ownerUid: uid,
      slug,
      status: params.status,
      templateType: params.templateType,
      displayName: existingPub.displayName || tenant.fullName,
      rollNo: existingPub.rollNo ?? tenant.rollNo ?? '',
      batch: existingPub.batch ?? tenant.batch ?? '',
      pedagogySubjects: existingPub.pedagogySubjects ?? tenant.pedagogySubjects ?? '',
      preferredGrades: existingPub.preferredGrades || '',
      profilePhotoDriveUrl: existingPub.profilePhotoDriveUrl || '',
      isPublicVisible: existingPub.isPublicVisible ?? tenant.isPublicVisible ?? true,
      headline: existingPub.headline || tpl.defaultHeadline,
      tagline:
        existingPub.tagline ||
        `${tenant.professionRole || tpl.audience} · Documented portfolio archive.`,
      credentialLine: existingPub.credentialLine || tpl.defaultCredentialLine,
      institution: existingPub.institution || tenant.institution || '',
      location: existingPub.location || '',
      publicEmail: existingPub.publicEmail || tenant.email,
      aboutBody: existingPub.aboutBody || '',
      philosophyBody: existingPub.philosophyBody || '',
      resumeDriveFileId: existingPub.resumeDriveFileId || '',
      resumeDriveUrl: existingPub.resumeDriveUrl || '',
      resumeFileName: existingPub.resumeFileName || '',
      semesters:
        existingPub.semesters && existingPub.semesters.length > 0
          ? existingPub.semesters
          : DEFAULT_BED_SEMESTERS,
      internships: existingPub.internships || [],
      updatedAt: serverTimestamp(),
    });

    // Update auto-subdomain & custom domains status in domainDirectory
    const hostStatus = params.status === 'active' ? 'active' : 'revoked';
    const hostList = [
      `${slug}.${params.primaryDomainHost}`,
      `${slug}.${params.fallbackDomainHost}`,
      ...(tenant.primaryCustomDomain ? [tenant.primaryCustomDomain] : []),
      ...(tenant.extraCustomDomains || []),
    ];
    for (const h of hostList) {
      const clean = normalizeCustomHostname(h);
      if (!clean) continue;
      batch.set(
        doc(db, 'domainDirectory', clean),
        {
          hostname: clean,
          ownerUid: uid,
          slug,
          status: hostStatus,
          txtToken: `verified-${slug}`,
          isPrimary: clean === tenant.primaryCustomDomain,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    await batch.commit();

    // Update tenantStatus on publicPortfolio items so public lists respect active/revoked status
    const pubItemsSnap = await getDocs(collection(db, 'publicPortfolios', slug, 'items'));
    if (!pubItemsSnap.empty) {
      const itemBatch = writeBatch(db);
      pubItemsSnap.docs.forEach((d) => {
        itemBatch.update(d.ref, {
          tenantStatus: params.status,
          updatedAt: serverTimestamp(),
        });
      });
      await itemBatch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tenants/${uid}`);
  }
}

export async function toggleTenantPublicVisibility(
  tenant: TenantAccount,
  isPublicVisible: boolean,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tenants', tenant.uid), {
      isPublicVisible,
      updatedAt: serverTimestamp(),
    });
    const pubRef = doc(db, 'publicPortfolios', tenant.preferredSlug);
    const pubSnap = await getDoc(pubRef);
    if (pubSnap.exists()) {
      batch.update(pubRef, {
        isPublicVisible,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenant.uid}`);
  }
}

export async function bumpGlobalPolicyVersion(newVersion: string, summaryNote: string): Promise<void> {
  const cfg = await getPlatformConfig();
  await savePlatformConfig({
    ...cfg,
    policyVersion: newVersion.trim().slice(0, 40),
    termsSummaryNote: summaryNote.trim().slice(0, 500),
  });
}

// ---------------- AUTOMATED GMAIL NOTIFICATION LOGS ----------------

export function subscribeEmailNotificationLogs(
  cb: (logs: EmailNotificationLog[]) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db, 'emailNotifications'),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<EmailNotificationLog, 'id'>) }))
        .sort((a, b) => b.id.localeCompare(a.id));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'emailNotifications'),
  );
}

export async function recordEmailNotificationLog(
  payload: Omit<EmailNotificationLog, 'id' | 'createdAt'>,
): Promise<string> {
  const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'emailNotifications', id), {
      tenantUid: payload.tenantUid.slice(0, 128),
      recipientEmail: payload.recipientEmail.trim().toLowerCase().slice(0, 160),
      recipientName: payload.recipientName.trim().slice(0, 120) || 'Educator',
      senderEmail: SUPER_ADMIN_EMAIL,
      slug: (payload.slug || 'portfolio').slice(0, 63),
      templateType: payload.templateType,
      subject: payload.subject.trim().slice(0, 240) || 'Portfolio Access Approved',
      status: payload.status,
      ...(payload.gmailMessageId ? { gmailMessageId: payload.gmailMessageId.slice(0, 160) } : {}),
      ...(payload.gmailThreadId ? { gmailThreadId: payload.gmailThreadId.slice(0, 160) } : {}),
      ...(payload.errorMessage ? { errorMessage: payload.errorMessage.slice(0, 400) } : {}),
      triggerSource: payload.triggerSource,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `emailNotifications/${id}`);
  }
}

// ---------------- ADMIN MULTI-DRIVE STORAGE POOL ----------------

export function subscribeAdminDrives(cb: (drives: AdminDriveAccount[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'adminDrives'),
    (snap) => {
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AdminDriveAccount, 'id'>) }))
          .sort((a, b) => a.priority - b.priority),
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'adminDrives'),
  );
}

export function subscribeAdminAssets(cb: (assets: AdminAsset[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'adminAssets'),
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAsset, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'adminAssets'),
  );
}

export async function upsertAdminDriveAccount(drive: Omit<AdminDriveAccount, 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'adminDrives', drive.id), {
      email: drive.email.trim().toLowerCase(),
      label: drive.label.trim().slice(0, 100),
      folderId: (drive.folderId || '').slice(0, 160),
      quotaUsedBytes: drive.quotaUsedBytes,
      quotaLimitBytes: drive.quotaLimitBytes,
      usagePercent: drive.usagePercent,
      priority: drive.priority,
      active: drive.active,
      lastCheckedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adminDrives/${drive.id}`);
  }
}

export async function removeAdminDriveAccount(driveId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'adminDrives', driveId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adminDrives/${driveId}`);
  }
}

export async function recordAdminAsset(asset: Omit<AdminAsset, 'id' | 'createdAt'>): Promise<void> {
  const id = `asset_${Date.now()}`;
  try {
    await setDoc(doc(db, 'adminAssets', id), {
      fileName: asset.fileName.slice(0, 200),
      mimeType: asset.mimeType.slice(0, 120),
      sizeBytes: asset.sizeBytes,
      driveAccountEmail: asset.driveAccountEmail.toLowerCase(),
      driveFileId: asset.driveFileId,
      category: asset.category.slice(0, 60),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `adminAssets/${id}`);
  }
}

// ---------------- TENANT PORTFOLIO MANAGEMENT & PUBLIC QUERIES ----------------

export async function listActivePublicPortfolios(): Promise<PublicPortfolio[]> {
  try {
    const q = query(collection(db, 'publicPortfolios'), where('status', '==', 'active'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicPortfolio);
  } catch {
    return [];
  }
}

export async function getPublicPortfolioBySlug(slug: string): Promise<PublicPortfolio | null> {
  const clean = sanitizeSlug(slug);
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'publicPortfolios', clean));
    return snap.exists() ? (snap.data() as PublicPortfolio) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `publicPortfolios/${clean}`);
  }
}

export async function resolveDomainHostname(hostname: string): Promise<DomainMapping | null> {
  const clean = normalizeCustomHostname(hostname);
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'domainDirectory', clean));
    return snap.exists() ? (snap.data() as DomainMapping) : null;
  } catch {
    return null;
  }
}

export async function savePublicPortfolioProfile(profile: PublicPortfolio): Promise<void> {
  const resumeId =
    profile.resumeDriveFileId ||
    extractGoogleDriveFileId(profile.resumeDriveUrl || '') ||
    '';

  try {
    await setDoc(doc(db, 'publicPortfolios', profile.slug), {
      ownerUid: profile.ownerUid,
      slug: profile.slug,
      status: profile.status,
      templateType: profile.templateType,
      displayName: profile.displayName.trim().slice(0, 120),
      rollNo: (profile.rollNo || '').trim().slice(0, 60),
      batch: (profile.batch || '').trim().slice(0, 40),
      pedagogySubjects: (profile.pedagogySubjects || '').trim().slice(0, 200),
      preferredGrades: (profile.preferredGrades || '').trim().slice(0, 160),
      profilePhotoDriveUrl: (profile.profilePhotoDriveUrl || '').trim().slice(0, 360),
      isPublicVisible: profile.isPublicVisible !== false,
      headline: (profile.headline || '').trim().slice(0, 220),
      tagline: (profile.tagline || '').trim().slice(0, 360),
      credentialLine: (profile.credentialLine || '').trim().slice(0, 240),
      institution: (profile.institution || '').trim().slice(0, 180),
      location: (profile.location || '').trim().slice(0, 120),
      publicEmail: (profile.publicEmail || '').trim().slice(0, 160),
      aboutBody: (profile.aboutBody || '').trim().slice(0, 5000),
      philosophyBody: (profile.philosophyBody || '').trim().slice(0, 5000),
      resumeDriveFileId: resumeId.slice(0, 160),
      resumeDriveUrl: (profile.resumeDriveUrl || '').trim().slice(0, 360),
      resumeFileName: (profile.resumeFileName || '').slice(0, 200),
      semesters: (profile.semesters || DEFAULT_BED_SEMESTERS).slice(0, 6),
      internships: (profile.internships || []).slice(0, 12),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `publicPortfolios/${profile.slug}`);
  }
}

export function subscribeTenantItems(
  uid: string,
  cb: (items: TenantPortfolioItem[]) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db, 'tenants', uid, 'items'),
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TenantPortfolioItem, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${uid}/items`),
  );
}

export async function listPublicPortfolioItems(slug: string): Promise<PublicPortfolioItem[]> {
  try {
    const q = query(
      collection(db, 'publicPortfolios', slug, 'items'),
      where('isPublic', '==', true),
      where('tenantStatus', '==', 'active'),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublicPortfolioItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `publicPortfolios/${slug}/items`);
  }
}

export async function createTenantPortfolioItem(params: {
  tenant: TenantAccount;
  sectionKey: string;
  itemType: TenantPortfolioItem['itemType'];
  title: string;
  subtitle?: string;
  caption?: string;
  subjectTag?: string;
  classLevel?: string;
  driveFileId?: string;
  drivePreviewUrl?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  isPublic: boolean;
}): Promise<string> {
  const itemId = `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const { tenant } = params;
  const derivedFileId =
    params.driveFileId || extractGoogleDriveFileId(params.drivePreviewUrl || '') || '';
  const derivedPreviewUrl =
    params.drivePreviewUrl ||
    (derivedFileId ? `https://drive.google.com/file/d/${derivedFileId}/preview` : '');

  const payloadBase = {
    ownerUid: tenant.uid,
    ownerEmail: tenant.email,
    sectionKey: params.sectionKey.slice(0, 80),
    itemType: params.itemType,
    title: params.title.trim().slice(0, 180),
    subtitle: (params.subtitle || '').trim().slice(0, 240),
    caption: (params.caption || '').trim().slice(0, 1000),
    subjectTag: (params.subjectTag || '').trim().slice(0, 120),
    classLevel: (params.classLevel || '').trim().slice(0, 80),
    driveFileId: derivedFileId.slice(0, 160),
    drivePreviewUrl: derivedPreviewUrl.slice(0, 360),
    fileName: (params.fileName || '').slice(0, 200),
    mimeType: (params.mimeType || '').slice(0, 120),
    sizeBytes: params.sizeBytes || 0,
    isPublic: params.isPublic,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', tenant.uid, 'items', itemId), {
      ...payloadBase,
      createdAt: serverTimestamp(),
    });
    if (params.isPublic && tenant.status === 'active') {
      batch.set(doc(db, 'publicPortfolios', tenant.preferredSlug, 'items', itemId), {
        ownerUid: tenant.uid,
        slug: tenant.preferredSlug,
        tenantStatus: tenant.status,
        sectionKey: payloadBase.sectionKey,
        itemType: payloadBase.itemType,
        title: payloadBase.title,
        subtitle: payloadBase.subtitle,
        caption: payloadBase.caption,
        subjectTag: payloadBase.subjectTag,
        classLevel: payloadBase.classLevel,
        driveFileId: payloadBase.driveFileId,
        drivePreviewUrl: payloadBase.drivePreviewUrl,
        fileName: payloadBase.fileName,
        mimeType: payloadBase.mimeType,
        sizeBytes: payloadBase.sizeBytes,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return itemId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tenants/${tenant.uid}/items/${itemId}`);
  }
}

export async function deleteTenantPortfolioItem(
  uid: string,
  slug: string,
  itemId: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tenants', uid, 'items', itemId));
    batch.delete(doc(db, 'publicPortfolios', slug, 'items', itemId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tenants/${uid}/items/${itemId}`);
  }
}

export async function updateTenantDriveConnection(
  uid: string,
  driveEmail: string,
  driveFolderId: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'tenants', uid), {
      driveConnectedEmail: driveEmail.trim().toLowerCase(),
      driveFolderId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tenants/${uid}`);
  }
}

// ---------------- SELF-SERVE CUSTOM DOMAINS (TXT + 7-DAY LOCK + MULTI-DOMAIN GATE) ----------------

export async function saveVerifiedCustomDomain(params: {
  tenant: TenantAccount;
  hostname: string;
  txtToken: string;
  isPrimary: boolean;
  oldPrimaryToReplace?: string;
}): Promise<void> {
  const clean = normalizeCustomHostname(params.hostname);
  if (!clean) throw new Error('Invalid hostname.');

  // Zero domain hijacking: ensure nobody else owns this hostname
  const existing = await getDoc(doc(db, 'domainDirectory', clean));
  if (existing.exists() && existing.data()?.ownerUid !== params.tenant.uid) {
    throw new Error('This domain is already claimed by another account.');
  }

  try {
    const batch = writeBatch(db);
    if (params.isPrimary && params.oldPrimaryToReplace && params.oldPrimaryToReplace !== clean) {
      batch.delete(doc(db, 'domainDirectory', params.oldPrimaryToReplace));
    }

    batch.set(doc(db, 'domainDirectory', clean), {
      hostname: clean,
      ownerUid: params.tenant.uid,
      slug: params.tenant.preferredSlug,
      status: 'active',
      txtToken: params.txtToken.slice(0, 120),
      isPrimary: params.isPrimary,
      verifiedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });

    const nextExtra = params.isPrimary
      ? params.tenant.extraCustomDomains || []
      : Array.from(new Set([...(params.tenant.extraCustomDomains || []), clean]));

    batch.update(doc(db, 'tenants', params.tenant.uid), {
      ...(params.isPrimary
        ? { primaryCustomDomain: clean, lastDomainChangedAtMs: Date.now() }
        : { extraCustomDomains: nextExtra }),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `domainDirectory/${clean}`);
  }
}

// ---------------- INQUIRIES & ABUSE REPORTS ----------------

export async function submitTenantInquiry(
  ownerUid: string,
  payload: Omit<TenantInquiry, 'id' | 'ownerUid' | 'isRead' | 'createdAt'>,
): Promise<void> {
  const id = `inq_${Date.now()}`;
  try {
    await setDoc(doc(db, 'tenants', ownerUid, 'inquiries', id), {
      ownerUid,
      visitorName: payload.visitorName.trim().slice(0, 120),
      visitorEmail: payload.visitorEmail.trim().slice(0, 160),
      visitorPhone: (payload.visitorPhone || '').trim().slice(0, 40),
      organization: (payload.organization || '').trim().slice(0, 160),
      subject: payload.subject.trim().slice(0, 180),
      message: payload.message.trim().slice(0, 2000),
      kind: payload.kind,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tenants/${ownerUid}/inquiries/${id}`);
  }
}

export function subscribeTenantInquiries(
  uid: string,
  cb: (inquiries: TenantInquiry[]) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db, 'tenants', uid, 'inquiries'),
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TenantInquiry, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${uid}/inquiries`),
  );
}

export async function markTenantInquiryRead(
  uid: string,
  inquiryId: string,
  isRead: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'tenants', uid, 'inquiries', inquiryId), { isRead });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tenants/${uid}/inquiries/${inquiryId}`);
  }
}

export async function submitAbuseReport(payload: {
  targetSlug: string;
  targetDomain?: string;
  reporterName: string;
  reporterEmail: string;
  category: string;
  details: string;
}): Promise<void> {
  const id = `rep_${Date.now()}`;
  try {
    await setDoc(doc(db, 'abuseReports', id), {
      targetSlug: payload.targetSlug.trim().slice(0, 80),
      targetDomain: (payload.targetDomain || '').trim().slice(0, 128),
      reporterName: payload.reporterName.trim().slice(0, 120),
      reporterEmail: payload.reporterEmail.trim().slice(0, 160),
      category: payload.category.trim().slice(0, 80),
      details: payload.details.trim().slice(0, 2000),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `abuseReports/${id}`);
  }
}

export async function updateAbuseReportStatus(
  report: AbuseReport,
  status: AbuseReport['status'],
): Promise<void> {
  try {
    await setDoc(doc(db, 'abuseReports', report.id), {
      targetSlug: report.targetSlug,
      targetDomain: report.targetDomain || '',
      reporterName: report.reporterName,
      reporterEmail: report.reporterEmail,
      category: report.category,
      details: report.details,
      status,
      createdAt: report.createdAt || serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `abuseReports/${report.id}`);
  }
}

// ---------------- CASCADE ACCOUNT DELETION (WITH 30-DAY GOOGLE DRIVE TRASH) ----------------

export async function deleteTenantAccountCascade(params: {
  tenant: TenantAccount;
  primaryDomainHost: string;
  fallbackDomainHost: string;
}): Promise<string[]> {
  const { tenant } = params;
  const uid = tenant.uid;
  const slug = tenant.preferredSlug;
  const driveFileIdsToTrash: string[] = [];

  try {
    const [itemsSnap, inqSnap, pubItemsSnap] = await Promise.all([
      getDocs(collection(db, 'tenants', uid, 'items')),
      getDocs(collection(db, 'tenants', uid, 'inquiries')),
      getDocs(collection(db, 'publicPortfolios', slug, 'items')),
    ]);

    const batch = writeBatch(db);
    itemsSnap.docs.forEach((d) => {
      const data = d.data() as TenantPortfolioItem;
      if (data.driveFileId) driveFileIdsToTrash.push(data.driveFileId);
      batch.delete(d.ref);
    });
    inqSnap.docs.forEach((d) => batch.delete(d.ref));
    pubItemsSnap.docs.forEach((d) => batch.delete(d.ref));

    const pubSnap = await getDoc(doc(db, 'publicPortfolios', slug));
    if (pubSnap.exists()) {
      const pubData = pubSnap.data() as PublicPortfolio;
      if (pubData.resumeDriveFileId) driveFileIdsToTrash.push(pubData.resumeDriveFileId);
      batch.delete(pubSnap.ref);
    }

    const hostCandidates = [
      `${slug}.${params.primaryDomainHost}`,
      `${slug}.${params.fallbackDomainHost}`,
      ...(tenant.primaryCustomDomain ? [tenant.primaryCustomDomain] : []),
      ...(tenant.extraCustomDomains || []),
    ];
    for (const h of hostCandidates) {
      const clean = normalizeCustomHostname(h);
      if (clean) batch.delete(doc(db, 'domainDirectory', clean));
    }

    batch.delete(doc(db, 'tenants', uid));
    await batch.commit();

    return Array.from(new Set(driveFileIdsToTrash));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tenants/${uid}`);
  }
}
