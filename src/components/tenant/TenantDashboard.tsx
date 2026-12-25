import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Inbox,
  LogOut,
  Plus,
  School,
  Trash2,
  User,
} from 'lucide-react';
import { DEFAULT_BED_SEMESTERS, resolveItemPreviewUrl } from '../../lib/bed-sample-data';
import { normalizeGoogleDriveUrl } from '../../lib/drive-utils';
import {
  createTenantPortfolioItem,
  deleteTenantAccountCascade,
  deleteTenantPortfolioItem,
  getPublicPortfolioBySlug,
  markTenantInquiryRead,
  savePublicPortfolioProfile,
  subscribeTenantInquiries,
  subscribeTenantItems,
} from '../../lib/firestore-service';
import { signOutWorkspace } from '../../lib/google-workspace';
import type {
  InternshipRecord,
  PlatformConfig,
  PortfolioItemType,
  PublicPortfolio,
  SemesterRecord,
  TenantAccount,
  TenantInquiry,
  TenantPortfolioItem,
} from '../../lib/saas-types';
import { DriveLinkInput } from '../DriveLinkInput';
import { InAppDocumentLightbox, type LightboxDocument } from '../InAppDocumentLightbox';
import { PWAInstallButton } from '../PWAControls';
import { useAppRouter } from '../RouterContext';

interface TenantDashboardProps {
  tenant: TenantAccount;
  config: PlatformConfig;
}

type DashboardTab = 'profile' | 'semesters' | 'internships' | 'archive' | 'share';

type ArchiveSectionKey = 'lesson_plans' | 'cocurricular' | 'certificates' | 'semesters';

const ARCHIVE_CATEGORIES: Array<{
  key: ArchiveSectionKey;
  label: string;
  defaultType: PortfolioItemType;
  hint: string;
}> = [
  {
    key: 'lesson_plans',
    label: 'Academic Records — Lesson Plans & TLM',
    defaultType: 'pdf',
    hint: 'Add Subject & Class Level so recruiters and examiners can filter easily.',
  },
  {
    key: 'cocurricular',
    label: 'Academic Records — SUPW, Inquiry & Community Work',
    defaultType: 'achievement',
    hint: 'SUPW camps, action research, workshops, and educational visits.',
  },
  {
    key: 'certificates',
    label: 'Professional Records — Certificates & Workshops',
    defaultType: 'achievement',
    hint: 'Verified academic, ICT workshop, and teaching award certificates.',
  },
  {
    key: 'semesters',
    label: 'B.Ed Semesters — Coursework / Marksheet Document',
    defaultType: 'record',
    hint: 'Additional practicum or EPC coursework submissions.',
  },
];

export function TenantDashboard({ tenant, config }: TenantDashboardProps) {
  const { navigate, showToast } = useAppRouter();
  const [activeTab, setActiveTab] = useState<DashboardTab>('profile');

  const [items, setItems] = useState<TenantPortfolioItem[]>([]);
  const [inquiries, setInquiries] = useState<TenantInquiry[]>([]);
  const [lightboxDoc, setLightboxDoc] = useState<LightboxDocument | null>(null);

  // Profile & Philosophy state
  const [displayName, setDisplayName] = useState(tenant.fullName);
  const [rollNo, setRollNo] = useState(tenant.rollNo || '');
  const [batch, setBatch] = useState(tenant.batch || '2024–2026');
  const [institution, setInstitution] = useState(tenant.institution || '');
  const [pedagogySubjects, setPedagogySubjects] = useState(tenant.pedagogySubjects || '');
  const [preferredGrades, setPreferredGrades] = useState('Grades VI–X (Secondary)');
  const [location, setLocation] = useState('');
  const [publicEmail, setPublicEmail] = useState(tenant.email);
  const [headline, setHeadline] = useState('Reflective B.Ed. Candidate & Pre-Service Educator');
  const [tagline, setTagline] = useState('');
  const [aboutBody, setAboutBody] = useState('');
  const [philosophyBody, setPhilosophyBody] = useState('');
  const [profilePhotoDriveUrl, setProfilePhotoDriveUrl] = useState('');
  const [resumeDriveUrl, setResumeDriveUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Semesters I-IV state
  const [semesters, setSemesters] = useState<SemesterRecord[]>(DEFAULT_BED_SEMESTERS);
  const [savingSemesters, setSavingSemesters] = useState(false);

  // School Internships state
  const [internships, setInternships] = useState<InternshipRecord[]>([]);
  const [schoolName, setSchoolName] = useState('');
  const [teachingHours, setTeachingHours] = useState('');
  const [classesHandled, setClassesHandled] = useState('');
  const [mentorFeedback, setMentorFeedback] = useState('');
  const [reflectionNotes, setReflectionNotes] = useState('');
  const [internshipDriveUrl, setInternshipDriveUrl] = useState('');
  const [savingInternships, setSavingInternships] = useState(false);

  // Lesson Plans / SUPW / Certificates item creator
  const [sectionKey, setSectionKey] = useState<ArchiveSectionKey>('lesson_plans');
  const [itemTitle, setItemTitle] = useState('');
  const [subjectTag, setSubjectTag] = useState('');
  const [classLevel, setClassLevel] = useState('');
  const [itemSubtitle, setItemSubtitle] = useState('');
  const [itemCaption, setItemCaption] = useState('');
  const [itemDriveUrl, setItemDriveUrl] = useState('');
  const [itemPublic, setItemPublic] = useState(true);
  const [savingItem, setSavingItem] = useState(false);

  // Account delete confirmation
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<TenantPortfolioItem | null>(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const publicPortfolioUrl = `${origin}/portfolio/${tenant.preferredSlug}`;

  useEffect(() => {
    const u1 = subscribeTenantItems(tenant.uid, setItems);
    const u2 = subscribeTenantInquiries(tenant.uid, setInquiries);
    getPublicPortfolioBySlug(tenant.preferredSlug)
      .then((pub) => {
        if (!pub) return;
        setDisplayName(pub.displayName || tenant.fullName);
        setRollNo(pub.rollNo || tenant.rollNo || '');
        setBatch(pub.batch || tenant.batch || '2024–2026');
        setInstitution(pub.institution || tenant.institution || '');
        setPedagogySubjects(pub.pedagogySubjects || tenant.pedagogySubjects || '');
        setPreferredGrades(pub.preferredGrades || 'Grades VI–X (Secondary)');
        setLocation(pub.location || '');
        setPublicEmail(pub.publicEmail || tenant.email);
        setHeadline(pub.headline || 'Reflective B.Ed. Candidate & Pre-Service Educator');
        setTagline(pub.tagline || '');
        setAboutBody(pub.aboutBody || '');
        setPhilosophyBody(pub.philosophyBody || '');
        setProfilePhotoDriveUrl(pub.profilePhotoDriveUrl || '');
        setResumeDriveUrl(
          pub.resumeDriveUrl ||
            (pub.resumeDriveFileId
              ? `https://drive.google.com/file/d/${pub.resumeDriveFileId}/preview`
              : ''),
        );
        if (pub.semesters && pub.semesters.length > 0) {
          setSemesters(pub.semesters);
        }
        if (pub.internships) {
          setInternships(pub.internships);
        }
      })
      .catch(() => {});

    return () => {
      u1();
      u2();
    };
  }, [tenant.uid, tenant.preferredSlug, tenant.fullName, tenant.rollNo, tenant.batch, tenant.institution, tenant.pedagogySubjects, tenant.email]);

  const buildProfilePayload = (
    overrides?: Partial<PublicPortfolio>,
  ): PublicPortfolio => {
    const normalizedResume = normalizeGoogleDriveUrl(resumeDriveUrl);
    const normalizedPhoto = normalizeGoogleDriveUrl(profilePhotoDriveUrl);
    const safeDisplayName =
      displayName.trim().length >= 2
        ? displayName.trim()
        : tenant.fullName.trim().length >= 2
          ? tenant.fullName.trim()
          : 'B.Ed. Educator';
    return {
      ownerUid: tenant.uid,
      slug: tenant.preferredSlug,
      status: tenant.status,
      templateType: tenant.templateType || 'bed',
      displayName: safeDisplayName,
      rollNo,
      batch,
      institution,
      pedagogySubjects,
      preferredGrades,
      location,
      publicEmail,
      headline,
      tagline,
      credentialLine: `Bachelor of Education (B.Ed.) · ${institution || 'University'}`,
      aboutBody,
      philosophyBody,
      profilePhotoDriveUrl: normalizedPhoto.valid
        ? normalizedPhoto.previewUrl
        : profilePhotoDriveUrl.trim(),
      resumeDriveUrl: normalizedResume.valid ? normalizedResume.previewUrl : resumeDriveUrl.trim(),
      resumeDriveFileId: normalizedResume.fileId || '',
      isPublicVisible: tenant.isPublicVisible !== false,
      semesters,
      internships,
      ...overrides,
    };
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await savePublicPortfolioProfile(buildProfilePayload());
      showToast('Profile, philosophy & resume links saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveSemesters = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSemesters(true);
    try {
      const cleanedSemesters = semesters.map((s) => {
        const norm = s.drivePreviewUrl ? normalizeGoogleDriveUrl(s.drivePreviewUrl) : null;
        return {
          ...s,
          drivePreviewUrl: norm?.valid ? norm.previewUrl : s.drivePreviewUrl || '',
        };
      });
      setSemesters(cleanedSemesters);
      await savePublicPortfolioProfile(buildProfilePayload({ semesters: cleanedSemesters }));
      showToast('Semesters I–IV academic records saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save semesters.', 'error');
    } finally {
      setSavingSemesters(false);
    }
  };

  const handleAddInternship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolName.trim()) {
      showToast('Enter the school name for this internship.', 'warning');
      return;
    }
    setSavingInternships(true);
    try {
      const norm = internshipDriveUrl ? normalizeGoogleDriveUrl(internshipDriveUrl) : null;
      const newRecord: InternshipRecord = {
        schoolName: schoolName.trim(),
        teachingHours: teachingHours.trim(),
        classesHandled: classesHandled.trim(),
        mentorFeedback: mentorFeedback.trim(),
        reflectionNotes: reflectionNotes.trim(),
        drivePreviewUrl: norm?.valid ? norm.previewUrl : internshipDriveUrl.trim(),
      };
      const nextList = [newRecord, ...internships];
      await savePublicPortfolioProfile(buildProfilePayload({ internships: nextList }));
      setInternships(nextList);
      setSchoolName('');
      setTeachingHours('');
      setClassesHandled('');
      setMentorFeedback('');
      setReflectionNotes('');
      setInternshipDriveUrl('');
      showToast('School internship record added.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save internship.', 'error');
    } finally {
      setSavingInternships(false);
    }
  };

  const handleRemoveInternship = async (index: number) => {
    const nextList = internships.filter((_, idx) => idx !== index);
    try {
      await savePublicPortfolioProfile(buildProfilePayload({ internships: nextList }));
      setInternships(nextList);
      showToast('Internship entry removed.', 'neutral');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove entry.', 'error');
    }
  };

  const handleCreateArchiveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemTitle.trim()) {
      showToast('Enter a title for this record.', 'warning');
      return;
    }
    const norm = itemDriveUrl.trim() ? normalizeGoogleDriveUrl(itemDriveUrl) : null;
    if (itemDriveUrl.trim() && !norm?.valid) {
      showToast(norm?.error || 'Paste a valid Google Drive link.', 'warning');
      return;
    }

    const cat = ARCHIVE_CATEGORIES.find((c) => c.key === sectionKey) || ARCHIVE_CATEGORIES[0];
    setSavingItem(true);
    try {
      await createTenantPortfolioItem({
        tenant,
        sectionKey,
        itemType: cat.defaultType,
        title: itemTitle,
        subtitle: itemSubtitle,
        caption: itemCaption,
        subjectTag,
        classLevel,
        driveFileId: norm?.fileId || '',
        drivePreviewUrl: norm?.previewUrl || '',
        isPublic: itemPublic,
      });
      setItemTitle('');
      setSubjectTag('');
      setClassLevel('');
      setItemSubtitle('');
      setItemCaption('');
      setItemDriveUrl('');
      showToast('Item saved to your B.Ed. portfolio.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save item.', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!confirmDeleteItem) return;
    const target = confirmDeleteItem;
    setConfirmDeleteItem(null);
    try {
      await deleteTenantPortfolioItem(tenant.uid, tenant.preferredSlug, target.id);
      showToast(`Removed "${target.title}".`, 'neutral');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await deleteTenantAccountCascade({
        tenant,
        primaryDomainHost: config.primaryDomainHost,
        fallbackDomainHost: config.fallbackDomainHost,
      });
      await signOutWorkspace();
      showToast('Portfolio account removed from platform. Google Drive files remain yours.', 'success');
      navigate('/');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete account.', 'error');
    } finally {
      setDeletingAccount(false);
      setConfirmDeleteAccount(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: buildProfilePayload(),
      items,
      inquiries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bed-portfolio-${tenant.preferredSlug}-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const unreadCount = inquiries.filter((i) => !i.isRead).length;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#5C6E6C]/15 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-xl font-semibold text-[#1F2421] whitespace-nowrap shrink-0"
          >
            B.Ed. Student Dashboard
          </button>

          <nav
            aria-label="Dashboard sections"
            className="hidden items-center gap-5 text-xs font-medium text-[#525E5A] lg:flex"
          >
            {(
              [
                { id: 'profile', label: 'About Me & Philosophy' },
                { id: 'semesters', label: 'B.Ed Semesters' },
                { id: 'internships', label: 'School Internships' },
                { id: 'archive', label: `Academic & Professional Records (${items.length})` },
                { id: 'share', label: `Share & Contact (${unreadCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? 'font-semibold text-[#BB7154]'
                    : 'hover:text-[#1F2421]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => navigate(`/portfolio/${tenant.preferredSlug}`)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>View Portfolio</span>
            </button>
            <button
              type="button"
              onClick={() => void signOutWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 px-3 py-2 text-xs font-semibold text-[#3D4744] whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        {/* Status Header + Permanent Share Link + Mobile Tabs */}
        <div className="space-y-4 rounded-2xl border border-[#5C6E6C]/20 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-mono-tabular text-xs text-[#525E5A]">
                {tenant.email}
                {rollNo ? ` · Roll ${rollNo}` : ''}
                {batch ? ` · Batch ${batch}` : ''}
                {' · '}
                {tenant.isPublicVisible === false
                  ? 'Visibility Hidden by Admin'
                  : 'Anyone with link can view'}
              </p>
              <h1 className="mt-0.5 font-display text-2xl font-semibold text-[#1F2421]">
                {displayName} — Portfolio Editor
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] px-3.5 py-2">
              <span className="max-w-xs truncate font-mono-tabular text-xs font-semibold text-[#1F2421]">
                {publicPortfolioUrl}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(publicPortfolioUrl);
                    showToast('Permanent portfolio link copied.', 'success');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#5C6E6C]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1F2421] hover:border-[#BB7154]"
              >
                <Copy className="h-3 w-3 text-[#5C6E6C]" />
                <span>Copy Link</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[#525E5A]">
            Your shareable link never changes. Whenever you edit and save any section below,
            visitors opening this link see your updated portfolio automatically.
          </p>

          <div className="flex flex-wrap gap-1.5 lg:hidden">
            {(
              [
                { id: 'profile', label: 'About Me', icon: User },
                { id: 'semesters', label: 'B.Ed Semesters', icon: BookOpen },
                { id: 'internships', label: 'Internships', icon: School },
                { id: 'archive', label: 'Records', icon: Plus },
                { id: 'share', label: `Messages (${unreadCount})`, icon: Inbox },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  activeTab === t.id
                    ? 'bg-[#5C6E6C] text-white'
                    : 'border border-[#5C6E6C]/20 bg-[#FAF8F5] text-[#3D4744]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: Profile & Teaching Philosophy */}
        {activeTab === 'profile' && (
          <form
            onSubmit={handleSaveProfile}
            className="space-y-6 rounded-2xl border border-[#5C6E6C]/20 bg-white p-6 md:p-8"
          >
            <div className="border-b border-[#5C6E6C]/15 pb-4">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                Header, Profile &amp; Teaching Philosophy
              </h2>
              <p className="mt-1 text-xs text-[#525E5A]">
                Update your B.Ed. profile information, academic biography, teaching philosophy, and
                Google Drive links for your photo and resume PDF.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-semibold">
                  Full Name *
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prof-roll" className="block text-xs font-semibold">
                  Roll No.
                </label>
                <input
                  id="prof-roll"
                  type="text"
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value)}
                  placeholder="e.g. BED-2024-042"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prof-batch" className="block text-xs font-semibold">
                  Batch
                </label>
                <input
                  id="prof-batch"
                  type="text"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder="e.g. 2024–2026"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prof-inst" className="block text-xs font-semibold">
                  University / College
                </label>
                <input
                  id="prof-inst"
                  type="text"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prof-ped" className="block text-xs font-semibold">
                  Pedagogical / Method Subjects
                </label>
                <input
                  id="prof-ped"
                  type="text"
                  value={pedagogySubjects}
                  onChange={(e) => setPedagogySubjects(e.target.value)}
                  placeholder="e.g. Pedagogy of Mathematics & Science"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prof-grades" className="block text-xs font-semibold">
                  Preferred Grade Levels
                </label>
                <input
                  id="prof-grades"
                  type="text"
                  value={preferredGrades}
                  onChange={(e) => setPreferredGrades(e.target.value)}
                  placeholder="e.g. Grades VI–X"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prof-loc" className="block text-xs font-semibold">
                  City / Location
                </label>
                <input
                  id="prof-loc"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Pune, Maharashtra"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prof-mail" className="block text-xs font-semibold">
                  Public Contact Email
                </label>
                <input
                  id="prof-mail"
                  type="email"
                  value={publicEmail}
                  onChange={(e) => setPublicEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prof-head" className="block text-xs font-semibold">
                  Portfolio Headline
                </label>
                <input
                  id="prof-head"
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prof-tag" className="block text-xs font-semibold">
                Short Portfolio Summary (Tagline)
              </label>
              <input
                id="prof-tag"
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="One-sentence summary shown on the Student Directory and header..."
                className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="prof-about" className="block text-xs font-semibold">
                  About &amp; Academic Background
                </label>
                <textarea
                  id="prof-about"
                  rows={5}
                  value={aboutBody}
                  onChange={(e) => setAboutBody(e.target.value)}
                  placeholder="Introduce your academic background, graduation degree, and B.Ed. specialization..."
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="prof-phil" className="block text-xs font-semibold">
                  Career &amp; Teaching Philosophy
                </label>
                <textarea
                  id="prof-phil"
                  rows={5}
                  value={philosophyBody}
                  onChange={(e) => setPhilosophyBody(e.target.value)}
                  placeholder="Describe how you engage students, use assessment, and design inclusive classrooms..."
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <DriveLinkInput
                id="prof-photo-drive"
                label="Profile Photo Link (Google Drive)"
                value={profilePhotoDriveUrl}
                onChange={setProfilePhotoDriveUrl}
                helperContext="Upload your passport/academic photo to Google Drive and paste the link."
              />
              <DriveLinkInput
                id="prof-resume-drive"
                label="Downloadable Resume / CV PDF Link (Google Drive)"
                value={resumeDriveUrl}
                onChange={setResumeDriveUrl}
                helperContext="Recruiters and school principals will open this inside the In-App Viewer."
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-xl bg-[#BB7154] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#A35E43] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{savingProfile ? 'Saving...' : 'Save Profile & Philosophy'}</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: Semesters I–IV */}
        {activeTab === 'semesters' && (
          <form
            onSubmit={handleSaveSemesters}
            className="space-y-6 rounded-2xl border border-[#5C6E6C]/20 bg-white p-6 md:p-8"
          >
            <div className="border-b border-[#5C6E6C]/15 pb-4">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                Academic Journey — B.Ed. Semesters I–IV
              </h2>
              <p className="mt-1 text-xs text-[#525E5A]">
                Update your Theory Papers, Practical Grades, Marks Summary, GPA, and optional
                Google Drive marksheet links for each semester.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {semesters.map((sem, idx) => (
                <div
                  key={sem.semester}
                  className="space-y-3 rounded-2xl border border-[#5C6E6C]/20 bg-[#FAF8F5] p-5"
                >
                  <h3 className="font-display text-2xl font-semibold text-[#1F2421]">
                    {sem.semester}
                  </h3>

                  <div>
                    <label
                      htmlFor={`sem-theory-${idx}`}
                      className="block text-xs font-semibold text-[#1F2421]"
                    >
                      Theory Papers
                    </label>
                    <textarea
                      id={`sem-theory-${idx}`}
                      rows={2}
                      value={sem.theoryPapers}
                      onChange={(e) => {
                        const copy = [...semesters];
                        copy[idx] = { ...sem, theoryPapers: e.target.value };
                        setSemesters(copy);
                      }}
                      className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor={`sem-prac-${idx}`} className="block text-xs font-semibold">
                        Practical Grade
                      </label>
                      <input
                        id={`sem-prac-${idx}`}
                        type="text"
                        value={sem.practicalGrade}
                        onChange={(e) => {
                          const copy = [...semesters];
                          copy[idx] = { ...sem, practicalGrade: e.target.value };
                          setSemesters(copy);
                        }}
                        placeholder="A+ / O"
                        className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor={`sem-marks-${idx}`} className="block text-xs font-semibold">
                        Marks Summary
                      </label>
                      <input
                        id={`sem-marks-${idx}`}
                        type="text"
                        value={sem.marksSummary}
                        onChange={(e) => {
                          const copy = [...semesters];
                          copy[idx] = { ...sem, marksSummary: e.target.value };
                          setSemesters(copy);
                        }}
                        placeholder="450 / 500 (90%)"
                        className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor={`sem-gpa-${idx}`} className="block text-xs font-semibold">
                        GPA / SGPA
                      </label>
                      <input
                        id={`sem-gpa-${idx}`}
                        type="text"
                        value={sem.gpa}
                        onChange={(e) => {
                          const copy = [...semesters];
                          copy[idx] = { ...sem, gpa: e.target.value };
                          setSemesters(copy);
                        }}
                        placeholder="9.20 SGPA"
                        className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <DriveLinkInput
                    id={`sem-drive-${idx}`}
                    label={`${sem.semester} Marksheet Link (Optional)`}
                    value={sem.drivePreviewUrl || ''}
                    onChange={(val) => {
                      const copy = [...semesters];
                      copy[idx] = { ...sem, drivePreviewUrl: val };
                      setSemesters(copy);
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSemesters}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5C6E6C] px-6 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{savingSemesters ? 'Saving...' : 'Save Semesters I–IV'}</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: School Internships & Practice Teaching */}
        {activeTab === 'internships' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleAddInternship}
              className="space-y-4 rounded-2xl border border-[#5C6E6C]/20 bg-white p-6"
            >
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                Add School Internship &amp; Practice Teaching
              </h2>

              <div>
                <label htmlFor="int-school" className="block text-xs font-semibold">
                  School Name &amp; Location *
                </label>
                <input
                  id="int-school"
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="e.g. New English School, Pune"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="int-hours" className="block text-xs font-semibold">
                    Total Teaching Hours
                  </label>
                  <input
                    id="int-hours"
                    type="text"
                    value={teachingHours}
                    onChange={(e) => setTeachingHours(e.target.value)}
                    placeholder="e.g. 160 Hours · 16 Weeks"
                    className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="int-classes" className="block text-xs font-semibold">
                    Grades / Classes Handled
                  </label>
                  <input
                    id="int-classes"
                    type="text"
                    value={classesHandled}
                    onChange={(e) => setClassesHandled(e.target.value)}
                    placeholder="e.g. Class VIII & IX Science"
                    className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="int-mentor" className="block text-xs font-semibold">
                  Mentor / Principal Feedback
                </label>
                <textarea
                  id="int-mentor"
                  rows={2}
                  value={mentorFeedback}
                  onChange={(e) => setMentorFeedback(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label htmlFor="int-refl" className="block text-xs font-semibold">
                  Personal Reflection Notes
                </label>
                <textarea
                  id="int-refl"
                  rows={3}
                  value={reflectionNotes}
                  onChange={(e) => setReflectionNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>

              <DriveLinkInput
                id="int-drive-url"
                label="Internship Completion Letter / Logbook PDF (Optional)"
                value={internshipDriveUrl}
                onChange={setInternshipDriveUrl}
              />

              <button
                type="submit"
                disabled={savingInternships}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#BB7154] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{savingInternships ? 'Saving...' : 'Save Internship Record'}</span>
              </button>
            </form>

            <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
              <h3 className="font-display text-2xl font-semibold text-[#1F2421]">
                Saved Internship Logs ({internships.length})
              </h3>
              {internships.length === 0 ? (
                <p className="mt-3 text-xs text-[#525E5A]">
                  No internship records saved yet. Use the form on the left to add your school
                  attachment.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {internships.map((intern, idx) => (
                    <div
                      key={`${intern.schoolName}-${idx}`}
                      className="rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] p-4 text-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-display text-lg font-semibold text-[#1F2421]">
                            {intern.schoolName}
                          </p>
                          <p className="font-mono-tabular text-[11px] text-[#5C6E6C]">
                            {intern.teachingHours}
                            {intern.classesHandled ? ` · ${intern.classesHandled}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${intern.schoolName}`}
                          onClick={() => void handleRemoveInternship(idx)}
                          className="rounded-lg p-1.5 text-[#8A3B21] hover:bg-white"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      {intern.mentorFeedback && (
                        <p className="mt-2 text-[#3D4744]">
                          <strong>Mentor:</strong> {intern.mentorFeedback}
                        </p>
                      )}
                      {intern.reflectionNotes && (
                        <p className="mt-1 text-[#525E5A]">
                          <strong>Reflection:</strong> {intern.reflectionNotes}
                        </p>
                      )}
                      {intern.drivePreviewUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxDoc({
                              title: `${intern.schoolName} — Internship Log`,
                              previewUrl: resolveItemPreviewUrl({
                                drivePreviewUrl: intern.drivePreviewUrl,
                              }),
                            })
                          }
                          className="mt-3 inline-flex items-center gap-1 rounded-lg border border-[#5C6E6C]/20 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1F2421]"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#BB7154]" />
                          <span>Preview Attachment</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: Lesson Plans, SUPW & Certificates */}
        {activeTab === 'archive' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleCreateArchiveItem}
              className="space-y-4 rounded-2xl border border-[#5C6E6C]/20 bg-white p-6"
            >
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                  Add Lesson Plan, SUPW or Certificate
                </h2>
                <p className="mt-1 text-xs text-[#525E5A]">
                  Paste a Google Drive sharing link and verify the live preview before saving.
                </p>
              </div>

              <div>
                <label htmlFor="arch-sec" className="block text-xs font-semibold">
                  Portfolio Module *
                </label>
                <select
                  id="arch-sec"
                  value={sectionKey}
                  onChange={(e) => setSectionKey(e.target.value as ArchiveSectionKey)}
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                >
                  {ARCHIVE_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[#525E5A]">
                  {ARCHIVE_CATEGORIES.find((c) => c.key === sectionKey)?.hint}
                </p>
              </div>

              <div>
                <label htmlFor="arch-title" className="block text-xs font-semibold">
                  Title *
                </label>
                <input
                  id="arch-title"
                  type="text"
                  required
                  value={itemTitle}
                  onChange={(e) => setItemTitle(e.target.value)}
                  placeholder="e.g. 5E Lesson Plan: Quadratic Equations"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="arch-subj" className="block text-xs font-semibold">
                    Subject / Category Tag
                  </label>
                  <input
                    id="arch-subj"
                    type="text"
                    value={subjectTag}
                    onChange={(e) => setSubjectTag(e.target.value)}
                    placeholder="e.g. Mathematics / SUPW / ICT"
                    className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="arch-class" className="block text-xs font-semibold">
                    Class Level / Year
                  </label>
                  <input
                    id="arch-class"
                    type="text"
                    value={classLevel}
                    onChange={(e) => setClassLevel(e.target.value)}
                    placeholder="e.g. Class IX / Semester III"
                    className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="arch-sub" className="block text-xs font-semibold">
                  Subtitle / Organizer (Optional)
                </label>
                <input
                  id="arch-sub"
                  type="text"
                  value={itemSubtitle}
                  onChange={(e) => setItemSubtitle(e.target.value)}
                  placeholder="e.g. NCERT Certified · 40 Hours"
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label htmlFor="arch-cap" className="block text-xs font-semibold">
                  Summary / Learning Outcomes
                </label>
                <textarea
                  id="arch-cap"
                  rows={2}
                  value={itemCaption}
                  onChange={(e) => setItemCaption(e.target.value)}
                  placeholder="Briefly describe objectives, TLM used, or key takeaway..."
                  className="mt-1 w-full rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-3 py-2 text-xs"
                />
              </div>

              <DriveLinkInput
                id="arch-drive-url"
                label="Google Drive Document / Video Link"
                value={itemDriveUrl}
                onChange={setItemDriveUrl}
                helperContext="PDFs, slides, photos, and videos render directly inside your portfolio lightbox."
              />

              <label className="flex items-center gap-2 text-xs text-[#3D4744]">
                <input
                  type="checkbox"
                  checked={itemPublic}
                  onChange={(e) => setItemPublic(e.target.checked)}
                  className="h-4 w-4 accent-[#5C6E6C]"
                />
                <span>Show on my public portfolio immediately</span>
              </label>

              <button
                type="submit"
                disabled={savingItem}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#BB7154] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{savingItem ? 'Saving...' : 'Save to Portfolio'}</span>
              </button>
            </form>

            <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
              <h3 className="font-display text-2xl font-semibold text-[#1F2421]">
                Your Saved Portfolio Items ({items.length})
              </h3>
              {items.length === 0 ? (
                <p className="mt-3 text-xs text-[#525E5A]">
                  No lesson plans, SUPW entries, or certificates added yet.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {items.map((item) => {
                    const preview = resolveItemPreviewUrl(item);
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] p-4 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#1F2421]">{item.title}</p>
                          <p className="mt-0.5 font-mono-tabular text-[11px] text-[#525E5A]">
                            {item.sectionKey}
                            {item.subjectTag ? ` · ${item.subjectTag}` : ''}
                            {item.classLevel ? ` · ${item.classLevel}` : ''}
                            {' · '}
                            {item.isPublic ? 'Public' : 'Draft'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {preview && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxDoc({
                                  title: item.title,
                                  previewUrl: preview,
                                  subtitle: item.subtitle,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#5C6E6C]/20 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1F2421]"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#BB7154]" />
                              <span>Preview</span>
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Delete ${item.title}`}
                            onClick={() => setConfirmDeleteItem(item)}
                            className="rounded-lg p-1.5 text-[#8A3B21] hover:bg-white"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 5: Share Link, Messages & Account Backup */}
        {activeTab === 'share' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                Shareable Portfolio Link &amp; Visibility Status
              </h2>
              <p className="mt-1 text-xs text-[#525E5A]">
                Share this link directly on your CV, LinkedIn, or school job applications.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] p-4">
                <span className="flex-1 truncate font-mono-tabular text-xs font-semibold text-[#1F2421]">
                  {publicPortfolioUrl}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      void navigator.clipboard.writeText(publicPortfolioUrl);
                      showToast('Portfolio link copied.', 'success');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#1F2421]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#5C6E6C]" />
                  <span>Copy Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/portfolio/${tenant.preferredSlug}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Live Portfolio</span>
                </button>
              </div>
            </section>

            {/* Recruiter Messages */}
            <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                Principal &amp; Recruiter Messages ({inquiries.length})
              </h2>
              {inquiries.length === 0 ? (
                <p className="mt-3 text-xs text-[#525E5A]">No messages received yet.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {inquiries.map((inq) => (
                    <div
                      key={inq.id}
                      className="rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-[#1F2421]">
                          {inq.visitorName} ({inq.visitorEmail})
                          {inq.organization ? ` · ${inq.organization}` : ''}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void markTenantInquiryRead(tenant.uid, inq.id, !inq.isRead)
                          }
                          className="font-semibold text-[#5C6E6C] hover:underline"
                        >
                          {inq.isRead ? 'Mark Unread' : 'Mark Read'}
                        </button>
                      </div>
                      <p className="mt-1 font-medium text-[#1F2421]">{inq.subject}</p>
                      <p className="mt-1 text-[#3D4744]">{inq.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Backup & Account Removal */}
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#1F2421]">
                  Backup &amp; Account Controls
                </h3>
                <p className="mt-1 text-xs text-[#525E5A]">
                  Download a JSON copy of your profile &amp; records, or remove your portfolio from
                  this directory anytime.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#1F2421]"
                >
                  <Download className="h-3.5 w-3.5 text-[#5C6E6C]" />
                  <span>Download Backup JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAccount(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#BB7154]/40 px-4 py-2 text-xs font-semibold text-[#8A3B21]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Account</span>
                </button>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Delete Item Modal */}
      {confirmDeleteItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#BB7154]/35 bg-white p-6 shadow-xl">
            <h3 className="font-display text-xl font-semibold text-[#1F2421]">
              Remove Portfolio Item?
            </h3>
            <p className="mt-2 text-xs text-[#3D4744]">
              Remove <strong>{confirmDeleteItem.title}</strong> from your portfolio? Your file in
              Google Drive remains intact.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteItem()}
                className="rounded-xl bg-[#8A3B21] px-4 py-2 text-xs font-semibold text-white"
              >
                Remove Item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Modal */}
      {confirmDeleteAccount && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#BB7154]/35 bg-white p-6 shadow-xl">
            <h3 className="font-display text-xl font-semibold text-[#1F2421]">
              Delete Your Portfolio Account?
            </h3>
            <p className="mt-2 text-xs text-[#3D4744]">
              This removes your portfolio page and profile from the platform immediately. Documents
              in your Google Drive are untouched.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(false)}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => void handleConfirmDeleteAccount()}
                className="rounded-xl bg-[#8A3B21] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {deletingAccount ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <InAppDocumentLightbox document={lightboxDoc} onClose={() => setLightboxDoc(null)} />
    </div>
  );
}
