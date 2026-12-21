// ============================================
// App.js - 97% Gold Trading Platform
// All data fetched from Firebase siteData collection
// ============================================
import React, { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation, useNavigationType } from 'react-router-dom';
import './styles/styles.css';
import './styles/responsive-overrides.css';
// Emerald hybrid (tabs + text) - variant set by data-hybrid in public/index.html
import './styles/hybrid-theme.css';
// How to Use page, "Safe to use" cards and the date of birth picker
import './styles/guide.css';
// Readability fixes for tabs + gold text
import './styles/visibility.css';
// Phone layout, also with enlarged system text (keep last)
import './styles/small-screen.css';
// Main logo: OferNewLogo = the jeweled Santa + "OferWaron" with the silk background removed
// (transparent; OferNewLogo.png is the full-quality copy). To revert:
//   import SantaLogoNew from './assets/images/SantaLogoSparkle.webp';
// SantaLogoSparkle = SantaLogoDiamond brightened / saturated / sharpened for more gold & diamond sparkle
import SantaLogoNew from './assets/images/OferNewLogo.webp';
import { Analytics } from "@vercel/analytics/react";
import { SiGmail } from 'react-icons/si';
import {
  FaWhatsapp, FaYoutube, FaInstagram, FaTiktok, FaHome, FaChessKnight,
  FaMoneyBillWave, FaChartBar, FaUser, FaAddressCard, FaBalanceScale, FaSignOutAlt, FaPowerOff, FaQuestionCircle
} from 'react-icons/fa';

// Page imports
import Home from './pages/Home';
import Strategy from './pages/Strategy';
import Pricing from './pages/Pricing';
import YouTube from './pages/YouTube';
import PerformanceReport from './pages/PerformanceReport';
import Contact from './pages/Contact';
import About from './pages/About';
import TradingDashboard from './pages/TradingDashboard';
import Login from './pages/Login';
import Members from './pages/Members';
import Core from './pages/Core';
import LiveStream from './pages/LiveStream';
import VipLounge from './pages/VipLounge';
import Privacy from './pages/Privacy';
import DeleteAccount from './pages/DeleteAccount';
import Guide from './pages/Guide';

// Auth
import { AuthProvider, useAuth } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LiveAlertNotifier from './components/LiveAlertNotifier';
import PushNotifications from './components/PushNotifications';

// ✅ Firebase
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from './services/firebase';
import { log } from './utils/logger';
import { isNativeApp } from './utils/apiUrl';
import { exitApp, initBackButton, useBackClose } from './utils/nativeApp';
import { useIsSmallScreen, useSocialLinks } from './utils/socialLinks';

const SantaLogo = SantaLogoNew; 
// Android app: no pricing / payment screens (Google Play only allows its own
// billing for paid digital access) - members register and pay on the website
const IN_APP = isNativeApp();
// Android back button: closes full screen / pop-ups, then goes back a page
initBackButton();

const LOADING_STATS = {
  dd: '...',
  tradingwinRate: '...',
  tradingloseRate: '...',
  totalTrades: '...',
  pnl: 0,
  profitFactor: '...',
  since: '...',
  subscribers: '...',
  targetProfit: '...',
  targetLoses: '...',
  assets: [],
  tagline: '...',
  totalLosestrading: 0,
  totalWiningTrading: 0,
  tradeViewChartImage: '', 
   tradeViewChartImages: [],
};

const LOADING_PERFORMANCE = {
  dd: '...',
  profitFactor: '...',
  maxPointsPerSignal: '...',
  maxLossPoints: '...',
  backtestedSince: '...',
  experienceSince: '...',
  totalTrades: 0,
  totalWins: 0,
  totalLosses: 0,
  maxConsecutiveWins: 0
};

const LOADING_OWNER = {
  // bitPrice: membership price in ILS shown with the Bit scan code (Pricing)
  // bitLink: optional - the Bit payment link, if the scan code is ever replaced
  contact: { email: '', whatsapp: '', bitPrice: null, bitLink: '' },
  social: { youtube: '', tradingview: '', instagram: '', tiktok: '' },
  youTubeids: []
};

const LOADING_CONFIG = {
  siteName: '97% Gold',
  tagline: 'Professional Gold Trading Strategy'
};

// ============================================
// TRADING STATS CONTEXT
// ============================================
const TradingStatsContext = createContext(null);

export const useTradingStats = () => {
  const context = useContext(TradingStatsContext);
  if (!context) {
    return { stats: LOADING_STATS, loading: true, error: null };
  }
  return context;
};

// ============================================
// PERFORMANCE HISTORY CONTEXT
// ============================================
const PerformanceHistoryContext = createContext(null);

export const usePerformanceHistory = () => {
  const context = useContext(PerformanceHistoryContext);
  if (!context) {
    return { performance: LOADING_PERFORMANCE, loading: true, error: null };
  }
  return context;
};

// ============================================
// OWNER DETAILS CONTEXT
// ============================================
const OwnerDetailsContext = createContext(null);

export const useOwnerDetails = () => {
  const context = useContext(OwnerDetailsContext);
  if (!context) {
    return {
      contact: LOADING_OWNER.contact,
      social: LOADING_OWNER.social,
      youTubeids: LOADING_OWNER.youTubeids,
      loading: true,
      error: null
    };
  }
  return context;
};

// ============================================
// SITE CONFIG CONTEXT
// ============================================
const SiteConfigContext = createContext(null);

export const useSiteConfig = () => {
  const context = useContext(SiteConfigContext);
  if (!context) {
    return { config: LOADING_CONFIG, loading: true, error: null };
  }
  return context;
};

// ============================================
// COMBINED DATA PROVIDER
// ============================================
const FirebaseDataProvider = ({ children }) => {
  // Trading Stats State
  const [stats, setStats] = useState(LOADING_STATS);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(null);

  // Performance History State
  const [performance, setPerformance] = useState(LOADING_PERFORMANCE);
  const [performanceLoading, setPerformanceLoading] = useState(true);
  const [performanceError, setPerformanceError] = useState(null);

  // Owner Details State
  const [contact, setContact] = useState(LOADING_OWNER.contact);
  const [social, setSocial] = useState(LOADING_OWNER.social);
  const [youTubeids, setYouTubeids] = useState(LOADING_OWNER.youTubeids);
  const [ownerLoading, setOwnerLoading] = useState(true);
  const [ownerError, setOwnerError] = useState(null);

  // Site Config State
  const [config, setConfig] = useState(LOADING_CONFIG);
  const [configLoading, setConfigLoading] = useState(true);
  const [configError, setConfigError] = useState(null);

  useEffect(() => {
    // ✅ LIVE listener: Trading Stats from siteData/tradingStats
    const tradingStatsRef = doc(db, 'siteData', 'tradingStats');

    const unsubTradingStats = onSnapshot(
      tradingStatsRef,
      (docSnap) => {
        if (!docSnap.exists()) {
          console.error('No tradingStats document found in siteData!');
          setStatsError('Document not found');
          setStatsLoading(false);
          return;
        }

        const data = docSnap.data();
        log('Fetched trading stats (live):', data);
const images = Array.isArray(data.tradeViewChartImages)
  ? data.tradeViewChartImages.filter(Boolean)
  : [];

        // ✅ numeric inputs
        const totalTradesNum = Number(data.totalTrades ?? 0);
        const totalLosestradingNum = Number(data.totalLosestrading ?? 0);

        // ✅ WIN RATE based on trading losses
        const tradingwinRate =
          totalTradesNum > 0
            ? (((totalTradesNum - totalLosestradingNum) / totalTradesNum) * 100).toFixed(2)
            : '0.00';

        const tradingloseRate =
          totalTradesNum > 0
            ? ((1 - (totalTradesNum - totalLosestradingNum) / totalTradesNum) * 100).toFixed(2)
            : '0.00';

      setStats({
  tradingwinRate,
  tradingloseRate,
  totalTrades: totalTradesNum ? `${totalTradesNum}` : '',
  since: data.since || '',
  totalLosestrading: data.totalLosestrading,
  totalWiningTrading: data.totalWiningTrading,
  subscribers: data.subscribers ? `${data.subscribers}+` : '',
  assets: data.assets || [],
  tagline: data.tagline || '',
  targetProfit: data.targetProfit ? `${data.targetProfit}` : '',
  targetLoses: data.targetLoses ? `${data.targetLoses}` : '',
  dd: data.dd ? `${data.dd}%` : '',
  pnl: data.pnl != null ? `${Number(data.pnl).toFixed(2)}%` : '0.00',
  profitFactor: data.profitFactor ? `${Number(data.profitFactor).toFixed(2)}` : '',
  updatedAt: data.updatedAt || null,

  tradeViewChartImages: images,

  tradeViewChartImage: images[0] || '',
});
        setStatsLoading(false);
      },
      (err) => {
        console.error('Error listening to trading stats:', err);
        setStatsError(err.message);
        setStatsLoading(false);
      }
    );

    // Fetch Performance History from siteData/performanceHistory
    const fetchPerformanceHistory = async () => {
      try {
        const docRef = doc(db, 'siteData', 'performanceHistory');
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          const data = docSnap.data();
          log('Fetched performance history:', data);

          const totalWins = Number(data.totalWins) || 0;
          const maxConsecutiveWins = Number(data.maxConsecutiveWins) || 0;

          const totalLosses = Number(data.totalLosses) || 0;
          const totalTrades = totalWins + totalLosses;

          // Win rate is not computed here — stats.tradingwinRate (from the
          // tradingStats document) is the single source of truth sitewide,
          // so this document doesn't maintain a second, independent formula
          // that can drift out of sync with it.

          setPerformance({
            maxPointsPerSignal: data.maxProfit?.toString() || '',
            maxLossPoints: data.maxLoss?.toString() || '',
            backtestedSince: data.backtestSince?.toString() || '',
            experienceSince: data.experienceSince?.toString() || '',
            asset: data.asset || '',
            timeframe: data.timeframe || '',
            totalTrades,
            totalWins,
            totalLosses,
            maxConsecutiveWins,

            dd: data.dd != null ? `${data.dd}%` : '',
            profitFactor: data.profitFactor != null ? `${Number(data.profitFactor).toFixed(2)}` : '',

            updatedAt: data.lastUpdated || null
          });
        } else {
          console.error('No performanceHistory document found in siteData!');
          setPerformanceError('Document not found');
        }
      } catch (err) {
        console.error('Error fetching performance history:', err);
        setPerformanceError(err.message);
      } finally {
        setPerformanceLoading(false);
      }
    };

    // Fetch Owner Details from siteData/ownerDetails
    const fetchOwnerDetails = async () => {
      try {
        const docRef = doc(db, 'siteData', 'ownerDetails');
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          const data = docSnap.data();
          log('Fetched owner details:', data);

          // siteData/ownerDetails.bitPrice (number, ILS) - empty / not a number = no price shown
          const bitPrice = Number(data.bitPrice ?? data.contact?.bitPrice);
          const price = Number.isFinite(bitPrice) && bitPrice > 0 ? bitPrice : null;

          if (data.contact) {
            setContact({
              email: data.contact.email || '',
              whatsapp: data.contact.whatsapp || '',
              bitPrice: price,
              bitLink: data.bitLink || ''
            });
          } else {
            setContact({
              email: data.email || '',
              whatsapp: data.whatsapp || '',
              bitPrice: price,
              bitLink: data.bitLink || ''
            });
          }

          if (data.social) {
            setSocial({
              youtube: data.social.youtube || '',
              tradingview: data.social.tradingview || '',
              instagram: data.social.instagram || '',
              tiktok: data.social.tiktok || ''
            });
          } else {
            // Field names in Firestore are not consistently cased ("TikTok", "Instagram")
            setSocial({
              youtube: data.youtube || data.YouTube || '',
              tradingview: data.tradingview || data.TradingView || '',
              instagram: data.instagram || data.Instagram || '',
              tiktok: data.tiktok || data.TikTok || ''
            });
          }

          if (data.youTubeids && Array.isArray(data.youTubeids)) {
            setYouTubeids(data.youTubeids);
            log('Fetched YouTube IDs:', data.youTubeids);
          } else {
            setYouTubeids([]);
            log('No youTubeids array found in ownerDetails');
          }
        } else {
          console.error('No ownerDetails document found in siteData!');
          setOwnerError('Document not found');
        }
      } catch (err) {
        console.error('Error fetching owner details:', err);
        setOwnerError(err.message);
      } finally {
        setOwnerLoading(false);
      }
    };

    // Fetch Site Config from siteData/siteConfig (optional)
    const fetchSiteConfig = async () => {
      try {
        const docRef = doc(db, 'siteData', 'siteConfig');
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          const data = docSnap.data();
          log('Fetched site config:', data);

          setConfig({
            siteName: data.siteName || '97% Gold',
            tagline: data.tagline || 'Professional Gold Trading Strategy'
          });
        } else {
          log('No siteConfig document found, using defaults');
          setConfig(LOADING_CONFIG);
        }
      } catch (err) {
        console.error('Error fetching site config:', err);
        setConfigError(err.message);
      } finally {
        setConfigLoading(false);
      }
    };

    fetchPerformanceHistory();
    fetchOwnerDetails();
    fetchSiteConfig();


    return () => {
      unsubTradingStats();
    };
  }, []);

  return (
    <TradingStatsContext.Provider value={{ stats, loading: statsLoading, error: statsError }}>
      <PerformanceHistoryContext.Provider value={{ performance, loading: performanceLoading, error: performanceError }}>
        <OwnerDetailsContext.Provider value={{ contact, social, youTubeids, loading: ownerLoading, error: ownerError }}>
          <SiteConfigContext.Provider value={{ config, loading: configLoading, error: configError }}>
            {children}
          </SiteConfigContext.Provider>
        </OwnerDetailsContext.Provider>
      </PerformanceHistoryContext.Provider>
    </TradingStatsContext.Provider>
  );
};

// ============================================
// HEADER COMPONENT
// ============================================
// Logo effect: Liquid Gold (option 3 in logo-sparkle-demo.html) - two shine bands
// roll across the gold while it brightens and warms in a slow pulse (CSS only)
const Header = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  // Android app: the Back button closes the menu
  useBackClose(isMobileMenuOpen, () => setIsMobileMenuOpen(false));

  const { user, isApproved, loading, logout } = useAuth();
  // Major features (Strategy, Live Trading, Pricing, YouTube, Performance
  // Report, About, WhatsApp Group) are for signed-in, approved members
  // only; everyone else sees Home, How to Use, Contact and Member Login.
  const approvedMember = Boolean(user && isApproved);

  const navLinks = [
    { to: '/', label: 'Home' },
    ...(approvedMember ? [{ to: '/about', label: 'About' }] : []),
    { to: '/guide', label: 'How to Use' },
    ...(approvedMember ? [
      { to: '/strategy', label: 'Strategy' },
      { to: '/trading', label: 'Live Trading' },
      ...(IN_APP ? [] : [{ to: '/pricing', label: 'Pricing' }]),
      { to: '/youtube', label: 'YouTube' },
    ] : []),
    ...(approvedMember ? [
      { to: '/performance', label: 'Performance Report' },
    ] : []),
    { to: '/contact', label: 'Contact' },
    ...(approvedMember ? [{ to: '/vip', label: 'WhatsApp Group', member: true, whatsapp: true }] : []),
    // Waiting for payment / approval, or the plan ended: My Account (pay / renew there).
    // Live members: no My Account tab (the Sign out button stays). Signed out: Member Login
    ...(user && !loading && !approvedMember ? [{ to: '/members', label: 'My Account', member: true }] : []),
    ...(user ? [] : [{ to: '/login', label: 'Member Login', member: true }]),
  ];

  return (
    <header className="app-header">
      <NavLink to="/" className="logo-container logo-glitter-field" aria-label="Go to home">
        {/* Two shine bands, masked to the logo's own shape so only the gold & diamonds light up */}
        <div
          className="shimmer-layer shimmer-layer--masked"
          aria-hidden="true"
          style={{ WebkitMaskImage: `url(${SantaLogo})`, maskImage: `url(${SantaLogo})` }}
        >
          <div className="shimmer-sweep" />
          <div className="shimmer-sweep shimmer-sweep--late" />
        </div>

        <img src={SantaLogo} className="app-logo" alt="97% Gold Logo" />
      </NavLink>

      <nav className="app-nav">
        <div className="account-nav-group">
          {navLinks.map(link => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) => `app-nav-link ${isActive ? 'active' : ''} ${link.member ? 'nav-member' : ''} ${link.whatsapp ? 'nav-whatsapp' : ''}`}
            >
              {link.label}
            </NavLink>
          ))}

          {user && (
            <button
              type="button"
              className="nav-signout"
              onClick={logout}
            >
              <FaSignOutAlt aria-hidden="true" /> Sign out
            </button>
          )}

          {/* Android app only - apps have no close button of their own */}
          {IN_APP && (
            <button type="button" className="nav-signout nav-exit" onClick={exitApp}>
              <FaPowerOff aria-hidden="true" /> Exit
            </button>
          )}
        </div>
      </nav>

      <button
        className="mobile-toggle"
        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        aria-label="Toggle menu"
      >
        {isMobileMenuOpen ? '✕' : '☰'}
      </button>

      {isMobileMenuOpen && (
        <nav className="nav-mobile">
          {navLinks.map(link => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) => `app-nav-link ${isActive ? 'active' : ''} ${link.member ? 'nav-member' : ''} ${link.whatsapp ? 'nav-whatsapp' : ''}`}
              onClick={() => setIsMobileMenuOpen(false)}
            >
              {link.label}
            </NavLink>
          ))}

          {user && (
            <button
              type="button"
              className="nav-signout nav-signout-mobile"
              onClick={() => {
                logout();
                setIsMobileMenuOpen(false);
              }}
            >
              <FaSignOutAlt aria-hidden="true" /> Sign out
            </button>
          )}

          {IN_APP && (
            <button
              type="button"
              className="nav-signout nav-signout-mobile nav-exit"
              onClick={() => {
                setIsMobileMenuOpen(false);
                exitApp();
              }}
            >
              <FaPowerOff aria-hidden="true" /> Exit
            </button>
          )}
        </nav>
      )}
    </header>
  );
};

// ============================================
// FOOTER COMPONENT
// ============================================
// Every footer icon has its own color
const FOOTER_ICON_COLORS = {
  home: '#4FC3F7',
  guide: '#26C6DA',
  strategy: '#9B7EDE',
  pricing: '#85BB65',
  youtube: '#FF0000',
  performance: '#FFA726',
  contact: '#4285F4',
  whatsapp: '#25D366',
  email: '#EA4335',
  instagram: '#E1306C',
  tiktok: '#25F4EE',
  about: '#B0BEC5',
  disclaimer: '#D4AF37',
};

// Connect links: on a smartphone they open the account directly (link from Firebase);
// on larger screens they open the matching scan code on the Contact page (see Contact.jsx)
const ScancodeFooterLink = ({ scan, label, Icon }) => {
  const isSmallScreen = useIsSmallScreen();
  const links = useSocialLinks();
  const icon = <Icon className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS[scan] }} />;

  if (isSmallScreen && links[scan]) {
    return (
      <a href={links[scan]} target="_blank" rel="noopener noreferrer" className="footer-link">
        {icon}{label}
      </a>
    );
  }

  return (
    <NavLink to={`/contact?scan=${scan}`} className="footer-link">
      {icon}{label}
    </NavLink>
  );
};

const Footer = () => {
  const { user, isApproved } = useAuth();
  const approvedMember = Boolean(user && isApproved);
  const { contact } = useOwnerDetails();

  return (
    <footer className="footer">
      <div className="footer-container">
        <div className="footer-section">
          <div className="footer-logo">
            <img src={SantaLogo} className="footer-logo-image" alt="97% Gold Logo" loading="lazy" />
            <h3 className="footer-brand-title">Ofer Waron</h3>
          </div>
        </div>

        <div className="footer-section">
          <h4 className="footer-section-heading">Quick Links</h4>
          <NavLink to="/" className="footer-link">
            <FaHome className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS.home }} />Home
          </NavLink>
          <NavLink to="/guide" className="footer-link">
            <FaQuestionCircle className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS.guide }} />How to Use
          </NavLink>
          {approvedMember && (
            <NavLink to="/strategy" className="footer-link">
              <FaChessKnight className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS.strategy }} />Strategy
            </NavLink>
          )}
          {approvedMember && !IN_APP && (
            <NavLink to="/pricing" className="footer-link">
              <FaMoneyBillWave className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS.pricing }} />Pricing
            </NavLink>
          )}
          {approvedMember && (
            <NavLink to="/performance" className="footer-link">
              <FaChartBar className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS.performance }} />Performance Report
            </NavLink>
          )}
          <NavLink to="/contact" className="footer-link">
            <FaAddressCard className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS.contact }} />Contact
          </NavLink>
        </div>

        <div className="footer-section">
          <h4 className="footer-section-heading">Connect</h4>
          <ScancodeFooterLink scan="youtube" label="YouTube" Icon={FaYoutube} />
          <ScancodeFooterLink scan="whatsapp" label="WhatsApp" Icon={FaWhatsapp} />
          {contact.email && (
            <a
              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${contact.email}&su=Contact%20from%20Website`}
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              <SiGmail className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS.email }} />Email
            </a>
          )}
          <ScancodeFooterLink scan="instagram" label="Instagram" Icon={FaInstagram} />
          <ScancodeFooterLink scan="tiktok" label="TikTok" Icon={FaTiktok} />
        </div>

        {/* About + Disclaimer are members-only, so the whole column is too */}
        {approvedMember && (
          <div className="footer-section">
            <h4 className="footer-section-heading">Legal</h4>
            <NavLink to="/about" className="footer-link">
              <FaUser className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS.about }} />About Me
            </NavLink>
            {/* Disclaimer & Terms of Use section at the bottom of the Strategy page */}
            <NavLink to="/strategy#disclaimer" className="footer-link">
              <FaBalanceScale className="footer-link-icon" style={{ color: FOOTER_ICON_COLORS.disclaimer }} />Disclaimer
            </NavLink>
          </div>
        )}
      </div>

      <div className="footer-bottom">
        <p className="footer-legal-links">
          <NavLink to="/privacy" className="footer-link">Privacy Policy</NavLink>
          {' · '}
          <NavLink to="/delete-account" className="footer-link">Delete Account</NavLink>
        </p>
        <p>© {new Date().getFullYear()} Ofer Waron | All Rights Reserved</p>
      </div>
    </footer>
  );
};

// A link opens the new page at its top; Back keeps the browser's own position
const ScrollToTop = () => {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  useEffect(() => {
    if (!hash && navigationType !== 'POP') window.scrollTo(0, 0);
  }, [pathname, hash, navigationType]);
  return null;
};

// ============================================
// MAIN APP
// ============================================
function App() {
  return (
    <FirebaseDataProvider>
      <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <div className="app">
          <Header />
          <main className="main">
            <Routes>
              <Route path="/" element={<Home />} />
              {/* Public: Home, How to Use, Contact, Login.
                  Everything else needs a signed-in, approved member. */}
              <Route
                path="/strategy"
                element={
                  <ProtectedRoute requireApproved>
                    <Strategy />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/trading"
                element={
                  <ProtectedRoute requireApproved>
                    <TradingDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/pricing"
                element={
                  IN_APP ? <Navigate to="/" replace /> : (
                    <ProtectedRoute requireApproved>
                      <Pricing />
                    </ProtectedRoute>
                  )
                }
              />
              <Route
                path="/youtube"
                element={
                  <ProtectedRoute requireApproved>
                    <YouTube />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/performance"
                element={
                  <ProtectedRoute requireApproved>
                    <PerformanceReport />
                  </ProtectedRoute>
                }
              />
              <Route path="/guide" element={<Guide />} />
              <Route path="/contact" element={<Contact />} />
              <Route
                path="/about"
                element={
                  <ProtectedRoute requireApproved>
                    <About />
                  </ProtectedRoute>
                }
              />
              <Route path="/login" element={<Login />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/delete-account" element={<DeleteAccount />} />
              <Route
                path="/members"
                element={
                  <ProtectedRoute>
                    <Members />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/core"
                element={
                  <ProtectedRoute requireApproved>
                    <Core />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/live"
                element={
                  <ProtectedRoute requireApproved>
                    <LiveStream autoSelectLive />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/vip"
                element={
                  <ProtectedRoute requireApproved>
                    <VipLounge />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
          <LiveAlertNotifier />
          <PushNotifications />
        </div>
        {/* Vercel Analytics only works on the website, not inside the Android app */}
        {!isNativeApp() && <Analytics />}
      </BrowserRouter>
      </AuthProvider>
    </FirebaseDataProvider>
  );
}

export default App;
