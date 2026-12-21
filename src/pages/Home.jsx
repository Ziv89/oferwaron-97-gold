// ============================================
// Home.jsx - Landing Page (Strategy-style golden design)
// ============================================
import React from 'react';
import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import { useTradingStats, useSiteConfig, usePerformanceHistory } from '../App';
import { useAuth } from '../contexts/AuthContext';
import CoinLoader from '../components/CoinLoader';
import ImageCarousel from '../components/ImageCarousel';
import { useChartImages } from '../services/chartImages';
import SafetySection from '../components/SafetySection';
import { WhatsAppQrButton } from '../components/WhatsAppQr';
import { FaWhatsapp } from 'react-icons/fa';

// SantaLogo shimmer sweep only (no glitter dots/stars)
const StatCardShimmer = () => (
  <span className="stat-shimmer-layer" aria-hidden="true">
    <span className="stat-shimmer-sweep" />
  </span>
);

// Strategy Chart Component - swipeable chart carousel (same as Performance Report)
// Images: Firebase Storage charts/ofernewChart.jpg, ofernewChart1.jpg, ... (any number).
// Falls back to the Firestore tradeViewChartImages list when Storage has none.
const ChartFallback = () => (
  <div className="chart-container chart-wrapper">
    <div className="chart-error">
      <div className="chart-error-content">
        <p>Chart image is not set yet.</p>
        <a
          href="https://www.tradingview.com/u/oferwv/"
          target="_blank"
          rel="noopener noreferrer"
          className="chart-link"
        >
          View Live on TradingView
        </a>
      </div>
    </div>
  </div>
);

const StrategyChart = () => {
  const { stats, loading: statsLoading } = useTradingStats();
  const { images: storageImages, loading: chartsLoading } = useChartImages();

  if (chartsLoading || (statsLoading && storageImages.length === 0)) {
    return (
      <div className="chart-container chart-wrapper">
        <div className="chart-loading"><CoinLoader label="Loading chart…" /></div>
      </div>
    );
  }

  const images = storageImages.length
    ? storageImages
    : (stats?.tradeViewChartImages?.length
      ? stats.tradeViewChartImages
      : [stats?.tradeViewChartImage].filter(Boolean));

  return (
    <ImageCarousel
      images={images}
      label="Strategy charts"
      itemName="strategy chart"
      renderEmpty={() => <ChartFallback />}
    />
  );
};


// What the app does
const features = [
  { title: 'Live alerts', desc: 'Real-time gold (XAU/USD) alerts in the app.' },
  { title: 'Live trading sessions', desc: 'Watch the strategy being used live on video.' },
  { title: 'Strategy and results', desc: 'Learn how the strategy works and see its past performance.' },
];

// How to use, in short - the full instructions are on /guide
const steps = [
  { step: 1, title: 'Register', desc: 'Create your account with your name, phone, date of birth and email.' },
  { step: 2, title: 'Activate your plan', desc: 'Pay with Bit in My Account. The member areas open once we confirm the payment.' },
  { step: 3, title: 'Receive alerts', desc: 'Open Live Trading and press Live Alerts. Sound and pop-ups can be turned on or off.' },
  { step: 4, title: 'Decide for yourself', desc: 'Read the whole alert. If you choose to trade, you do it with your own broker.' },
];

function Home() {
  const { user, isApproved } = useAuth();
  // Use hooks to get dynamic data from Firebase
  const { stats, loading: statsLoading } = useTradingStats();
  const { loading: configLoading } = useSiteConfig();
  const { performance, loading: perfLoading } = usePerformanceHistory();

  const loading = statsLoading || configLoading || perfLoading;

  // Home is public - everyone sees the whole page
  return (
    <div className="strategy-page">
      <Seo
        title="Ofer Waron"
        description="Gold (XAUUSD) trading signals with proven live results. Real-time WhatsApp alerts with clear entry, exit and stop-loss levels."
        path="/"
        ogType="website"
      />

      {/* 1. Introduction */}
      <section className="strategy-section text-center">
        <h1 className="guide-title get-in-touch-title get-in-touch-title--shimmer">
          <span className="get-in-touch-shimmer">Gold Trading with Ofer Waron</span>
        </h1>
        <p className="strategy-subtitle">
          Welcome! Get live gold trading alerts and a clear strategy, explained step by step.
        </p>
        {/* CTAs - Register (signed-out visitors) + WhatsApp scan code */}
        <div className="strategy-btn-group">
          {!user && (
            <Link to="/login" state={{ mode: 'register' }} className="strategy-btn strategy-btn-mint">
              Register
            </Link>
          )}
          {/* Opens the WhatsApp QR code to scan - no direct link to WhatsApp */}
          <WhatsAppQrButton className="strategy-btn strategy-btn-primary strategy-btn-with-icon" caption="">
            WhatsApp  <FaWhatsapp style={{ color: '#128C7E' }} />
          </WhatsAppQrButton>
        </div>

      </section>

      {/* 2. What the app does */}
      <section className="strategy-section">
        <h2 className="strategy-section-title text-center">What the App Does</h2>
        <div className="guide-grid">
          {features.map((item) => (
            <div key={item.title} className="guide-card">
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Results */}
      <section className="strategy-section text-center">
        <h2 className="strategy-section-title">Results So Far</h2>
        {/* Headline above the stat squares */}
        <h3 className="strategy-main-title-main get-in-touch-title get-in-touch-title--shimmer">
          <span className="get-in-touch-shimmer">
            XAUUSD 4H {stats.tradingwinRate}% Profit Factor {stats.profitFactor} & DD {stats.dd}
          </span>
        </h3>

        {/* Stats — with shimmer sweep */}
        <div className="strategy-stats-grid">

          <div className="strategy-stat-card">
            <StatCardShimmer />
            <span className="strategy-stat-value">
              {loading ? '...' : `${stats.tradingwinRate}%`}
            </span>
            <span className="strategy-stat-label">Win Rate</span>
          </div>
          <div className="strategy-stat-card">
            <StatCardShimmer />
            <span className="strategy-stat-value">{loading ? '...' : stats.totalTrades}</span>
            <span className="strategy-stat-label">Total Trades</span>
          </div>
          <div className="strategy-stat-card">
            <StatCardShimmer />
            <span className="strategy-stat-value">{loading ? '...' : stats.since}</span>
            <span className="strategy-stat-label">Since</span>
          </div>
          <div className="strategy-stat-card">
            <StatCardShimmer />
            <span className="strategy-stat-value">{loading ? '...' : stats.pnl}</span>
            <span className="strategy-stat-label">Total PnL</span>
          </div>
        </div>

        <div className="strategy-stats-grid strategy-stats-grid-performance">
          <div className="strategy-stat-card stat-card-emphasized stat-card-wins">
            <StatCardShimmer />
            <span className="strategy-performance-value">
              {loading ? '...' : stats.totalWiningTrading}
            </span>
            <span className="strategy-stat-label">
              Wins ({loading ? '...' : `${stats.tradingwinRate}%`})
            </span>
          </div>
          <div className="strategy-stat-card stat-card-emphasized stat-card-losses">
            <StatCardShimmer />
            <span className="strategy-performance-value">
              {loading ? '...' : stats.totalLosestrading}
            </span>
            <span className="strategy-stat-label">
              Losses ({loading ? '...' : `${stats.tradingloseRate}%`})
            </span>
          </div>
          <div className="strategy-stat-card stat-card-emphasized stat-card-streak">
            <StatCardShimmer />
            <span className="strategy-performance-value">
              {loading ? '...' : performance.maxConsecutiveWins}
            </span>
            <span className="strategy-stat-label">Max Consecutive Wins</span>
          </div>
        </div>

        {/* Defined, sourced, dated performance claim (replaces the bare "97%") */}
        <p className="strategy-subtitle">
          {loading
            ? '...'
            : ''}
          {' '}
          {user && isApproved && <Link to="/trading">Full trade log →</Link>}
        </p>
        <p className="strategy-subtitle">Past results do not guarantee future results.</p>
      </section>

      <section className="strategy-section">
        <StrategyChart />
      </section>

      {/* 4. How to use */}
      <section className="strategy-section">
        <h2 className="strategy-section-title text-center">How to Use</h2>
        <div className="strategy-flow">
          {steps.map((item) => (
            <div key={item.step} className="strategy-flow-item">
              <div className="strategy-flow-step">{item.step}</div>
              <div className="strategy-flow-content">
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="guide-links">
          <Link to="/guide">Full instructions and help</Link>
        </p>
      </section>

      {/* 5. Safety, privacy and rights */}
      <SafetySection />

      {/* 6. Get started */}
      <section className="strategy-section text-center">
        <h2 className="strategy-section-title">Ready to Start Trading?</h2>
        <p className="strategy-subtitle">Registering takes about a minute</p>
        <div className="strategy-btn-group">
          {/* Signed out: opens the register form; signed in: My Account */}
          <Link
            to={user ? '/members' : '/login'}
            state={user ? undefined : { mode: 'register' }}
            className="strategy-btn strategy-btn-primary"
          >
            Register for More Info
          </Link>
        </div>
      </section>
    </div>
  );
}

export default Home;
