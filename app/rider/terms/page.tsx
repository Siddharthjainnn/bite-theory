/**
 * /rider/terms: terms of use for the Bites Theory Rider app (linked from the
 * Play listing, the rider login and /rider/privacy). Describes how the app
 * and the delivery flow actually work; payout rates and the rider's
 * engagement itself stay in Bites Theory's agreement with each rider.
 */
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Rider App Terms of Use',
  description: 'Terms for delivery partners using the Bites Theory Rider app.',
  alternates: { canonical: '/rider/terms' },
};

const UPDATED = '3 December 2026';
const EMAIL = 'support@bitestheory.com';

const h2: React.CSSProperties = { fontSize: 17, margin: '26px 0 8px', color: 'var(--c-dark,#0D3B2E)' };
const ul: React.CSSProperties = { listStyle: 'disc', paddingLeft: 22, margin: '0 0 12px' };

export default function RiderTermsPage() {
  return (
    /* the site's body is dark green (globals.css); this page needs its own white sheet */
    <div style={{ background: '#fff', minHeight: '100vh', colorScheme: 'light' }}>
      <main style={{ maxWidth: 720, margin: '0 auto', padding: '28px 18px 48px', fontFamily: 'system-ui, -apple-system, Roboto, sans-serif', color: '#1c2b25', lineHeight: 1.65, fontSize: 15 }}>
        <a href="/rider" style={{ color: 'var(--c-green-deep,#2e7d32)', fontWeight: 700, textDecoration: 'none', fontSize: 14 }}>← Back to rider app</a>
        <h1 style={{ fontSize: 24, margin: '14px 0 4px', color: 'var(--c-dark,#0D3B2E)' }}>Bites Theory Rider: Terms of Use</h1>
        <div style={{ color: '#5f6f68', fontSize: 13 }}>Last updated {UPDATED}</div>

        <p>
          These terms apply to the Bites Theory Rider app, which Bites Theory, Indore,
          Madhya Pradesh, India (&quot;we&quot;) provides to its delivery partners
          (&quot;you&quot;). By signing in, you agree to them. Your payout rates and your
          engagement with Bites Theory are covered by your separate arrangement with us;
          if anything here conflicts with that arrangement, the arrangement wins.
        </p>

        <h2 style={h2}>1. Who can use the app</h2>
        <ul style={ul}>
          <li>Only delivery partners registered by Bites Theory can sign in.</li>
          <li>You must be at least 18 and hold a valid driving licence and vehicle documents for the vehicle you deliver with.</li>
          <li>The app is free. We may stop or change it at any time.</li>
        </ul>

        <h2 style={h2}>2. Your login</h2>
        <ul style={ul}>
          <li>Sign in only with your own registered mobile number. Never sign in as another rider.</li>
          <li>Keep the access code private and never give it to anyone outside Bites Theory.</li>
          <li>Tell us at once at <a href={`mailto:${EMAIL}`}>{EMAIL}</a> if you think someone else knows the code.</li>
          <li>Everything done while signed in as you is treated as done by you.</li>
        </ul>

        <h2 style={h2}>3. Taking and delivering orders</h2>
        <ul style={ul}>
          <li>Set yourself <b>online</b> only when you are ready to deliver, and <b>offline</b> when you stop.</li>
          <li>Update each order&apos;s status honestly and at the right time (picked up, arriving, delivered).</li>
          <li>Mark an order delivered only after you hand it to the customer and enter the 4-digit code they give you.</li>
          <li>Keep the food sealed, upright and as it was packed. Do not open, swap or remove anything.</li>
          <li>Be polite to customers and kitchen staff. Use customers&apos; phone numbers and addresses only to deliver their order, and never keep or share them.</li>
        </ul>

        <h2 style={h2}>4. Location sharing</h2>
        <p>
          While you are online, the app shares your location with us so it can alert you about
          new orders, and during a delivery your live location is also shown to that order&apos;s
          customer. This continues when the app is in the background or closed. Keep location
          turned on while you are online, and go offline when your shift ends. Details are in the <a href="/rider/privacy">Rider Privacy Policy</a>.
        </p>

        <h2 style={h2}>5. Cash on delivery</h2>
        <ul style={ul}>
          <li>Collect exactly the amount the app shows, or show the customer the UPI QR in the app so they pay online.</li>
          <li>Cash you collect belongs to Bites Theory until you deposit it at the kitchen. Deposit it as we ask.</li>
          <li>When your cash in hand reaches the limit shown in the app, you get no new cash orders until you deposit.</li>
        </ul>

        <h2 style={h2}>6. Payouts</h2>
        <p>
          The app shows your earnings, tips and cash in hand as recorded by our system. Payout
          rates and payment dates are as agreed with Bites Theory. If an amount looks wrong,
          email <a href={`mailto:${EMAIL}`}>{EMAIL}</a> with the order number as soon as you can so we can check it.
        </p>

        <h2 style={h2}>7. Safety</h2>
        <ul style={ul}>
          <li>Follow traffic laws and wear a helmet. No delivery is worth an accident.</li>
          <li>Do not use the app while riding except for navigation in a phone holder. Stop safely before tapping or calling.</li>
        </ul>

        <h2 style={h2}>8. Suspension</h2>
        <p>
          We may pause or remove your access if you break these terms, for example by sharing your
          code, marking orders delivered that were not, or not depositing cash collected.
        </p>

        <h2 style={h2}>9. The app itself</h2>
        <p>
          We work to keep the app running, but it may sometimes be unavailable or have errors. If
          something does not work, tell the kitchen or email us. Do not copy, modify or try to break
          into the app or our systems.
        </p>

        <h2 style={h2}>10. Changes and contact</h2>
        <p>
          We may update these terms; the date above shows the latest version, and continuing to use
          the app means you accept it. These terms are governed by the laws of India. Questions:{' '}
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
        </p>
      </main>
    </div>
  );
}
