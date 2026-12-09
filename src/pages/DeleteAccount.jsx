// ============================================
// DeleteAccount.jsx - delete your own account (/delete-account, public)
// Google Play requires account deletion both inside the app and from a web
// link (this page's URL goes in Play Console -> Data safety). Signed out:
// explains the steps and links to sign in. Signed in: asks for the password
// again, then AuthContext.deleteAccount -> /api/delete-account.
// ============================================
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import { useAuth } from '../contexts/AuthContext';
import { useOwnerDetails } from '../App';
import '../styles/auth.css';

const CONFIRM_WORD = 'DELETE';

const friendlyError = (err) => {
  switch (err?.code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'Wrong password. Please try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'No connection. Check your internet and try again.';
    default:
      return err?.message || 'Could not delete the account. Please try again.';
  }
};

export default function DeleteAccount() {
  const { user, loading, deleteAccount } = useAuth();
  const { contact } = useOwnerDetails();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const canSubmit = password && confirm.trim().toUpperCase() === CONFIRM_WORD && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      await deleteAccount(password);
      setDone(true);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="strategy-page">
      <Seo
        title="Delete Account — 97% Gold"
        description="Delete your 97% Gold account and personal data."
        path="/delete-account"
      />

      <section className="strategy-section">
        <div className="auth-card">
          <h1 className="strategy-card-title text-center">Delete Account</h1>

          {done ? (
            <p className="auth-notice">
              Your account and personal data have been deleted. Thank you for being with us.
            </p>
          ) : (
            <>
              <p className="strategy-principle-text">
                Deleting your 97% Gold account permanently removes:
              </p>
              <ul className="legal-list">
                <li>your profile (name, email, phone number, date of birth)</li>
                <li>your membership record and payment report</li>
                <li>your TradingView username request</li>
                <li>your app notification tokens</li>
                <li>your sign-in account</li>
              </ul>
              <p className="strategy-principle-text">
                This cannot be undone. Your membership ends straight away, and to come back
                you would need to register again.
              </p>

              {loading ? (
                <p className="strategy-principle-text">Loading…</p>
              ) : !user ? (
                <>
                  <p className="strategy-principle-text">
                    To delete your account, sign in first and then come back to this page
                    (it is also linked from the Member Area).
                  </p>
                  <div className="strategy-btn-group" style={{ marginTop: '1rem' }}>
                    <Link
                      to="/login"
                      state={{ from: '/delete-account' }}
                      className="strategy-btn strategy-btn-primary"
                    >
                      Sign in to delete my account
                    </Link>
                  </div>
                  <p className="member-hint" style={{ marginTop: '1rem' }}>
                    Can't sign in? {contact.email
                      ? <>Email <a href={`mailto:${contact.email}?subject=Delete%20my%2097%25%20Gold%20account`}>{contact.email}</a></>
                      : <>Use the <Link to="/contact">Contact</Link> page</>}{' '}
                    from the email address on your account, and we will delete it within 30 days.
                  </p>
                </>
              ) : (
                <div className="auth-form">
                  <p className="member-hint">Signed in as <strong>{user.email}</strong></p>
                  <input
                    type="password"
                    className="contact-input"
                    placeholder="Your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <label className="auth-field-label" htmlFor="delete-confirm">
                    Type {CONFIRM_WORD} to confirm
                  </label>
                  <input
                    id="delete-confirm"
                    type="text"
                    className="contact-input"
                    placeholder={CONFIRM_WORD}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submit()}
                    autoCapitalize="characters"
                    autoCorrect="off"
                  />

                  {error && <p className="auth-error">{error}</p>}

                  <button
                    type="button"
                    className="strategy-btn strategy-btn-danger"
                    onClick={submit}
                    disabled={!canSubmit}
                  >
                    {busy ? 'Deleting…' : 'Delete my account permanently'}
                  </button>
                </div>
              )}
            </>
          )}

          <p className="member-hint text-center" style={{ marginTop: '1.5rem' }}>
            See our <Link to="/privacy">Privacy Policy</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
