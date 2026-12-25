import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildApprovalMimeMessage,
  encodeBase64UrlUtf8,
  encodeRfc2047Header,
  isValidEmailAddress,
  renderApprovalEmailTemplate,
  sanitizeEmailHeaderValue,
  selectTenantsNeedingApprovalEmail,
} from './notification-service';
import type { TenantAccount } from './saas-types';

test('sanitizeEmailHeaderValue strips CRLF injection attempts', () => {
  const malicious = 'anita@example.com\r\nBcc: attacker@evil.com\nSubject: Hacked';
  assert.equal(
    sanitizeEmailHeaderValue(malicious),
    'anita@example.com Bcc: attacker@evil.com Subject: Hacked',
  );
  assert.equal(isValidEmailAddress('educator@gmail.com'), true);
  assert.equal(isValidEmailAddress('not-an-email'), false);
});

test('encodeRfc2047Header preserves ASCII and Base64-encodes UTF-8 subjects', () => {
  assert.equal(encodeRfc2047Header('Approved - anita.rrpandit.online'), 'Approved - anita.rrpandit.online');
  const utf8Header = encodeRfc2047Header('Approved — anita.rrpandit.online');
  assert.match(utf8Header, /^\=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
});

test('renderApprovalEmailTemplate interpolates placeholders and escapes HTML safely', () => {
  const rendered = renderApprovalEmailTemplate({
    tenant: {
      email: 'anita.bed@gmail.com',
      fullName: 'Anita <Sharma>',
      preferredSlug: 'anita-sharma',
      templateType: 'bed',
      institution: 'Pune University',
      statusReason: 'Verified UPI #12345',
    },
    config: {
      primaryDomainHost: 'rrpandit.online',
      fallbackDomainHost: 'rrpandit.web',
      approvalEmailSubject: 'Approved: {{fullName}} — {{primaryUrl}}',
      approvalEmailBodyTemplate:
        'Hi {{fullName}}, your {{templateName}} is live at {{pathUrl}} ({{institution}}).',
    },
    origin: 'https://rrpandit.online',
  });

  assert.equal(rendered.toEmail, 'anita.bed@gmail.com');
  assert.equal(rendered.senderEmail, 'rrpandit.in@gmail.com');
  assert.equal(rendered.subject, 'Approved: Anita <Sharma> — https://anita-sharma.rrpandit.online');
  assert.match(rendered.textBody, /https:\/\/rrpandit\.online\/u\/anita-sharma/);
  assert.match(rendered.htmlBody, /Anita &lt;Sharma&gt;/);
  assert.doesNotMatch(rendered.htmlBody, /Anita <Sharma>/);
});

test('buildApprovalMimeMessage creates RFC multipart/alternative payload and base64url encodes cleanly', () => {
  const mime = buildApprovalMimeMessage({
    toEmail: 'anita@gmail.com',
    fromEmail: 'rrpandit.in@gmail.com',
    subject: 'Portfolio Approved — Welcome',
    textBody: 'Plain text confirmation',
    htmlBody: '<p>HTML confirmation</p>',
  });

  assert.match(mime, /To: anita@gmail\.com/);
  assert.match(mime, /From: RRPandit Platform Admin <rrpandit\.in@gmail\.com>/);
  assert.match(mime, /Subject: =\?UTF-8\?B\?/);
  assert.match(mime, /Content-Type: multipart\/alternative;/);
  assert.match(mime, /Plain text confirmation/);
  assert.match(mime, /<p>HTML confirmation<\/p>/);

  const encoded = encodeBase64UrlUtf8(mime);
  assert.equal(/[+/=]/.test(encoded), false);
});

test('selectTenantsNeedingApprovalEmail returns only active tenants with unsent or failed confirmation', () => {
  const baseTenant: TenantAccount = {
    uid: 'u1',
    email: 'a@gmail.com',
    fullName: 'User One',
    preferredSlug: 'user-one',
    templateType: 'bed',
    status: 'active',
    policyVersionAccepted: '1.0',
    canUseCustomDomain: true,
    canAddMultipleDomains: false,
    maxCustomDomains: 1,
    allowVideoUploads: true,
    mustReacceptTerms: false,
    approvalEmailSent: false,
  };

  const list: TenantAccount[] = [
    baseTenant,
    { ...baseTenant, uid: 'u2', approvalEmailSent: true, approvalEmailStatus: 'sent' },
    { ...baseTenant, uid: 'u3', approvalEmailSent: true, approvalEmailStatus: 'failed' },
    { ...baseTenant, uid: 'u4', status: 'pending_verification', approvalEmailSent: false },
    { ...baseTenant, uid: 'u5', status: 'revoked', approvalEmailSent: false },
  ];

  const queue = selectTenantsNeedingApprovalEmail(list);
  assert.deepEqual(
    queue.map((t) => t.uid),
    ['u1', 'u3'],
  );
});
