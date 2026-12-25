import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  recordEmailNotificationLog,
  savePlatformConfig,
  superAdminUpdateTenantStatusAndPolicies,
} from '../../lib/firestore-service';
import {
  GmailDispatchError,
  getSuperAdminGmailAccessToken,
  sendApprovalEmailViaGmail,
  signInWithGoogleWorkspace,
  verifyGmailSenderConnection,
  type GmailConnectionStatus,
} from '../../lib/google-workspace';
import {
  DEFAULT_APPROVAL_EMAIL_BODY,
  DEFAULT_APPROVAL_EMAIL_SUBJECT,
  isValidEmailAddress,
  renderApprovalEmailTemplate,
  selectTenantsNeedingApprovalEmail,
} from '../../lib/notification-service';
import { SUPER_ADMIN_EMAIL, isSuperAdminEmail } from '../../lib/platform-logic';
import type {
  EmailNotificationLog,
  PlatformConfig,
  TenantAccount,
} from '../../lib/saas-types';
import { useAppRouter } from '../RouterContext';

interface NotificationServicePanelProps {
  tenants: TenantAccount[];
  config: PlatformConfig;
  logs: EmailNotificationLog[];
}

const TEMPLATE_TOKENS = [
  '{{fullName}}',
  '{{primaryUrl}}',
  '{{pathUrl}}',
  '{{templateName}}',
  '{{institution}}',
  '{{statusNote}}',
  '{{adminEmail}}',
] as const;

export function NotificationServicePanel({
  tenants,
  config,
  logs,
}: NotificationServicePanelProps) {
  const { showToast } = useAppRouter();

  const [gmailStatus, setGmailStatus] = useState<GmailConnectionStatus | null>(null);
  const [checkingGmail, setCheckingGmail] = useState(false);

  // Automation policy & template state
  const [autoSend, setAutoSend] = useState(config.autoSendApprovalEmail !== false);
  const [subjectTemplate, setSubjectTemplate] = useState(
    config.approvalEmailSubject || DEFAULT_APPROVAL_EMAIL_SUBJECT,
  );
  const [bodyTemplate, setBodyTemplate] = useState(
    config.approvalEmailBodyTemplate || DEFAULT_APPROVAL_EMAIL_BODY,
  );
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(false);

  // Explicit user confirmation dialogs (mandatory before sending via Gmail API)
  const [singleSendTarget, setSingleSendTarget] = useState<TenantAccount | null>(null);
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testRecipientEmail, setTestRecipientEmail] = useState(SUPER_ADMIN_EMAIL);

  const [dispatching, setDispatching] = useState(false);

  useEffect(() => {
    setAutoSend(config.autoSendApprovalEmail !== false);
    setSubjectTemplate(config.approvalEmailSubject || DEFAULT_APPROVAL_EMAIL_SUBJECT);
    setBodyTemplate(config.approvalEmailBodyTemplate || DEFAULT_APPROVAL_EMAIL_BODY);
  }, [config]);

  const checkGmailConnection = async () => {
    setCheckingGmail(true);
    try {
      const status = await verifyGmailSenderConnection();
      setGmailStatus(status);
    } finally {
      setCheckingGmail(false);
    }
  };

  useEffect(() => {
    void checkGmailConnection();
  }, []);

  const pendingEmailTenants = useMemo(
    () => selectTenantsNeedingApprovalEmail(tenants),
    [tenants],
  );

  const sentCount = useMemo(
    () => logs.filter((l) => l.status === 'sent').length,
    [logs],
  );
  const failedCount = useMemo(
    () => logs.filter((l) => l.status === 'failed').length,
    [logs],
  );

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const samplePreview = useMemo(() => {
    const sampleTenant = pendingEmailTenants[0] ||
      tenants.find((t) => t.status === 'active') || {
        email: 'anita.bed@gmail.com',
        fullName: 'Anita Sharma',
        preferredSlug: 'anita-sharma',
        templateType: 'bed' as const,
        institution: 'Savitribai Phule Pune University',
        statusReason: 'Paid access verified by Super Admin.',
      };
    return renderApprovalEmailTemplate({
      tenant: sampleTenant,
      config: {
        ...config,
        approvalEmailSubject: subjectTemplate,
        approvalEmailBodyTemplate: bodyTemplate,
      },
      origin,
    });
  }, [pendingEmailTenants, tenants, config, subjectTemplate, bodyTemplate, origin]);

  const singleTargetPreview = useMemo(() => {
    if (!singleSendTarget) return null;
    return renderApprovalEmailTemplate({
      tenant: singleSendTarget,
      config,
      origin,
    });
  }, [singleSendTarget, config, origin]);

  const ensureAuthorizedAdminGmailToken = async (): Promise<string> => {
    const existing = getSuperAdminGmailAccessToken();
    if (existing) {
      const verified = await verifyGmailSenderConnection(existing);
      if (verified.connected) {
        setGmailStatus(verified);
        return existing;
      }
    }
    const authRes = await signInWithGoogleWorkspace({
      loginHint: SUPER_ADMIN_EMAIL,
      includeGmailSend: true,
    });
    if (!isSuperAdminEmail(authRes.user.email)) {
      throw new Error(`Please authorize Gmail using the Super Admin account (${SUPER_ADMIN_EMAIL}).`);
    }
    const refreshedStatus = await verifyGmailSenderConnection(authRes.accessToken);
    setGmailStatus(refreshedStatus);
    return authRes.accessToken;
  };

  const handleConnectOrRefreshGmail = async () => {
    setCheckingGmail(true);
    try {
      const token = await ensureAuthorizedAdminGmailToken();
      if (token) {
        showToast(`Gmail sender (${SUPER_ADMIN_EMAIL}) verified and ready.`, 'success');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to authorize Super Admin Gmail.',
        'error',
      );
    } finally {
      setCheckingGmail(false);
    }
  };

  const handleSaveAutomationSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectTemplate.trim() || !bodyTemplate.trim()) {
      showToast('Both email subject and message body templates are required.', 'warning');
      return;
    }
    setSavingTemplate(true);
    try {
      await savePlatformConfig({
        ...config,
        autoSendApprovalEmail: autoSend,
        approvalEmailSubject: subjectTemplate.trim(),
        approvalEmailBodyTemplate: bodyTemplate.trim(),
      });
      showToast('Automated Gmail template & notification rules saved.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to save notification settings.',
        'error',
      );
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleResetDefaultTemplate = () => {
    setSubjectTemplate(DEFAULT_APPROVAL_EMAIL_SUBJECT);
    setBodyTemplate(DEFAULT_APPROVAL_EMAIL_BODY);
    showToast('Restored default approval email template. Save to publish.', 'neutral');
  };

  const dispatchApprovalEmailForTenant = async (
    tenant: TenantAccount,
    token: string,
    triggerSource: 'retry' | 'batch',
  ): Promise<{ ok: boolean; nextToken: string; error?: string }> => {
    let activeToken = token;
    const rendered = renderApprovalEmailTemplate({ tenant, config, origin });
    try {
      let result;
      try {
        result = await sendApprovalEmailViaGmail({
          accessToken: activeToken,
          tenant,
          config,
          origin,
        });
      } catch (err) {
        if (err instanceof GmailDispatchError && err.requiresReauth) {
          const authRes = await signInWithGoogleWorkspace({
            loginHint: SUPER_ADMIN_EMAIL,
            includeGmailSend: true,
          });
          activeToken = authRes.accessToken;
          result = await sendApprovalEmailViaGmail({
            accessToken: activeToken,
            tenant,
            config,
            origin,
          });
        } else {
          throw err;
        }
      }

      await recordEmailNotificationLog({
        tenantUid: tenant.uid,
        recipientEmail: tenant.email,
        recipientName: tenant.fullName,
        senderEmail: SUPER_ADMIN_EMAIL,
        slug: tenant.preferredSlug,
        templateType: tenant.templateType,
        subject: result.subject,
        status: 'sent',
        gmailMessageId: result.messageId,
        gmailThreadId: result.threadId,
        triggerSource,
      });

      await superAdminUpdateTenantStatusAndPolicies({
        tenant,
        status: tenant.status,
        statusReason: tenant.statusReason || 'Active educator account.',
        canUseCustomDomain: tenant.canUseCustomDomain,
        canAddMultipleDomains: tenant.canAddMultipleDomains,
        maxCustomDomains: tenant.maxCustomDomains,
        allowVideoUploads: tenant.allowVideoUploads,
        mustReacceptTerms: tenant.mustReacceptTerms,
        templateType: tenant.templateType,
        primaryDomainHost: config.primaryDomainHost,
        fallbackDomainHost: config.fallbackDomainHost,
        markApprovalEmailSent: true,
        approvalEmailMessageId: result.messageId,
      });

      return { ok: true, nextToken: activeToken };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gmail dispatch failed.';
      await recordEmailNotificationLog({
        tenantUid: tenant.uid,
        recipientEmail: tenant.email,
        recipientName: tenant.fullName,
        senderEmail: SUPER_ADMIN_EMAIL,
        slug: tenant.preferredSlug,
        templateType: tenant.templateType,
        subject: rendered.subject,
        status: 'failed',
        errorMessage: message,
        triggerSource,
      }).catch(() => {});

      await superAdminUpdateTenantStatusAndPolicies({
        tenant,
        status: tenant.status,
        statusReason: tenant.statusReason || 'Active educator account.',
        canUseCustomDomain: tenant.canUseCustomDomain,
        canAddMultipleDomains: tenant.canAddMultipleDomains,
        maxCustomDomains: tenant.maxCustomDomains,
        allowVideoUploads: tenant.allowVideoUploads,
        mustReacceptTerms: tenant.mustReacceptTerms,
        templateType: tenant.templateType,
        primaryDomainHost: config.primaryDomainHost,
        fallbackDomainHost: config.fallbackDomainHost,
        approvalEmailStatus: 'failed',
        approvalEmailError: message,
      }).catch(() => {});

      return { ok: false, nextToken: activeToken, error: message };
    }
  };

  const handleConfirmSingleSend = async () => {
    if (!singleSendTarget) return;
    setDispatching(true);
    try {
      const token = await ensureAuthorizedAdminGmailToken();
      const res = await dispatchApprovalEmailForTenant(singleSendTarget, token, 'retry');
      if (res.ok) {
        showToast(
          `Confirmation email sent to ${singleSendTarget.email} from ${SUPER_ADMIN_EMAIL}.`,
          'success',
        );
        setSingleSendTarget(null);
      } else {
        showToast(res.error || 'Could not send Gmail confirmation.', 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gmail authorization failed.', 'error');
    } finally {
      setDispatching(false);
    }
  };

  const handleConfirmBatchSend = async () => {
    if (pendingEmailTenants.length === 0) {
      setBatchConfirmOpen(false);
      return;
    }
    setDispatching(true);
    try {
      let token = await ensureAuthorizedAdminGmailToken();
      let delivered = 0;
      let failed = 0;
      for (const tenant of pendingEmailTenants) {
        const res = await dispatchApprovalEmailForTenant(tenant, token, 'batch');
        token = res.nextToken;
        if (res.ok) delivered += 1;
        else failed += 1;
      }
      setBatchConfirmOpen(false);
      showToast(
        failed === 0
          ? `Dispatched ${delivered} confirmation email(s) via ${SUPER_ADMIN_EMAIL}.`
          : `Sent ${delivered} email(s); ${failed} failed (check delivery log).`,
        failed === 0 ? 'success' : 'warning',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Batch Gmail dispatch failed.', 'error');
    } finally {
      setDispatching(false);
    }
  };

  const handleConfirmSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = testRecipientEmail.trim().toLowerCase();
    if (!isValidEmailAddress(target)) {
      showToast('Enter a valid recipient Gmail address for the test email.', 'warning');
      return;
    }

    setDispatching(true);
    try {
      const token = await ensureAuthorizedAdminGmailToken();
      const testTenant = {
        email: target,
        fullName: 'Test Educator Applicant',
        preferredSlug: 'sample-educator',
        templateType: 'bed' as const,
        institution: 'Sample Teacher Education Institute',
        statusReason: 'Automated Gmail notification service verification test.',
      };
      const result = await sendApprovalEmailViaGmail({
        accessToken: token,
        tenant: testTenant,
        config: {
          ...config,
          approvalEmailSubject: subjectTemplate,
          approvalEmailBodyTemplate: bodyTemplate,
        },
        origin,
      });

      await recordEmailNotificationLog({
        tenantUid: 'superadmin_test',
        recipientEmail: target,
        recipientName: 'Test Educator Applicant',
        senderEmail: SUPER_ADMIN_EMAIL,
        slug: 'sample-educator',
        templateType: 'bed',
        subject: result.subject,
        status: 'sent',
        gmailMessageId: result.messageId,
        gmailThreadId: result.threadId,
        triggerSource: 'test',
      });

      setTestModalOpen(false);
      showToast(`Test confirmation email delivered to ${target}.`, 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Test email failed.';
      await recordEmailNotificationLog({
        tenantUid: 'superadmin_test',
        recipientEmail: target,
        recipientName: 'Test Educator Applicant',
        senderEmail: SUPER_ADMIN_EMAIL,
        slug: 'sample-educator',
        templateType: 'bed',
        subject: samplePreview.subject,
        status: 'failed',
        errorMessage: message,
        triggerSource: 'test',
      }).catch(() => {});
      showToast(message, 'error');
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Overview */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-5">
          <p className="text-xs font-medium text-[#525E5A]">Gmail Sender Account</p>
          <p className="mt-1 truncate text-sm font-semibold text-[#1F2421]">{SUPER_ADMIN_EMAIL}</p>
          <p
            className={`mt-1 text-xs font-semibold ${
              gmailStatus?.connected ? 'text-[#2E6B57]' : 'text-[#8C682A]'
            }`}
          >
            {gmailStatus?.connected ? 'Authorized & Active' : 'Reconnect Needed'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D2A96A]/40 bg-white p-5">
          <p className="text-xs font-medium text-[#6D4E1D]">Pending / Unsent Approvals</p>
          <p className="mt-1 font-mono-tabular text-3xl font-semibold text-[#8A3B21]">
            {pendingEmailTenants.length}
          </p>
        </div>

        <div className="rounded-2xl border border-[#5C6E6C]/25 bg-white p-5">
          <p className="text-xs font-medium text-[#2E6B57]">Delivered Confirmations</p>
          <p className="mt-1 font-mono-tabular text-3xl font-semibold text-[#2E6B57]">
            {sentCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#BB7154]/30 bg-white p-5">
          <p className="text-xs font-medium text-[#8A3B21]">Failed Attempts</p>
          <p className="mt-1 font-mono-tabular text-3xl font-semibold text-[#8A3B21]">
            {failedCount}
          </p>
        </div>
      </div>

      {/* Gmail Sender Authorization & Diagnostics Card */}
      <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
              Automated Gmail Notification Service
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#525E5A]">
              Dispatches official portfolio activation emails directly from{' '}
              <strong>{SUPER_ADMIN_EMAIL}</strong> using Gmail API when you approve a registration
              request. Tokens remain strictly in browser memory and never touch disk storage.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={checkingGmail}
              onClick={() => void handleConnectOrRefreshGmail()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#495957] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingGmail ? 'animate-spin' : ''}`} />
              <span>
                {gmailStatus?.connected ? 'Refresh Gmail Session' : 'Authorize Admin Gmail'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTestModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154] whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5 text-[#BB7154]" />
              <span>Send Test Email</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] px-4 py-3 text-xs">
          {gmailStatus?.connected ? (
            <div className="flex items-center gap-2 text-[#2E6B57]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Connected as <strong>{gmailStatus.email}</strong> · Gmail Send permission verified
                {gmailStatus.expiresInSec > 0
                  ? ` (~${Math.max(1, Math.round(gmailStatus.expiresInSec / 60))} min remaining)`
                  : ''}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[#8A3B21]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {gmailStatus?.error ||
                  'Browser refreshed or Gmail permission missing — click "Authorize Admin Gmail" or approve an applicant to re-grant permission.'}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => void checkGmailConnection()}
            className="font-semibold text-[#5C6E6C] hover:underline"
          >
            Re-check Token
          </button>
        </div>
      </section>

      {/* Pending / Failed Approval Confirmation Queue */}
      <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#5C6E6C]/15 pb-4">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#1F2421]">
              Pending &amp; Retry Confirmation Queue ({pendingEmailTenants.length})
            </h3>
            <p className="mt-0.5 text-xs text-[#525E5A]">
              Approved active educators whose Gmail confirmation was skipped or failed to send.
            </p>
          </div>
          {pendingEmailTenants.length > 0 && (
            <button
              type="button"
              onClick={() => setBatchConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#BB7154] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A35E43] whitespace-nowrap"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Dispatch All Pending ({pendingEmailTenants.length})</span>
            </button>
          )}
        </div>

        {pendingEmailTenants.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#5C6E6C]/20 bg-[#FAF8F5] p-5 text-center text-xs text-[#525E5A]">
            All approved educators have received their Gmail confirmation.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#5C6E6C]/15">
            {pendingEmailTenants.map((tenant) => (
              <div
                key={tenant.uid}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
              >
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-[#1F2421]">
                    {tenant.fullName}{' '}
                    <span className="font-normal text-[#525E5A]">({tenant.email})</span>
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-[11px] text-[#525E5A]">
                    Slug: {tenant.preferredSlug} · Status:{' '}
                    {tenant.approvalEmailStatus === 'failed' ? 'Delivery Failed' : 'Not Sent Yet'}
                  </p>
                  {tenant.approvalEmailError && (
                    <p className="mt-0.5 text-[11px] text-[#8A3B21]">
                      Last error: {tenant.approvalEmailError}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSingleSendTarget(tenant)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154] whitespace-nowrap shrink-0"
                >
                  <Send className="h-3.5 w-3.5 text-[#BB7154]" />
                  <span>Preview &amp; Send Mail</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Automated Template & Policy Configuration */}
      <form
        onSubmit={handleSaveAutomationSettings}
        className="space-y-4 rounded-2xl border border-[#5C6E6C]/20 bg-white p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#1F2421]">
              Approval Confirmation Template &amp; Automation Policy
            </h3>
            <p className="mt-0.5 text-xs text-[#525E5A]">
              Customize the message automatically dispatched when an applicant is approved.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowLivePreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2421]"
            >
              <Eye className="h-3.5 w-3.5 text-[#5C6E6C]" />
              <span>{showLivePreview ? 'Hide Preview' : 'Live Preview'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetDefaultTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#3D4744]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Default</span>
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] px-4 py-3 text-xs">
          <div>
            <span className="font-semibold text-[#1F2421]">
              Auto-Send Gmail Confirmation on Approval
            </span>
            <p className="text-[11px] text-[#525E5A]">
              Pre-selects automatic Gmail dispatch inside the Super Admin approval dialog.
            </p>
          </div>
          <input
            type="checkbox"
            checked={autoSend}
            onChange={(e) => setAutoSend(e.target.checked)}
            className="h-4 w-4 accent-[#5C6E6C]"
          />
        </label>

        <div>
          <label htmlFor="notif-subject" className="block text-xs font-semibold text-[#1F2421]">
            Email Subject Template
          </label>
          <input
            id="notif-subject"
            type="text"
            value={subjectTemplate}
            onChange={(e) => setSubjectTemplate(e.target.value)}
            maxLength={240}
            className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2 text-xs text-[#1F2421]"
          />
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="notif-body" className="block text-xs font-semibold text-[#1F2421]">
              Email Message Template
            </label>
            <div className="flex flex-wrap gap-1">
              {TEMPLATE_TOKENS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => setBodyTemplate((prev) => `${prev}${prev.endsWith(' ') ? '' : ' '}${tok}`)}
                  className="rounded-lg border border-[#5C6E6C]/20 bg-[#FAF8F5] px-2 py-0.5 font-mono-tabular text-[10px] font-medium text-[#3D4744] hover:border-[#BB7154]"
                >
                  +{tok}
                </button>
              ))}
            </div>
          </div>
          <textarea
            id="notif-body"
            rows={10}
            value={bodyTemplate}
            onChange={(e) => setBodyTemplate(e.target.value)}
            maxLength={3000}
            className="mt-1.5 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] p-3.5 font-mono-tabular text-xs leading-relaxed text-[#1F2421]"
          />
        </div>

        {showLivePreview && (
          <div className="rounded-xl border border-[#5C6E6C]/20 bg-[#FAF8F5] p-4 text-xs">
            <p className="font-semibold text-[#5C6E6C]">
              Live Rendered Sample ({samplePreview.toEmail})
            </p>
            <p className="mt-1.5 font-semibold text-[#1F2421]">Subject: {samplePreview.subject}</p>
            <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-white p-3 font-sans text-xs leading-relaxed text-[#2F3734]">
              {samplePreview.textBody}
            </pre>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#BB7154] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A35E43] disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{savingTemplate ? 'Saving...' : 'Save Notification Template'}</span>
          </button>
        </div>
      </form>

      {/* Immutable Delivery Audit Log */}
      <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
        <h3 className="font-display text-xl font-semibold text-[#1F2421]">
          Gmail Delivery Audit Log ({logs.length})
        </h3>
        <p className="mt-0.5 text-xs text-[#525E5A]">
          Append-only dispatch records for every approval confirmation, retry, batch send, and test
          email sent from {SUPER_ADMIN_EMAIL}.
        </p>

        {logs.length === 0 ? (
          <p className="mt-4 text-xs text-[#525E5A]">No Gmail confirmation dispatches logged yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#5C6E6C]/20 text-[#525E5A]">
                  <th className="py-2 pr-4 font-semibold">Recipient</th>
                  <th className="py-2 pr-4 font-semibold">Trigger</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  <th className="py-2 pr-4 font-semibold">Subject</th>
                  <th className="py-2 font-semibold">Gmail ID / Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C6E6C]/10">
                {logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-4">
                      <p className="font-medium text-[#1F2421]">{entry.recipientName}</p>
                      <p className="font-mono-tabular text-[11px] text-[#525E5A]">
                        {entry.recipientEmail}
                      </p>
                    </td>
                    <td className="py-2.5 pr-4 uppercase font-mono-tabular text-[11px] text-[#525E5A]">
                      {entry.triggerSource}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`font-semibold ${
                          entry.status === 'sent' ? 'text-[#2E6B57]' : 'text-[#8A3B21]'
                        }`}
                      >
                        {entry.status === 'sent' ? 'Sent' : 'Failed'}
                      </span>
                    </td>
                    <td className="max-w-xs truncate py-2.5 pr-4 text-[#3D4744]">{entry.subject}</td>
                    <td className="max-w-xs truncate py-2.5 font-mono-tabular text-[11px] text-[#525E5A]">
                      {entry.gmailMessageId || entry.errorMessage || 'Recorded'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Confirmation Modal 1: Single Applicant Confirmation Send */}
      {singleSendTarget && singleTargetPreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#5C6E6C]/25 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#1F2421]">
                  Confirm Gmail Approval Dispatch?
                </h3>
                <p className="mt-1 text-xs text-[#525E5A]">
                  From <strong>{SUPER_ADMIN_EMAIL}</strong> to{' '}
                  <strong>{singleTargetPreview.toEmail}</strong>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close confirmation"
                onClick={() => setSingleSendTarget(null)}
                className="rounded-lg p-1.5 text-[#525E5A] hover:bg-[#FAF8F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] p-3.5 text-xs">
              <p className="font-semibold text-[#1F2421]">Subject: {singleTargetPreview.subject}</p>
              <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg bg-white p-3 font-sans text-xs leading-relaxed text-[#2F3734]">
                {singleTargetPreview.textBody}
              </pre>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setSingleSendTarget(null)}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={dispatching}
                onClick={() => void handleConfirmSingleSend()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{dispatching ? 'Sending via Gmail...' : 'Confirm & Send Email'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal 2: Batch Dispatch Pending Confirmations */}
      {batchConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#5C6E6C]/25 bg-white p-6 shadow-xl">
            <h3 className="font-display text-2xl font-semibold text-[#1F2421]">
              Send {pendingEmailTenants.length} Approval Email(s) via Gmail?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#525E5A]">
              This will send individual confirmation emails from{' '}
              <strong>{SUPER_ADMIN_EMAIL}</strong> to the following approved educators:
            </p>
            <ul className="mt-3 max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] p-3 text-xs">
              {pendingEmailTenants.map((t) => (
                <li key={t.uid} className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1F2421]">{t.fullName}</span>
                  <span className="font-mono-tabular text-[#525E5A]">{t.email}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setBatchConfirmOpen(false)}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={dispatching}
                onClick={() => void handleConfirmBatchSend()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#BB7154] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>
                  {dispatching
                    ? 'Dispatching...'
                    : `Confirm & Send ${pendingEmailTenants.length} Email(s)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal 3: Send Test Confirmation Email */}
      {testModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <form
            onSubmit={handleConfirmSendTestEmail}
            className="w-full max-w-md rounded-2xl border border-[#5C6E6C]/25 bg-white p-6 shadow-xl"
          >
            <h3 className="font-display text-2xl font-semibold text-[#1F2421]">
              Send Test Confirmation Email?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#525E5A]">
              Sends a sample approval confirmation email from <strong>{SUPER_ADMIN_EMAIL}</strong>{' '}
              using your current subject and message template.
            </p>
            <div className="mt-4">
              <label htmlFor="test-email-to" className="block text-xs font-semibold text-[#1F2421]">
                Test Recipient Email
              </label>
              <input
                id="test-email-to"
                type="email"
                required
                value={testRecipientEmail}
                onChange={(e) => setTestRecipientEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2 text-xs"
              />
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={dispatching}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{dispatching ? 'Sending...' : 'Confirm & Send Test'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
