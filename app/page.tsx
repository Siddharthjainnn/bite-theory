'use client';

// session is per-user, so never statically pre-render this page
export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from './components/AppShell';
import CartBar from './components/CartBar';
import ProfileDrawer from './components/ProfileDrawer';
import BiteAgentIntro, { Goal } from './components/BiteAgentIntro';
import SpinTheThali from './components/SpinTheThali';
import MacroBucketBuilder from './components/MacroBucketBuilder';
import IndianFoodChooser from './components/IndianFoodChooser';
import ThaliBuilder, { ThaliConfig } from './components/ThaliBuilder';
import FlashDealBar from './components/FlashDealBar';
import StoreClosedBanner from './components/StoreClosedBanner';
import DesktopApp from './components/DesktopApp';
import LiveOrderCard from './components/LiveOrderCard';
import LaunchHero from './components/LaunchHero';
import { SiteFooter } from './components/StorefrontParts';
import { useCatalog } from './lib/useCatalog';
import { useCart } from './providers/CartProvider';
import { fetchStoreSettings } from './lib/bite';
import { useStoreSettings } from './lib/useStoreSettings';
import { useDesktopLanding } from './lib/useDesktopLanding';
import { useBrand } from './providers/BrandProvider';
import PearlHome, { PearlHeader } from './components/pearl/PearlHome';
import BtHome, { BtHeader } from './components/bt/BtHome';
import { useLaunch } from './lib/useLaunch';

/**
 * Home — Bites Theory's own app design (components/bt), top to bottom:
 *   greeting + search · launch card (only before opening) · kitchen-closed
 *   notice · live order · "order direct" savings hero · categories
 *   · bestsellers · trust strip · meals under ₹100 · full menu · footer
 * Every dish, price, app price and category comes from the backend.
 */
export default function HomePage() {
  const { products, categories, loading, error } = useCatalog();
  const { status: storeStatus } = useStoreSettings();
  const { add, addThali } = useCart();
  const { isDesktop } = useDesktopLanding();
  const brand = useBrand();
  const launch = useLaunch();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // guided intro (admin-controlled in Store Settings) and the tools it opens
  const [showIntro, setShowIntro] = useState(false);
  const [showSpin, setShowSpin] = useState(false);
  const [showBucket, setShowBucket] = useState(false);
  const [showIndian, setShowIndian] = useState(false);
  const [showThali, setShowThali] = useState(false);

  /* The intro pops only as the admin configured it (off / once / daily /
     always). Settings unreachable → stay quiet. */
  useEffect(() => {
    let alive = true;
    /* the guided intro (Theory Bhaiya, thali tools) is Bites Theory's */
    if (!brand.features.guidedIntro) return;
    fetchStoreSettings()
      .then((st) => {
        if (!alive || st?.bhaiyaIntroEnabled === false) return;
        const freq = st?.bhaiyaIntroFrequency || 'daily';
        try {
          const seen = localStorage.getItem('bt_intro_seen');
          if (freq === 'always') setShowIntro(true);
          else if (freq === 'once') { if (!seen) setShowIntro(true); }
          else if (seen !== new Date().toDateString()) setShowIntro(true);
        } catch {
          setShowIntro(true);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [brand.features.guidedIntro]);

  /* the menu lives on its own page now: open it at that category */
  const scrollToCategory = (id: number) => router.push(`/menu?cat=${id}`);

  function finishIntro(g: Goal | null) {
    setShowIntro(false);
    try {
      localStorage.setItem('bt_intro_seen', new Date().toDateString());
    } catch {}
    if (!g) return;
    if (g.key === 'surprise') return setShowSpin(true);
    if (g.key === 'healthy') return setShowBucket(true);
    if (g.key === 'indian') return setShowIndian(true);
    const hit = categories.find((c) => g.match(c));
    if (hit) scrollToCategory(hit.id);
  }

  // Desktop gets the full-width layout built from the same pieces.
  if (isDesktop) return <DesktopApp />;

  /* Pearl Platter has its own app design (light, premium) */
  if (brand.slug === 'pearl-platter') {
    return (
      <AppShell
        header={<PearlHeader />}
        footerExtra={<CartBar />}
        overlay={<FlashDealBar />}
      >
        <PearlHome
          products={products}
          categories={categories}
          loading={loading}
          error={error}
          extra={
            <>
              {!storeStatus.open && (
                <section style={{ padding: '16px 20px 0' }}>
                  <StoreClosedBanner status={storeStatus} />
                </section>
              )}
              <LiveOrderCard />
            </>
          }
        />
        <SiteFooter />
      </AppShell>
    );
  }

  return (
    <AppShell
      header={<BtHeader onMenu={() => setDrawerOpen(true)} />}
      footerExtra={<CartBar />}
      overlay={
        <>
          <ProfileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
          <FlashDealBar />
          {showIntro && <BiteAgentIntro onDone={finishIntro} />}
          {showSpin && !loading && (
            <SpinTheThali products={products} vegOnly onAdd={add} onClose={() => setShowSpin(false)} />
          )}
          {showBucket && !loading && (
            <MacroBucketBuilder
              products={products}
              vegOnly
              onAdd={add}
              onClose={() => setShowBucket(false)}
              onSkip={() => setShowBucket(false)}
            />
          )}
          {showIndian && !loading && (
            <IndianFoodChooser
              categories={categories}
              onSelectCategory={(catId) => {
                setShowIndian(false);
                if (catId !== 'all') scrollToCategory(catId);
              }}
              onCustomize={() => {
                setShowIndian(false);
                setShowThali(true);
              }}
              onSkip={() => setShowIndian(false)}
            />
          )}
          {showThali && (
            <ThaliBuilder
              onDone={(config: ThaliConfig) => {
                addThali({
                  templateId: config.templateId,
                  templateName: config.templateName,
                  total: config.total,
                  selections: config.selections,
                  portions: config.portions,
                });
                setShowThali(false);
              }}
              onSkip={() => setShowThali(false)}
            />
          )}
        </>
      }
    >
      <BtHome
        products={products}
        categories={categories}
        loading={loading}
        error={error}
        extra={
          <>
            {/* the opening countdown, only until the kitchen opens */}
            {launch.visible && !launch.isOpen && <LaunchHero />}
            {!storeStatus.open && (
              <section style={{ padding: '14px 20px 0' }}>
                <StoreClosedBanner status={storeStatus} />
              </section>
            )}
            {/* the order on its way, if there is one */}
            <LiveOrderCard />
          </>
        }
      />
      <SiteFooter />
      <div style={{ height: 8 }} />
    </AppShell>
  );
}
