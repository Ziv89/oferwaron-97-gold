// ============================================
// BitPaymentStep.jsx - "Full Plan" card in My Account, website and Android app
// (pending members, and renewals when the plan has ended)
//
// The plan starts only after the Bit payment:
//   1. tap the Bit button -> phone: opens Bit directly;
//      larger screens: scan code (scancodes/ofernewScancode1) + price
//   2. pay in the Bit app, then "Payment confirmed" -> users/{uid}.paymentStatus =
//      'reported' (+ name on the Bit account and an optional note)
//   3. the owner gets a WhatsApp message (notifyPaymentReported Cloud
//      Function), checks Bit and taps "Payment received - approve"
//      -> approval 'approved', paymentStatus 'confirmed', 24 business days
//      or "Payment not found" -> paymentStatus back to 'unpaid'
//      (paymentNotFoundAt), shown here so they can check and report again.
// The Firestore rules only let the member set 'reported' - never 'confirmed'.
// ============================================
import React, { useCallback, useState } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useOwnerDetails } from '../App';
import { useScancodeImageState, SCANCODE } from '../services/scancodeImages';
import { ScancodeLightbox } from './WhatsAppQr';
import { BitLogo, bitPayLink, formatIls, PRICE_QR_ALT } from './BitPay';
import { useIsSmallScreen } from '../utils/socialLinks';
import { PLAN_BUSINESS_DAYS } from '../utils/membershipPlan';

const MAX_NAME = 80;
const MAX_NOTE = 300;

export default function BitPaymentStep() {
  const { user, profile, isPlanExpired } = useAuth();
  const isSmallScreen = useIsSmallScreen();
  const { contact } = useOwnerDetails();
  const priceScancode = useScancodeImageState(SCANCODE.price);

  const [enlarged, setEnlarged] = useState(false);
  const close = useCallback(() => setEnlarged(false), []);
  const [paymentName, setPaymentName] = useState(() => profile?.displayName || '');
  const [paymentNote, setPaymentNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const status = profile?.paymentStatus || 'unpaid';
  const price = contact?.bitPrice ? formatIls(contact.bitPrice) : '';
  const reportedAt = profile?.paymentReportedAt?.toDate?.();
  // Only about the latest payment, not one from before an earlier plan
  const notFound = (profile?.paymentNotFoundAt?.toMillis?.() || 0) > (profile?.paymentConfirmedAt?.toMillis?.() || 0);

  const report = async () => {
    const name = paymentName.trim();
    if (!name) return;
    setBusy(true);
    setError('');
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        paymentStatus: 'reported',
        paymentReportedAt: serverTimestamp(),
        paymentName: name.slice(0, MAX_NAME),
        paymentNote: paymentNote.trim().slice(0, MAX_NOTE),
      });
    } catch {
      setError('Could not send. Please try again or message us on WhatsApp.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="strategy-section">
      <div className="strategy-principle-card">
        <h2 className="strategy-card-title">{isPlanExpired ? 'Renew Your Full Plan' : 'Full Plan'}</h2>
        <p className="strategy-subtitle text-center">
          {price && <><span className="bit-access-price-amount">{price}</span>{' for '}</>}
          <strong>{PLAN_BUSINESS_DAYS} business days</strong> (Sunday to Thursday)
        </p>

        {status === 'reported' ? (
          <p className="auth-notice">
            Thanks! You confirmed your payment
            {reportedAt ? ` (${reportedAt.toLocaleString()})` : ''} and we were notified.
            You're not approved yet: we check the payment in Bit first. Your full plan
            starts once we approve it - this page updates by itself.
          </p>
        ) : (
          <>
            <p className="strategy-principle-text">
              One payment opens everything: Live Trading, live alerts, Strategy,
              YouTube, Performance Report and the WhatsApp group. It doesn't
              renew by itself. Your {PLAN_BUSINESS_DAYS} business days are counted from
              the day after we confirm the payment.
            </p>
            <p className="strategy-principle-text">
              {isSmallScreen
                ? 'Tap the Bit button to pay in the Bit app, then come back here and tell us below.'
                : 'Tap the Bit button to show the payment code, scan and pay in the Bit app, then tell us below.'}
            </p>

            {notFound && (
              <p className="auth-error">
                We couldn't find your payment yet. Please check it went through in
                the Bit app and report it again, or message us on WhatsApp.
              </p>
            )}

            <div className="text-center" style={{ margin: '1.25rem 0' }}>
              <div className="strategy-rule-card contact-method-card vip-group-card bit-pay-card">
                {isSmallScreen ? (
                  <a
                    href={bitPayLink(contact)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vip-group-card-icon bit-pay-card-icon"
                    aria-label="Pay in the Bit app"
                  >
                    <BitLogo />
                  </a>
                ) : (
                  <button
                    type="button"
                    className="vip-group-card-icon bit-pay-card-icon"
                    onClick={() => setEnlarged(true)}
                    aria-label="Show Bit payment scan code"
                  >
                    <BitLogo />
                  </button>
                )}
              </div>
            </div>

            <div className="auth-form">
              <input
                type="text"
                className="contact-input"
                placeholder="Name on your Bit account"
                value={paymentName}
                maxLength={MAX_NAME}
                onChange={(e) => setPaymentName(e.target.value)}
              />
              <input
                type="text"
                className="contact-input"
                placeholder="Note (optional) - e.g. paid at 14:30 from 050-..."
                value={paymentNote}
                maxLength={MAX_NOTE}
                onChange={(e) => setPaymentNote(e.target.value)}
              />
              {error && <p className="auth-error">{error}</p>}
              <button
                type="button"
                className="strategy-btn strategy-btn-primary"
                onClick={report}
                disabled={busy || !paymentName.trim()}
              >
                {busy ? 'Sending…' : 'Payment confirmed'}
              </button>
              <p className="member-hint text-center">
                Press only after you paid. We get a message, check the payment in Bit and
                then approve your membership - pressing the button doesn't approve it by itself.
              </p>
            </div>
          </>
        )}

        {enlarged && (
          <ScancodeLightbox
            src={priceScancode.url}
            alt={PRICE_QR_ALT}
            caption={price ? <span className="bit-price">{price}</span> : ''}
            missing={priceScancode.failed}
            onClose={close}
          />
        )}
      </div>
    </section>
  );
}
