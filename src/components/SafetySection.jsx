// ============================================
// SafetySection.jsx - "Safe to use" cards (Home + How to Use)
// Every line must stay true to pages/Privacy.jsx - change them together.
// ============================================
import React from 'react';
import { Link } from 'react-router-dom';
import { FaLock, FaUserShield, FaHandPaper, FaBalanceScale } from 'react-icons/fa';

const POINTS = [
  {
    Icon: FaLock,
    title: 'Your details are protected',
    text: 'Everything is sent over an encrypted connection. Google Firebase handles your password, so we never see it. We never ask for card or bank details.',
  },
  {
    Icon: FaUserShield,
    title: 'Your privacy is respected',
    text: 'We do not sell your information, show ads or use it for advertising. We do not collect your location, contacts, photos or files.',
  },
  {
    Icon: FaHandPaper,
    title: 'You stay in control',
    text: 'We have no access to your broker account or your money, and the app never trades for you. Every trading decision is yours.',
  },
  {
    Icon: FaBalanceScale,
    title: 'Your rights are kept',
    text: 'You can ask for a copy of your data, have it corrected, turn notifications off, or delete your account at any time.',
  },
];

export default function SafetySection({ title = 'Safe to Use' }) {
  return (
    <section className="strategy-section" id="safety">
      <h2 className="strategy-section-title text-center">{title}</h2>
      <p className="strategy-subtitle text-center">
        The app is built to respect your privacy and your personal rights.
      </p>
      <div className="guide-grid guide-grid--pairs">
        {POINTS.map(({ Icon, title: heading, text }) => (
          <div key={heading} className="guide-card">
            <h3><Icon aria-hidden="true" /> {heading}</h3>
            <p>{text}</p>
          </div>
        ))}
      </div>
      <p className="guide-note">
        The app is safe to use, but trading always carries risk. You can lose money, including
        all of your capital. Alerts are for information and learning, not financial advice.
      </p>
      <p className="guide-links">
        <Link to="/privacy">Read the Privacy Policy</Link>
        <Link to="/delete-account">Delete my account</Link>
      </p>
    </section>
  );
}
