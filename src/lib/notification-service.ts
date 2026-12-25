import {
  SUPER_ADMIN_EMAIL,
  buildAutoPortfolioUrls,
  getTemplateDefinition,
} from './platform-logic.ts';
import type { PlatformConfig, TenantAccount } from './saas-types';

export const DEFAULT_APPROVAL_EMAIL_SUBJECT =
  'Your Educator Portfolio Access Is Approved - {{primaryUrl}}';

export const DEFAULT_APPROVAL_EMAIL_BODY = [
  'Hello {{fullName}},',
  '',
  'Your paid portfolio access request has been verified and approved by the Platform Administrator ({{adminEmail}}).',
  '',
  'Template Assigned: {{templateName}}',
  'Auto-Generated Subdomain Link: {{primaryUrl}}',
  'Backup Subdomain Link: {{fallbackUrl}}',
  'Instant Live Web Link: {{pathUrl}}',
  '',
  'Next Steps:',
  '1. Sign in using your registered Google account ({{email}}) on the Educator Portal.',
  '2. Connect your own Google Drive so your photos, marksheets, and PDFs stay under your own Google storage.',
  '3. Optional: Attach your own custom domain using the in-app DNS verification tool (no extra fee).',
  '',
  'Administrator Note: {{statusNote}}',
  '',
  'Please note that you are solely responsible for the authenticity and legality of all documents and academic records published on your portfolio.',
  '',
  'Regards,',
  'RRPandit Platform Administration',
  '{{adminEmail}}',
].join('\n');

export function sanitizeEmailHeaderValue(value: string): string {
  return String(value || '')
    .replace(/[\r\n\0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isValidEmailAddress(email: string): boolean {
  const clean = sanitizeEmailHeaderValue(email);
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(clean) && clean.length <= 160;
}

export function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function encodeUtf8Bytes(input: string): Uint8Array {
  return new TextEncoder().encode(input);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function encodeBase64UrlUtf8(input: string): string {
  return bytesToBase64(encodeUtf8Bytes(input))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Encodes a MIME header value using RFC 2047 UTF-8 Base64 when non-ASCII characters are present.
 */
export function encodeRfc2047Header(value: string): string {
  const clean = sanitizeEmailHeaderValue(value);
  if (/^[\x20-\x7E]*$/.test(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${bytesToBase64(encodeUtf8Bytes(clean))}?=`;
}

export interface RenderedApprovalEmail {
  toEmail: string;
  senderEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  templateName: string;
  portfolioUrls: {
    pathUrl: string;
    subdomainPrimaryUrl: string;
    subdomainFallbackUrl: string;
    primaryHost: string;
  };
}

export function renderApprovalEmailTemplate(params: {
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
}): RenderedApprovalEmail {
  const tpl = getTemplateDefinition(params.tenant.templateType);
  const urls = buildAutoPortfolioUrls(
    params.tenant.preferredSlug,
    params.origin || '',
    params.config,
  );

  const tokens: Record<string, string> = {
    fullName: params.tenant.fullName || 'Educator',
    email: params.tenant.email,
    templateName: tpl.name,
    primaryUrl: urls.subdomainPrimaryUrl,
    fallbackUrl: urls.subdomainFallbackUrl,
    pathUrl: urls.pathUrl,
    adminEmail: SUPER_ADMIN_EMAIL,
    institution: params.tenant.institution || 'Academic Institution',
    statusNote:
      params.statusNoteOverride?.trim() ||
      params.tenant.statusReason?.trim() ||
      'Paid access request verified by Super Admin.',
  };

  const replaceTokens = (raw: string): string =>
    raw.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => tokens[key] ?? '');

  const subjectTemplate =
    (params.config.approvalEmailSubject || '').trim() || DEFAULT_APPROVAL_EMAIL_SUBJECT;
  const bodyTemplate =
    (params.config.approvalEmailBodyTemplate || '').trim() || DEFAULT_APPROVAL_EMAIL_BODY;

  const subject = sanitizeEmailHeaderValue(replaceTokens(subjectTemplate)).slice(0, 240);
  const textBody = replaceTokens(bodyTemplate).replace(/\r\n/g, '\n');

  const htmlParagraphs = textBody
    .split(/\n{2,}/)
    .map((block) => {
      const escaped = escapeHtml(block).replace(/\n/g, '<br />');
      return `<p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#2F3734;">${escaped}</p>`;
    })
    .join('');

  const htmlBody = [
    '<!DOCTYPE html>',
    '<html lang="en"><body style="margin:0;padding:24px;background-color:#FAF8F5;font-family:Inter,Arial,sans-serif;color:#1F2421;">',
    '<div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #D9DFDD;border-radius:16px;padding:28px;">',
    '<p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#5C6E6C;">RRPandit Educator Portfolio Service</p>',
    `<h1 style="margin:0 0 18px 0;font-size:22px;line-height:1.3;color:#1F2421;">Access Verified &amp; Portfolio Activated</h1>`,
    `<div style="margin:0 0 20px 0;padding:14px 16px;background:#FAF8F5;border:1px solid #E5E9E7;border-radius:12px;">`,
    `<p style="margin:0 0 6px 0;font-size:12px;color:#525E5A;">Assigned Template: <strong style="color:#1F2421;">${escapeHtml(tpl.name)}</strong></p>`,
    `<p style="margin:0 0 6px 0;font-size:12px;color:#525E5A;">Subdomain Link: <a href="${escapeHtml(urls.subdomainPrimaryUrl)}" style="color:#BB7154;font-weight:600;">${escapeHtml(urls.subdomainPrimaryUrl)}</a></p>`,
    `<p style="margin:0;font-size:12px;color:#525E5A;">Live Portal Link: <a href="${escapeHtml(urls.pathUrl)}" style="color:#5C6E6C;font-weight:600;">${escapeHtml(urls.pathUrl)}</a></p>`,
    '</div>',
    htmlParagraphs,
    '<hr style="border:none;border-top:1px solid #E5E9E7;margin:20px 0;" />',
    `<p style="margin:0;font-size:11px;line-height:1.5;color:#525E5A;">Sent automatically via Platform Owner Gmail (${escapeHtml(SUPER_ADMIN_EMAIL)}).</p>`,
    '</div></body></html>',
  ].join('');

  return {
    toEmail: sanitizeEmailHeaderValue(params.tenant.email).toLowerCase(),
    senderEmail: SUPER_ADMIN_EMAIL,
    subject,
    textBody,
    htmlBody,
    templateName: tpl.name,
    portfolioUrls: urls,
  };
}

export function buildApprovalMimeMessage(params: {
  toEmail: string;
  fromEmail: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
}): string {
  const safeTo = sanitizeEmailHeaderValue(params.toEmail);
  const safeFrom = sanitizeEmailHeaderValue(params.fromEmail);
  const safeSubject = encodeRfc2047Header(params.subject);
  const plain = params.textBody.replace(/\r?\n/g, '\r\n');

  if (!params.htmlBody) {
    return [
      `To: ${safeTo}`,
      `From: RRPandit Platform Admin <${safeFrom}>`,
      `Reply-To: ${safeFrom}`,
      `Subject: ${safeSubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      plain,
    ].join('\r\n');
  }

  const boundary = `rrpandit_alt_${Date.now().toString(36)}`;
  const html = params.htmlBody.replace(/\r?\n/g, '\r\n');

  return [
    `To: ${safeTo}`,
    `From: RRPandit Platform Admin <${safeFrom}>`,
    `Reply-To: ${safeFrom}`,
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    plain,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    html,
    '',
    `--${boundary}--`,
  ].join('\r\n');
}

export function selectTenantsNeedingApprovalEmail(tenants: TenantAccount[]): TenantAccount[] {
  return tenants.filter(
    (t) =>
      t.status === 'active' &&
      (!t.approvalEmailSent || t.approvalEmailStatus === 'failed' || t.approvalEmailStatus === 'not_sent'),
  );
}
