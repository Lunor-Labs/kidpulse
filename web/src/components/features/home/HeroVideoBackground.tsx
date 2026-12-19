'use client';

import { useEffect, useRef } from 'react';

/**
 * Silent looping background for the home hero. Render it once, as the first
 * child of the hero section and outside the slides, so it keeps playing when
 * the slide changes. The section needs `relative isolate overflow-hidden`.
 * Visitors who ask for reduced motion see the still image instead.
 */
export function HeroVideoBackground() {
  const videoRef = useRef<HTMLVideoElement>(null);

  // React leaves `muted` out of server-rendered HTML, and browsers refuse to
  // autoplay a video that is not muted, so mute it and start it here as well.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    video.muted = true;
    video.play()?.catch(() => {
      /* autoplay blocked (e.g. low power mode): the still image stays */
    });
  }, []);

  return (
    <div className="kp-hero-bg" aria-hidden="true">
      <video ref={videoRef} autoPlay muted loop playsInline preload="metadata" tabIndex={-1}>
        <source src="/hero/kidpulse-hero-desktop.mp4" type="video/mp4" media="(min-width: 768px)" />
        <source src="/hero/kidpulse-hero-mobile.mp4" type="video/mp4" />
      </video>
      <style>{`
        .kp-hero-bg {
          position: absolute; inset: 0; z-index: -1; pointer-events: none;
          background: #FFF4E2 url(/hero/kidpulse-hero-mobile.jpg) center / cover no-repeat;
        }
        .kp-hero-bg video { width: 100%; height: 100%; object-fit: cover; object-position: center; display: block; }
        @media (min-width: 768px) {
          .kp-hero-bg { background-image: url(/hero/kidpulse-hero-desktop.jpg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .kp-hero-bg video { display: none; }
        }
      `}</style>
    </div>
  );
}
