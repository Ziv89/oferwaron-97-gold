// ============================================
// Guide.jsx - "How to Use" (/guide, public): operating instructions in order -
// introduction, the app, first steps, daily use, safety, help.
// Button names here must match the real ones (Login, Members, LiveAlertsFeed).
// ============================================
import React from 'react';
import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import SafetySection from '../components/SafetySection';
import { useAuth } from '../contexts/AuthContext';
import { PLAN_BUSINESS_DAYS } from '../utils/membershipPlan';

const CONTENTS = [
  ['the-app', 'What the App Does'],
  ['first-steps', 'Getting Started'],
  ['daily-use', 'Using the App Every Day'],
  ['safety', 'Safe to Use'],
  ['help', 'Help'],
];

const AREAS = [
  ['Live Trading', 'Live Alerts and live video sessions.'],
  ['Strategy', 'How the gold strategy works, its trading rules and the terms of use.'],
  ['Performance Report', 'Past results and reports.'],
  ['YouTube', 'Videos and demonstrations.'],
  ['WhatsApp Group', 'The members group on WhatsApp.'],
];

const FIRST_STEPS = [
  ['Register', 'Open Member Login and press Register. Enter your name, phone number, date of birth, email and a password.'],
  ['Confirm your email', 'Open the email we send you and click the link. If you cannot see it, check the spam folder.'],
  ['Pay for the full plan', 'In My Account, press the Bit button and pay in the Bit app. Then come back, enter the name on your Bit account and press "Payment confirmed".'],
  ['Wait for approval', `We check the payment and approve your membership. The member areas then open by themselves for ${PLAN_BUSINESS_DAYS} business days (Sunday to Thursday), counted from the next day.`],
];

const DAILY_STEPS = [
  ['Open Live Trading', 'Sign in and choose Live Trading from the menu.'],
  ['Open Live Alerts', 'Press "Live Alerts" to see today\'s messages. Older alerts are deleted every night.'],
  ['Set sound and notifications', 'The speaker button turns the alert sound on or off. The bell button turns pop-ups on or off.'],
  ['Read the whole alert', 'Read every detail of the alert before you do anything.'],
  ['Decide for yourself', 'If you choose to trade, place the order in your own broker account. The app does not trade for you.'],
];

const HELP = [
  ['I forgot my password', <>On the <Link to="/login">Member Login</Link> page, press "Forgot password?" and enter your email. We send you a link to choose a new one.</>],
  ['I was signed out', 'An account works on one device at a time. Signing in on another device signs you out of the first one.'],
  ['I paid but the member areas are still closed', 'We check every payment ourselves. My Account shows the current status and updates by itself.'],
  ['I do not hear alerts', 'Check that the speaker button is on and that your device is not muted. In the Android app, also check that notifications are allowed in your phone settings.'],
  ['My plan ended', 'Open My Account and pay again with Bit. The plan does not renew by itself, so you are never charged automatically.'],
  ['I need to talk to someone', <>Write to us from the <Link to="/contact">Contact</Link> page.</>],
];

const Steps = ({ items }) => (
  <ol className="strategy-flow guide-steps">
    {items.map(([title, text], i) => (
      <li key={title} className="strategy-flow-item">
        <div className="strategy-flow-step" aria-hidden="true">{i + 1}</div>
        <div className="strategy-flow-content">
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
      </li>
    ))}
  </ol>
);

export default function Guide() {
  const { user } = useAuth();

  return (
    <div className="strategy-page">
      <Seo
        title="How to Use"
        description="How to use the 97% Gold app step by step: registering, live alerts, privacy and safety, and help."
        path="/guide"
      />

      <section className="strategy-section text-center" id="introduction">
        <h1 className="guide-title get-in-touch-title get-in-touch-title--shimmer">
          <span className="get-in-touch-shimmer">How to Use</span>
        </h1>
        <h2 className="strategy-section-title">1. Introduction</h2>
        <p className="strategy-subtitle">
          Welcome! This page takes you from registering to reading your first live alert.
          You do not need any technical knowledge.
        </p>
        <nav className="guide-links" aria-label="On this page">
          {CONTENTS.map(([id, label], i) => (
            <a key={id} href={`#${id}`}>{i + 2}. {label}</a>
          ))}
        </nav>
      </section>

      <section className="strategy-section" id="the-app">
        <h2 className="strategy-section-title text-center">2. What the App Does</h2>
        <p className="strategy-subtitle text-center">
          97% Gold shares Ofer Waron's gold (XAU/USD) trading strategy and sends live alerts
          to members. These are the member areas:
        </p>
        <div className="guide-grid">
          {AREAS.map(([title, text]) => (
            <div key={title} className="guide-card">
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="strategy-section" id="first-steps">
        <h2 className="strategy-section-title text-center">3. Getting Started</h2>
        <Steps items={FIRST_STEPS} />
        {!user && (
          <div className="strategy-btn-group">
            <Link to="/login" state={{ mode: 'register' }} className="strategy-btn strategy-btn-primary">
              Register
            </Link>
          </div>
        )}
      </section>

      <section className="strategy-section" id="daily-use">
        <h2 className="strategy-section-title text-center">4. Using the App Every Day</h2>
        <Steps items={DAILY_STEPS} />
      </section>

      <SafetySection title="5. Safe to Use" />

      <section className="strategy-section" id="help">
        <h2 className="strategy-section-title text-center">6. Help</h2>
        <div className="guide-help">
          {HELP.map(([question, answer]) => (
            <details key={question} className="guide-card">
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
