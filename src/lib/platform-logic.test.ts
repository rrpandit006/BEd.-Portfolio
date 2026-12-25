import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAutoPortfolioUrls,
  canChangePrimaryDomain,
  DOMAIN_CHANGE_COOLDOWN_MS,
  evaluateCustomDomainAllowance,
  extractSubdomainSlug,
  getTemplateDefinition,
  isSuperAdminEmail,
  needsPolicyReacceptance,
  normalizeCustomHostname,
  resolvePlatformRootOrigin,
  sanitizeSlug,
  selectAdminDriveForUpload,
} from './platform-logic';
import type { AdminDriveAccount } from './saas-types';

test('isSuperAdminEmail strictly recognizes only rrpandit.in@gmail.com', () => {
  assert.equal(isSuperAdminEmail('rrpandit.in@gmail.com'), true);
  assert.equal(isSuperAdminEmail('  RRPANDIT.IN@GMAIL.COM '), true);
  assert.equal(isSuperAdminEmail('rrpandit006@gmail.com'), false);
  assert.equal(isSuperAdminEmail('other@gmail.com'), false);
});

test('sanitizeSlug normalizes user handles and guards reserved routes', () => {
  assert.equal(sanitizeSlug('Anita Sharma 2026!'), 'anita-sharma-2026');
  assert.equal(sanitizeSlug('admin'), 'admin-portfolio');
  assert.equal(sanitizeSlug('a'), '');
});

test('auto URL generation falls back cleanly when primary domain expires', () => {
  const onRunApp = buildAutoPortfolioUrls('anita', 'https://my-app-123.asia-southeast1.run.app', {
    primaryDomainHost: 'rrpandit.online',
    fallbackDomainHost: 'rrpandit.web',
  });
  assert.equal(onRunApp.pathUrl, 'https://my-app-123.asia-southeast1.run.app/u/anita');
  assert.equal(onRunApp.subdomainPrimaryUrl, 'https://anita.rrpandit.online');
  assert.equal(onRunApp.subdomainFallbackUrl, 'https://anita.rrpandit.web');

  assert.equal(
    resolvePlatformRootOrigin('https://rushikesh.rrpandit.online/apply', 'rrpandit.online', 'rrpandit.web'),
    'https://rrpandit.online',
  );
});

test('primary custom domain change enforces strict 7-day cooldown', () => {
  const day0 = 1_700_000_000_000;
  assert.equal(canChangePrimaryDomain(undefined, day0).allowed, true);

  const afterThreeDays = canChangePrimaryDomain(day0, day0 + 3 * 24 * 60 * 60 * 1000);
  assert.equal(afterThreeDays.allowed, false);
  assert.equal(afterThreeDays.remainingDays, 4);

  const afterOneWeek = canChangePrimaryDomain(day0, day0 + DOMAIN_CHANGE_COOLDOWN_MS);
  assert.equal(afterOneWeek.allowed, true);
  assert.equal(afterOneWeek.remainingDays, 0);
});

test('multi-domain permission requires Super Admin policy grant', () => {
  const standardUser = evaluateCustomDomainAllowance({
    status: 'active',
    canUseCustomDomain: true,
    canAddMultipleDomains: false,
    maxCustomDomains: 1,
    primaryCustomDomain: 'anita.in',
    extraCustomDomains: [],
  });
  assert.equal(standardUser.canAssignPrimary, true);
  assert.equal(standardUser.canAddExtra, false);

  const multiDomainUser = evaluateCustomDomainAllowance({
    status: 'active',
    canUseCustomDomain: true,
    canAddMultipleDomains: true,
    maxCustomDomains: 3,
    primaryCustomDomain: 'anita.in',
    extraCustomDomains: ['anitaedu.com'],
  });
  assert.equal(multiDomainUser.canAddExtra, true);
  assert.equal(multiDomainUser.maxAllowed, 3);
});

test('Admin Multi-Drive automatically fails over to next drive at 75% usage', () => {
  const drives: AdminDriveAccount[] = [
    {
      id: 'd1',
      email: 'drive1@gmail.com',
      label: 'Primary Admin Drive',
      quotaUsedBytes: 12 * 1024 ** 3,
      quotaLimitBytes: 15 * 1024 ** 3,
      usagePercent: 80,
      priority: 1,
      active: true,
    },
    {
      id: 'd2',
      email: 'drive2@gmail.com',
      label: 'Overflow Drive #2',
      quotaUsedBytes: 3 * 1024 ** 3,
      quotaLimitBytes: 15 * 1024 ** 3,
      usagePercent: 20,
      priority: 2,
      active: true,
    },
  ];
  const chosen = selectAdminDriveForUpload(drives, 5 * 1024 * 1024);
  assert.equal(chosen?.email, 'drive2@gmail.com');

  const allFull = selectAdminDriveForUpload([drives[0]], 1024);
  assert.equal(allFull, null);
});

test('policy version bump forces user re-acceptance', () => {
  assert.equal(
    needsPolicyReacceptance({ policyVersionAccepted: '1.0', mustReacceptTerms: false }, '1.0'),
    false,
  );
  assert.equal(
    needsPolicyReacceptance({ policyVersionAccepted: '1.0', mustReacceptTerms: false }, '1.1'),
    true,
  );
  assert.equal(
    needsPolicyReacceptance({ policyVersionAccepted: '1.1', mustReacceptTerms: true }, '1.1'),
    true,
  );
});

test('templates support B.Ed, M.Ed, and Educator presets plus subdomain extraction', () => {
  assert.equal(getTemplateDefinition('bed').sections.length, 4);
  assert.equal(getTemplateDefinition('med').sections[0].key, 'dissertation');
  assert.equal(getTemplateDefinition('educator').sections[0].key, 'classroom');
  assert.equal(normalizeCustomHostname('HTTPS://AnitaEdu.IN/about'), 'anitaedu.in');
  assert.equal(extractSubdomainSlug('rushikesh.rrpandit.online'), 'rushikesh');
  assert.equal(extractSubdomainSlug('rrpandit.online'), null);
});
