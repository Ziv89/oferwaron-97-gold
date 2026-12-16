// ============================================
// Members.jsx - the member area
//
// States:
//   registration pending / rejected -> show the approval status only
//   full plan ended -> everything locked, renew with Bit
//   no active subscription -> show how to subscribe
//   active subscription    -> show status + TradingView access request
//
// NOTE ON TRADINGVIEW INVITE-ONLY:
// There is no invite code or password. Access is granted by adding the
// member's TradingView USERNAME to the script's "Manage Access" list.
// So this page COLLECTS the username - it does not hand out a secret.
// ============================================
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import Seo from '../components/Seo';
import { useAuth, getUserName } from '../contexts/AuthContext';
import { WhatsAppQrButton } from '../components/WhatsAppQr';
import BitPaymentStep from '../components/BitPaymentStep';
import { FaWhatsapp } from 'react-icons/fa';
import { db } from '../services/firebase';
import { PLAN_BUSINESS_DAYS, businessDaysLeft, planLastDay } from '../utils/membershipPlan';
import '../styles/auth.css';

// Registration status badge - hover / focus shows what the status means
const APPROVAL_STATUS = {
  approved: {
    label: 'Approved',
    tooltip: 'Your registration is approved - Live Trading and the member areas are open to you.',
  },
  rejected: {
    label: 'Rejected',
    tooltip: 'Your registration was not approved. If you think this is a mistake, message us on WhatsApp.',
  },
  expired: {
    label: 'Plan ended',
    tooltip: 'Your full plan has ended. Renew it below to open Live Trading and the member areas again.',
  },
  pending: {
    label: 'Pending',
    tooltip: 'Your registration is waiting for review. Once approved, the member areas open up here automatically.',
  },
};

function ApprovalStatus({ status }) {
  const { label, tooltip } = APPROVAL_STATUS[status] || APPROVAL_STATUS.pending;
  const tooltipId = `approval-tooltip-${status}`;
  return (
    <span
      className={`member-status member-status-${status === 'expired' ? 'rejected' : status in APPROVAL_STATUS ? status : 'pending'} member-status-tip`}
      tabIndex={0}
      aria-describedby={tooltipId}
    >
      <span className="member-status-dot" />
      {label}
      <span id={tooltipId} role="tooltip" className="member-status-tooltip">{tooltip}</span>
    </span>
  );
}

// "Confirm your email" card - until they click the link we emailed them.
// Shown to the owner on the approve / reject page too.
function EmailVerification() {
  const { emailVerified, resendVerification, refreshEmailVerified } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);

  if (emailVerified) return null;

  const run = async (action) => {
    setBusy(true);
    setMessage('');
    setIsError(false);
    try {
      if (action === 'resend') {
        await resendVerification();
        setMessage('Sent! Check your inbox (and the spam folder).');
      } else if (!(await refreshEmailVerified())) {
        setMessage('Not confirmed yet - click the link in the email first.');
      }
    } catch (err) {
      setIsError(true);
      setMessage(err?.code === 'auth/too-many-requests'
        ? 'Too many attempts. Please wait a few minutes and try again.'
        : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="strategy-section">
      <div className="strategy-principle-card">
        <h2 className="strategy-card-title">Confirm Your Email</h2>
        <p className="strategy-principle-text">
          We sent a confirmation link to your email address. Click it to confirm
          the address is yours - it helps us approve your registration.
        </p>
        {message && <p className={isError ? 'auth-error' : 'auth-notice'}>{message}</p>}
        <div className="strategy-btn-group" style={{ marginTop: '1.5rem' }}>
          <button type="button" className="strategy-btn strategy-btn-primary" disabled={busy} onClick={() => run('check')}>
            I've confirmed it
          </button>
          <button type="button" className="strategy-btn" disabled={busy} onClick={() => run('resend')}>
            Resend the email
          </button>
        </div>
      </div>
    </section>
  );
}

export default function Members() {
  const { user, profile, subscription, expiresAt, isActive, approval, isApproved, isPlanExpired } = useAuth();

  const [tvUsername, setTvUsername] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile?.tvUsername) setTvUsername(profile.tvUsername);
  }, [profile?.tvUsername]);

  // Full plan (paid with Bit) - counted in business days, unlike other subscriptions
  const planEndsAt = profile?.planExpiresAt?.toDate?.() || null;
  const planDaysLeft = planEndsAt ? businessDaysLeft(planEndsAt) : 0;

  const daysLeft = expiresAt
    ? Math.max(0, Math.ceil((expiresAt - new Date()) / 86400000))
    : null;

  const requestAccess = async () => {
    const clean = tvUsername.trim();
    if (!clean) return;

    setSaving(true);
    setError('');

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        tvUsername: clean,
        tvAccessRequestedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
      setSaved(true);
    } catch (err) {
      setError('Could not save. Please try again or message us on WhatsApp.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="strategy-page">
      <Seo
        title="Member Area — 97% Gold"
        description="Your 97% Gold membership dashboard."
        path="/members"
        noindex
      />

      <section className="strategy-section text-center">
        <h1 className="get-in-touch-title get-in-touch-title--shimmer">
          <span className="get-in-touch-shimmer">
            Member Area
            <span className="sparkle sparkle-1">✦</span>
            <span className="sparkle sparkle-2">✦</span>
          </span>
        </h1>
        <p className="strategy-subtitle">
          Signed in as {getUserName(profile, user)}
        </p>
      </section>

      <EmailVerification />

      {/* ---------- Registration approval (not yet approved) ---------- */}
      {!isApproved && (
        <section className="strategy-section">
          <div className="strategy-principle-card">
            <h2 className="strategy-card-title">{isPlanExpired ? 'Membership Status' : 'Registration Status'}</h2>

            {isPlanExpired ? (
              <>
                <ApprovalStatus status="expired" />
                <p className="strategy-principle-text">
                  Your full plan ended on {planLastDay(planEndsAt)}. Renew it below for
                  another {PLAN_BUSINESS_DAYS} business days - the member areas open again
                  once your payment is confirmed.
                </p>
              </>
            ) : approval === 'rejected' ? (
              <>
                <ApprovalStatus status="rejected" />
                <p className="strategy-principle-text">
                  Your registration was not approved. If you think this is a
                  mistake, message us on WhatsApp.
                </p>
              </>
            ) : (
              <>
                <ApprovalStatus status="pending" />
                <p className="strategy-principle-text">
                  Thanks for registering! Your full plan starts once your Bit payment is
                  confirmed (see Full Plan below). Live Trading and the member areas then
                  open up here automatically - no need to sign in again.
                </p>
              </>
            )}

            <div className="strategy-btn-group" style={{ marginTop: '1.5rem' }}>
              {/* Opens the WhatsApp QR code to scan - no direct link to WhatsApp */}
              <WhatsAppQrButton className="strategy-btn strategy-btn-primary strategy-btn-with-icon">
                Message us on WhatsApp <FaWhatsapp style={{ color: '#25D366' }} />
              </WhatsAppQrButton>
            </div>
          </div>
        </section>
      )}

      {/* ---------- Full plan: first payment (pending) or renewal (plan ended) ---------- */}
      {!isApproved && approval !== 'rejected' && <BitPaymentStep />}

      {/* ---------- Subscription status ---------- */}
      {isApproved && (
      <section className="strategy-section">
        <div className="strategy-principle-card">
          <h2 className="strategy-card-title">Membership Status</h2>

          {isActive ? (
            <>
              <div className="member-status member-status-active">
                <span className="member-status-dot" />
                {planEndsAt ? 'Full Plan' : subscription.status === 'trial' ? 'Free Trial' : 'Active'}
              </div>
              <p className="strategy-principle-text">
                {planEndsAt ? (
                  <>
                    {planDaysLeft === 0
                      ? 'No more business days left after today.'
                      : `${planDaysLeft} business ${planDaysLeft === 1 ? 'day' : 'days'} left after today.`}
                    {` Last day of access: ${planLastDay(planEndsAt)}.`}
                  </>
                ) : (
                  <>
                    {daysLeft === 0
                      ? 'Your access expires today.'
                      : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} remaining.`}
                    {expiresAt && ` Renews or expires on ${expiresAt.toLocaleDateString()}.`}
                  </>
                )}
              </p>
              <div className="strategy-btn-group" style={{ marginTop: '1.5rem' }}>
                <Link to="/core" className="strategy-btn strategy-btn-primary">
                  Open Core Chart →
                </Link>
                <Link to="/live" className="strategy-btn strategy-btn-primary">
                  Live Trading Events →
                </Link>
              </div>
            </>
          ) : (
            <ApprovalStatus status="approved" />
          )}
        </div>
      </section>
      )}

      {/* ---------- TradingView access (active members only) ---------- */}
      {isApproved && isActive && (
        <section className="strategy-section">
          <div className="strategy-principle-card">
            <h2 className="strategy-card-title">Private Indicator Access</h2>

            <p className="strategy-principle-text">
              The 97% Gold indicator is invite-only on TradingView. Enter your
              TradingView username below and we will add you to the access list,
              usually within 24 hours. You will get a notification from TradingView
              when it is ready.
            </p>

            <p className="member-hint">
              Your username is shown at{' '}
              <a
                href="https://www.tradingview.com/u/"
                target="_blank"
                rel="noopener noreferrer"
              >
                tradingview.com/u/
              </a>{' '}
              when signed in — it is the name in the URL, not your email.
            </p>

            <div className="auth-form" style={{ marginTop: '1.25rem' }}>
              <input
                type="text"
                className="contact-input"
                placeholder="Your TradingView username"
                value={tvUsername}
                onChange={(e) => {
                  setTvUsername(e.target.value);
                  setSaved(false);
                }}
                autoCapitalize="none"
                autoCorrect="off"
              />

              {error && <p className="auth-error">{error}</p>}

              {saved ? (
                <p className="auth-notice">
                  Request received. We will add <strong>{tvUsername}</strong> to the
                  script access list shortly.
                </p>
              ) : (
                <button
                  type="button"
                  className="strategy-btn strategy-btn-primary"
                  onClick={requestAccess}
                  disabled={saving || !tvUsername.trim()}
                >
                  {saving ? 'Sending…' : 'Request Access'}
                </button>
              )}
            </div>

            {profile?.tvAccessRequestedAt && !saved && (
              <p className="member-hint" style={{ marginTop: '1rem' }}>
                A request is already on file for <strong>{profile.tvUsername}</strong>.
                Submitting again will update it.
              </p>
            )}
          </div>
        </section>
      )}

      {/* ---------- Account deletion (required by Google Play) ---------- */}
      <section className="strategy-section text-center">
        <p className="member-hint">
          <Link to="/privacy">Privacy Policy</Link>
          {' · '}
          <Link to="/delete-account">Delete my account</Link>
        </p>
      </section>

    </div>
  );
}
