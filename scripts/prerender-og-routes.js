// Prerenders static HTML route index files with tailored Open Graph, Twitter cards,
// canonical links, and crawlable semantic fallback content inside #root.
import fs from 'fs';
import path from 'path';
import { HUB_METADATA, GAME_METADATA } from '../src/shared/data/gameMetadata.js';

const distDir = path.resolve('dist');
const templatePath = path.join(distDir, 'index.html');

if (!fs.existsSync(templatePath)) {
  console.error('Error: dist/index.html not found. Run vite build first.');
  process.exit(1);
}

const template = fs.readFileSync(templatePath, 'utf8');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const publicGames = Object.values(GAME_METADATA).filter((g) => g.isPublic);

function buildFallbackRootHtml(meta, isHub = false) {
  const instructionsHtml = (meta.instructions || [])
    .map((step) => `<li>${escapeHtml(step)}</li>`)
    .join('\n          ');

  const tipsHtml = (meta.strategyTips || [])
    .map((tip) => `<li>${escapeHtml(tip)}</li>`)
    .join('\n          ');

  const gameLinksHtml = publicGames
    .map((g) => `<li><a href="${g.path}">${escapeHtml(g.shortTitle)}: ${escapeHtml(g.tagline)}</a> — ${escapeHtml(g.description)}</li>`)
    .join('\n          ');

  const guideLink = isHub ? '/guides.html' : `/guides.html#${escapeHtml(meta.slug)}`;

  return `<div id="root">
      <main style="max-width:720px;margin:0 auto;padding:32px 20px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;background:#07090e;">
        <header style="margin-bottom:20px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;">
          <a href="/" style="color:#38bdf8;font-weight:800;text-decoration:none;margin-right:auto;">Minty.red Arcade</a>
          <a href="/guides.html" style="color:#94a3b8;text-decoration:none;font-size:0.9rem;">Game Guides</a>
          <a href="/about.html" style="color:#94a3b8;text-decoration:none;font-size:0.9rem;">About</a>
          <a href="/contact.html" style="color:#94a3b8;text-decoration:none;font-size:0.9rem;">Contact</a>
        </header>
        <h1 style="font-size:1.75rem;color:#ffffff;margin:0 0 8px;">${escapeHtml(isHub ? HUB_METADATA.shortTitle : meta.title)}</h1>
        <p style="color:#94a3b8;line-height:1.65;margin:0 0 14px;">${escapeHtml(meta.description)}</p>
        ${meta.overview ? `<p style="color:#cbd5e1;line-height:1.65;margin:0 0 18px;">${escapeHtml(meta.overview)}</p>` : ''}
        <section style="margin-bottom:20px;">
          <h2 style="font-size:1.05rem;color:#f8fafc;margin:0 0 8px;">How to Play</h2>
          <ol style="padding-left:20px;color:#cbd5e1;line-height:1.65;">
          ${instructionsHtml}
          </ol>
        </section>
        ${
          tipsHtml
            ? `<section style="margin-bottom:20px;">
          <h2 style="font-size:1.05rem;color:#f8fafc;margin:0 0 8px;">Strategy &amp; Scoring Tips</h2>
          <ul style="padding-left:20px;color:#cbd5e1;line-height:1.65;">
          ${tipsHtml}
          </ul>
          <p style="margin-top:8px;"><a href="${guideLink}" style="color:#38bdf8;">Read the full strategy guide →</a></p>
        </section>`
            : ''
        }
        <section style="margin-bottom:20px;">
          <h2 style="font-size:1.05rem;color:#f8fafc;margin:0 0 8px;">${isHub ? 'Available Daily &amp; Arcade Games' : 'More Games on Minty.red'}</h2>
          <ul style="padding-left:20px;color:#cbd5e1;line-height:1.7;">
          ${gameLinksHtml}
          </ul>
        </section>
        <footer style="border-top:1px solid #1e293b;padding-top:14px;font-size:0.875rem;color:#64748b;display:flex;flex-wrap:wrap;gap:12px;">
          <a href="/" style="color:#38bdf8;">Arcade Hub</a>
          <a href="/guides.html" style="color:#94a3b8;">Game Guides</a>
          <a href="/about.html" style="color:#94a3b8;">About</a>
          <a href="/contact.html" style="color:#94a3b8;">Contact &amp; FAQ</a>
          <a href="/privacy.html" style="color:#94a3b8;">Privacy Policy</a>
          <a href="/terms.html" style="color:#94a3b8;">Terms of Service</a>
        </footer>
      </main>
    </div>`;
}

function applyRouteMeta(baseHtml, { url, pageTitle, description, image, fallbackHtml }) {
  let html = baseHtml;

  html = html.replace(/<title>.*?<\/title>/i, `<title>${escapeHtml(pageTitle)}</title>`);
  html = html.replace(
    /<meta name="description" content=".*?" \/>/i,
    `<meta name="description" content="${escapeHtml(description)}" />`
  );
  html = html.replace(
    /<meta property="og:url" content=".*?" \/>/i,
    `<meta property="og:url" content="${escapeHtml(url)}" />`
  );
  html = html.replace(
    /<meta property="og:title" content=".*?" \/>/i,
    `<meta property="og:title" content="${escapeHtml(pageTitle)}" />`
  );
  html = html.replace(
    /<meta property="og:description" content=".*?" \/>/i,
    `<meta property="og:description" content="${escapeHtml(description)}" />`
  );
  html = html.replace(
    /<meta property="og:image" content=".*?" \/>/i,
    `<meta property="og:image" content="${escapeHtml(image)}" />`
  );
  html = html.replace(
    /<meta name="twitter:title" content=".*?" \/>/i,
    `<meta name="twitter:title" content="${escapeHtml(pageTitle)}" />`
  );
  html = html.replace(
    /<meta name="twitter:description" content=".*?" \/>/i,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`
  );
  html = html.replace(
    /<meta name="twitter:image" content=".*?" \/>/i,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`
  );

  // Inject canonical link before </head>
  html = html.replace(
    /<\/head>/i,
    `  <link rel="canonical" href="${escapeHtml(url)}" />\n  </head>`
  );

  // Inject crawlable semantic fallback content into #root (replaced by React on mount)
  html = html.replace(/<div id="root"><\/div>/i, fallbackHtml);

  return html;
}

console.log('Generating prerendered static HTML routes for crawlers...');

// 1. Update root dist/index.html with canonical + crawlable hub fallback
const hubHtml = applyRouteMeta(template, {
  url: 'https://minty.red/',
  pageTitle: HUB_METADATA.title,
  description: HUB_METADATA.description,
  image: HUB_METADATA.image,
  fallbackHtml: buildFallbackRootHtml(HUB_METADATA, true),
});
fs.writeFileSync(templatePath, hubHtml, 'utf8');
console.log('✓ Updated dist/index.html with canonical & hub fallback');

// 2. Prerender each public game route (plus legacy bearinglock alias)
const routesToPrerender = [
  ...publicGames,
  { ...GAME_METADATA.bearings, slug: 'bearinglock', path: '/bearinglock' },
];

for (const game of routesToPrerender) {
  const gameUrl = `https://minty.red/${game.slug}`;
  const html = applyRouteMeta(template, {
    url: gameUrl,
    pageTitle: `${game.title} | Minty.red`,
    description: game.description,
    image: game.image,
    fallbackHtml: buildFallbackRootHtml(game, false),
  });

  const targetDir = path.join(distDir, game.slug);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf8');
  console.log(`✓ Generated dist/${game.slug}/index.html`);
}

// 3. Ensure dist/images/og has the latest images
const distOgDir = path.join(distDir, 'images', 'og');
fs.mkdirSync(distOgDir, { recursive: true });
const publicOgDir = path.resolve('public', 'images', 'og');
if (fs.existsSync(publicOgDir)) {
  for (const file of fs.readdirSync(publicOgDir)) {
    if (file.endsWith('.png')) {
      fs.copyFileSync(path.join(publicOgDir, file), path.join(distOgDir, file));
    }
  }
  console.log('✓ Synced OG images to dist/images/og');
}

console.log('Static route prerendering complete!');
