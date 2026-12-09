// ============================================
// PricingLink.jsx - "View Pricing" call to action
//
// Always links to /pricing. Pricing is members-only, so the route sends
// signed-out visitors to Member Login and members waiting for approval to
// My Account. Hidden in the Android app (no pricing / payment screens there -
// Google Play policy).
// ============================================
import React from 'react';
import { Link } from 'react-router-dom';
import { isNativeApp } from '../utils/apiUrl';

export default function PricingLink({ className = 'strategy-btn strategy-btn-primary', children = 'View Pricing' }) {
  if (isNativeApp()) return null;
  return <Link to="/pricing" className={className}>{children}</Link>;
}
