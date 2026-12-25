export type TemplateId = 'bed' | 'med' | 'educator';

export type AccessStatus = 'pending_verification' | 'active' | 'revoked';

export type PortfolioItemType = 'photo' | 'video' | 'pdf' | 'record' | 'achievement';

export interface SemesterRecord {
  semester: string;
  theoryPapers: string;
  practicalGrade: string;
  marksSummary: string;
  gpa: string;
  drivePreviewUrl?: string;
}

export interface InternshipRecord {
  schoolName: string;
  teachingHours: string;
  classesHandled: string;
  mentorFeedback: string;
  reflectionNotes: string;
  drivePreviewUrl?: string;
}

export interface PlatformConfig {
  registrationOpen: boolean;
  paidServiceFeeLabel: string;
  paidServiceInstructions: string;
  policyVersion: string;
  termsSummaryNote?: string;
  primaryDomainHost: string;
  fallbackDomainHost: string;
  lovableLandingUrl?: string;
  grievanceEmail: string;
  autoSendApprovalEmail?: boolean;
  approvalEmailSubject?: string;
  approvalEmailBodyTemplate?: string;
  updatedAt?: unknown;
}

export interface SuperAdminVault {
  ownerEmail: string;
  userId: string;
  passwordHash: string;
  passwordSalt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminDriveAccount {
  id: string;
  email: string;
  label: string;
  folderId?: string;
  quotaUsedBytes: number;
  quotaLimitBytes: number;
  usagePercent: number;
  priority: number;
  active: boolean;
  lastCheckedAt?: string;
  updatedAt?: unknown;
}

export interface AdminAsset {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  driveAccountEmail: string;
  driveFileId: string;
  category: string;
  createdAt?: unknown;
}

export interface TenantAccount {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  institution?: string;
  professionRole?: string;
  rollNo?: string;
  batch?: string;
  pedagogySubjects?: string;
  preferredSlug: string;
  templateType: TemplateId;
  status: AccessStatus;
  statusReason?: string;
  paymentNote?: string;
  policyVersionAccepted: string;
  consentAcceptedAt?: string;
  driveConnectedEmail?: string;
  driveFolderId?: string;
  canUseCustomDomain: boolean;
  canAddMultipleDomains: boolean;
  maxCustomDomains: number;
  allowVideoUploads: boolean;
  mustReacceptTerms: boolean;
  isPublicVisible?: boolean;
  primaryCustomDomain?: string;
  extraCustomDomains?: string[];
  lastDomainChangedAtMs?: number;
  approvalEmailSent?: boolean;
  approvalEmailSentAt?: string;
  approvalEmailStatus?: 'not_sent' | 'sent' | 'failed';
  approvalEmailMessageId?: string;
  approvalEmailError?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TenantPortfolioItem {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  sectionKey: string;
  itemType: PortfolioItemType;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TenantInquiry {
  id: string;
  ownerUid: string;
  visitorName: string;
  visitorEmail: string;
  visitorPhone?: string;
  organization?: string;
  subject: string;
  message: string;
  kind: 'contact' | 'resume_pass';
  isRead: boolean;
  createdAt?: unknown;
}

export interface PublicPortfolioMetric {
  label: string;
  value: string;
}

export interface PublicPortfolio {
  ownerUid: string;
  slug: string;
  status: AccessStatus;
  templateType: TemplateId;
  displayName: string;
  rollNo?: string;
  batch?: string;
  pedagogySubjects?: string;
  preferredGrades?: string;
  profilePhotoDriveUrl?: string;
  isPublicVisible?: boolean;
  headline?: string;
  tagline?: string;
  credentialLine?: string;
  institution?: string;
  location?: string;
  publicEmail?: string;
  aboutBody?: string;
  philosophyBody?: string;
  resumeDriveFileId?: string;
  resumeDriveUrl?: string;
  resumeFileName?: string;
  semesters?: SemesterRecord[];
  internships?: InternshipRecord[];
  metrics?: PublicPortfolioMetric[];
  updatedAt?: unknown;
}

export interface PublicPortfolioItem {
  id: string;
  ownerUid: string;
  slug: string;
  tenantStatus: AccessStatus;
  sectionKey: string;
  itemType: PortfolioItemType;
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
  updatedAt?: unknown;
}

export interface DomainMapping {
  hostname: string;
  ownerUid: string;
  slug: string;
  status: 'pending_dns' | 'active' | 'revoked';
  txtToken: string;
  isPrimary: boolean;
  verifiedAt?: string;
  updatedAt?: unknown;
}

export interface ConsentAuditLog {
  id: string;
  uid: string;
  email: string;
  policyVersion: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
  acceptedAcceptableUse: boolean;
  antiForgeryAttested: boolean;
  userAgent?: string;
  acceptedAt?: unknown;
}

export interface AbuseReport {
  id: string;
  targetSlug: string;
  targetDomain?: string;
  reporterName: string;
  reporterEmail: string;
  category: string;
  details: string;
  status: 'open' | 'reviewed' | 'action_taken' | 'dismissed';
  createdAt?: unknown;
}

export interface EmailNotificationLog {
  id: string;
  tenantUid: string;
  recipientEmail: string;
  recipientName: string;
  senderEmail: string;
  slug: string;
  templateType: TemplateId;
  subject: string;
  status: 'sent' | 'failed';
  gmailMessageId?: string;
  gmailThreadId?: string;
  errorMessage?: string;
  triggerSource: 'approval' | 'retry' | 'batch' | 'test';
  createdAt?: unknown;
}
