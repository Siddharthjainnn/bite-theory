/**
 * /rider/privacy: privacy policy for the Bites Theory Rider app. Google Play
 * needs a public URL for it, and the app links to it from the login screen.
 * Keep it true to what the app and backend actually do (see
 * app/lib/riderNative.ts and delivery_partners.service.ts updateLocation).
 */
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Rider App Privacy Policy',
  description: 'How the Bites Theory Rider app uses delivery partners’ location and account data.',
  alternates: { canonical: '/rider/privacy' },
};

const UPDATED = '3 December 2026';
const EMAIL = 'support@bitestheory.com';

const ul: React.CSSProperties = { listStyle: 'disc', paddingLeft: 22, margin: '0 0 12px' };
const h2: React.CSSProperties = { fontSize: 17, margin: '26px 0 8px', color: 'var(--c-dark,#0D3B2E)' };

export default function RiderPrivacyPage() {
  return (
    /* the site's body is dark green (globals.css); this page needs its own white sheet */
    <div style={{ background: '#fff', minHeight: '100vh', colorScheme: 'light' }}>
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '28px 18px 48px', fontFamily: 'system-ui, -apple-system, Roboto, sans-serif', color: '#1c2b25', lineHeight: 1.65, fontSize: 15 }}>
      <a href="/rider" style={{ color: 'var(--c-green-deep,#2e7d32)', fontWeight: 700, textDecoration: 'none', fontSize: 14 }}>← Back to rider app</a>
      <h1 style={{ fontSize: 24, margin: '14px 0 4px', color: 'var(--c-dark,#0D3B2E)' }}>Bites Theory Rider: Privacy Policy</h1>
      <div style={{ color: '#5f6f68', fontSize: 13 }}>Last updated {UPDATED}</div>

      <p>
        Bites Theory Rider is the app our delivery partners use to receive and deliver
        Bites Theory orders in Indore. It is run by Bites Theory, Indore, Madhya Pradesh,
        India (&quot;we&quot;). This policy explains what the app collects and why. It covers
        only the rider app; customers are covered by the privacy section of our website.
      </p>

      <h2 style={h2}>Who can use the app</h2>
      <p>
        Only delivery partners registered by Bites Theory can sign in, using their mobile
        number and the access code we give them. The app does not let anyone create an
        account.
      </p>

      <h2 style={h2}>What we collect</h2>
      <ul style={ul}>
        <li>
          <b>Precise location (GPS), while you are on duty.</b>{' '}From the moment you go
          online, and always while you have an order to deliver, the app sends your location to
          our server about every 15 seconds. This keeps running when the app is in the
          background, swiped away or the screen is locked, and Android shows an &quot;on
          duty&quot; notification the whole time. It stops when you go offline with no deliveries
          left, or log out. We store your position only while you have an order to deliver;
          while you are online without an order, it is used only to check for new orders and
          is not saved. We do not collect location while you are offline.
        </li>
        <li>
          <b>Your rider account details:</b> name, mobile number, vehicle number and,
          if added, a photo, which Bites Theory enters when registering you.
        </li>
        <li>
          <b>Delivery records:</b> the orders you delivered, delivery status changes, the
          place where you marked an order delivered, cash collected and your earnings.
        </li>
      </ul>
      <p>The app does not access your contacts, photos, files, camera or microphone.</p>

      <h2 style={h2}>Why we use it</h2>
      <ul style={ul}>
        <li>To show the customer where their order is on the live tracking map.</li>
        <li>To tell the customer when you are about to arrive (within about 1 km).</li>
        <li>To confirm the order was delivered at the right address.</li>
        <li>To alert you when a new order is assigned to you, even when the app is closed.</li>
        <li>To calculate your payouts and track cash on delivery.</li>
      </ul>
      <p>We do not use your location for advertising, and we never sell your data.</p>

      <h2 style={h2}>Who sees it</h2>
      <p>
        While an order is on its way, its customer sees your name, mobile number (so they
        can call you), vehicle number, photo if one was added, and your live position on
        the map. Bites Theory kitchen and admin staff see the location
        of riders on active deliveries. Our servers and database are hosted by service
        providers (Render, Neon and Vercel), which store the data on our behalf. We share
        data with authorities only when the law requires it.
      </p>

      <h2 style={h2}>How long we keep it</h2>
      <p>
        We keep only your latest location; each new position replaces the previous one,
        so we do not store a history of your route. The delivery point saved with each
        order and your delivery and payout records are kept as part of our business and
        tax records for as long as the law requires.
      </p>

      <h2 style={h2}>Your choices</h2>
      <ul style={ul}>
        <li>You can turn off location for the app in your phone settings at any time. While it is off, customers cannot see you on the map.</li>
        <li>You can ask us for a copy of your data, to correct it, or to delete your rider account by emailing <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. We will reply within 30 days. Records we must keep by law are kept until that period ends.</li>
      </ul>

      <h2 style={h2}>Security</h2>
      <p>Data is sent over encrypted connections (HTTPS), and only signed-in riders can send their own location.</p>

      <h2 style={h2}>Changes and contact</h2>
      <p>
        Using the app is also covered by our <a href="/rider/terms">Rider Terms of Use</a>.
        If we change this policy we will update the date above. Questions:{' '}
        <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
      </p>
    </main>
    </div>
  );
}
