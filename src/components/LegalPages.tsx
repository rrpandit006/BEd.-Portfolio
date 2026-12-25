import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldAlert } from 'lucide-react';
import { submitAbuseReport } from '../lib/firestore-service';
import type { PlatformConfig } from '../lib/saas-types';
import { useAppRouter } from './RouterContext';

interface LegalPageProps {
  section: 'terms' | 'privacy' | 'acceptable-use' | 'report-abuse';
  config: PlatformConfig;
  initialTargetSlug?: string;
}

export function LegalPage({ section, config, initialTargetSlug = '' }: LegalPageProps) {
  const { navigate, showToast } = useAppRouter();
  const [targetSlug, setTargetSlug] = useState(initialTargetSlug);
  const [targetDomain, setTargetDomain] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [category, setCategory] = useState('Copyright / Unlawful Content');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetSlug.trim() || !reporterName.trim() || !reporterEmail.trim() || details.trim().length < 10) {
      showToast('Please complete all required takedown fields (minimum 10 characters in details).', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await submitAbuseReport({
        targetSlug: targetSlug.trim(),
        targetDomain: targetDomain.trim(),
        reporterName: reporterName.trim(),
        reporterEmail: reporterEmail.trim(),
        category,
        details: details.trim(),
      });
      setSubmitted(true);
      showToast('Report submitted to Platform Grievance Officer.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit report.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421]">
      <header className="border-b border-[#5C6E6C]/15 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-xl font-semibold text-[#1F2421] whitespace-nowrap shrink-0"
          >
            RRPandit Archive
          </button>
          <nav aria-label="Legal sections" className="hidden items-center gap-6 text-sm md:flex">
            <button
              type="button"
              onClick={() => navigate('/terms')}
              className={`whitespace-nowrap shrink-0 ${section === 'terms' ? 'font-semibold text-[#BB7154]' : 'text-[#525E5A] hover:text-[#1F2421]'}`}
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => navigate('/privacy')}
              className={`whitespace-nowrap shrink-0 ${section === 'privacy' ? 'font-semibold text-[#BB7154]' : 'text-[#525E5A] hover:text-[#1F2421]'}`}
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => navigate('/acceptable-use')}
              className={`whitespace-nowrap shrink-0 ${section === 'acceptable-use' ? 'font-semibold text-[#BB7154]' : 'text-[#525E5A] hover:text-[#1F2421]'}`}
            >
              Acceptable Use
            </button>
            <button
              type="button"
              onClick={() => navigate('/report-abuse')}
              className={`whitespace-nowrap shrink-0 ${section === 'report-abuse' ? 'font-semibold text-[#BB7154]' : 'text-[#525E5A] hover:text-[#1F2421]'}`}
            >
              Report Abuse
            </button>
          </nav>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        {section === 'terms' && (
          <article className="space-y-6 rounded-2xl border border-[#5C6E6C]/20 bg-white p-8">
            <div className="border-b border-[#5C6E6C]/15 pb-4">
              <p className="font-mono-tabular text-xs text-[#525E5A]">
                Policy Version {config.policyVersion} · Applicable to all Educator Portfolio Accounts
              </p>
              <h1 className="mt-2 font-display text-4xl font-semibold text-[#1F2421]">
                Terms of Service &amp; Intermediary Platform Agreement
              </h1>
            </div>

            <section className="space-y-3 text-sm leading-relaxed text-[#2F3734]">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                1. Paid Service &amp; Administrator Verification
              </h2>
              <p>
                Access to publish a portfolio on this platform is a verified paid service governed by
                the Platform Owner ({config.grievanceEmail}). Submitting an &ldquo;Ask for Access&rdquo;
                request does not automatically activate publishing; accounts become active only after
                manual verification and approval. The Platform Owner reserves full discretion to approve,
                suspend, or revoke access at any time for non-payment or policy violations.
              </p>

              <h2 className="pt-2 font-display text-2xl font-semibold text-[#1F2421]">
                2. Intermediary Role &amp; User Responsibility (IT Act Safe Harbor)
              </h2>
              <p>
                This software acts strictly as a technical display and publishing intermediary. Users
                upload their own documents, marksheets, certificates, photographs, and videos directly
                to their own connected Google Drive storage. Each user is solely and exclusively
                responsible for the authenticity, copyright ownership, and legality of all content
                displayed on their portfolio. The Platform Owner makes no representation guaranteeing
                third-party user documents and disclaims liability for user-published content.
              </p>

              <h2 className="pt-2 font-display text-2xl font-semibold text-[#1F2421]">
                3. Policy Version Updates &amp; Re-Acceptance
              </h2>
              <p>
                When the Platform Owner updates the Policy Version (currently v{config.policyVersion}),
                existing users must review and re-accept the updated Terms before editing or publishing
                additional portfolio content. All acceptances are logged with timestamp and user identity.
              </p>

              <h2 className="pt-2 font-display text-2xl font-semibold text-[#1F2421]">
                4. Custom Domains &amp; 7-Day Change Window
              </h2>
              <p>
                Approved users may connect one custom domain free of additional platform fees after
                passing mandatory live DNS TXT ownership verification. Once verified and active, users
                may modify their primary custom domain only once every seven (7) days. Adding multiple
                custom domains requires explicit Super Admin policy authorization.
              </p>

              <h2 className="pt-2 font-display text-2xl font-semibold text-[#1F2421]">
                5. Account Deletion &amp; 30-Day Google Drive Trash Window
              </h2>
              <p>
                When you delete your account, all profile details, portfolio records, custom domain
                mappings, and visitor inquiries are permanently removed from our database immediately.
                Files created by this application inside your Google Drive are moved to your Google
                Drive Trash (which Google retains for up to 30 days before permanent purge). If you
                re-register within 30 days using the same Google email, you may recover those trashed
                files from your Google Drive.
              </p>
            </section>
          </article>
        )}

        {section === 'privacy' && (
          <article className="space-y-6 rounded-2xl border border-[#5C6E6C]/20 bg-white p-8">
            <div className="border-b border-[#5C6E6C]/15 pb-4">
              <p className="font-mono-tabular text-xs text-[#525E5A]">
                Policy Version {config.policyVersion} · Aligned with DPDP Act 2023 &amp; Google API User Data Policy
              </p>
              <h1 className="mt-2 font-display text-4xl font-semibold text-[#1F2421]">
                Privacy Policy &amp; Google Data Isolation Notice
              </h1>
            </div>

            <section className="space-y-3 text-sm leading-relaxed text-[#2F3734]">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                1. Data We Collect &amp; Consent Audit Logging
              </h2>
              <p>
                Authentication is performed exclusively via Google Sign-In. We store your verified Google
                email address, name, institution, selected template, link slug, custom domain DNS
                verification status, and immutable consent audit logs (policy version and acceptance
                timestamp).
              </p>

              <h2 className="pt-2 font-display text-2xl font-semibold text-[#1F2421]">
                2. Zero Cross-Tenant Mixing &amp; Personal Google Drive Storage
              </h2>
              <p>
                User-uploaded photos, marksheets, resumes, and videos are stored strictly inside each
                user&apos;s own connected Google Drive using the limited <span className="font-mono-tabular">drive.file</span>{' '}
                permission—never on the Platform Owner&apos;s Google Drive. Public visitors only view
                explicitly published portfolio records without access to private phone numbers,
                unpublished drafts, or consent logs.
              </p>

              <h2 className="pt-2 font-display text-2xl font-semibold text-[#1F2421]">
                3. Super Admin Compliance &amp; Cyber Law Inspection
              </h2>
              <p>
                To comply with applicable Information Technology and Cybersecurity laws and investigate
                abuse or takedown complaints, the Platform Owner ({config.grievanceEmail}) has
                read-only moderation visibility into published portfolio metadata and linked portfolio
                viewer previews.
              </p>

              <h2 className="pt-2 font-display text-2xl font-semibold text-[#1F2421]">
                4. Grievance Officer &amp; Right to Erasure
              </h2>
              <p>
                You may delete your account and purge database records anytime inside your dashboard,
                or contact our Grievance Officer at <strong>{config.grievanceEmail}</strong>.
              </p>
            </section>
          </article>
        )}

        {section === 'acceptable-use' && (
          <article className="space-y-6 rounded-2xl border border-[#5C6E6C]/20 bg-white p-8">
            <div className="border-b border-[#5C6E6C]/15 pb-4">
              <p className="font-mono-tabular text-xs text-[#525E5A]">
                Policy Version {config.policyVersion} · Anti-Forgery &amp; Domain Integrity Policy
              </p>
              <h1 className="mt-2 font-display text-4xl font-semibold text-[#1F2421]">
                Acceptable Use Policy &amp; Academic Authenticity Mandate
              </h1>
            </div>

            <section className="space-y-3 text-sm leading-relaxed text-[#2F3734]">
              <p>By activating a portfolio on this service, every user certifies that:</p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Authentic Academic Credentials Only:</strong> Uploading forged, altered, or
                  fabricated university marksheets, B.Ed/M.Ed transcripts, teaching certificates, or
                  identity documents is strictly prohibited and unlawful.
                </li>
                <li>
                  <strong>No Domain Hijacking:</strong> Users may only connect custom domains they
                  legally own or manage, verified via live DNS TXT challenge records.
                </li>
                <li>
                  <strong>No Unlawful, Copyright-Infringing, or Malicious Content:</strong> Malware,
                  phishing links, copyrighted material without license, defamation, or non-academic
                  spam result in immediate revocation and takedown under IT Rules 2021.
                </li>
              </ul>
            </section>
          </article>
        )}

        {section === 'report-abuse' && (
          <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-8">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-1 h-6 w-6 text-[#BB7154]" />
              <div>
                <h1 className="font-display text-3xl font-semibold text-[#1F2421]">
                  Report Abuse, Forgery, or Copyright Takedown
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[#525E5A]">
                  Intermediary Grievance Desk ({config.grievanceEmail}) — Reports are reviewed
                  promptly under applicable IT Rules for takedown or account suspension.
                </p>
              </div>
            </div>

            {submitted ? (
              <div className="mt-6 rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] p-6">
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#2E6B57]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Grievance report recorded cleanly.</span>
                </p>
                <p className="mt-2 text-xs text-[#3D4744]">
                  The Platform Administrator has received your notice and will take appropriate moderation
                  action.
                </p>
              </div>
            ) : (
              <form onSubmit={handleReportSubmit} className="mt-6 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ab-slug" className="block text-xs font-semibold">
                      Portfolio Handle / Slug *
                    </label>
                    <input
                      id="ab-slug"
                      type="text"
                      required
                      value={targetSlug}
                      onChange={(e) => setTargetSlug(e.target.value)}
                      placeholder="e.g. anita-sharma"
                      className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="ab-domain" className="block text-xs font-semibold">
                      Domain or Page URL (Optional)
                    </label>
                    <input
                      id="ab-domain"
                      type="text"
                      value={targetDomain}
                      onChange={(e) => setTargetDomain(e.target.value)}
                      placeholder="e.g. anita.rrpandit.online"
                      className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="ab-name" className="block text-xs font-semibold">
                      Your Full Name *
                    </label>
                    <input
                      id="ab-name"
                      type="text"
                      required
                      value={reporterName}
                      onChange={(e) => setReporterName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="ab-email" className="block text-xs font-semibold">
                      Your Contact Email *
                    </label>
                    <input
                      id="ab-email"
                      type="email"
                      required
                      value={reporterEmail}
                      onChange={(e) => setReporterEmail(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="ab-cat" className="block text-xs font-semibold">
                    Violation Category *
                  </label>
                  <select
                    id="ab-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Copyright / Unlawful Content">Copyright / Unlawful Content</option>
                    <option value="Forged Academic Document">Forged Academic Document</option>
                    <option value="Impersonation / Privacy Violation">Impersonation / Privacy Violation</option>
                    <option value="Malware / Phishing / Spam">Malware / Phishing / Spam</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="ab-details" className="block text-xs font-semibold">
                    Detailed Description &amp; Evidence *
                  </label>
                  <textarea
                    id="ab-details"
                    rows={4}
                    required
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Describe the specific file, claim, or legal basis for takedown..."
                    className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#BB7154] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A35E43] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {submitting ? 'Submitting Notice...' : 'Submit Takedown Notice'}
                </button>
              </form>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
