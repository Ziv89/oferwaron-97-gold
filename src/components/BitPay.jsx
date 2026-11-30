// ============================================
// BitPay.jsx - shared Bit payment pieces (Pricing page + My Account)
// ============================================
import React from 'react';

// 300 -> "₪300" (siteData/ownerDetails.bitPrice)
export const formatIls = (amount) =>
  `₪${Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export const PRICE_QR_ALT = 'Scan to pay with Bit';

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
