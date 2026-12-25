import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  FlaskConical,
  GraduationCap,
  Lightbulb,
  Mail,
  MapPin,
  Menu,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import workshopSlideImg from '../../assets/images/hero_classroom_workshop_1794821576913.jpg';
import archiveSlideImg from '../../assets/images/hero_educator_archive_1794905011195.jpg';
import showcasePortraitImg from '../../assets/images/hero_educator_portrait_1794821577143.jpg';
import campusSlideImg from '../../assets/images/internship_school_campus_1794821577883.jpg';
import inquirySlideImg from '../../assets/images/research_inquiry_journal_1794821577895.jpg';
import {
  DEFAULT_BED_SEMESTERS,
  SHOWCASE_BED_SLUG,
  SHOWCASE_INTERNSHIPS,
  SHOWCASE_PORTFOLIO,
  SHOWCASE_PORTFOLIO_ITEMS,
  resolveItemPreviewUrl,
} from '../../lib/bed-sample-data';
import { extractGoogleDriveFileId } from '../../lib/drive-utils';
import {
  getPublicPortfolioBySlug,
  listPublicPortfolioItems,
  submitTenantInquiry,
} from '../../lib/firestore-service';
import { isSuperAdminEmail } from '../../lib/platform-logic';
import type {
  PlatformConfig,
  PublicPortfolio,
  PublicPortfolioItem,
} from '../../lib/saas-types';
import { InAppDocumentLightbox, type LightboxDocument } from '../InAppDocumentLightbox';
import { useAppRouter } from '../RouterContext';

export type PortfolioSectionView =
  | 'home'
  | 'semesters'
  | 'about'
  | 'philosophy'
  | 'records'
  | 'professional'
  | 'contact';

interface PublicPortfolioViewProps {
  slug: string;
  config: PlatformConfig;
  isCustomDomain?: boolean;
  isPlatformHome?: boolean;
  signedInEmail?: string | null;
}

const VIEW_LABELS: Record<PortfolioSectionView, string> = {
  home: 'Home',
  semesters: 'B.Ed Semesters',
  about: 'About Me',
  philosophy: 'Teaching Philosophy',
  records: 'Academic Records',
  professional: 'Professional Records',
  contact: 'Contact',
};

const SEMESTER_META = [
  { num: '01', shortTitle: 'Semester 1', year: 'Year 1', codes: 'BEd 101 – 108 · Theory & Practical' },
  { num: '02', shortTitle: 'Semester 2', year: 'Year 1', codes: 'BEd 201 – 208 · Theory & Practical' },
  { num: '03', shortTitle: 'Semester 3', year: 'Year 2', codes: 'BEd 301 – 308 · Theory & Practical' },
  { num: '04', shortTitle: 'Semester 4', year: 'Year 2', codes: 'BEd 401 – 408 · Theory & Practical' },
];

export function PublicPortfolioView({
  slug,
  config,
  isCustomDomain = false,
  isPlatformHome = false,
  signedInEmail = null,
}: PublicPortfolioViewProps) {
  const { navigate, showToast } = useAppRouter();
  const [loading, setLoading] = useState(true);
  const [portfolio, setPortfolio] = useState<PublicPortfolio | null>(null);
  const [items, setItems] = useState<PublicPortfolioItem[]>([]);
  const [activeView, setActiveView] = useState<PortfolioSectionView>('home');
  const [selectedSemIdx, setSelectedSemIdx] = useState<number>(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [lightboxDoc, setLightboxDoc] = useState<LightboxDocument | null>(null);
  const [revealEmail, setRevealEmail] = useState(false);

  // Contact Form State
  const [visitorName, setVisitorName] = useState('');
  const [visitorContact, setVisitorContact] = useState('');
  const [visitorRole, setVisitorRole] = useState('');
  const [message, setMessage] = useState('');
  const [mathCheck, setMathCheck] = useState('');
  const [sendingInquiry, setSendingInquiry] = useState(false);
  const [inquirySent, setInquirySent] = useState(false);

  const isShowcaseFallback =
    slug === SHOWCASE_BED_SLUG && portfolio?.ownerUid === SHOWCASE_PORTFOLIO.ownerUid;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setActiveView('home');
    setSlideIdx(0);
    getPublicPortfolioBySlug(slug)
      .then(async (pub) => {
        if (cancelled) return;
        if (pub) {
          setPortfolio(pub);
          if (pub.status === 'active' && pub.isPublicVisible !== false) {
            const pubItems = await listPublicPortfolioItems(slug);
            if (!cancelled) setItems(pubItems);
          } else {
            setItems([]);
          }
        } else if (slug === SHOWCASE_BED_SLUG) {
          setPortfolio(SHOWCASE_PORTFOLIO);
          setItems(SHOWCASE_PORTFOLIO_ITEMS);
        } else {
          setPortfolio(null);
          setItems([]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          if (slug === SHOWCASE_BED_SLUG) {
            setPortfolio(SHOWCASE_PORTFOLIO);
            setItems(SHOWCASE_PORTFOLIO_ITEMS);
          } else {
            setPortfolio(null);
            setItems([]);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const openView = (view: PortfolioSectionView, semIndex?: number) => {
    if (typeof semIndex === 'number') {
      setSelectedSemIdx(semIndex);
    }
    setActiveView(view);
    setMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const resumePreviewUrl = useMemo(() => {
    if (!portfolio) return '';
    return resolveItemPreviewUrl({
      drivePreviewUrl: portfolio.resumeDriveUrl,
      driveFileId: portfolio.resumeDriveFileId,
    });
  }, [portfolio]);

  const profilePhotoUrl = useMemo(() => {
    const raw = (portfolio?.profilePhotoDriveUrl || '').trim();
    if (!raw) return isShowcaseFallback ? showcasePortraitImg : '';
    const driveId = extractGoogleDriveFileId(raw);
    if (driveId) {
      return `https://drive.google.com/thumbnail?id=${driveId}&sz=w800`;
    }
    if (
      raw.startsWith('http://') ||
      raw.startsWith('https://') ||
      raw.startsWith('/') ||
      raw.startsWith('data:')
    ) {
      return raw;
    }
    return isShowcaseFallback ? showcasePortraitImg : '';
  }, [portfolio?.profilePhotoDriveUrl, isShowcaseFallback]);

  const heroSlides = useMemo(() => {
    const base = [
      {
        src: profilePhotoUrl || showcasePortraitImg,
        caption: `${portfolio?.displayName || 'Educator'} · B.Ed. Candidate`,
      },
      {
        src: workshopSlideImg,
        caption: 'Classroom Teaching & Student Engagement',
      },
      {
        src: campusSlideImg,
        caption: 'School Internship & Practice Teaching',
      },
      {
        src: inquirySlideImg,
        caption: 'Action Research & Lesson Plan Preparation',
      },
    ];
    return base;
  }, [profilePhotoUrl, portfolio?.displayName]);

  const academicRecordItems = useMemo(
    () =>
      items.filter(
        (i) =>
          i.sectionKey === 'lesson_plans' ||
          i.sectionKey === 'cocurricular' ||
          i.sectionKey === 'semesters' ||
          i.sectionKey === 'internship',
      ),
    [items],
  );

  const professionalItems = useMemo(
    () =>
      items.filter(
        (i) =>
          i.sectionKey === 'certificates' ||
          i.sectionKey === 'achievements' ||
          i.sectionKey === 'records',
      ),
    [items],
  );

  const academicSubjects = useMemo(() => {
    const set = new Set<string>();
    academicRecordItems.forEach((item) => {
      if (item.subjectTag?.trim()) set.add(item.subjectTag.trim());
    });
    return Array.from(set);
  }, [academicRecordItems]);

  const filteredAcademicItems = useMemo(() => {
    if (subjectFilter === 'all') return academicRecordItems;
    return academicRecordItems.filter((i) => (i.subjectTag || '').trim() === subjectFilter);
  }, [academicRecordItems, subjectFilter]);

  const openDocumentInLightbox = (
    title: string,
    previewUrl: string,
    subtitle?: string,
    kind: 'document' | 'image' = 'document',
  ) => {
    if (!previewUrl) {
      showToast('No Google Drive document link has been attached to this record yet.', 'warning');
      return;
    }
    setLightboxDoc({ title, previewUrl, subtitle, kind });
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portfolio) return;
    if (mathCheck.trim() !== '7') {
      showToast('Please enter the correct answer for 3 + 4.', 'warning');
      return;
    }
    if (isShowcaseFallback) {
      setInquirySent(true);
      showToast('Message recorded in showcase preview mode.', 'success');
      return;
    }
    if (!visitorName.trim() || !visitorContact.trim() || message.trim().length < 4) {
      showToast('Please enter your name, email/phone, and message.', 'warning');
      return;
    }
    setSendingInquiry(true);
    try {
      await submitTenantInquiry(portfolio.ownerUid, {
        visitorName,
        visitorEmail: visitorContact,
        organization: visitorRole || undefined,
        subject: visitorRole ? `Portfolio Inquiry (${visitorRole})` : 'Portfolio Contact Message',
        message,
        kind: 'contact',
      });
      setInquirySent(true);
      setVisitorName('');
      setVisitorContact('');
      setVisitorRole('');
      setMessage('');
      setMathCheck('');
      showToast('Message delivered.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send message.', 'error');
    } finally {
      setSendingInquiry(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] text-xs text-[#525E5A]">
        Loading B.Ed. e-Portfolio...
      </div>
    );
  }

  if (!portfolio || portfolio.status !== 'active' || portfolio.isPublicVisible === false) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF8F5] px-6 text-center text-[#1F2421]">
        <div className="max-w-md rounded-2xl border border-[#5C6E6C]/20 bg-white p-8">
          <ShieldAlert className="mx-auto h-9 w-9 text-[#BB7154]" />
          <h1 className="mt-3 font-display text-3xl font-semibold">Portfolio Unavailable</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#525E5A]">
            The portfolio <span className="font-mono-tabular">{slug}</span> is currently hidden,
            awaiting approval, or does not exist.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-4 py-2.5 text-xs font-semibold text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return Home</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2.5 text-xs font-semibold text-[#1F2421]"
            >
              Student Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  const semesters =
    portfolio.semesters && portfolio.semesters.length > 0
      ? portfolio.semesters
      : DEFAULT_BED_SEMESTERS;
  const internships =
    portfolio.internships && portfolio.internships.length > 0
      ? portfolio.internships
      : isShowcaseFallback
        ? SHOWCASE_INTERNSHIPS
        : [];
  const activeSemester = semesters[selectedSemIdx] || semesters[0];
  const activeSemMeta = SEMESTER_META[selectedSemIdx] || SEMESTER_META[0];
  const currentSlide = heroSlides[slideIdx % heroSlides.length] || heroSlides[0];
  const primaryHostLabel = (config.primaryDomainHost || 'rrpandit.online').split('.');
  const brandPrefix = primaryHostLabel[0] || 'rrpandit';
  const brandSuffix = primaryHostLabel.slice(1).join('.') || 'online';

  const docCount = items.filter((i) => i.itemType === 'pdf' || i.itemType === 'record').length + semesters.filter((s) => Boolean(s.drivePreviewUrl)).length;
  const momentPhotos = [
    {
      src: workshopSlideImg,
      title: 'Practice Teaching & Peer Observation',
      subtitle: 'Classroom inquiry & blackboard demonstration',
    },
    {
      src: archiveSlideImg,
      title: 'Lesson Plan & TLM Preparation',
      subtitle: 'Handcrafted teaching-learning materials & logbooks',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421]">
      {/* Simple Clean Header */}
      <header className="sticky top-0 z-30 border-b border-[#5C6E6C]/15 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-6 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => openView('home')}
            className="font-display text-lg font-semibold tracking-tight text-[#1F2421] whitespace-nowrap shrink-0"
          >
            {isPlatformHome || isShowcaseFallback ? (
              <span>
                {brandPrefix}
                <span className="text-[#BB7154]">.{brandSuffix}</span>
              </span>
            ) : (
              portfolio.displayName
            )}
          </button>

          <nav
            aria-label="Portfolio sections"
            className="hidden items-center gap-5 text-xs font-medium text-[#525E5A] lg:flex"
          >
            {(
              [
                { id: 'semesters', label: 'B.Ed Semesters' },
                { id: 'about', label: 'About Me' },
                { id: 'records', label: 'Academic Records' },
                { id: 'professional', label: 'Professional Records' },
                { id: 'contact', label: 'Contact' },
              ] as const
            ).map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => openView(link.id)}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeView === link.id
                    ? 'font-semibold text-[#BB7154]'
                    : 'hover:text-[#1F2421]'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (signedInEmail) {
                  navigate(isSuperAdminEmail(signedInEmail) ? '/admin' : '/dashboard');
                } else if (resumePreviewUrl && !isPlatformHome) {
                  openDocumentInLightbox(
                    `${portfolio.displayName} — Resume`,
                    resumePreviewUrl,
                    portfolio.institution,
                  );
                } else {
                  navigate('/login');
                }
              }}
              className="hidden rounded-xl bg-[#BB7154] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#A35E43] sm:inline-flex whitespace-nowrap shrink-0"
            >
              {signedInEmail
                ? isSuperAdminEmail(signedInEmail)
                  ? 'Admin Access'
                  : 'My Dashboard'
                : !isPlatformHome && resumePreviewUrl
                  ? 'View Resume'
                  : 'Student Login'}
            </button>

            <button
              type="button"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#5C6E6C]/20 bg-white text-[#1F2421] hover:border-[#BB7154]"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Clean Collapsible Menu Drawer */}
        {menuOpen && (
          <div className="border-t border-[#5C6E6C]/15 bg-white px-5 py-4 sm:px-6">
            <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    'home',
                    'semesters',
                    'about',
                    'philosophy',
                    'records',
                    'professional',
                    'contact',
                  ] as const
                ).map((viewId) => (
                  <button
                    key={viewId}
                    type="button"
                    onClick={() => openView(viewId)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      activeView === viewId
                        ? 'bg-[#5C6E6C] text-white'
                        : 'bg-[#FAF8F5] text-[#3D4744] hover:text-[#1F2421]'
                    }`}
                  >
                    {VIEW_LABELS[viewId]}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-[#5C6E6C]/10 pt-3 sm:border-t-0 sm:pt-0">
                {!isCustomDomain && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/directory');
                    }}
                    className="text-xs font-semibold text-[#5C6E6C] hover:underline"
                  >
                    Student Directory
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate(
                      signedInEmail
                        ? isSuperAdminEmail(signedInEmail)
                          ? '/admin'
                          : '/dashboard'
                        : '/login',
                    );
                  }}
                  className="rounded-lg bg-[#BB7154] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {signedInEmail
                    ? isSuperAdminEmail(signedInEmail)
                      ? 'Admin Access'
                      : 'Open Dashboard'
                    : 'Student Login'}
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Breadcrumb Bar when inside a sub-view */}
      {activeView !== 'home' && (
        <div className="border-b border-[#5C6E6C]/10 bg-white">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-2.5 text-xs text-[#525E5A] sm:px-6">
            <button
              type="button"
              onClick={() => openView('home')}
              className="inline-flex items-center gap-1 rounded-full border border-[#5C6E6C]/20 bg-[#FAF8F5] px-3 py-1 font-medium text-[#1F2421] hover:border-[#BB7154]"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Back</span>
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => openView('home')}
              className="hover:text-[#1F2421]"
            >
              Home
            </button>
            <span aria-hidden="true">&gt;</span>
            <span className="font-semibold text-[#1F2421]">{VIEW_LABELS[activeView]}</span>
          </div>
        </div>
      )}

      {/* VIEW: HOME (Simple & Direct, matching Screenshots) */}
      {activeView === 'home' && (
        <main className="space-y-12 pb-16">
          {/* Warm Simple Hero */}
          <section className="border-b border-[#5C6E6C]/10 bg-gradient-to-b from-[#EDE6D8]/70 via-[#FAF8F5] to-[#FAF8F5]">
            <div className="mx-auto max-w-5xl px-5 pt-10 pb-8 sm:px-6 md:pt-14">
              <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
                <div className="space-y-4 md:col-span-6">
                  <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                    B.ED E-PORTFOLIO · {portfolio.institution ? portfolio.institution.toUpperCase() : 'UNIVERSITY ARCHIVE'}
                  </p>

                  <h1
                    className="font-display font-semibold tracking-tight text-[#1F2421]"
                    style={{
                      fontSize: 'clamp(2.4rem, 4.4vw, 3.6rem)',
                      lineHeight: 1.06,
                      textWrap: 'balance',
                    }}
                  >
                    {portfolio.displayName}.
                  </h1>

                  <p className="max-w-lg text-sm leading-relaxed text-[#525E5A] sm:text-base">
                    {portfolio.tagline ||
                      'Better questions, better thinking — a reflective record of my journey to becoming a teacher.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => openView('semesters')}
                      className="rounded-lg bg-[#BB7154] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A35E43] whitespace-nowrap shrink-0"
                    >
                      View B.Ed Semesters
                    </button>
                    <button
                      type="button"
                      onClick={() => openView('about')}
                      className="rounded-lg border border-[#5C6E6C]/20 bg-white px-5 py-2.5 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154] whitespace-nowrap shrink-0"
                    >
                      About Me
                    </button>
                  </div>
                </div>

                {/* Tilted Amber Photo Frame with Carousel Controls */}
                <div className="flex flex-col items-center md:col-span-6 md:items-end">
                  <div className="relative w-full max-w-sm">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 translate-x-1 translate-y-1 rotate-2 rounded-2xl bg-[#DFB55B]"
                    />
                    <div className="relative overflow-hidden rounded-2xl border-2 border-[#DFB55B] bg-white">
                      <img
                        src={currentSlide.src}
                        alt={currentSlide.caption}
                        referrerPolicy="no-referrer"
                        className="aspect-[4/3] w-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label="Previous photo"
                        onClick={() =>
                          setSlideIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                        }
                        className="absolute top-1/2 left-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#1F2421] shadow hover:bg-white"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next photo"
                        onClick={() => setSlideIdx((prev) => (prev + 1) % heroSlides.length)}
                        className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#1F2421] shadow hover:bg-white"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="relative mt-3 flex justify-center gap-1.5">
                      {heroSlides.map((s, idx) => (
                        <button
                          key={s.caption}
                          type="button"
                          aria-label={`View slide ${idx + 1}`}
                          onClick={() => setSlideIdx(idx)}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === slideIdx % heroSlides.length
                              ? 'w-4 bg-[#BB7154]'
                              : 'w-1.5 bg-[#5C6E6C]/30'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quiet Unboxed Programme Strip (Zero Pill Clutter) */}
              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#5C6E6C]/15 pt-4 text-xs text-[#525E5A]">
                <p>
                  {portfolio.institution || 'Bachelor of Education'}
                  <span aria-hidden="true"> · </span>
                  B.Ed. Two-year programme
                  <span aria-hidden="true"> · </span>
                  4 semesters
                  {portfolio.batch ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      Batch {portfolio.batch}
                    </>
                  ) : null}
                </p>

                <p className="font-mono-tabular text-[#1F2421]">
                  {docCount} Documents
                  <span aria-hidden="true"> · </span>
                  {momentPhotos.length} Photos
                  <span aria-hidden="true"> · </span>
                  {internships.length} Internships
                </p>
              </div>
            </div>
          </section>

          {/* Main 6 Navigation Cards (Exact Clean Bento Structure) */}
          <section className="mx-auto max-w-5xl space-y-4 px-5 sm:px-6">
            {/* 1. Full-Width B.Ed Semesters Card (renamed from Academic Records) */}
            <button
              type="button"
              onClick={() => openView('semesters')}
              className="group flex w-full flex-col justify-between rounded-2xl bg-gradient-to-br from-[#5B6B65] to-[#747B68] p-7 text-left text-white transition-transform hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
                  <GraduationCap className="h-5 w-5" />
                </span>
                <ArrowUpRight className="h-4 w-4 opacity-75 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
              <div className="mt-10">
                <h2 className="font-display text-3xl font-semibold">B.Ed Semesters</h2>
                <p className="mt-1 text-xs text-white/85">
                  All four semesters, Theory and Practical.
                </p>
              </div>
            </button>

            {/* 2x2 Grid: About Me, Teaching Philosophy, Academic Records, Professional Records */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => openView('about')}
                className="group flex flex-col justify-between rounded-2xl border border-[#5C6E6C]/15 bg-[#F6EEE8] p-6 text-left transition-transform hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/80 text-[#8A3B21]">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[#525E5A]" />
                </div>
                <div className="mt-7">
                  <h2 className="font-display text-xl font-semibold text-[#1F2421]">About Me</h2>
                  <p className="mt-1 text-xs text-[#525E5A]">
                    My story, background and why I teach.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openView('philosophy')}
                className="group flex flex-col justify-between rounded-2xl border border-[#5C6E6C]/15 bg-[#EFEFE5] p-6 text-left transition-transform hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/80 text-[#7A6427]">
                    <Lightbulb className="h-4 w-4" />
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[#525E5A]" />
                </div>
                <div className="mt-7">
                  <h2 className="font-display text-xl font-semibold text-[#1F2421]">
                    Teaching Philosophy
                  </h2>
                  <p className="mt-1 text-xs text-[#525E5A]">Beliefs that guide my classroom.</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openView('records')}
                className="group flex flex-col justify-between rounded-2xl border border-[#5C6E6C]/15 bg-[#EAEFEA] p-6 text-left transition-transform hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/80 text-[#3E5850]">
                    <FlaskConical className="h-4 w-4" />
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[#525E5A]" />
                </div>
                <div className="mt-7">
                  <h2 className="font-display text-xl font-semibold text-[#1F2421]">
                    Academic Records
                  </h2>
                  <p className="mt-1 text-xs text-[#525E5A]">
                    Lesson plans, SUPW, and inquiry records.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openView('professional')}
                className="group flex flex-col justify-between rounded-2xl border border-[#5C6E6C]/15 bg-[#F6EDE3] p-6 text-left transition-transform hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/80 text-[#8A3B21]">
                    <Award className="h-4 w-4" />
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[#525E5A]" />
                </div>
                <div className="mt-7">
                  <h2 className="font-display text-xl font-semibold text-[#1F2421]">
                    Professional Records
                  </h2>
                  <p className="mt-1 text-xs text-[#525E5A]">
                    Certificates, workshops and internships.
                  </p>
                </div>
              </button>
            </div>

            {/* Bottom Full-Width Contact Card */}
            <button
              type="button"
              onClick={() => openView('contact')}
              className="group flex w-full flex-col justify-between rounded-2xl border border-[#5C6E6C]/15 bg-[#F4ECE6] p-6 text-left transition-transform hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/80 text-[#8A3B21]">
                  <Mail className="h-4 w-4" />
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#525E5A]" />
              </div>
              <div className="mt-6">
                <h2 className="font-display text-xl font-semibold text-[#1F2421]">Contact</h2>
                <p className="mt-1 text-xs text-[#525E5A]">Let&apos;s talk about learning.</p>
              </div>
            </button>
          </section>

          {/* THE JOURNEY: Four semesters, one teacher in the making */}
          <section className="mx-auto max-w-5xl space-y-5 px-5 sm:px-6">
            <div>
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                THE JOURNEY
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#1F2421]">
                Four semesters, one teacher in the making
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SEMESTER_META.map((meta, idx) => {
                const sem = semesters[idx] || DEFAULT_BED_SEMESTERS[idx];
                const hasDoc = Boolean(sem?.drivePreviewUrl);
                return (
                  <div key={meta.num} className="space-y-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#BB7154]/45 bg-white font-display text-sm font-semibold text-[#8A3B21]">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => openView('semesters', idx)}
                      className="flex w-full flex-col justify-between rounded-2xl border border-[#5C6E6C]/15 bg-white p-5 text-left hover:border-[#BB7154]"
                    >
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#1F2421]">
                          {meta.shortTitle}{' '}
                          <span className="text-xs font-normal text-[#525E5A]">· {meta.year}</span>
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#525E5A]">
                          {meta.codes}
                        </p>
                      </div>
                      <p className="mt-4 inline-flex items-center gap-1 font-mono-tabular text-xs font-semibold text-[#8A3B21]">
                        <span>{hasDoc ? '1 file' : 'Details'} · Open</span>
                        <ArrowRight className="h-3 w-3" />
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* TEACHING IN ACTION: Recently added moments */}
          <section className="mx-auto max-w-5xl space-y-5 px-5 sm:px-6">
            <div>
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                TEACHING IN ACTION
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#1F2421]">
                Recently added moments
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {momentPhotos.map((moment) => (
                <button
                  key={moment.title}
                  type="button"
                  onClick={() =>
                    openDocumentInLightbox(moment.title, moment.src, moment.subtitle, 'image')
                  }
                  className="group relative overflow-hidden rounded-2xl border border-[#5C6E6C]/15 bg-white text-left"
                >
                  <img
                    src={moment.src}
                    alt={moment.title}
                    referrerPolicy="no-referrer"
                    className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 text-white">
                    <p className="text-xs font-semibold">{moment.title}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </main>
      )}

      {/* VIEW: B.ED SEMESTERS (Matches Screenshot 2) */}
      {activeView === 'semesters' && (
        <main className="pb-16">
          <section className="border-b border-[#5C6E6C]/10 bg-gradient-to-br from-[#EFE8D8] via-[#FAF8F5] to-[#E6ECEA] px-5 py-10 sm:px-6">
            <div className="mx-auto max-w-5xl">
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                B.ED SEMESTERS
              </p>
              <h1 className="mt-1 font-display text-4xl font-semibold text-[#1F2421]">
                All Semesters
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[#525E5A]">
                Four semesters, each with an overview, theory record, practical record and
                reflection notes.
              </p>
            </div>
          </section>

          <section className="mx-auto max-w-5xl space-y-8 px-5 pt-8 sm:px-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {SEMESTER_META.map((meta, idx) => {
                const isSelected = selectedSemIdx === idx;
                return (
                  <button
                    key={meta.num}
                    type="button"
                    onClick={() => setSelectedSemIdx(idx)}
                    className={`rounded-2xl border bg-white p-6 text-left transition-colors ${
                      isSelected
                        ? 'border-[#BB7154] ring-1 ring-[#BB7154]/30'
                        : 'border-[#5C6E6C]/15 hover:border-[#BB7154]/60'
                    }`}
                  >
                    <p className="font-display text-4xl font-semibold text-[#E2D6CE]">{meta.num}</p>
                    <h2 className="mt-3 font-display text-xl font-semibold text-[#1F2421]">
                      {meta.shortTitle}
                    </h2>
                    <p className="mt-1 text-xs text-[#525E5A]">{meta.codes}</p>
                  </button>
                );
              })}
            </div>

            {activeSemester && (
              <div className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-7">
                <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#5C6E6C]/15 pb-4">
                  <div>
                    <p className="font-mono-tabular text-xs font-semibold text-[#8A3B21]">
                      {activeSemMeta.codes}
                    </p>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-[#1F2421]">
                      {activeSemester.semester} — Theory &amp; Practical Record
                    </h3>
                  </div>
                  <p className="font-mono-tabular text-sm font-semibold text-[#5C6E6C]">
                    {activeSemester.gpa || activeSemester.marksSummary || 'Completed'}
                  </p>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
                  <div className="md:col-span-2">
                    <p className="text-xs font-semibold text-[#525E5A]">Theory &amp; Practicum Papers</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#1F2421]">
                      {activeSemester.theoryPapers}
                    </p>
                  </div>
                  <div className="space-y-3 rounded-xl bg-[#FAF8F5] p-4 text-xs">
                    <div>
                      <p className="font-semibold text-[#525E5A]">Practical Grade</p>
                      <p className="mt-0.5 font-medium text-[#1F2421]">
                        {activeSemester.practicalGrade || 'Completed'}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#525E5A]">Marks Summary</p>
                      <p className="mt-0.5 font-mono-tabular font-medium text-[#1F2421]">
                        {activeSemester.marksSummary || 'Recorded'}
                      </p>
                    </div>
                  </div>
                </div>

                {activeSemester.drivePreviewUrl && (
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() =>
                        openDocumentInLightbox(
                          `${activeSemester.semester} — Academic Record`,
                          resolveItemPreviewUrl({ drivePreviewUrl: activeSemester.drivePreviewUrl }),
                          activeSemester.marksSummary,
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-xl bg-[#BB7154] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A35E43]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>View Marksheet / Record in App</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </main>
      )}

      {/* VIEW: ABOUT ME */}
      {activeView === 'about' && (
        <main className="pb-16">
          <section className="border-b border-[#5C6E6C]/10 bg-gradient-to-br from-[#EFE8D8] via-[#FAF8F5] to-[#E6ECEA] px-5 py-10 sm:px-6">
            <div className="mx-auto max-w-5xl">
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                CANDIDATE PROFILE
              </p>
              <h1 className="mt-1 font-display text-4xl font-semibold text-[#1F2421]">About Me</h1>
              <p className="mt-2 max-w-2xl text-sm text-[#525E5A]">
                Academic background, pedagogical specialization, and B.Ed. credentials.
              </p>
            </div>
          </section>

          <section className="mx-auto max-w-5xl space-y-6 px-5 pt-8 sm:px-6">
            <div className="grid grid-cols-1 gap-6 rounded-2xl border border-[#5C6E6C]/15 bg-white p-7 md:grid-cols-12">
              <div className="md:col-span-4">
                {profilePhotoUrl ? (
                  <img
                    src={profilePhotoUrl}
                    alt={portfolio.displayName}
                    referrerPolicy="no-referrer"
                    className="aspect-square w-full rounded-2xl object-cover"
                  />
                ) : (
                  <div className="flex aspect-square items-center justify-center rounded-2xl bg-[#FAF8F5] text-[#5C6E6C]">
                    <User className="h-12 w-12" />
                  </div>
                )}
              </div>
              <div className="space-y-4 md:col-span-8">
                <h2 className="font-display text-3xl font-semibold text-[#1F2421]">
                  {portfolio.displayName}
                </h2>
                <p className="whitespace-pre-line text-sm leading-relaxed text-[#3D4744]">
                  {portfolio.aboutBody ||
                    `${portfolio.displayName} is a B.Ed. student-teacher documenting four semesters of academic coursework, lesson plans, and practice teaching.`}
                </p>

                <dl className="grid grid-cols-1 gap-4 border-t border-[#5C6E6C]/15 pt-4 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold text-[#525E5A]">University / College</dt>
                    <dd className="mt-0.5 font-medium text-[#1F2421]">{portfolio.institution}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[#525E5A]">Roll No. &amp; Batch</dt>
                    <dd className="mt-0.5 font-mono-tabular font-medium text-[#1F2421]">
                      {[portfolio.rollNo, portfolio.batch].filter(Boolean).join(' · ') || 'B.Ed.'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[#525E5A]">Pedagogical / Method Subjects</dt>
                    <dd className="mt-0.5 font-medium text-[#1F2421]">
                      {portfolio.pedagogySubjects || 'Core Pedagogy'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[#525E5A]">Preferred Grade Levels</dt>
                    <dd className="mt-0.5 font-medium text-[#1F2421]">
                      {portfolio.preferredGrades || 'Middle & Secondary School'}
                    </dd>
                  </div>
                </dl>

                {resumePreviewUrl && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        openDocumentInLightbox(
                          `${portfolio.displayName} — Curriculum Vitae`,
                          resumePreviewUrl,
                          portfolio.institution,
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-xl bg-[#BB7154] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A35E43]"
                    >
                      <FileText className="h-4 w-4" />
                      <span>Open Resume / CV in App</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        </main>
      )}

      {/* VIEW: TEACHING PHILOSOPHY */}
      {activeView === 'philosophy' && (
        <main className="pb-16">
          <section className="border-b border-[#5C6E6C]/10 bg-gradient-to-br from-[#EFE8D8] via-[#FAF8F5] to-[#E6ECEA] px-5 py-10 sm:px-6">
            <div className="mx-auto max-w-5xl">
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                CAREER &amp; CLASSROOM BELIEFS
              </p>
              <h1 className="mt-1 font-display text-4xl font-semibold text-[#1F2421]">
                Teaching Philosophy
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[#525E5A]">
                Beliefs that guide my lesson design, classroom dialogue, and assessment.
              </p>
            </div>
          </section>

          <section className="mx-auto max-w-5xl px-5 pt-8 sm:px-6">
            <div className="rounded-2xl border border-[#5C6E6C]/15 bg-white p-8">
              <p className="whitespace-pre-line text-base leading-relaxed text-[#3D4744]">
                {portfolio.philosophyBody ||
                  'Every learner builds lasting conceptual clarity when abstract ideas are grounded in dialogue, tactile examples, and encouraging feedback.'}
              </p>
              <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#5C6E6C]/15 pt-5 text-xs sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-[#525E5A]">Method Subjects</p>
                  <p className="mt-0.5 font-medium text-[#1F2421]">
                    {portfolio.pedagogySubjects || 'Pedagogy & Practice Teaching'}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#525E5A]">Preferred Grade Levels</p>
                  <p className="mt-0.5 font-medium text-[#1F2421]">
                    {portfolio.preferredGrades || 'Middle & Secondary School'}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* VIEW: ACADEMIC RECORDS (Renamed from Academic Research: Lesson Plans, TLM, SUPW & Inquiry) */}
      {activeView === 'records' && (
        <main className="pb-16">
          <section className="border-b border-[#5C6E6C]/10 bg-gradient-to-br from-[#EFE8D8] via-[#FAF8F5] to-[#E6ECEA] px-5 py-10 sm:px-6">
            <div className="mx-auto max-w-5xl">
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                LESSON PLANS · SUPW · COURSEWORK
              </p>
              <h1 className="mt-1 font-display text-4xl font-semibold text-[#1F2421]">
                Academic Records
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[#525E5A]">
                Lesson plans, teaching aids (TLM), SUPW community work, and inquiry documents
                viewed cleanly inside the app.
              </p>
            </div>
          </section>

          <section className="mx-auto max-w-5xl space-y-6 px-5 pt-8 sm:px-6">
            {academicSubjects.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#5C6E6C]/15 bg-white p-1.5 w-fit">
                <button
                  type="button"
                  onClick={() => setSubjectFilter('all')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    subjectFilter === 'all' ? 'bg-[#5C6E6C] text-white' : 'text-[#525E5A]'
                  }`}
                >
                  All ({academicRecordItems.length})
                </button>
                {academicSubjects.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSubjectFilter(subj)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      subjectFilter === subj ? 'bg-[#5C6E6C] text-white' : 'text-[#525E5A]'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>
            )}

            {filteredAcademicItems.length === 0 ? (
              <div className="rounded-2xl border border-[#5C6E6C]/15 bg-white p-8 text-xs text-[#525E5A]">
                No academic records published yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredAcademicItems.map((item) => {
                  const preview = resolveItemPreviewUrl(item);
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#5C6E6C]/15 bg-white p-6"
                    >
                      <div>
                        <p className="font-mono-tabular text-[11px] font-semibold text-[#5C6E6C]">
                          {item.subjectTag || 'Academic Record'}
                          {item.classLevel ? ` · ${item.classLevel}` : ''}
                        </p>
                        <h2 className="mt-1.5 font-display text-xl font-semibold text-[#1F2421]">
                          {item.title}
                        </h2>
                        {item.subtitle && (
                          <p className="mt-1 text-xs font-medium text-[#525E5A]">{item.subtitle}</p>
                        )}
                        {item.caption && (
                          <p className="mt-2 text-xs leading-relaxed text-[#3D4744]">
                            {item.caption}
                          </p>
                        )}
                      </div>

                      {preview && (
                        <div className="mt-4 border-t border-[#5C6E6C]/10 pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              openDocumentInLightbox(item.title, preview, item.subtitle)
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/20 bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154]"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#BB7154]" />
                            <span>In-App View</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      )}

      {/* VIEW: PROFESSIONAL RECORDS (School Internships & Certificates) */}
      {activeView === 'professional' && (
        <main className="pb-16">
          <section className="border-b border-[#5C6E6C]/10 bg-gradient-to-br from-[#EFE8D8] via-[#FAF8F5] to-[#E6ECEA] px-5 py-10 sm:px-6">
            <div className="mx-auto max-w-5xl">
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                INTERNSHIPS · CERTIFICATES · WORKSHOPS
              </p>
              <h1 className="mt-1 font-display text-4xl font-semibold text-[#1F2421]">
                Professional Records
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[#525E5A]">
                School practice teaching logs, mentor feedback, and verified teaching certificates.
              </p>
            </div>
          </section>

          <section className="mx-auto max-w-5xl space-y-10 px-5 pt-8 sm:px-6">
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                School Internships &amp; Practice Teaching
              </h2>
              {internships.length === 0 ? (
                <div className="rounded-2xl border border-[#5C6E6C]/15 bg-white p-6 text-xs text-[#525E5A]">
                  No internship records added yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {internships.map((intern, idx) => (
                    <article
                      key={`${intern.schoolName}-${idx}`}
                      className="flex flex-col justify-between rounded-2xl border border-[#5C6E6C]/15 bg-white p-6"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-display text-xl font-semibold text-[#1F2421]">
                            {intern.schoolName}
                          </h3>
                          {intern.teachingHours && (
                            <span className="font-mono-tabular text-xs font-semibold text-[#8A3B21]">
                              {intern.teachingHours}
                            </span>
                          )}
                        </div>
                        {intern.classesHandled && (
                          <p className="text-xs font-semibold text-[#5C6E6C]">
                            {intern.classesHandled}
                          </p>
                        )}
                        {intern.mentorFeedback && (
                          <p className="text-xs leading-relaxed text-[#3D4744]">
                            <strong>Mentor Feedback:</strong> {intern.mentorFeedback}
                          </p>
                        )}
                        {intern.reflectionNotes && (
                          <p className="text-xs leading-relaxed text-[#525E5A]">
                            <strong>Reflection:</strong> {intern.reflectionNotes}
                          </p>
                        )}
                      </div>

                      {intern.drivePreviewUrl && (
                        <div className="mt-4 border-t border-[#5C6E6C]/10 pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              openDocumentInLightbox(
                                `${intern.schoolName} — Internship Log`,
                                resolveItemPreviewUrl({ drivePreviewUrl: intern.drivePreviewUrl }),
                                intern.classesHandled,
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/20 bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154]"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#BB7154]" />
                            <span>View Internship Log in App</span>
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                Certificates &amp; Workshops
              </h2>
              {professionalItems.length === 0 ? (
                <div className="rounded-2xl border border-[#5C6E6C]/15 bg-white p-6 text-xs text-[#525E5A]">
                  No certificates published yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {professionalItems.map((item) => {
                    const preview = resolveItemPreviewUrl(item);
                    return (
                      <article
                        key={item.id}
                        className="flex flex-col justify-between rounded-2xl border border-[#5C6E6C]/15 bg-white p-6"
                      >
                        <div>
                          <p className="font-mono-tabular text-[11px] font-semibold text-[#8A3B21]">
                            {item.subjectTag || 'Verified Certificate'}
                          </p>
                          <h3 className="mt-1.5 font-display text-xl font-semibold text-[#1F2421]">
                            {item.title}
                          </h3>
                          {item.subtitle && (
                            <p className="mt-1 text-xs font-medium text-[#525E5A]">
                              {item.subtitle}
                            </p>
                          )}
                          {item.caption && (
                            <p className="mt-2 text-xs leading-relaxed text-[#3D4744]">
                              {item.caption}
                            </p>
                          )}
                        </div>

                        {preview && (
                          <div className="mt-4 border-t border-[#5C6E6C]/10 pt-3">
                            <button
                              type="button"
                              onClick={() =>
                                openDocumentInLightbox(item.title, preview, item.subtitle)
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/20 bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154]"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#BB7154]" />
                              <span>View Certificate in App</span>
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </main>
      )}

      {/* VIEW: CONTACT (Matches Screenshot 1) */}
      {activeView === 'contact' && (
        <main className="pb-16">
          <section className="border-b border-[#5C6E6C]/10 bg-gradient-to-br from-[#EFE8D8] via-[#FAF8F5] to-[#E6ECEA] px-5 py-10 sm:px-6">
            <div className="mx-auto max-w-5xl">
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                GET IN TOUCH
              </p>
              <h1 className="mt-1 font-display text-4xl font-semibold text-[#1F2421]">Contact</h1>
              <p className="mt-2 max-w-2xl text-sm text-[#525E5A]">
                Reach out for collaboration, feedback or teaching opportunities.
              </p>
            </div>
          </section>

          <section className="mx-auto max-w-5xl space-y-6 px-5 pt-8 sm:px-6">
            {/* Direct Channels Card */}
            <div className="rounded-2xl border border-[#5C6E6C]/15 bg-white p-7">
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
                DIRECT CHANNELS
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F2421]">
                Let&apos;s talk about learning
              </h2>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {portfolio.publicEmail && (
                  <button
                    type="button"
                    onClick={() => setRevealEmail((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#5C6E6C]/20 bg-[#FAF8F5] px-4 py-1.5 text-xs font-medium text-[#1F2421] hover:border-[#BB7154]"
                  >
                    <Mail className="h-3.5 w-3.5 text-[#5C6E6C]" />
                    <span>{revealEmail ? portfolio.publicEmail : 'Reveal Email'}</span>
                  </button>
                )}
              </div>

              <div className="mt-5 space-y-1.5 text-xs text-[#525E5A]">
                {portfolio.location && (
                  <p className="inline-flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-[#5C6E6C]" />
                    <span>{portfolio.location}</span>
                  </p>
                )}
                <p>Usually replies in 48 hours.</p>
                <p>Email reveals only when you tap the button, to keep it safe from spam bots.</p>
              </div>
            </div>

            {/* Send a Message Card */}
            <div className="rounded-2xl border border-[#5C6E6C]/15 bg-white p-7">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Send a message</h2>

              {inquirySent ? (
                <div className="mt-4 rounded-xl border border-[#5C6E6C]/20 bg-[#FAF8F5] p-5 text-sm font-semibold text-[#2E6B57]">
                  <p className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Message delivered to {portfolio.displayName}.</span>
                  </p>
                </div>
              ) : (
                <form onSubmit={handleInquirySubmit} className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="c-name" className="block text-xs font-medium text-[#1F2421]">
                        Your name
                      </label>
                      <input
                        id="c-name"
                        type="text"
                        required
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#5C6E6C]/20 bg-white px-3.5 py-2 text-xs focus:border-[#BB7154] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="c-email" className="block text-xs font-medium text-[#1F2421]">
                        Email or phone
                      </label>
                      <input
                        id="c-email"
                        type="text"
                        required
                        value={visitorContact}
                        onChange={(e) => setVisitorContact(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#5C6E6C]/20 bg-white px-3.5 py-2 text-xs focus:border-[#BB7154] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="c-role" className="block text-xs font-medium text-[#1F2421]">
                      I am a...
                    </label>
                    <select
                      id="c-role"
                      value={visitorRole}
                      onChange={(e) => setVisitorRole(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#5C6E6C]/20 bg-white px-3.5 py-2 text-xs focus:border-[#BB7154] focus:outline-none"
                    >
                      <option value="">Choose (optional)</option>
                      <option value="School Principal">School Principal</option>
                      <option value="Recruiter / Coordinator">Recruiter / Coordinator</option>
                      <option value="B.Ed. Faculty / Examiner">B.Ed. Faculty / Examiner</option>
                      <option value="Fellow Student / Educator">Fellow Student / Educator</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="c-msg" className="block text-xs font-medium text-[#1F2421]">
                      Message
                    </label>
                    <textarea
                      id="c-msg"
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#5C6E6C]/20 bg-white px-3.5 py-2 text-xs focus:border-[#BB7154] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="c-math" className="block text-xs font-medium text-[#1F2421]">
                      Quick check: what is 3 + 4?
                    </label>
                    <input
                      id="c-math"
                      type="text"
                      required
                      value={mathCheck}
                      onChange={(e) => setMathCheck(e.target.value)}
                      className="mt-1 w-28 rounded-xl border border-[#5C6E6C]/20 bg-white px-3.5 py-2 text-xs font-mono-tabular focus:border-[#BB7154] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sendingInquiry}
                    className="rounded-lg bg-[#BB7154] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A35E43] disabled:opacity-50"
                  >
                    {sendingInquiry ? 'Sending...' : 'Send message'}
                  </button>
                </form>
              )}
            </div>
          </section>
        </main>
      )}

      {/* Dark Sage Footer (Matching Screenshots 1 & 4) */}
      <footer className="bg-[#5B6B65] text-white">
        <div className="mx-auto max-w-5xl px-5 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="space-y-3 md:col-span-6">
              <p className="font-display text-xl font-semibold">{portfolio.displayName}</p>
              <p className="max-w-sm text-xs leading-relaxed text-white/80">
                B.Ed e-Portfolio · {portfolio.institution || 'Bachelor of Education'}. A reflective
                record of teaching practice, academic records and growth.
              </p>
            </div>

            <div className="space-y-2 text-xs md:col-span-3">
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-white/70">
                EXPLORE
              </p>
              <div className="flex flex-col items-start gap-1.5 text-white/90">
                <button type="button" onClick={() => openView('about')} className="hover:underline">
                  About Me
                </button>
                <button
                  type="button"
                  onClick={() => openView('philosophy')}
                  className="hover:underline"
                >
                  Philosophy
                </button>
                <button type="button" onClick={() => openView('records')} className="hover:underline">
                  Academic Records
                </button>
                <button
                  type="button"
                  onClick={() => openView('professional')}
                  className="hover:underline"
                >
                  Professional Records
                </button>
                <button type="button" onClick={() => openView('contact')} className="hover:underline">
                  Contact
                </button>
              </div>
            </div>

            <div className="space-y-2 text-xs md:col-span-3">
              <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-white/70">
                B.ED SEMESTERS
              </p>
              <div className="flex flex-col items-start gap-1.5 text-white/90">
                {SEMESTER_META.map((sem, idx) => (
                  <button
                    key={sem.num}
                    type="button"
                    onClick={() => openView('semesters', idx)}
                    className="hover:underline"
                  >
                    {sem.shortTitle}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5 text-[11px] text-white/75">
            <p>&copy; {new Date().getFullYear()} {portfolio.displayName} · All rights reserved</p>
            <div className="flex flex-wrap items-center gap-4">
              {!isCustomDomain && (
                <button
                  type="button"
                  onClick={() => navigate('/directory')}
                  className="hover:text-white hover:underline"
                >
                  Student Directory
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate(signedInEmail ? '/dashboard' : '/login')}
                className="hover:text-white hover:underline"
              >
                {signedInEmail ? 'Dashboard' : 'Student Login'}
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="hover:text-white hover:underline"
              >
                Admin Access
              </button>
              <button
                type="button"
                onClick={() => navigate('/terms')}
                className="hover:text-white hover:underline"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => navigate(`/report-abuse?slug=${encodeURIComponent(slug)}`)}
                className="hover:text-white hover:underline"
              >
                Report Issue
              </button>
            </div>
          </div>
        </div>
      </footer>

      <InAppDocumentLightbox document={lightboxDoc} onClose={() => setLightboxDoc(null)} />
    </div>
  );
}
