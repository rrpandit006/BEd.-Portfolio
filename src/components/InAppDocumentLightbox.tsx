import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Printer, X } from 'lucide-react';

export interface LightboxDocument {
  title: string;
  subtitle?: string;
  previewUrl: string;
  kind?: 'document' | 'image';
}

interface InAppDocumentLightboxProps {
  document: LightboxDocument | null;
  onClose: () => void;
}

function escapeHtmlText(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isImagePreview(doc: LightboxDocument): boolean {
  if (doc.kind === 'image') return true;
  const u = doc.previewUrl.trim().toLowerCase();
  return (
    u.startsWith('data:image/') ||
    u.endsWith('.jpg') ||
    u.endsWith('.jpeg') ||
    u.endsWith('.png') ||
    u.endsWith('.webp') ||
    u.includes('/assets/images/')
  );
}

function buildSampleAcademicPreviewHtml(doc: LightboxDocument): string {
  const safeTitle = escapeHtmlText(doc.title);
  const safeSub = escapeHtmlText(doc.subtitle || 'B.Ed. Academic Portfolio Document');
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: Georgia, serif; margin: 0; padding: 40px; background: #FAF8F5; color: #1F2421; line-height: 1.65; }
      .sheet { max-width: 720px; margin: 0 auto; background: #fff; border: 1px solid #D9DFDD; border-radius: 12px; padding: 40px; }
      .kicker { font-family: monospace; font-size: 12px; color: #5C6E6C; text-transform: uppercase; letter-spacing: 0.08em; }
      h1 { margin: 8px 0 6px; font-size: 28px; line-height: 1.2; color: #1F2421; }
      .sub { font-size: 14px; color: #525E5A; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid #E5E9E7; }
      h2 { font-size: 16px; color: #8A3B21; margin: 22px 0 8px; }
      p, li { font-family: system-ui, sans-serif; font-size: 14px; color: #3D4744; }
      ul { padding-left: 20px; }
      .note { margin-top: 28px; padding: 14px 16px; background: #FAF8F5; border: 1px solid #D9DFDD; border-radius: 8px; font-family: system-ui, sans-serif; font-size: 12px; color: #525E5A; }
    </style>
  </head>
  <body>
    <article class="sheet">
      <p class="kicker">B.Ed. Academic Portfolio · In-App Document Preview</p>
      <h1>${safeTitle}</h1>
      <p class="sub">${safeSub}</p>
      <h2>1. Learning Objectives &amp; Pedagogical Alignment</h2>
      <p>Structured according to NCERT &amp; SPPU B.Ed. practicum guidelines with clear conceptual progression, prior-knowledge checks, and inclusive classroom differentiation.</p>
      <h2>2. Classroom Activity &amp; Teaching-Learning Material (TLM)</h2>
      <ul>
        <li><strong>Engage (8 mins):</strong> Everyday real-world prompt encouraging student prediction and dialogue.</li>
        <li><strong>Explore &amp; Explain (22 mins):</strong> Guided group stations using low-cost tactile models and blackboard synthesis.</li>
        <li><strong>Evaluate (15 mins):</strong> Diagnostic exit ticket and reflective self-assessment rubric.</li>
      </ul>
      <div class="note">
        <strong>Sample Document View:</strong> When a B.Ed. student attaches their personal Google Drive sharing link via the Dashboard, this same in-app lightbox renders their live Google Drive PDF, slide deck, or micro-teaching video directly via <code>/preview</code> without leaving the site.
      </div>
    </article>
  </body>
</html>`;
}

export function InAppDocumentLightbox({
  document: activeDoc,
  onClose,
}: InAppDocumentLightboxProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (!activeDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDoc, onClose]);

  if (!activeDoc) return null;

  const isSample = activeDoc.previewUrl.startsWith('sample://');
  const isImage = !isSample && isImagePreview(activeDoc);

  const handlePrint = () => {
    try {
      if (!isImage && iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.focus();
        iframeRef.current.contentWindow.print();
        return;
      }
    } catch {
      // Cross-origin Drive preview iframe falls back cleanly to browser print dialog
    }
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeDoc.title}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/75 ${
        isFullscreen ? 'p-0' : 'p-4 md:p-6'
      }`}
    >
      <div
        className={`flex flex-col overflow-hidden bg-white shadow-2xl ${
          isFullscreen
            ? 'h-full w-full rounded-none'
            : 'h-[88vh] w-full max-w-5xl rounded-2xl border border-[#5C6E6C]/20'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#5C6E6C]/15 bg-[#FAF8F5] px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-semibold text-[#1F2421]">
              {activeDoc.title}
            </p>
            {activeDoc.subtitle && (
              <p className="truncate text-xs text-[#525E5A]">{activeDoc.subtitle}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154]"
            >
              <Printer className="h-3.5 w-3.5 text-[#5C6E6C]" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154]"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5 text-[#5C6E6C]" />
                  <span>Exit Full Screen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5 text-[#5C6E6C]" />
                  <span>Full Screen</span>
                </>
              )}
            </button>

            <button
              type="button"
              aria-label="Close document viewer"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-xl bg-[#1F2421] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#333B36]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#EDE8E0] p-2 sm:p-4">
          {isImage ? (
            <div className="flex h-full w-full items-center justify-center rounded-xl bg-white p-4">
              <img
                src={activeDoc.previewUrl}
                alt={activeDoc.title}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full rounded-lg object-contain"
              />
            </div>
          ) : isSample ? (
            <iframe
              ref={iframeRef}
              title={activeDoc.title}
              srcDoc={buildSampleAcademicPreviewHtml(activeDoc)}
              className="h-full w-full rounded-xl border border-[#5C6E6C]/15 bg-white"
            />
          ) : (
            <iframe
              ref={iframeRef}
              title={activeDoc.title}
              src={activeDoc.previewUrl}
              className="h-full w-full rounded-xl border border-[#5C6E6C]/15 bg-white"
              allow="autoplay; fullscreen"
              allowFullScreen
            />
          )}
        </div>
      </div>
    </div>
  );
}
