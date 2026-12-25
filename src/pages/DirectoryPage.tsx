import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { useAppRouter } from '../components/RouterContext';
import {
  SHOWCASE_BED_SLUG,
  filterApprovedDirectoryStudents,
} from '../lib/bed-sample-data';
import { listActivePublicPortfolios } from '../lib/firestore-service';
import { isSuperAdminEmail } from '../lib/platform-logic';
import type { PlatformConfig, PublicPortfolio } from '../lib/saas-types';

interface DirectoryPageProps {
  config: PlatformConfig;
  signedInEmail?: string | null;
}

export function DirectoryPage({ config, signedInEmail }: DirectoryPageProps) {
  const { navigate } = useAppRouter();
  const [directorySearch, setDirectorySearch] = useState('');
  const [livePortfolios, setLivePortfolios] = useState<PublicPortfolio[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoadingDirectory(true);
    listActivePublicPortfolios()
      .then((list) => {
        if (!cancelled) setLivePortfolios(list);
      })
      .catch(() => {
        if (!cancelled) setLivePortfolios([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDirectory(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const approvedStudents = useMemo(
    () => filterApprovedDirectoryStudents(livePortfolios, directorySearch),
    [livePortfolios, directorySearch],
  );

  const primaryHostLabel = (config.primaryDomainHost || 'rrpandit.online').split('.');

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421]">
      <header className="sticky top-0 z-30 border-b border-[#5C6E6C]/15 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-6 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-lg font-semibold tracking-tight text-[#1F2421] whitespace-nowrap shrink-0"
          >
            {primaryHostLabel[0] || 'rrpandit'}
            <span className="text-[#BB7154]">.{primaryHostLabel.slice(1).join('.') || 'online'}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525E5A] hover:text-[#1F2421]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>

          <button
            type="button"
            onClick={() =>
              navigate(
                signedInEmail
                  ? isSuperAdminEmail(signedInEmail)
                    ? '/admin'
                    : '/dashboard'
                  : '/login',
              )
            }
            className="rounded-xl bg-[#BB7154] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#A35E43] whitespace-nowrap shrink-0"
          >
            {signedInEmail
              ? isSuperAdminEmail(signedInEmail)
                ? 'Admin Access'
                : 'My Dashboard'
              : 'Student Login'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-5 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#8A3B21]">
              VERIFIED B.ED PORTFOLIOS
            </p>
            <h1 className="mt-1 font-display text-4xl font-semibold text-[#1F2421]">
              Approved Student Directory
            </h1>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#525E5A]" />
            <input
              type="search"
              aria-label="Search approved B.Ed. students"
              value={directorySearch}
              onChange={(e) => setDirectorySearch(e.target.value)}
              placeholder="Search by name, subject, college, batch..."
              className="w-full rounded-xl border border-[#5C6E6C]/25 bg-white py-2.5 pr-3 pl-9 text-xs text-[#1F2421] focus:border-[#BB7154] focus:outline-none"
            />
          </div>
        </div>

        {loadingDirectory ? (
          <div className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-8 text-center text-xs text-[#525E5A]">
            Loading approved B.Ed. student portfolios...
          </div>
        ) : approvedStudents.length === 0 ? (
          <div className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-8 text-center text-xs text-[#525E5A]">
            No approved student portfolios match your search filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {approvedStudents.map((student) => (
              <article
                key={student.slug}
                className="flex flex-col justify-between rounded-2xl border border-[#5C6E6C]/20 bg-white p-6"
              >
                <div>
                  <p className="font-mono-tabular text-[11px] font-medium text-[#5C6E6C]">
                    {student.batch ? `Batch ${student.batch}` : 'B.Ed. Portfolio'}
                    {student.rollNo ? ` · Roll ${student.rollNo}` : ''}
                    {student.slug === SHOWCASE_BED_SLUG ? ' · Featured' : ''}
                  </p>
                  <h2 className="mt-1.5 font-display text-2xl font-semibold text-[#1F2421]">
                    {student.displayName}
                  </h2>
                  {student.pedagogySubjects && (
                    <p className="mt-1 text-xs font-semibold text-[#8A3B21]">
                      {student.pedagogySubjects}
                    </p>
                  )}
                  <p className="mt-1.5 text-xs text-[#525E5A]">
                    {student.institution || student.credentialLine || 'Bachelor of Education (B.Ed.)'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/portfolio/${student.slug}`)}
                  className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-[#FAF8F5] px-4 py-2.5 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154] hover:text-[#BB7154]"
                >
                  <span>Open Portfolio</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
