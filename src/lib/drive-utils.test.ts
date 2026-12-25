import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BED_FOUR_SEMESTERS,
  extractGoogleDriveFileId,
  normalizeGoogleDriveUrl,
} from './drive-utils';

test('extractGoogleDriveFileId handles all common Google Drive link formats', () => {
  const sampleId = '1A2B3C4D5E6F7G8H9I0J_kLmNoPqRsTuVw';

  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/file/d/${sampleId}/view?usp=sharing`),
    sampleId,
  );
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/file/d/${sampleId}/preview`),
    sampleId,
  );
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/open?id=${sampleId}`),
    sampleId,
  );
  assert.equal(
    extractGoogleDriveFileId(`https://drive.google.com/uc?export=download&id=${sampleId}`),
    sampleId,
  );
  assert.equal(
    extractGoogleDriveFileId(`https://docs.google.com/document/d/${sampleId}/edit?usp=sharing`),
    sampleId,
  );
  assert.equal(extractGoogleDriveFileId(sampleId), sampleId);
});

test('normalizeGoogleDriveUrl converts valid links to /preview embed URLs and rejects invalid input', () => {
  const sampleId = '1AbCdEfGhIjKlMnOpQrStUvWxYz123456';
  const validResult = normalizeGoogleDriveUrl(
    `https://drive.google.com/file/d/${sampleId}/view?usp=drive_link`,
  );

  assert.equal(validResult.valid, true);
  assert.equal(validResult.fileId, sampleId);
  assert.equal(validResult.previewUrl, `https://drive.google.com/file/d/${sampleId}/preview`);
  assert.equal(validResult.viewUrl, `https://drive.google.com/file/d/${sampleId}/view`);

  const invalidResult = normalizeGoogleDriveUrl('https://example.com/not-a-drive-link');
  assert.equal(invalidResult.valid, false);
  assert.equal(invalidResult.fileId, null);
  assert.ok(invalidResult.error);

  const emptyResult = normalizeGoogleDriveUrl('   ');
  assert.equal(emptyResult.valid, false);
});

test('BED_FOUR_SEMESTERS preserves standard 4-semester B.Ed structure', () => {
  assert.equal(BED_FOUR_SEMESTERS.length, 4);
  assert.deepEqual(
    BED_FOUR_SEMESTERS.map((s) => s.semester),
    ['Semester I', 'Semester II', 'Semester III', 'Semester IV'],
  );
});
