import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_BED_SEMESTERS,
  SHOWCASE_BED_SLUG,
  SHOWCASE_PORTFOLIO,
  filterApprovedDirectoryStudents,
  resolveItemPreviewUrl,
} from './bed-sample-data';
import type { PublicPortfolio } from './saas-types';

test('DEFAULT_BED_SEMESTERS preserves exact 4-semester structure', () => {
  assert.equal(DEFAULT_BED_SEMESTERS.length, 4);
  assert.deepEqual(
    DEFAULT_BED_SEMESTERS.map((s) => s.semester),
    ['Semester I', 'Semester II', 'Semester III', 'Semester IV'],
  );
});

test('resolveItemPreviewUrl converts both drivePreviewUrl and legacy driveFileId into /preview URLs', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz123456';
  assert.equal(
    resolveItemPreviewUrl({ drivePreviewUrl: `https://drive.google.com/file/d/${id}/view?usp=sharing` }),
    `https://drive.google.com/file/d/${id}/preview`,
  );
  assert.equal(
    resolveItemPreviewUrl({ driveFileId: id }),
    `https://drive.google.com/file/d/${id}/preview`,
  );
  assert.equal(
    resolveItemPreviewUrl({ drivePreviewUrl: 'sample://lesson-math' }),
    'sample://lesson-math',
  );
  assert.equal(resolveItemPreviewUrl({}), '');
});

test('filterApprovedDirectoryStudents excludes hidden or non-active portfolios and keeps showcase fallback', () => {
  const activeStudent: PublicPortfolio = {
    ownerUid: 'u1',
    slug: 'anita-deshmukh',
    status: 'active',
    templateType: 'bed',
    displayName: 'Anita Deshmukh',
    institution: 'SNDT College of Education',
    pedagogySubjects: 'English & History',
    isPublicVisible: true,
  };
  const hiddenStudent: PublicPortfolio = {
    ownerUid: 'u2',
    slug: 'hidden-student',
    status: 'active',
    templateType: 'bed',
    displayName: 'Hidden Student',
    isPublicVisible: false,
  };
  const pendingStudent: PublicPortfolio = {
    ownerUid: 'u3',
    slug: 'pending-student',
    status: 'pending_verification',
    templateType: 'bed',
    displayName: 'Pending Student',
    isPublicVisible: true,
  };

  const allVisible = filterApprovedDirectoryStudents(
    [activeStudent, hiddenStudent, pendingStudent],
    '',
  );
  assert.equal(allVisible.length, 2);
  assert.ok(allVisible.some((p) => p.slug === 'anita-deshmukh'));
  assert.ok(allVisible.some((p) => p.slug === SHOWCASE_BED_SLUG));
  assert.ok(!allVisible.some((p) => p.slug === 'hidden-student'));
  assert.ok(!allVisible.some((p) => p.slug === 'pending-student'));

  const searchResult = filterApprovedDirectoryStudents([activeStudent], 'Mathematics');
  assert.equal(searchResult.length, 1);
  assert.equal(searchResult[0]?.displayName, SHOWCASE_PORTFOLIO.displayName);
});
