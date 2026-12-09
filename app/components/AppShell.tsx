'use client';

import { ReactNode } from 'react';
import GlobalStyle from './GlobalStyle';
import BottomNav from './BottomNav';
import PearlStyle from './pearl/PearlStyle';
import BtStyle from './bt/BtStyle';
import { useBrand } from '../providers/BrandProvider';

/**
 * Wraps a page in the standard Bites Theory shell:
 *   [header (passed in)] [scrollable content] [optional cartbar] [bottom nav]
 */
export default function AppShell({
  header,
  children,
  footerExtra,
  overlay,
}: {
  header?: ReactNode;
  children: ReactNode;
  footerExtra?: ReactNode; // e.g. a cart bar shown above the nav
  overlay?: ReactNode; // e.g. drawer / intro / toast that floats over everything
}) {
  const pearl = useBrand().slug === 'pearl-platter';
  return (
    <>
      <GlobalStyle />
      {pearl ? <PearlStyle /> : <BtStyle />}
      <div className="bt-stage">
        <main className="bt-app">
          {header}
          <div className="bt-scroll">{children}</div>
          <div className="bt-footer">
            {footerExtra}
            <BottomNav />
          </div>
          {overlay}
        </main>
      </div>
    </>
  );
}
