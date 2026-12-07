'use client';

/**
 * Dish reels: a row of short, silent, looping clips on the home page
 * ("Fresh from our kitchen"), and a full-screen viewer that scrolls clip to
 * clip like Instagram reels, with the dish, its price and ADD on each.
 *
 * Clips play only while on screen (and not at all when the phone asks for
 * less motion), so the page stays fast.
 */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Product } from '../../lib/bite';
import { posterOf, prefersLessMotion, videoSrc } from '../../lib/media';
import { DishAction, Price, VegMark } from './PearlParts';

/** plays while at least half visible, pauses otherwise */
function useAutoPlay(ref: React.RefObject<HTMLVideoElement | null>, enabled = true) {
  useEffect(() => {
    const v = ref.current;
    if (!v || !enabled || typeof IntersectionObserver === 'undefined' || prefersLessMotion()) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.5 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [ref, enabled]);
}

function ReelCard({ p, onOpen }: { p: Product; onOpen: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useAutoPlay(ref);
  return (
    <button type="button" className="pp-reel" onClick={onOpen} aria-label={`Watch ${p.name}`}>
      <video
        ref={ref}
        className="pp-reel-v"
        src={videoSrc(p.videoUrl, 480)}
        poster={posterOf(p.videoUrl, 480) || undefined}
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
      />
      <span className="pp-reel-shade" />
      <span className="pp-reel-play" aria-hidden="true">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="#fff"><path d="M7 4v16l13-8z" /></svg>
      </span>
      <span className="pp-reel-t">
        <span className="pp-serif">{p.name}</span>
        <Price p={p} />
      </span>
    </button>
  );
}

export function ReelsRow({ products }: { products: Product[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!products.length) return null;
  return (
    <>
      <div className="pp-sec-h">
        <h2 className="pp-serif">Fresh from our kitchen</h2>
      </div>
      <div className="pp-hscroll" role="list">
        {products.map((p, i) => (
          <div key={p.id} role="listitem" style={{ flex: 'none', scrollSnapAlign: 'start' }}>
            <ReelCard p={p} onOpen={() => setOpen(i)} />
          </div>
        ))}
      </div>
      {open !== null && <ReelViewer list={products} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function ReelSlide({ p, muted, onMute }: { p: Product; muted: boolean; onMute: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useAutoPlay(ref);
  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);
  return (
    <section className="pp-rv-slide" aria-label={p.name}>
      <video
        ref={ref}
        className="pp-rv-v"
        src={videoSrc(p.videoUrl, 1080)}
        poster={posterOf(p.videoUrl, 1080) || undefined}
        muted={muted}
        loop
        playsInline
        preload="metadata"
      />
      <div className="pp-rv-info">
        <div className="pp-meta">
          {p.isVeg !== false && <VegMark />}
          {p.specialTag && <span className="pp-best">{p.specialTag}</span>}
        </div>
        <h2 className="pp-serif">{p.name}</h2>
        {p.description && <p>{p.description}</p>}
        <div className="pp-rv-buy">
          <Price p={p} />
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Link href={`/product/${p.id}`} className="pp-rv-link">Details</Link>
            <DishAction p={p} />
          </div>
        </div>
      </div>
      <button type="button" className="pp-rv-mute" onClick={onMute} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted}>
        {muted ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="m17 9 5 6M22 9l-5 6" /></svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M17 8a5 5 0 0 1 0 8M19.5 5.5a9 9 0 0 1 0 13" /></svg>
        )}
      </button>
    </section>
  );
}

export function ReelViewer({ list, start, onClose }: { list: Product[]; start: number; onClose: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = start * el.clientHeight;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [start, onClose]);

  return (
    <div className="pp-rv" role="dialog" aria-modal="true" aria-label="Dish videos">
      <div className="pp-rv-scroll" ref={scroller}>
        {list.map((p) => (
          <ReelSlide key={p.id} p={p} muted={muted} onMute={() => setMuted((m) => !m)} />
        ))}
      </div>
      <button ref={closeBtn} type="button" className="pp-rv-x" onClick={onClose} aria-label="Close videos">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
  );
}
