export interface NormalizedDriveLink {
  valid: boolean;
  fileId: string | null;
  previewUrl: string;
  viewUrl: string;
  thumbnailUrl: string;
  error?: string;
}

const DRIVE_ID_PATTERN = /^[a-zA-Z0-9_-]{10,120}$/;

/**
 * Extracts a Google Drive FILE_ID from any common Google Drive sharing, view,
 * open, uc, docs/presentation/spreadsheets, or raw ID string.
 */
export function extractGoogleDriveFileId(rawInput: string): string | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  if (DRIVE_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  // Match /file/d/{id}/... or /d/{id}/...
  const pathMatch = trimmed.match(/\/(?:file\/d|d)\/([a-zA-Z0-9_-]{10,120})(?:[/?#]|$)/i);
  if (pathMatch?.[1] && DRIVE_ID_PATTERN.test(pathMatch[1])) {
    return pathMatch[1];
  }

  // Match ?id={id} or &id={id}
  try {
    const normalizedUrl = trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
    const parsed = new URL(normalizedUrl);
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === 'drive.google.com' ||
      hostname === 'docs.google.com' ||
      hostname.endsWith('.google.com')
    ) {
      const idParam = parsed.searchParams.get('id');
      if (idParam && DRIVE_ID_PATTERN.test(idParam)) {
        return idParam;
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      const dIndex = segments.indexOf('d');
      if (dIndex >= 0 && segments[dIndex + 1] && DRIVE_ID_PATTERN.test(segments[dIndex + 1])) {
        return segments[dIndex + 1];
      }
    }
  } catch {
    // Fall back to regex check below
  }

  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,120})(?:&|#|$)/i);
  if (queryMatch?.[1] && DRIVE_ID_PATTERN.test(queryMatch[1])) {
    return queryMatch[1];
  }

  return null;
}

/**
 * Normalizes any Google Drive link into the standardized embeddable `/preview` URL.
 */
export function normalizeGoogleDriveUrl(rawInput: string): NormalizedDriveLink {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      fileId: null,
      previewUrl: '',
      viewUrl: '',
      thumbnailUrl: '',
      error: 'Paste a Google Drive sharing link to preview and attach your file.',
    };
  }

  const fileId = extractGoogleDriveFileId(trimmed);
  if (!fileId) {
    return {
      valid: false,
      fileId: null,
      previewUrl: '',
      viewUrl: '',
      thumbnailUrl: '',
      error:
        'Could not detect a valid Google Drive File ID. Make sure you copied the full sharing link from drive.google.com.',
    };
  }

  return {
    valid: true,
    fileId,
    previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    viewUrl: `https://drive.google.com/file/d/${fileId}/view`,
    thumbnailUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`,
  };
}

export interface DefaultSemesterTemplate {
  semester: 'Semester I' | 'Semester II' | 'Semester III' | 'Semester IV';
  focus: string;
}

export const BED_FOUR_SEMESTERS: DefaultSemesterTemplate[] = [
  {
    semester: 'Semester I',
    focus: 'Childhood & Growing Up, Contemporary India, Language Across the Curriculum',
  },
  {
    semester: 'Semester II',
    focus: 'Learning & Teaching, Assessment for Learning, Pedagogical Foundations',
  },
  {
    semester: 'Semester III',
    focus: 'School Internship & Practice Teaching, Pedagogy Methods, Action Research',
  },
  {
    semester: 'Semester IV',
    focus: 'Gender, School & Society, Knowledge & Curriculum, Inclusive Education',
  },
];
