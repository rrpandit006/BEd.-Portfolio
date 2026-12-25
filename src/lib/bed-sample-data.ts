import { extractGoogleDriveFileId } from './drive-utils';
import type {
  InternshipRecord,
  PublicPortfolio,
  PublicPortfolioItem,
  SemesterRecord,
} from './saas-types';

export const SHOWCASE_BED_SLUG = 'rushikesh-pandit';

export const DEFAULT_BED_SEMESTERS: SemesterRecord[] = [
  {
    semester: 'Semester I',
    theoryPapers:
      'BEd 101 Childhood & Growing Up · BEd 102 Contemporary India & Education · BEd 103 Learning & Teaching · BEd 104 Assessment for Learning',
    practicalGrade: 'A+ (Practicals 105–108)',
    marksSummary: '438 / 500 (87.6%)',
    gpa: '9.10 SGPA',
    drivePreviewUrl: 'sample://semester-1',
  },
  {
    semester: 'Semester II',
    theoryPapers:
      'BEd 201 Learning & Teaching · BEd 202 Assessment · BEd 203 Pedagogy of Mathematics · BEd 204 Pedagogy of Physical Science',
    practicalGrade: 'O (Practicals 205–208)',
    marksSummary: '452 / 500 (90.4%)',
    gpa: '9.40 SGPA',
    drivePreviewUrl: 'sample://semester-2',
  },
  {
    semester: 'Semester III',
    theoryPapers:
      'BEd 301 School Internship · BEd 302 Practice Teaching · BEd 303 Action Research · BEd 304 Inclusive Classroom Practices',
    practicalGrade: 'O (Practicals 305–308)',
    marksSummary: '466 / 500 (93.2%)',
    gpa: '9.60 SGPA',
    drivePreviewUrl: 'sample://semester-3',
  },
  {
    semester: 'Semester IV',
    theoryPapers:
      'BEd 401 Knowledge & Curriculum · BEd 402 Gender, School & Society · BEd 403 Creating an Inclusive School · BEd 404 Guidance & Counselling',
    practicalGrade: 'A+ (Practicals 405–408)',
    marksSummary: '445 / 500 (89.0%)',
    gpa: '9.20 CGPA',
    drivePreviewUrl: 'sample://semester-4',
  },
];

export const SHOWCASE_INTERNSHIPS: InternshipRecord[] = [
  {
    schoolName: 'New English High School & Junior College, Pune',
    teachingHours: '180 Hours · 16 Weeks',
    classesHandled: 'Grades VIII, IX & X (Mathematics & Physical Science)',
    mentorFeedback:
      'Demonstrates clear blackboard organization, structured 5E inquiry lessons, and calm formative questioning with mixed-ability classrooms.',
    reflectionNotes:
      'Transitioned from teacher-led derivations to peer-assisted problem stations, improving Class IX geometry participation across 42 learners.',
    drivePreviewUrl: 'sample://internship-1',
  },
  {
    schoolName: 'Vidya Bhavan Practicum School, Shivajinagar',
    teachingHours: '48 Hours · Phase I Observation & Peer Teaching',
    classesHandled: 'Grades VI & VII (General Science & Numeracy)',
    mentorFeedback:
      'Effective low-cost geometric solids and science demonstration kits kept students actively engaged throughout double periods.',
    reflectionNotes:
      'Maintained reflective daily logbooks on classroom pacing, bilingual vocabulary scaffolding, and inclusive seating.',
    drivePreviewUrl: 'sample://internship-2',
  },
];

export const SHOWCASE_PORTFOLIO: PublicPortfolio = {
  ownerUid: 'showcase-rushikesh-pandit',
  slug: SHOWCASE_BED_SLUG,
  status: 'active',
  templateType: 'bed',
  isPublicVisible: true,
  displayName: 'Rushikesh R. Pandit',
  rollNo: 'BED-2024-042',
  batch: '2024–2026',
  pedagogySubjects: 'Pedagogy of Mathematics & Physical Science',
  preferredGrades: 'Middle & Secondary School (Grades VI–X · CBSE / State Board)',
  profilePhotoDriveUrl: '',
  resumeDriveUrl: 'sample://resume',
  headline: 'Reflective B.Ed. Candidate & Mathematics / Science Educator',
  tagline:
    'Better questions, better thinking — a reflective record of my journey to becoming a teacher.',
  credentialLine: 'B.Ed e-Portfolio · SPPU',
  institution: 'Savitribai Phule Pune University',
  location: 'Pune, Maharashtra',
  publicEmail: 'rrpandit.in@gmail.com',
  aboutBody:
    'I am a B.Ed. teacher-trainee specializing in Mathematics and Physical Science pedagogy at Savitribai Phule Pune University. Across Semesters I–IV, my academic work connects foundational educational psychology and inclusive assessment with hands-on secondary school practice teaching.\n\nThis e-portfolio organizes my four semesters of theory and practical records, classroom observation logs, low-cost teaching-learning materials (TLM), SUPW community engagement, and verified professional records in one simple archive.',
  philosophyBody:
    'Every learner builds lasting conceptual clarity when abstract rules are anchored in tactile models, structured dialogue, and diagnostic feedback. In my Mathematics and Science classrooms, I pair the 5E Instructional Model (Engage, Explore, Explain, Elaborate, Evaluate) with low-stakes formative checks so students feel safe testing hypotheses before memorizing formulas.',
  semesters: DEFAULT_BED_SEMESTERS,
  internships: SHOWCASE_INTERNSHIPS,
};

export const SHOWCASE_PORTFOLIO_ITEMS: PublicPortfolioItem[] = [
  {
    id: 'showcase-lp-1',
    ownerUid: SHOWCASE_PORTFOLIO.ownerUid,
    slug: SHOWCASE_BED_SLUG,
    tenantStatus: 'active',
    sectionKey: 'lesson_plans',
    itemType: 'pdf',
    title: '5E Lesson Plan: Quadratic Equations & Real-World Models',
    subtitle: 'Includes GeoGebra & tactile area-model worksheet',
    caption:
      '45-minute inquiry lesson connecting completing-the-square geometry tiles with algebraic roots.',
    subjectTag: 'Mathematics',
    classLevel: 'Class X',
    drivePreviewUrl: 'sample://lesson-math',
    isPublic: true,
  },
  {
    id: 'showcase-lp-2',
    ownerUid: SHOWCASE_PORTFOLIO.ownerUid,
    slug: SHOWCASE_BED_SLUG,
    tenantStatus: 'active',
    sectionKey: 'lesson_plans',
    itemType: 'pdf',
    title: '5E Lesson Plan: Laws of Motion & Inertia Lab',
    subtitle: 'Low-cost classroom TLM demonstration guide',
    caption:
      'Hands-on coin-and-card inertia station activity paired with structured observation rubrics.',
    subjectTag: 'Physical Science',
    classLevel: 'Class IX',
    drivePreviewUrl: 'sample://lesson-science',
    isPublic: true,
  },
  {
    id: 'showcase-lp-3',
    ownerUid: SHOWCASE_PORTFOLIO.ownerUid,
    slug: SHOWCASE_BED_SLUG,
    tenantStatus: 'active',
    sectionKey: 'lesson_plans',
    itemType: 'pdf',
    title: 'Teaching Aid (TLM): Congruence & Triangle Folding Kit',
    subtitle: 'Origami & cardboard manipulative set',
    caption:
      'Visual proof kit helping Grade VII–VIII students verify SSS, SAS, and ASA congruence criteria.',
    subjectTag: 'Mathematics',
    classLevel: 'Class VIII',
    drivePreviewUrl: 'sample://lesson-tlm',
    isPublic: true,
  },
  {
    id: 'showcase-supw-1',
    ownerUid: SHOWCASE_PORTFOLIO.ownerUid,
    slug: SHOWCASE_BED_SLUG,
    tenantStatus: 'active',
    sectionKey: 'cocurricular',
    itemType: 'achievement',
    title: 'SUPW Rural Literacy & Numeracy Camp (7-Day Field Visit)',
    subtitle: 'Paud Taluka Community Learning Center · Semester IV',
    caption:
      'Facilitated evening diagnostic reading circles and foundational arithmetic games for 35 primary learners.',
    subjectTag: 'Community Work & SUPW',
    classLevel: 'Grades III–V',
    drivePreviewUrl: 'sample://supw-camp',
    isPublic: true,
  },
  {
    id: 'showcase-supw-2',
    ownerUid: SHOWCASE_PORTFOLIO.ownerUid,
    slug: SHOWCASE_BED_SLUG,
    tenantStatus: 'active',
    sectionKey: 'cocurricular',
    itemType: 'photo',
    title: 'District Science Exhibition & Eco-Club Workshop',
    subtitle: 'Organized student solar-heater working models · Semester III',
    caption:
      'Mentored four Class IX student teams on hypothesis testing, poster presentation, and oral viva readiness.',
    subjectTag: 'Educational Visit & Workshop',
    classLevel: 'Grades VIII–IX',
    drivePreviewUrl: 'sample://supw-expo',
    isPublic: true,
  },
  {
    id: 'showcase-cert-1',
    ownerUid: SHOWCASE_PORTFOLIO.ownerUid,
    slug: SHOWCASE_BED_SLUG,
    tenantStatus: 'active',
    sectionKey: 'certificates',
    itemType: 'achievement',
    title: 'ICT in School Education & Digital Pedagogy Workshop',
    subtitle: 'CIET-NCERT Certified Completion · 40 Hours',
    caption:
      'Completed practicum assessments on interactive simulations, accessible slide design, and formative quizzes.',
    subjectTag: 'Digital Pedagogy',
    classLevel: 'Certificate',
    drivePreviewUrl: 'sample://cert-ict',
    isPublic: true,
  },
  {
    id: 'showcase-cert-2',
    ownerUid: SHOWCASE_PORTFOLIO.ownerUid,
    slug: SHOWCASE_BED_SLUG,
    tenantStatus: 'active',
    sectionKey: 'certificates',
    itemType: 'achievement',
    title: 'Best Practice-Teaching Lesson Award (Mathematics)',
    subtitle: 'Annual B.Ed. Inter-Collegiate Micro-Teaching Colloquium',
    caption:
      'Recognized for student engagement, clarity of questioning, and inclusive pacing during demonstration lesson.',
    subjectTag: 'Academic Distinction',
    classLevel: 'Certificate',
    drivePreviewUrl: 'sample://cert-award',
    isPublic: true,
  },
];

export function resolveItemPreviewUrl(item: {
  drivePreviewUrl?: string;
  driveFileId?: string;
}): string {
  const direct = String(item.drivePreviewUrl || '').trim();
  if (direct) {
    if (direct.startsWith('sample://')) {
      return direct;
    }
    const id = extractGoogleDriveFileId(direct);
    return id ? `https://drive.google.com/file/d/${id}/preview` : direct;
  }
  const fid = String(item.driveFileId || '').trim();
  if (fid) {
    const id = extractGoogleDriveFileId(fid) || fid;
    return `https://drive.google.com/file/d/${id}/preview`;
  }
  return '';
}

export function filterApprovedDirectoryStudents(
  livePortfolios: PublicPortfolio[],
  queryText: string,
): PublicPortfolio[] {
  const visibleLive = livePortfolios.filter(
    (p) => p.status === 'active' && p.isPublicVisible !== false,
  );
  const hasShowcase = visibleLive.some((p) => p.slug === SHOWCASE_BED_SLUG);
  const combined = hasShowcase ? visibleLive : [SHOWCASE_PORTFOLIO, ...visibleLive];

  const q = queryText.trim().toLowerCase();
  if (!q) return combined;

  return combined.filter((p) => {
    const haystack = [
      p.displayName,
      p.institution || '',
      p.pedagogySubjects || '',
      p.batch || '',
      p.rollNo || '',
      p.location || '',
      p.slug,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
