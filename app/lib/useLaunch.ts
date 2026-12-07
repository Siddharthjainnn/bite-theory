'use client';

/**
 * The "opening soon" state shared by every launch card (Bites Theory's
 * LaunchHero, Pearl Platter's compact card): live countdown, and
 * "Notify me on opening day". A signed-in customer with a mobile on their
 * profile is added in one tap; anyone else types their number.
 */

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { subscribeLaunch } from './bite';
import { openingDay, timeLeft, useStorefront } from './storefront';

export type LaunchStep = 'idle' | 'phone' | 'saving' | 'done';

export function useLaunch() {
  const { storefront, loaded } = useStorefront();
  const l = storefront.launch;
  const { status: auth } = useSession();
  const [now, setNow] = useState<number | null>(null);
  const [step, setStep] = useState<LaunchStep>('idle');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');
  const [doneText, setDoneText] = useState('');

  /* tick once a second; `now` starts null so server and first client render match */
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);

  /* remember on this device that they already signed up */
  useEffect(() => {
    try {
      if (localStorage.getItem(`bt_launch_${l.opensAt}`)) {
        Promise.resolve().then(() => setStep('done'));
      }
    } catch {}
  }, [l.opensAt]);

  const left = now === null ? null : timeLeft(l.opensAt, now);
  const isOpen = now !== null && left === null;
  const day = openingDay(l.opensAt);
  const visible = loaded && l.enabled && !!l.area;

  async function join(withPhone?: string) {
    setErr('');
    setStep('saving');
    try {
      const r = await subscribeLaunch(withPhone);
      setDoneText(r.already ? "You're already on the list. See you there!" : "You're on the list. See you there!");
      setStep('done');
      try {
        localStorage.setItem(`bt_launch_${l.opensAt}`, '1');
      } catch {}
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      /* signed in but no mobile on the profile → ask for it */
      if (!withPhone) {
        setStep('phone');
        return;
      }
      setErr(msg || 'Could not save that. Please try again.');
      setStep('phone');
    }
  }

  const onNotify = () => (auth === 'authenticated' ? join() : setStep('phone'));

  return { l, visible, left, isOpen, day, step, phone, setPhone, err, doneText, join, onNotify };
}
