// ============================================
// Login.jsx - member sign in, registration and password reset
//
// Registering creates the account right away and signs the person in,
// but it starts as 'pending': they only see My Account until they pay for the
// full plan with Bit and the owner confirms it (see BitPaymentStep).
// ============================================
import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import Seo from '../components/Seo';
import { useAuth, takeSignedOutElsewhere } from '../contexts/AuthContext';
import { useOwnerDetails } from '../App';
import { formatIls } from '../components/BitPay';
import BirthDatePicker from '../components/BirthDatePicker';
import { PLAN_BUSINESS_DAYS } from '../utils/membershipPlan';
import '../styles/auth.css';

// "+972 50-123 4567" -> "+972501234567"; '' if it isn't 7-15 digits
// (an optional leading + is kept). Same format the Firestore rules accept.
const normalizePhone = (value) => {
  const trimmed = String(value || '').trim();
  const digits = trimmed.replace(/[\s().-]/g, '');
  return /^\+?[0-9]{7,15}$/.test(digits) ? digits : '';
};

const MIN_PASSWORD = 8;

const friendlyError = (code) => {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect. If you do not have an account yet, register below.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Sign in instead.';
    case 'auth/weak-password':
      return `Password must be at least ${MIN_PASSWORD} characters.`;
    case 'auth/operation-not-allowed':
      return 'Registration is not enabled yet. Please contact us.';
    case 'auth/invalid-email':
      return 'That email address does not look right.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact us.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network problem. Check your connection and try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
};

export default function Login() {
  const location = useLocation();
  // The Home page Register button opens this page on the register form
  const [mode, setMode] = useState(
    location.state?.mode === 'register' ? 'register' : 'login'
  ); // 'login' | 'register' | 'reset'
  const [name, setName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Signed out because the account was signed in on another device
  const [notice, setNotice] = useState(() =>
    takeSignedOutElsewhere()
      ? 'You were signed out because this account was signed in on another device.'
      : ''
  );

  const { login, register, resetPassword } = useAuth();
  const { contact } = useOwnerDetails();
  const planPrice = contact?.bitPrice ? ` (${formatIls(contact.bitPrice)})` : '';
  const navigate = useNavigate();
  // Back to the members-only page that sent them here, otherwise the Home page
  const from = location.state?.from || '/';

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setNotice('');
  };

  const submit = async () => {
    setError('');
    setNotice('');

    if (mode === 'register') {
      if (!normalizePhone(phone)) {
        setError('Please enter a valid phone number, e.g. +972 50 123 4567.');
        return;
      }
      if (!dateOfBirth) {
        setError('Please enter a valid date of birth.');
        return;
      }
      if (password.length < MIN_PASSWORD) {
        setError(`Password must be at least ${MIN_PASSWORD} characters.`);
        return;
      }
    }

    setBusy(true);

    try {
      if (mode === 'login') {
        await login(email, password);
        navigate(from, { replace: true });
      } else if (mode === 'register') {
        await register({ name, phone: normalizePhone(phone), dateOfBirth, email, password });
        // New accounts go to My Account - it shows the full plan and the Bit
        // payment, and the status until the payment is confirmed
        navigate('/members', { replace: true });
      } else {
        await resetPassword(email);
        // Same message whether or not the account exists, so this
        // cannot be used to discover who is a member.
        setNotice('If that email has an account, a reset link is on its way.');
      }
    } catch (err) {
      if (mode === 'reset') {
        switch (err.code) {
          case 'auth/user-not-found':
            setNotice('If that email has an account, a reset link is on its way.');
            break;
          case 'auth/invalid-email':
            setError('That email address does not look right.');
            break;
          case 'auth/too-many-requests':
            setError('Too many attempts. Please wait a minute and try again.');
            break;
          case 'auth/network-request-failed':
            setError('Network problem. Check your connection and try again.');
            break;
          case 'auth/operation-not-allowed':
            setError('Password reset is not enabled. Please contact the site owner.');
            break;
          default:
            setError('Could not send a reset link. Please try again or contact the site owner.');
        }
      } else {
        setError(friendlyError(err.code));
      }
    } finally {
      setBusy(false);
    }
  };

  const canSubmit =
    mode === 'login'
      ? email && password
      : mode === 'register'
      ? name.trim() && phone.trim() && dateOfBirth && email && password
      : email;

  const title = { login: 'Member Sign In', register: 'Register', reset: 'Reset Password' }[mode];
  const subtitle = {
    login: 'Sign in to your member account.',
    register: `Create your account, then pay for the full plan with Bit${planPrice}: ${PLAN_BUSINESS_DAYS} business days of access to all member areas.`,
    reset: 'Enter your email and we will send you a reset link.',
  }[mode];

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !busy && canSubmit) submit();
  };

  return (
    <div className="strategy-page">
      <Seo
        title="Member Sign In"
        description="Sign in to your 97% Gold member account to access live XAUUSD signals and private indicator access."
        path="/login"
        noindex
      />

      <section className="strategy-section">
        <div className="auth-card">
          <h1 className="strategy-card-title text-center">{title}</h1>

          <p className="strategy-subtitle text-center auth-subtitle">{subtitle}</p>

          <div className="auth-form">
            {mode === 'register' && (
              <>
                <label className="auth-field-label" htmlFor="register-name">Full name</label>
                <input
                  id="register-name"
                  type="text"
                  className="contact-input"
                  placeholder="First and last name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={onKeyDown}
                  autoComplete="name"
                  maxLength={80}
                />
                <label className="auth-field-label" htmlFor="register-phone">Phone number</label>
                <input
                  id="register-phone"
                  type="tel"
                  className="contact-input"
                  placeholder="+972 50 123 4567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onKeyDown={onKeyDown}
                  autoComplete="tel"
                  inputMode="tel"
                  maxLength={24}
                />
                <label className="auth-field-label" htmlFor="register-dob">Date of birth</label>
                <BirthDatePicker
                  id="register-dob"
                  value={dateOfBirth}
                  onChange={setDateOfBirth}
                  onKeyDown={onKeyDown}
                />
              </>
            )}

            <label className="auth-field-label" htmlFor="auth-email">Email address</label>
            <input
              id="auth-email"
              type="email"
              className="contact-input"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={onKeyDown}
              autoComplete="email"
            />

            {mode !== 'reset' && (
              <>
                <label className="auth-field-label" htmlFor="auth-password">Password</label>
                <input
                  id="auth-password"
                  type="password"
                  className="contact-input"
                  placeholder={mode === 'register' ? `At least ${MIN_PASSWORD} characters` : 'Your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={onKeyDown}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                />
              </>
            )}

            {mode === 'register' && (
              <p className="member-hint">
                Your details are used only to run your membership and are never sold. You can
                delete your account at any time. <Link to="/privacy">Privacy Policy</Link>
              </p>
            )}

            {error && <p className="auth-error">{error}</p>}
            {notice && <p className="auth-notice">{notice}</p>}

            <button
              type="button"
              className={`strategy-btn strategy-btn-primary${mode === 'register' ? ' strategy-btn-green' : ''}`}
              onClick={submit}
              disabled={busy || !canSubmit}
            >
              {busy
                ? 'Please wait…'
                : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Register'
                : 'Send Reset Link'}
            </button>
          </div>

          <div className="auth-links">
            {mode === 'login' ? (
              <button type="button" className="auth-link" onClick={() => switchMode('reset')}>
                Forgot password?
              </button>
            ) : (
              <button type="button" className="auth-link" onClick={() => switchMode('login')}>
                Back to sign in
              </button>
            )}
          </div>

          {mode === 'login' && (
            <div className="auth-request-box">
              <p className="auth-request-title">Don't have an account yet?</p>
              <p className="auth-request-text">
                Register in a minute, then pay for the full plan with Bit{planPrice}.
                You get {PLAN_BUSINESS_DAYS} business days of Live Trading and all member areas.
              </p>
              <div className="strategy-btn-group">
                <button
                  type="button"
                  className="strategy-btn strategy-btn-primary strategy-btn-green"
                  onClick={() => switchMode('register')}
                >
                  Register
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
