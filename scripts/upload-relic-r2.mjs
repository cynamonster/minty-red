#!/usr/bin/env node
/**
 * Concurrent Cloudflare R2 uploader for R.E.L.I.C. WebP assets.
 * Uploads .relic-assets-staging/relic/*.webp -> r2://<BUCKET>/relic/<id>.webp
 * with immutable 1-year Cache-Control headers.
 *
 * Usage:
 *   node scripts/upload-relic-r2.mjs [bucketName=minty-assets] [--force]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const WRANGLER_BIN = fs.existsSync('/opt/homebrew/bin/wrangler')
  ? '/opt/homebrew/bin/wrangler'
  : 'wrangler';

const BUCKET = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'minty-assets';
const FORCE = process.argv.includes('--force');
const CONCURRENCY = 6;

const STAGING_DIR = path.resolve('.relic-assets-staging/relic');
const MANIFEST_PATH = path.resolve('.relic-assets-staging/.r2-uploaded.json');

function loadManifest() {
  if (FORCE || !fs.existsSync(MANIFEST_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function saveManifest(m) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(m, null, 2) + '\n', 'utf8');
}

async function main() {
  if (!fs.existsSync(STAGING_DIR)) {
    console.error(`Error: ${STAGING_DIR} does not exist. Run "node scripts/build-relic-dataset.mjs" first.`);
    process.exit(1);
  }

  const files = fs.readdirSync(STAGING_DIR).filter((f) => f.endsWith('.webp')).sort();
  if (files.length === 0) {
    console.error('No .webp files found in staging directory.');
    process.exit(1);
  }

  const manifest = loadManifest();
  const queue = files.filter((file) => {
    const stat = fs.statSync(path.join(STAGING_DIR, file));
    return manifest[file] !== stat.size;
  });

  console.log(`R2 Upload Target: ${BUCKET}/relic/* (${queue.length} to upload, ${files.length - queue.length} already synced)`);
  if (queue.length === 0) {
    console.log('✓ All WebP assets already uploaded to R2.');
    return;
  }

  let completed = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < queue.length) {
      const file = queue[cursor++];
      const localPath = path.join(STAGING_DIR, file);
      const r2Key = `${BUCKET}/relic/${file}`;
      const size = fs.statSync(localPath).size;

      try {
        await execFileAsync(WRANGLER_BIN, [
          'r2',
          'object',
          'put',
          r2Key,
          '--file',
          localPath,
          '--content-type',
          'image/webp',
          '--cache-control',
          'public, max-age=31536000, immutable',
          '--remote',
        ]);
        manifest[file] = size;
        completed++;
        if (completed % 25 === 0 || completed === queue.length) {
          saveManifest(manifest);
          console.log(`  Uploaded ${completed}/${queue.length}...`);
        }
      } catch (err) {
        failed++;
        console.error(`  ✗ Failed ${file}: ${err.stderr || err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  saveManifest(manifest);

  console.log(`\nR2 Upload finished: ${completed} succeeded, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
