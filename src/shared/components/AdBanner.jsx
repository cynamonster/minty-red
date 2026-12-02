import React, { useState, useEffect, useRef } from 'react';
import { useArcadePass } from '../context/ArcadePassContext';
import {
  ADSENSE_CLIENT_ID,
  getAdSlot,
  getHouseAd,
  isPlaceholderSlot,
} from '../ads/adConfig';
import {
  loadAdSenseScript,
  pushAdSense,
  isAdSenseBlocked,
} from '../ads/adLoader';
import { isDevSite, shouldHideAds } from '../utils/environment';
import { trackAdEvent } from '../analytics/analyticsService';
import {
  Swords,
  Orbit,
  Clock,
  Zap,
  GamepadDirectional,
  Gamepad2,
  ExternalLink,
  Sparkles,
  Flag,
  Anchor,
  Compass,
  PersonStanding,
  RotateCcwClock,
  BookOpen,
} from 'lucide-react';

const ICON_MAP = {
  Swords,
  Orbit,
  Clock,
  Zap,
  Gamepad2,
  Compass,
  GamepadDirectional,
  Anchor,
  Flag,
  PersonStanding,
  RotateCcwClock,
  BookOpen,
};

export function AdBanner({
  game = 'default',
  format = 'banner',
  className = '',
  onSelectGame,
}) {
  const { isPassHolder } = useArcadePass();
  if (isPassHolder || shouldHideAds()) {
    return null;
  }

  const [adSenseReady, setAdSenseReady] = useState(false);
  const [adSenseFailed, setAdSenseFailed] = useState(false);
  const [houseAd] = useState(() => getHouseAd(game));
  const adRef = useRef(null);
  const insRef = useRef(null);
  const pushedRef = useRef(false);

  const slotId = getAdSlot(game);
  const isDev = isDevSite();
  const isPlaceholder = isPlaceholderSlot(slotId);
  const canAttemptAdSense = Boolean(
    ADSENSE_CLIENT_ID && !isDev && !isPlaceholder && !adSenseFailed && !isAdSenseBlocked()
  );

  useEffect(() => {
    let isMounted = true;

    if (!canAttemptAdSense) {
      return;
    }

    loadAdSenseScript(ADSENSE_CLIENT_ID).then((success) => {
      if (isMounted && success) {
        setAdSenseReady(true);
        trackAdEvent('ad_slot_attempt', { game, format });
        // Wait for DOM layout then push
        requestAnimationFrame(() => {
          if (!pushedRef.current) {
            pushAdSense();
            pushedRef.current = true;
          }
        });
      } else if (isMounted) {
        trackAdEvent('ad_slot_fallback', { game, format, reason: 'script_blocked' });
        setAdSenseFailed(true);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [canAttemptAdSense, game, format]);

  // Monitor AdSense status to gracefully fallback to house ad if unfilled
  useEffect(() => {
    if (!adSenseReady || !insRef.current) return;

    const ins = insRef.current;

    // Check if AdSense already set status to unfilled or filled
    const initialStatus = ins.getAttribute('data-ad-status');
    if (initialStatus === 'unfilled') {
      trackAdEvent('ad_slot_fallback', { game, format, reason: 'unfilled' });
      setAdSenseFailed(true);
      return;
    } else if (initialStatus === 'filled') {
      trackAdEvent('ad_slot_filled', { game, format });
    }

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.attributeName === 'data-ad-status') {
          const status = ins.getAttribute('data-ad-status');
          if (status === 'unfilled') {
            trackAdEvent('ad_slot_fallback', { game, format, reason: 'unfilled' });
            setAdSenseFailed(true);
          } else if (status === 'filled') {
            trackAdEvent('ad_slot_filled', { game, format });
          }
        }
      }
    });

    observer.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });

    // Safety timeout: wait 6.0s on mobile networks before falling back to house ad
    const timer = setTimeout(() => {
      const status = ins.getAttribute('data-ad-status');
      if (status === 'unfilled' || (!ins.querySelector('iframe') && status !== 'filled')) {
        trackAdEvent('ad_slot_fallback', { game, format, reason: 'timeout' });
        setAdSenseFailed(true);
      }
    }, 6000);

    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [adSenseReady, game, format]);

  const handleHouseAdClick = (e) => {
    if (!houseAd) return;
    trackAdEvent('ad_house_click', { from_game: game, to_game: houseAd.gameSlug });
    if (onSelectGame && houseAd.gameSlug) {
      e.preventDefault();
      onSelectGame(houseAd.gameSlug);
    } else if (houseAd.gameSlug) {
      window.location.href = `/${houseAd.gameSlug}`;
    }
  };

  const IconComponent = houseAd && ICON_MAP[houseAd.icon] ? ICON_MAP[houseAd.icon] : Sparkles;

  const isRectangle = format === 'rectangle';
  const isSkyscraper = format === 'skyscraper';

  // Real Google AdSense Banner / Responsive Rectangle / Desktop Skyscraper
  if (canAttemptAdSense && adSenseReady && !adSenseFailed) {
    if (isSkyscraper) {
      return (
        <aside
          aria-label="Advertisement"
          className={`w-[168px] flex flex-col items-center justify-center overflow-hidden rounded-2xl bg-slate-950/80 border border-slate-800/80 p-1 shadow-md font-sans normal-case text-left tracking-normal [font-variant:normal] ${className}`}
          style={{ fontVariant: 'normal' }}
        >
          <div className="w-full flex items-center justify-between px-1.5 pb-1 text-[8px] font-mono text-slate-500 uppercase tracking-widest select-none">
            <span>Sponsored</span>
            <span className="text-[8px] text-slate-600">Ad</span>
          </div>
          <div className="w-[160px] min-h-[600px] flex justify-center overflow-hidden" ref={adRef}>
            <ins
              ref={insRef}
              className="adsbygoogle"
              style={{ display: 'inline-block', width: '160px', height: '600px' }}
              data-ad-client={ADSENSE_CLIENT_ID}
              data-ad-slot={slotId}
              data-ad-format="vertical"
            />
          </div>
        </aside>
      );
    }

    return (
      <aside
        aria-label="Advertisement"
        className={`w-full max-w-md mx-auto my-1 flex flex-col items-center justify-center overflow-hidden rounded-2xl bg-slate-950/80 border border-slate-800/80 p-1.5 shadow-md font-sans normal-case text-left tracking-normal [font-variant:normal] ${className}`}
        style={{ fontVariant: 'normal' }}
      >
        <div className="w-full flex items-center justify-between px-2 pb-1 text-[9px] font-mono text-slate-500 uppercase tracking-widest select-none">
          <span>Sponsored</span>
          <span className="text-[8px] text-slate-600">Ad</span>
        </div>
        <div
          className={`w-full flex justify-center overflow-hidden ${isRectangle ? 'min-h-[250px]' : 'min-h-[50px]'}`}
          ref={adRef}
        >
          <ins
            ref={insRef}
            className="adsbygoogle"
            style={
              isRectangle
                ? { display: 'block', minWidth: '300px', width: '100%', minHeight: '250px' }
                : { display: 'block', minWidth: '300px', width: '100%', height: '50px' }
            }
            data-ad-client={ADSENSE_CLIENT_ID}
            data-ad-slot={slotId}
            data-ad-format={isRectangle ? 'rectangle' : format === 'fluid' ? 'fluid' : 'horizontal'}
            data-full-width-responsive="true"
          />
        </div>
      </aside>
    );
  }

  // Never render duplicate horizontal house-ad cards inside desktop vertical skyscraper rails
  if (isSkyscraper || !houseAd) {
    return null;
  }

  // Graceful Arcade House Ad & Sponsor Banner (Fallback / Dev / AdBlocked / Unfilled)
  return (
    <aside
      aria-label="Arcade Sponsor Banner"
      className={`w-full max-w-md mx-auto my-1 flex flex-col justify-center overflow-hidden rounded-2xl bg-gradient-to-r ${houseAd.bgGradient} border ${houseAd.borderColor} p-2 shadow-lg backdrop-blur select-none transition-all hover:border-slate-600 active:scale-[0.99] font-sans normal-case text-left tracking-normal [font-variant:normal] ${className}`}
      style={{ fontVariant: 'normal' }}
      onClick={handleHouseAdClick}
    >
      <div className="flex items-center justify-between gap-2 cursor-pointer font-sans normal-case text-left tracking-normal [font-variant:normal]">
        {/* Left: Icon & Game Info */}
        <div className="flex items-center gap-2.5 min-w-0 font-sans">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border border-white/10 shadow-inner"
            style={{ backgroundColor: `${houseAd.accentColor}20`, color: houseAd.accentColor }}
          >
            <IconComponent className="w-4 h-4" />
          </div>

          <div className="min-w-0 flex flex-col font-sans">
            <span className="text-xs font-black text-white truncate font-sans tracking-tight normal-case">
              {houseAd.title}
            </span>
            <p className="text-[10px] text-slate-300 truncate font-medium font-sans normal-case">
              {houseAd.tagline}
            </p>
          </div>
        </div>

        {/* Right: CTA & Sponsored Label */}
        <div className="flex flex-col items-end shrink-0 font-sans">
          <button
            type="button"
            className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-slate-950 uppercase tracking-wider flex items-center gap-1 shadow transition-all active:scale-95 font-sans"
            style={{ backgroundColor: houseAd.accentColor }}
          >
            <span className="font-sans">{houseAd.cta}</span>
            <ExternalLink className="w-2.5 h-2.5 stroke-[2.5]" />
          </button>
          <span className="text-[8px] font-mono text-slate-400 uppercase tracking-wider pt-0.5">
            free on Minty.Red
          </span>
        </div>
      </div>
    </aside>
  );
}

export default AdBanner;
