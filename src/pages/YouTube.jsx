// ============================================
// YouTube.jsx - YouTube Channel Page (Dynamic Firebase Videos)
// Videos loaded dynamically from Firebase youTubeids array
// First video = featured/main, rest displayed in responsive grid
// ============================================
import React, { useState, useMemo, useEffect } from 'react';
import { useSiteConfig, useOwnerDetails } from '../App';
import Seo from '../components/Seo';
import CoinLoader from '../components/CoinLoader';
import { LoadingImage, LoadingFrame } from '../components/LoadingMedia';

// ============================================
// VIDEO AVAILABILITY CHECK
// YouTube's oEmbed endpoint answers 200 for a playable video and an error
// (400 / 401 / 403 / 404) for one that is deleted, private, blocked or not
// embeddable. If the check itself fails (offline, blocked request), the
// video is kept rather than hidden by mistake.
// ============================================
const availabilityCache = new Map();

const isVideoAvailable = (videoId) => {
  if (!availabilityCache.has(videoId)) {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
    availabilityCache.set(
      videoId,
      fetch(url).then(res => res.ok).catch(() => true)
    );
  }
  return availabilityCache.get(videoId);
};

// ============================================
// VIDEO CARD COMPONENT
// Individual video thumbnail with play overlay
// ============================================
const VideoCard = ({ videoId, index, onPlay }) => {
  const thumbnailUrl = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
  const fallbackUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  const [imgSrc, setImgSrc] = useState(thumbnailUrl);

  return (
    <div className="video-card" onClick={() => onPlay(videoId)}>
      <div className="video-thumbnail">
        <LoadingImage
          src={imgSrc}
          alt={`Video ${index + 1}`}
          onError={() => setImgSrc(fallbackUrl)}
          loading="lazy"
          coinSize={64}
        />
        <div className="play-overlay">
          <span className="play-icon">▶</span>
        </div>
      </div>
      <div className="video-info">
        <span className="video-number">Video #{index + 1}</span>
      </div>
    </div>
  );
};

// ============================================
// VIDEO MODAL COMPONENT
// Fullscreen video player overlay
// ============================================
const VideoModal = ({ videoId, onClose }) => {
  if (!videoId) return null;

  return (
    <div className="video-modal-overlay" onClick={onClose}>
      <div className="video-modal" onClick={e => e.stopPropagation()}>
        <button className="close-modal" onClick={onClose} aria-label="Close video">✕</button>
        <LoadingFrame
          src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`}
          title="YouTube Video"
          frameBorder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    </div>
  );
};

// ============================================
// EMPTY STATE COMPONENT
// Shows when no videos are configured
// ============================================
const EmptyState = ({ channelUrl }) => (
  <div className="youtube-empty-state">
    <h2>No Videos Yet</h2>
    <p>Videos will appear here once they're added to Firebase.</p>
    {channelUrl && (
      <a 
        href={channelUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="youtube-channel-link"
      >
        Visit Channel →
      </a>
    )}
  </div>
);


function YouTube() {
  const [activeVideo, setActiveVideo] = useState(null);
  
  // Get data from Firebase
  const { loading: configLoading } = useSiteConfig();
  const { social, youTubeids, loading: ownerLoading } = useOwnerDetails();

  // Only videos that YouTube reports as available (null = still checking)
  const [availableIds, setAvailableIds] = useState(null);

  useEffect(() => {
    if (ownerLoading) return undefined;
    const ids = (youTubeids || []).filter(Boolean);
    let cancelled = false;
    Promise.all(ids.map(isVideoAvailable)).then(results => {
      if (!cancelled) setAvailableIds(ids.filter((_, i) => results[i]));
    });
    return () => { cancelled = true; };
  }, [youTubeids, ownerLoading]);

  const loading = configLoading || ownerLoading || availableIds === null;

  // YouTube channel URL from Firebase
  const YOUTUBE_CHANNEL = social.youtube || 'https://www.youtube.com/@Oferwv';

  // Memoize video processing to prevent unnecessary recalculations
  const { featuredVideo, gridVideos } = useMemo(() => {
    if (!availableIds || availableIds.length === 0) {
      return { featuredVideo: null, gridVideos: [] };
    }

    // First available video is the featured/main video
    const featured = availableIds[0];
    // Rest of the videos go into the grid
    const grid = availableIds.slice(1);

    return { featuredVideo: featured, gridVideos: grid };
  }, [availableIds]);

  // Show loading state
  if (loading) {
    return (
      <div className="page youtube-page">
        <Seo
          title="YouTube Videos"
          description="Watch trading insights, market analysis and tutorials from 97% Gold on YouTube."
          path="/youtube"
        />
        <CoinLoader label="Loading videos…" size={120} />
      </div>
    );
  }

  // Show empty state if no videos
  if (!featuredVideo && gridVideos.length === 0) {
    return (
      <div className="page youtube-page">
        <Seo
          title="YouTube Videos"
          description="Watch trading insights, market analysis and tutorials from 97% Gold on YouTube."
          path="/youtube"
        />
        <EmptyState channelUrl={YOUTUBE_CHANNEL} />
      </div>
    );
  }

  return (
    <div className="page youtube-page">
      <Seo
        title="YouTube Videos"
        description="Watch trading insights, market analysis and tutorials from 97% Gold on YouTube."
        path="/youtube"
      />

      {/* Page Header */}
      <section className="youtube-header">
      <h1 className="strategy-main-title get-in-touch-title get-in-touch-title--shimmer">
          <span className="get-in-touch-shimmer">          <span className="youtube-icon"></span>

          Video Gallery
          </span>
        </h1>
        <p className="strategy-subtitle">Watch trading insights, analysis & tutorials</p>
      </section>

      {/* Featured Video - First video from youTubeids array */}
      {featuredVideo && (
        <section className="section youtube-featured-section">
          <div className="youtube-featured-label">
            <span className="featured-badge">⭐ Featured</span>
          </div>
          <div className="featured-video-container">
            <div className="featured-video-wrapper">
              <LoadingFrame
                src={`https://www.youtube.com/embed/${featuredVideo}?rel=0`}
                title="Featured Video"
                frameBorder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </section>
      )}

      {/* Video Grid - Remaining videos from youTubeids array */}
      {gridVideos.length > 0 && (
        <section className="section youtube-grid-section">

          <div className="video-grid youtube-dynamic-grid">
            {gridVideos.map((videoId, index) => (
              <VideoCard 
                key={videoId}
                videoId={videoId}
                index={index}
                onPlay={setActiveVideo}
              />
            ))}
          </div>
        </section>
      )}

      {/* Subscribe CTA */}
      <section className="section youtube-cta-section">
        <div className="card subscribe-cta-card">
          <h2 className="subscribe-cta-title">🔔 Never Miss an Update!</h2>
          <p className="subscribe-cta-text">
                    <p className="strategy-subtitle">Watch trading insights, analysis & tutorial

            Subscribe to get the latest trading signals, market analysis, and educational content.
            s</p>
          </p>
          <a
            href={`${YOUTUBE_CHANNEL}?sub_confirmation=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="subscribe-btn"
            style={{ textDecoration: 'none' }}
          >
            <span className="subscribe-icon">▶</span>
            Subscribe Now
          </a>
        </div>
      </section>

      {/* Video Modal */}
      <VideoModal 
        videoId={activeVideo}
        onClose={() => setActiveVideo(null)}
      />

    </div>
  );
}

export default YouTube;
