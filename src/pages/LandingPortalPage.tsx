import React from 'react';
import { PublicPortfolioView } from '../components/public/PublicPortfolioView';
import { SHOWCASE_BED_SLUG } from '../lib/bed-sample-data';
import type { PlatformConfig } from '../lib/saas-types';

interface LandingPortalPageProps {
  config: PlatformConfig;
  signedInEmail?: string | null;
}

export function LandingPortalPage({ config, signedInEmail }: LandingPortalPageProps) {
  return (
    <PublicPortfolioView
      slug={SHOWCASE_BED_SLUG}
      config={config}
      signedInEmail={signedInEmail}
      isPlatformHome
    />
  );
}
