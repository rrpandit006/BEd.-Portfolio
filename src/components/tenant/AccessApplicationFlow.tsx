import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  GraduationCap,
  Link2,
  Lock,
  LogOut,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  deleteTenantAccountCascade,
  submitPaidAccessApplication,
} from '../../lib/firestore-service';
import { signOutWorkspace } from '../../lib/google-workspace';
import { sanitizeSlug } from '../../lib/platform-logic';
import type { PlatformConfig, TemplateId, TenantAccount } from '../../lib/saas-types';
import { useAppRouter } from '../RouterContext';

interface AccessApplicationFlowProps {
  uid: string;
  email: string;
  displayName: string;
  tenant: TenantAccount | null;
  config: PlatformConfig;
  initialTemplate?: TemplateId;
  referralSource?: string;
}

export function AccessApplicationFlow({
  uid,
  email,
  displayName,
  tenant,
  config,
  initialTemplate = 'bed',
}: AccessApplicationFlowProps) {
  const { navigate, showToast } = useAppRouter();

  const [fullName, setFullName] = useState(displayName || '');
  const [rollNo, setRollNo] = useState('');
  const [batch, setBatch] = useState('2024–2026');
  const [institution, setInstitution] = useState('');
  const [pedagogySubjects, setPedagogySubjects] = useState('');
  const [phone, setPhone] = useState('');
  const [acceptedAuthenticity, setAcceptedAuthenticity] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const normalizedSlug = useMemo(
    () =>
      sanitizeSlug(fullName) ||
      sanitizeSlug(email.split('@')[0] || '') ||
      `bed-${uid.slice(0, 6).toLowerCase()}`,
    [fullName, email, uid],
  );

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config.registrationOpen) {
      showToast('New student signups are currently paused by the Admin.', 'warning');
      return;
    }
    if (fullName.trim().length < 2) {
      showToast('Please enter your full name.', 'warning');
      return;
    }
    if (!institution.trim()) {
      showToast('Please enter your College or University name.', 'warning');
      return;
    }
    if (!acceptedAuthenticity) {
      showToast('Please confirm that your academic details and files are authentic.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      await submitPaidAccessApplication({
        uid,
        email,
        fullName,
        phone,
        institution,
        professionRole: 'B.Ed. Student',
        rollNo,
        batch,
        pedagogySubjects,
        desiredSlug: normalizedSlug,
        templateType: initialTemplate || 'bed',
        paymentNote: '',
        policyVersion: config.policyVersion,
        primaryDomainHost: config.primaryDomainHost,
        fallbackDomainHost: config.fallbackDomainHost,
      });
      showToast(
        'Application submitted! Your portfolio will unlock once approved by the Admin.',
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit application.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePendingOrRevokedAccount = async () => {
    if (!tenant) return;
    setDeleting(true);
    try {
      await deleteTenantAccountCascade({
        tenant,
        primaryDomainHost: config.primaryDomainHost,
        fallbackDomainHost: config.fallbackDomainHost,
      });
      await signOutWorkspace();
      showToast('Your student account has been removed cleanly.', 'success');
      navigate('/');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Account deletion failed.', 'error');
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  // Pending or Suspended Screen
  if (tenant && (tenant.status === 'pending_verification' || tenant.status === 'revoked')) {
    const isRevoked = tenant.status === 'revoked';
    return (
      <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421]">
        <header className="border-b border-[#5C6E6C]/15 bg-white/90">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-8 px-6 py-4">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="font-display text-xl font-semibold text-[#1F2421] whitespace-nowrap shrink-0"
            >
              RRPandit B.Ed. Portfolio
            </button>
            <button
              type="button"
              onClick={() => void signOutWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 px-3.5 py-2 text-xs font-semibold text-[#3D4744] whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-2xl px-6 py-12">
          <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-8">
            <div className="flex items-start gap-3">
              {isRevoked ? (
                <ShieldAlert className="mt-1 h-7 w-7 shrink-0 text-[#8A3B21]" />
              ) : (
                <Clock className="mt-1 h-7 w-7 shrink-0 text-[#8C682A]" />
              )}
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-[#525E5A]">
                  Signed in: {tenant.email}
                  {tenant.rollNo ? ` · Roll No. ${tenant.rollNo}` : ''}
                </p>
                <h1 className="mt-1 font-display text-3xl font-semibold text-[#1F2421]">
                  {isRevoked
                    ? 'Portfolio Access Currently Suspended'
                    : 'Waiting for Admin Approval'}
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-[#3D4744]">
                  {isRevoked
                    ? 'Your portfolio publishing access has been turned off by the faculty administrator.'
                    : 'Thank you for registering! Pending student accounts cannot publish yet. Once the Admin approves your request, your student dashboard and public portfolio link will open automatically.'}
                </p>
                {tenant.statusReason && (
                  <p className="mt-3 rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] px-4 py-3 text-xs text-[#3D4744]">
                    Admin Note: <strong>{tenant.statusReason}</strong>
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 space-y-1.5 rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] p-4 text-xs text-[#3D4744]">
              <p>
                Student Name: <strong>{tenant.fullName}</strong>
              </p>
              {tenant.institution && (
                <p>
                  College / University: <strong>{tenant.institution}</strong>
                </p>
              )}
              {tenant.batch && (
                <p>
                  B.Ed. Batch: <strong>{tenant.batch}</strong>
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="font-mono-tabular">
                  Permanent Shareable URL:{' '}
                  <strong>{origin}/portfolio/{tenant.preferredSlug}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      void navigator.clipboard.writeText(`${origin}/portfolio/${tenant.preferredSlug}`);
                      showToast('Permanent link copied.', 'success');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#5C6E6C]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1F2421] hover:border-[#BB7154]"
                >
                  <Copy className="h-3 w-3 text-[#5C6E6C]" />
                  <span>Copy Link</span>
                </button>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#5C6E6C]/15 pt-5">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#BB7154]/40 px-4 py-2 text-xs font-semibold text-[#8A3B21] hover:bg-[#FAF8F5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Withdraw Application</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-4 py-2 text-xs font-semibold text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Directory</span>
              </button>
            </div>
          </section>
        </main>

        {confirmDeleteOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-[#BB7154]/35 bg-white p-6 shadow-xl">
              <h3 className="font-display text-xl font-semibold text-[#1F2421]">
                Withdraw Student Application?
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#3D4744]">
                This removes your pending application from the platform. Files saved in your
                personal Google Drive are never touched.
              </p>
              <div className="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDeletePendingOrRevokedAccount()}
                  className="rounded-xl bg-[#8A3B21] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {deleting ? 'Removing...' : 'Confirm Withdrawal'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421]">
      <header className="border-b border-[#5C6E6C]/15 bg-white/90">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-xl font-semibold text-[#1F2421] whitespace-nowrap shrink-0"
          >
            RRPandit B.Ed. Portfolio
          </button>
          <p className="hidden font-mono-tabular text-xs text-[#525E5A] sm:block">{email}</p>
          <button
            type="button"
            onClick={() => void signOutWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 px-3.5 py-2 text-xs font-semibold text-[#3D4744] whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Switch Account</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        {!config.registrationOpen ? (
          <section className="rounded-2xl border border-[#BB7154]/30 bg-white p-8 text-center">
            <Lock className="mx-auto h-8 w-8 text-[#BB7154]" />
            <h1 className="mt-3 font-display text-3xl font-semibold text-[#1F2421]">
              Student Registration Currently Paused
            </h1>
            <p className="mt-2 text-sm text-[#525E5A]">
              New student portfolio registrations are temporarily paused. Contact{' '}
              <strong>{config.grievanceEmail}</strong> for access.
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmitApplication}
            className="space-y-6 rounded-2xl border border-[#5C6E6C]/20 bg-white p-8"
          >
            <div className="border-b border-[#5C6E6C]/15 pb-5">
              <p className="inline-flex items-center gap-1.5 font-mono-tabular text-xs font-semibold text-[#5C6E6C]">
                <GraduationCap className="h-4 w-4" />
                <span>B.Ed. Student Onboarding · {email}</span>
              </p>
              <h1 className="mt-1 font-display text-4xl font-semibold text-[#1F2421]">
                Create Your B.Ed. Portfolio Account
              </h1>
              <p className="mt-1.5 text-sm text-[#525E5A]">
                Fill in your academic details below. Once approved by the Admin, you can build your
                Semesters I–IV record, attach Google Drive documents, and publish your portfolio.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="app-name" className="block text-xs font-semibold">
                  Full Name *
                </label>
                <input
                  id="app-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Priya Kulkarni"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="app-roll" className="block text-xs font-semibold">
                  Roll No. / Seat No. *
                </label>
                <input
                  id="app-roll"
                  type="text"
                  required
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value)}
                  placeholder="e.g. BED-2024-018"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="app-batch" className="block text-xs font-semibold">
                  B.Ed. Batch *
                </label>
                <input
                  id="app-batch"
                  type="text"
                  required
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder="e.g. 2024–2026"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="app-phone" className="block text-xs font-semibold">
                  Phone / WhatsApp (Optional)
                </label>
                <input
                  id="app-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9XXXXXXXXX"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="app-inst" className="block text-xs font-semibold">
                  College / University *
                </label>
                <input
                  id="app-inst"
                  type="text"
                  required
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="e.g. Savitribai Phule Pune University"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="app-ped" className="block text-xs font-semibold">
                  Pedagogical / Method Subjects *
                </label>
                <input
                  id="app-ped"
                  type="text"
                  required
                  value={pedagogySubjects}
                  onChange={(e) => setPedagogySubjects(e.target.value)}
                  placeholder="e.g. Mathematics & Physical Science"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F2421]">
                <Link2 className="h-3.5 w-3.5 text-[#5C6E6C]" />
                <span>Auto-Generated Permanent Portfolio Link</span>
              </p>
              <p className="mt-1.5 break-all rounded-lg border border-[#5C6E6C]/15 bg-white px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[#1F2421]">
                {origin}/portfolio/{normalizedSlug}
              </p>
              <p className="mt-1.5 text-[11px] text-[#525E5A]">
                Automatically generated for your account. Once approved, this permanent link never
                changes — even when you edit and save updates.
              </p>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-[#5C6E6C]/20 bg-[#FAF8F5] p-4 text-xs text-[#2F3734]">
              <input
                type="checkbox"
                checked={acceptedAuthenticity}
                onChange={(e) => setAcceptedAuthenticity(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#5C6E6C]"
              />
              <span>
                I confirm my academic records, lesson plans, and Google Drive links are genuine, and
                I agree to the{' '}
                <button
                  type="button"
                  onClick={() => navigate('/terms')}
                  className="font-semibold text-[#BB7154] underline"
                >
                  Terms
                </button>{' '}
                &amp;{' '}
                <button
                  type="button"
                  onClick={() => navigate('/privacy')}
                  className="font-semibold text-[#BB7154] underline"
                >
                  Privacy Policy
                </button>
                .
              </span>
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#BB7154] px-6 py-3 text-sm font-semibold text-white hover:bg-[#A35E43] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{submitting ? 'Submitting...' : 'Submit for Approval'}</span>
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
