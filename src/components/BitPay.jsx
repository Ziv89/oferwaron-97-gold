// ============================================
// BitPay.jsx - shared Bit payment pieces (Pricing page + My Account)
// ============================================
import React from 'react';

// 300 -> "₪300" (siteData/ownerDetails.bitPrice)
export const formatIls = (amount) =>
  `₪${Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export const PRICE_QR_ALT = 'Scan to pay with Bit';

// The link inside the Bit scan code (scancodes/ofernewScancode1) - opens the Bit
// app on a phone, where the code can't be scanned from its own screen.
// If the scan code is ever replaced, put the new link in
// siteData/ownerDetails.bitLink (Firebase Console).
const BIT_LINK = 'https://www.bitpay.co.il/app/me/B278192F-9DA6-F4BF-D90E-16CFD2BAEE447BB6';

export const bitPayLink = (contact) =>
  (/^https:\/\/www\.bitpay\.co\.il\//.test(contact?.bitLink || '') ? contact.bitLink : BIT_LINK);

// Bit wordmark - white "bit" on the teal Bit button
export const BitLogo = () => (
  <svg className="bit-logo" viewBox="0 0 64 40" width="1.6em" height="1em" aria-hidden="true">
    <text
      x="32"
      y="31"
      textAnchor="middle"
      fill="currentColor"
      fontFamily="'Arial Rounded MT Bold', 'Nunito', 'Varela Round', Arial, sans-serif"
      fontWeight="800"
      fontSize="34"
      letterSpacing="-1"
    >
      bit
    </text>
  </svg>
);
