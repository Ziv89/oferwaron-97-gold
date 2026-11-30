// ============================================
// BitPaymentStep.jsx - "Pay with Bit" card in My Account (pending members)
//
// Registration is approved only after the Bit payment:
//   1. tap the Bit button -> scan code (scancodes/ofernewScancode1) + price
//   2. pay in the Bit app, then "I've paid" -> users/{uid}.paymentStatus =
//      'reported' (+ name on the Bit account and an optional note)
//   3. the owner gets a WhatsApp message (notifyPaymentReported Cloud
//      Function), checks Bit and taps "Payment received - approve"
//      -> approval 'approved', paymentStatus 'confirmed'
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
import { BitLogo, formatIls, PRICE_QR_ALT } from './BitPay';

const MAX_NAME = 80;
const MAX_NOTE = 300;

export default function BitPaymentStep() {
  const { user, profile } = useAuth();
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
        <h2 className="strategy-card-title">Pay with Bit</h2>

        {status === 'reported' ? (
          <p className="auth-notice">
            Thanks! We got your payment report
            {reportedAt ? ` (${reportedAt.toLocaleString()})` : ''} and are checking it in
            Bit. Your account is approved as soon as it's confirmed - this page
            updates by itself.
          </p>
        ) : (
          <>
            <p className="strategy-principle-text">
              Your registration is approved once your Bit payment
              {price ? <> of <strong>{price}</strong></> : ''} comes through.
              Tap the Bit button to scan the payment code, pay in the Bit app,
              then tell us below.
            </p>

            {profile?.paymentNotFoundAt && (
              <p className="auth-error">
                We couldn't find your payment yet. Please check it went through in
                the Bit app and report it again, or message us on WhatsApp.
              </p>
            )}

            <div className="text-center" style={{ margin: '1.25rem 0' }}>
              <div className="strategy-rule-card contact-method-card vip-group-card bit-pay-card">
                <button
                  type="button"
                  className="vip-group-card-icon bit-pay-card-icon"
                  onClick={() => setEnlarged(true)}
                  aria-label="Show Bit payment scan code"
                >
                  <BitLogo />
                </button>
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
                {busy ? 'Sending…' : "I've paid with Bit"}
              </button>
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
