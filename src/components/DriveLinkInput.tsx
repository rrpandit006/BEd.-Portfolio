import React, { useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, Eye, EyeOff, FolderOpen, Link2 } from 'lucide-react';
import { normalizeGoogleDriveUrl } from '../lib/drive-utils';

interface DriveLinkInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (normalizedOrRaw: string) => void;
  placeholder?: string;
  helperContext?: string;
  required?: boolean;
}

export function DriveLinkInput({
  id,
  label,
  value,
  onChange,
  placeholder = 'Paste Google Drive share link (e.g. https://drive.google.com/file/d/.../view)',
  helperContext,
  required = false,
}: DriveLinkInputProps) {
  const [showSandbox, setShowSandbox] = useState(true);

  const normalized = useMemo(() => normalizeGoogleDriveUrl(value), [value]);

  const handlePasteOrChange = (rawText: string) => {
    const check = normalizeGoogleDriveUrl(rawText);
    if (check.valid && check.previewUrl) {
      onChange(check.previewUrl);
    } else {
      onChange(rawText);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#5C6E6C]/20 bg-[#FAF8F5] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <label htmlFor={id} className="block text-xs font-semibold text-[#1F2421]">
            {label} {required && <span className="text-[#BB7154]">*</span>}
          </label>
          {helperContext && (
            <p className="mt-0.5 text-[11px] text-[#525E5A]">{helperContext}</p>
          )}
        </div>

        <a
          href="https://drive.google.com/drive/my-drive"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#495957] whitespace-nowrap shrink-0"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          <span>Open Google Drive</span>
          <ExternalLink className="h-3 w-3 opacity-80" />
        </a>
      </div>

      {/* 3-Step Visual Micro-Guide */}
      <ol className="grid grid-cols-1 gap-2 rounded-xl border border-[#5C6E6C]/15 bg-white px-3.5 py-2.5 text-[11px] leading-relaxed text-[#3D4744] sm:grid-cols-3">
        <li>
          <strong className="text-[#1F2421]">Step 1:</strong> Upload your PDF, photo, or video to
          your Google Drive.
        </li>
        <li>
          <strong className="text-[#1F2421]">Step 2:</strong> Right-click file &rarr; Share &rarr;
          set to <em>&ldquo;Anyone with the link can view&rdquo;</em> &rarr; Copy link.
        </li>
        <li>
          <strong className="text-[#1F2421]">Step 3:</strong> Paste the link below — it converts
          automatically for in-app viewing.
        </li>
      </ol>

      {/* Link Input + Clear */}
      <div className="relative flex items-center gap-2">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#525E5A]" />
          <input
            id={id}
            type="text"
            required={required}
            value={value}
            onChange={(e) => handlePasteOrChange(e.target.value)}
            placeholder={placeholder}
            className="w-full rounded-xl border border-[#5C6E6C]/25 bg-white py-2.5 pl-9 pr-3 font-mono-tabular text-xs text-[#1F2421] focus:border-[#BB7154] focus:outline-none"
          />
        </div>
        {value.trim().length > 0 && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="rounded-xl border border-[#5C6E6C]/20 bg-white px-3 py-2.5 text-xs font-semibold text-[#525E5A] hover:text-[#8A3B21]"
          >
            Clear
          </button>
        )}
      </div>

      {/* Smart Normalizer Feedback */}
      {value.trim().length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {normalized.valid ? (
            <p className="inline-flex items-center gap-1.5 font-medium text-[#2E6B57]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>
                Normalized embed link ready:{' '}
                <span className="font-mono-tabular">{normalized.previewUrl}</span>
              </span>
            </p>
          ) : (
            <p className="font-medium text-[#8A3B21]">{normalized.error}</p>
          )}

          {normalized.valid && (
            <button
              type="button"
              onClick={() => setShowSandbox((prev) => !prev)}
              className="inline-flex items-center gap-1 font-semibold text-[#5C6E6C] hover:text-[#1F2421]"
            >
              {showSandbox ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Hide Test Preview</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Show Test Preview</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Live In-Form Test Preview Card */}
      {normalized.valid && showSandbox && (
        <div className="overflow-hidden rounded-xl border border-[#5C6E6C]/20 bg-white">
          <div className="flex items-center justify-between border-b border-[#5C6E6C]/15 bg-[#FAF8F5] px-3.5 py-2">
            <span className="text-[11px] font-semibold text-[#1F2421]">
              Live Test Preview (Verify your file loads without permission errors before saving)
            </span>
            <span className="font-mono-tabular text-[11px] text-[#525E5A]">
              ID: {normalized.fileId}
            </span>
          </div>
          <iframe
            title={`Preview for ${label}`}
            src={normalized.previewUrl}
            className="h-64 w-full bg-white"
            allow="autoplay"
          />
        </div>
      )}
    </div>
  );
}
