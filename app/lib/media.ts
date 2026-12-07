/**
 * Dish video helpers. Uploads go to Cloudinary in production, which can
 * resize/compress a clip and cut a poster frame from the URL alone.
 */
import { imgUrl } from './bite';

const CLD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.+)$/;

/** a phone-sized, compressed version of the clip */
export function videoSrc(url?: string | null, width = 720): string {
  if (!url) return '';
  const full = imgUrl(url);
  const m = full.match(CLD);
  return m ? `${m[1]}q_auto,w_${width},c_limit/${m[2]}` : full;
}

/** a still frame (1 s in) to show before the clip plays; '' when unknown */
export function posterOf(url?: string | null, width = 720): string {
  if (!url) return '';
  const m = imgUrl(url).match(CLD);
  if (!m) return '';
  return `${m[1]}so_1,q_auto,w_${width},c_limit/${m[2].replace(/\.[a-z0-9]+$/i, '')}.jpg`;
}

/** true when the person asked their device for less motion */
export function prefersLessMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
