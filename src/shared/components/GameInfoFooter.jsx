import React from 'react';
import { getRouteMetadata, GAME_METADATA } from '../data/gameMetadata';
import { PUBLIC_GAMES } from '../utils/environment';

function inferSlug(title) {
  if (!title || typeof title !== 'string') return '';
  const lower = title.toLowerCase();
  if (lower.includes('orbitdrop')) return 'orbitdrop';
  if (lower.includes('bearing')) return 'bearings';
  if (lower.includes('flagship')) return 'flagship';
  if (lower.includes('relic')) return 'relic';
  if (lower.includes('roots')) return 'roots';
  if (lower.includes('ethnos')) return 'ethnos';
  if (lower.includes('metro')) return 'metro';
  return '';
}

export function GameInfoFooter({ gameSlug, title, theme = 'default', onHome, onSelectGame }) {
  const resolvedSlug = gameSlug || inferSlug(title) || (typeof window !== 'undefined' ? window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase() : '');
  const meta = getRouteMetadata(resolvedSlug);

  if (!meta || meta.slug === 'hub') {
    return null;
  }

  const isObsidian = theme === 'obsidian';
  const isCartographic = theme === 'cartographic';

  const cardClass = isObsidian
    ? 'bg-[#13110e]/90 border-[#d4af37]/20 text-[#d8d0c3]'
    : isCartographic
    ? 'bg-[#0d1b2a]/90 border-[#243b55] text-[#d9e2ec]'
    : 'bg-slate-950/70 border-slate-800/80 text-slate-300';

  const mutedClass = isObsidian
    ? 'text-[#a89f91]'
    : isCartographic
    ? 'text-[#8da9c4]'
    : 'text-slate-400';

  const linkClass = isObsidian
    ? 'text-[#e5c470] hover:underline'
    : isCartographic
    ? 'text-[#e76f51] hover:underline'
    : 'text-sky-400 hover:text-sky-300 hover:underline';

  const otherGames = PUBLIC_GAMES.filter((slug) => slug !== meta.slug).map((slug) => GAME_METADATA[slug]).filter(Boolean);

  const handleLinkClick = (e, targetSlug) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (targetSlug === 'hub' && typeof onHome === 'function') {
      e.preventDefault();
      onHome();
    } else if (targetSlug !== 'hub' && typeof onSelectGame === 'function') {
      e.preventDefault();
      onSelectGame(targetSlug);
    }
  };

  return (
    <section
      aria-label={`About ${meta.shortTitle}`}
      className={`mt-6 rounded-2xl border p-4 text-left space-y-3 font-sans ${cardClass}`}
    >
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-white">
          About {meta.shortTitle}
        </h2>
        <p className={`mt-1 text-xs leading-relaxed ${mutedClass}`}>
          {meta.description}
        </p>
      </div>

      {Array.isArray(meta.instructions) && meta.instructions.length > 0 && (
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-white">
            How to Play
          </h3>
          <ol className={`mt-1 space-y-1 text-[11px] leading-relaxed list-decimal list-inside ${mutedClass}`}>
            {meta.instructions.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      <nav
        aria-label="Minty.red Game Navigation"
        className="pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]"
      >
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, 'hub')}
          className={`font-semibold ${linkClass}`}
        >
          Arcade Hub
        </a>
        {otherGames.map((g) => (
          <a
            key={g.slug}
            href={g.path}
            onClick={(e) => handleLinkClick(e, g.slug)}
            className={mutedClass + ' hover:text-white transition-colors'}
          >
            {g.shortTitle}
          </a>
        ))}
        <a href="/privacy.html" className={mutedClass + ' hover:text-white transition-colors'}>
          Privacy
        </a>
        <a href="/terms.html" className={mutedClass + ' hover:text-white transition-colors'}>
          Terms
        </a>
      </nav>
    </section>
  );
}

export default GameInfoFooter;
