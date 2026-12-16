// ============================================
// Privacy.jsx - Privacy Policy (/privacy, public)
// Required by Google Play (store listing + Data safety form). Keep it in step
// with what the site and app actually collect: AuthContext (registration
// fields), Members (TradingView username, Bit payment report),
// PushNotifications (app push tokens) and the Cloud Functions / Vercel API.
// ============================================
import React from 'react';
import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import { useOwnerDetails } from '../App';
import '../styles/auth.css';

const UPDATED = '9 December 2026';

const Section = ({ title, children }) => (
  <section className="strategy-section">
    <div className="strategy-principle-card legal-card">
      <h2 className="strategy-card-title">{title}</h2>
      {children}
    </div>
  </section>
);

export default function Privacy() {
  const { contact } = useOwnerDetails();
  const email = contact.email;
  const contactLine = email
    ? <>email <a href={`mailto:${email}`}>{email}</a> or use the <Link to="/contact">Contact</Link> page</>
    : <>use the <Link to="/contact">Contact</Link> page</>;

  return (
    <div className="strategy-page">
      <Seo
        title="Privacy Policy — 97% Gold"
        description="How 97% Gold collects, uses and protects your personal information on the website and the Android app."
        path="/privacy"
      />

      <section className="strategy-section text-center">
        <h1 className="get-in-touch-title">Privacy Policy</h1>
        <p className="strategy-subtitle">Last updated: {UPDATED}</p>
      </section>

      <Section title="Who we are">
        <p className="strategy-principle-text">
          97% Gold (oferwaron.com and the 97% Gold Android app) is run by Ofer Waron.
          It provides gold (XAU/USD) trading education, strategy material and live
          trading alerts to registered members. This policy explains what personal
          information we collect, why, and the choices you have. For any privacy
          question, {contactLine}.
        </p>
      </Section>

      <Section title="Information we collect">
        <ul className="legal-list">
          <li><strong>Account details</strong> you enter when you register: full name, email address, phone number, date of birth and a password. Your password is handled by Google Firebase Authentication - we never see it.</li>
          <li><strong>Membership details</strong>: whether your registration is pending, approved or rejected, your plan's status, start and end dates, whether your email address is verified, and the payment report you send (the name on the payment and an optional note).</li>
          <li><strong>TradingView username</strong>, if you ask for access to the private indicator.</li>
          <li><strong>Technical data</strong>: when you last used the service, and a random session ID used to keep your account signed in on one device at a time.</li>
          <li><strong>Push notification token</strong> (Android app only): a random ID for your phone, so we can send you Live Alert notifications. You can turn notifications off at any time in your phone's settings.</li>
          <li><strong>Website analytics</strong> (website only): anonymous page-view statistics from Vercel Analytics, without cookies. The app does not use analytics.</li>
        </ul>
        <p className="strategy-principle-text">
          We do not collect your location, contacts, photos, files or payment card
          details. Payments are made outside the service, and we never see your bank or card
          details.
        </p>
      </Section>

      <Section title="How we use it">
        <ul className="legal-list">
          <li>To create and secure your account, and to approve your registration once payment is confirmed.</li>
          <li>To give members access to live alerts, live trading sessions, strategy material and the private TradingView indicator.</li>
          <li>To send you Live Alert notifications, if you allow them.</li>
          <li>To contact you about your membership (for example by email or WhatsApp).</li>
          <li>To protect the service from abuse, bots and account sharing.</li>
        </ul>
        <p className="strategy-principle-text">
          We do not sell your personal information, do not use it for advertising, and do not show ads.
        </p>
      </Section>

      <Section title="Who processes your data">
        <p className="strategy-principle-text">
          We use these service providers to run the service. They process data only on our behalf:
        </p>
        <ul className="legal-list">
          <li><strong>Google Firebase</strong> - sign-in, database, server functions, push notifications and bot protection (App Check / reCAPTCHA).</li>
          <li><strong>Vercel</strong> - website hosting and anonymous website analytics.</li>
          <li><strong>Cloudflare Stream</strong> - live trading video for members.</li>
          <li><strong>WhatsApp</strong> (through Wassenger) - notifies the site owner about new registrations and payment reports.</li>
        </ul>
        <p className="strategy-principle-text">
          Your data may be stored on servers outside your country. All data is sent over
          encrypted connections (HTTPS).
        </p>
      </Section>

      <Section title="How long we keep it">
        <p className="strategy-principle-text">
          We keep your account information for as long as you have an account. Live
          Alerts are deleted every night. When you delete your account, your profile,
          membership record, notification tokens and sign-in account are deleted straight away.
        </p>
      </Section>

      <Section title="Your choices and rights">
        <ul className="legal-list">
          <li><strong>Delete your account</strong> at any time on the <Link to="/delete-account">Delete Account</Link> page, in the app or on the website.</li>
          <li>Ask for a copy of your data, or for a correction, by contacting us.</li>
          <li>Turn off notifications in your phone's settings.</li>
        </ul>
      </Section>

      <Section title="Children">
        <p className="strategy-principle-text">
          The service is for adults aged 18 and over. We do not knowingly collect
          information from anyone under 18.
        </p>
      </Section>

      <Section title="Trading risk">
        <p className="strategy-principle-text">
          Content and alerts are for education and information only. They are not
          financial advice. Trading involves a high risk of loss.
        </p>
      </Section>

      <Section title="Changes">
        <p className="strategy-principle-text">
          If we change this policy, we will update the date at the top of this page.
          For questions, {contactLine}.
        </p>
      </Section>
    </div>
  );
}
