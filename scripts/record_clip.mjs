#!/usr/bin/env node
/**
 * Vertical 9:16 (1080x1920) gameplay clip recorder for minty.red TikTok/Reels/Shorts.
 * Uses Google Chrome DevTools Protocol (Page.startScreencast) + ffmpeg with zero npm dependencies.
 *
 * Usage:
 *   node scripts/record_clip.mjs --game bearings
 *   node scripts/record_clip.mjs --game flagship --duration 20
 *   node scripts/record_clip.mjs --game orbitdrop --audio path/to/debussy.mp3
 *   node scripts/record_clip.mjs --game bearings --reaction path/to/facecam.mp4
 *
 * Interactive mode (no --duration):
 *   Play in the mobile-sized Chrome window, then press ENTER in the terminal (or close Chrome) to save.
 */

import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';

const CHROME_PATH =
  process.env.CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DEFAULT_PORT = 5173;
const VIEWPORT_WIDTH = 390;
const VIEWPORT_HEIGHT = 844;
const DEVICE_SCALE_FACTOR = 2;

function parseArgs(argv) {
  const opts = {
    game: 'bearings',
    url: null,
    out: null,
    duration: null,
    fps: 30,
    headless: false,
    reaction: null,
    audio: null,
    layout: 'split', // 'split' (top 30% facecam) | 'pip' (bottom-right/top-right rounded bubble)
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else if (arg === '--game' && argv[i + 1]) {
      opts.game = argv[++i];
    } else if (arg === '--url' && argv[i + 1]) {
      opts.url = argv[++i];
    } else if (arg === '--out' && argv[i + 1]) {
      opts.out = argv[++i];
    } else if (arg === '--duration' && argv[i + 1]) {
      opts.duration = Number(argv[++i]);
    } else if (arg === '--fps' && argv[i + 1]) {
      opts.fps = Number(argv[++i]);
    } else if (arg === '--headless') {
      opts.headless = true;
    } else if (arg === '--reaction' && argv[i + 1]) {
      opts.reaction = argv[++i];
    } else if (arg === '--audio' && argv[i + 1]) {
      opts.audio = argv[++i];
    } else if (arg === '--layout' && argv[i + 1]) {
      opts.layout = argv[++i];
    }
  }
  return opts;
}

function printHelp() {
  console.log(`
minty.red Vertical Gameplay Clip Recorder (1080x1920)

Options:
  --game <slug>       Game slug: bearings, flagship, relic, orbitdrop, roots (default: bearings)
  --url <url>         Custom URL override (default: http://localhost:5173/<game>)
  --out <path>        Output MP4 path (default: clips/<game>-<timestamp>.mp4)
  --duration <sec>    Auto-stop after N seconds (omit to stop interactively with ENTER)
  --fps <n>           Output frame rate (default: 30)
  --headless          Run Chrome headless (useful for automated tests)
  --reaction <mp4>    Optional reaction facecam video to composite on top
  --layout <mode>     Reaction layout: 'split' (top 30%) or 'pip' (corner overlay)
  --audio <mp3|wav>   Optional background audio track (e.g. Debussy Arabesque No. 1)
  -h, --help          Show this help
`);
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (err) {
            reject(err);
          }
        });
      })
      .on('error', reject);
  });
}

function isUrlReachable(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureDevServer(targetUrl) {
  const isLocal5173 = targetUrl.startsWith(`http://localhost:${DEFAULT_PORT}`);
  if (!isLocal5173) return null;

  if (await isUrlReachable(`http://localhost:${DEFAULT_PORT}`)) {
    return null;
  }

  console.log(`Starting Vite dev server on port ${DEFAULT_PORT}...`);
  const viteBin = path.resolve('node_modules/.bin/vite');
  const viteProc = spawn(viteBin, ['--port', String(DEFAULT_PORT)], {
    stdio: 'ignore',
    detached: true,
  });
  viteProc.unref();

  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await isUrlReachable(`http://localhost:${DEFAULT_PORT}`)) {
      return viteProc;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  viteProc.kill();
  throw new Error('Timed out waiting for Vite dev server on port 5173.');
}

/**
 * Minimal RFC 6455 WebSocket client for local Chrome DevTools Protocol.
 */
class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = new URL(wsUrl);
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      const socket = net.createConnection({
        host: this.wsUrl.hostname,
        port: Number(this.wsUrl.port),
      });
      this.socket = socket;

      let upgraded = false;
      socket.on('connect', () => {
        const req = [
          `GET ${this.wsUrl.pathname}${this.wsUrl.search} HTTP/1.1`,
          `Host: ${this.wsUrl.host}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '',
          '',
        ].join('\r\n');
        socket.write(req);
      });

      socket.on('data', (chunk) => {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        if (!upgraded) {
          const headerEnd = this.buffer.indexOf('\r\n\r\n');
          if (headerEnd === -1) return;
          const headers = this.buffer.slice(0, headerEnd).toString('utf8');
          if (!headers.startsWith('HTTP/1.1 101')) {
            reject(new Error(`WebSocket upgrade failed:\n${headers}`));
            return;
          }
          this.buffer = this.buffer.slice(headerEnd + 4);
          upgraded = true;
          resolve();
        }
        this._drainFrames();
      });

      socket.on('error', (err) => {
        if (!upgraded) reject(err);
      });
    });
  }

  _drainFrames() {
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        payloadLen = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + payloadLen) return;

      let payload = this.buffer.slice(
        offset + maskLen,
        offset + maskLen + payloadLen
      );
      if (masked) {
        const mask = this.buffer.slice(offset, offset + 4);
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= mask[i % 4];
        }
      }

      this.buffer = this.buffer.slice(offset + maskLen + payloadLen);

      if (opcode === 0x8) {
        this.socket.end();
        return;
      }
      if (opcode === 0x9) {
        this._sendFrame(0x0a, payload);
        continue;
      }
      if (opcode === 0x1) {
        const msg = JSON.parse(payload.toString('utf8'));
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        } else if (msg.method && this.handlers.has(msg.method)) {
          for (const fn of this.handlers.get(msg.method)) {
            fn(msg.params);
          }
        }
      }
    }
  }

  _sendFrame(opcode, dataBuffer) {
    const mask = crypto.randomBytes(4);
    const len = dataBuffer.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    const maskedPayload = Buffer.alloc(len);
    for (let i = 0; i < len; i++) {
      maskedPayload[i] = dataBuffer[i] ^ mask[i % 4];
    }
    this.socket.write(Buffer.concat([header, mask, maskedPayload]));
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const text = JSON.stringify({ id, method, params });
      this._sendFrame(0x1, Buffer.from(text, 'utf8'));
    });
  }

  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }

  close() {
    if (this.socket && !this.socket.destroyed) {
      this.socket.end();
    }
  }
}

async function waitForPageTarget(debugPort) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const targets = await httpGetJson(
        `http://127.0.0.1:${debugPort}/json/list`
      );
      const page = targets.find(
        (t) => t.type === 'page' && t.webSocketDebuggerUrl
      );
      if (page) return page;
    } catch {
      // Chrome still starting
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Timed out waiting for Chrome DevTools target.');
}

function compositeMedia(rawPath, finalPath, opts) {
  const args = ['-y', '-i', rawPath];
  const filterParts = [];
  let videoLabel = '[0:v]';
  let audioMap = null;

  if (opts.reaction) {
    if (!fs.existsSync(opts.reaction)) {
      throw new Error(`Reaction video not found: ${opts.reaction}`);
    }
    args.push('-i', opts.reaction);
    if (opts.layout === 'pip') {
      // Scale reaction to 320px wide, place in top-right corner with 24px margin
      filterParts.push(
        `[1:v]scale=320:-1[react]`,
        `[0:v][react]overlay=W-w-28:120:shortest=1[vout]`
      );
    } else {
      // Split: top 30% (1080x576) reaction facecam, bottom 70% (1080x1344) gameplay
      filterParts.push(
        `[1:v]scale=1080:576:force_original_aspect_ratio=increase,crop=1080:576[react]`,
        `[0:v]scale=1080:1344:force_original_aspect_ratio=decrease,pad=1080:1344:(ow-iw)/2:(oh-ih)/2:black[game]`,
        `[react][game]vstack=inputs=2[vout]`
      );
    }
    videoLabel = '[vout]';
  }

  if (opts.audio) {
    if (!fs.existsSync(opts.audio)) {
      throw new Error(`Audio file not found: ${opts.audio}`);
    }
    const audioIdx = opts.reaction ? 2 : 1;
    args.push('-i', opts.audio);
    audioMap = `${audioIdx}:a`;
  } else if (opts.reaction) {
    audioMap = '1:a?';
  }

  if (filterParts.length > 0) {
    args.push('-filter_complex', filterParts.join(';'));
  }

  args.push('-map', videoLabel);
  if (audioMap) {
    args.push('-map', audioMap, '-c:a', 'aac', '-b:a', '192k', '-shortest');
  }

  args.push(
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    finalPath
  );

  console.log('Compositing final vertical video...');
  const res = spawnSync('ffmpeg', args, { stdio: 'inherit' });
  if (res.status !== 0) {
    throw new Error(`ffmpeg composite failed with status ${res.status}`);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(CHROME_PATH)) {
    throw new Error(`Chrome not found at ${CHROME_PATH}`);
  }

  const targetUrl =
    opts.url || `http://localhost:${DEFAULT_PORT}/${opts.game}`;
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const finalOut =
    opts.out || path.join('clips', `${opts.game}-${timestamp}.mp4`);
  const needsComposite = Boolean(opts.reaction || opts.audio);
  const rawOut = needsComposite
    ? finalOut.replace(/\.mp4$/i, '.raw.mp4')
    : finalOut;

  fs.mkdirSync(path.dirname(finalOut), { recursive: true });

  const viteProc = await ensureDevServer(targetUrl);
  const debugPort = await findFreePort();
  const profileDir = fs.mkdtempSync('/tmp/minty-record-');

  const chromeArgs = [
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    `--window-size=${VIEWPORT_WIDTH + 16},${VIEWPORT_HEIGHT + 40}`,
  ];
  if (opts.headless) {
    chromeArgs.push('--headless=new');
  }
  chromeArgs.push(`--app=${targetUrl}`);

  const chromeProc = spawn(CHROME_PATH, chromeArgs, { stdio: 'ignore' });
  let cdp = null;
  let ffmpegProc = null;

  const cleanup = () => {
    try {
      cdp?.close();
    } catch {}
    try {
      chromeProc.kill();
    } catch {}
    try {
      if (viteProc?.pid) process.kill(-viteProc.pid);
    } catch {}
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {}
  };

  try {
    const target = await waitForPageTarget(debugPort);
    cdp = new CdpClient(target.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: VIEWPORT_WIDTH,
      height: VIEWPORT_HEIGHT,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
      mobile: true,
    });

    // Wait briefly for initial render
    await new Promise((r) => setTimeout(r, 1200));

    ffmpegProc = spawn(
      'ffmpeg',
      [
        '-y',
        '-use_wallclock_as_timestamps',
        '1',
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        '-i',
        '-',
        '-vf',
        `fps=${opts.fps},scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black`,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '18',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        rawOut,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );

    let ffmpegStderr = '';
    ffmpegProc.stderr.on('data', (d) => {
      ffmpegStderr += d.toString();
    });

    let frameCount = 0;
    let stopping = false;

    cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
      if (stopping) return;
      const buf = Buffer.from(data, 'base64');
      if (ffmpegProc.stdin.writable) {
        ffmpegProc.stdin.write(buf);
        frameCount++;
      }
      cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });

    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 92,
      everyNthFrame: 1,
      maxWidth: 1080,
      maxHeight: 1920,
    });

    console.log(`\nRecording ${targetUrl} at 9:16 (1080x1920 @ ${opts.fps}fps)...`);
    if (opts.duration) {
      console.log(`Auto-stopping in ${opts.duration}s...`);
      await new Promise((r) => setTimeout(r, opts.duration * 1000));
    } else {
      console.log('Play in the Chrome window. Press ENTER here (or Ctrl+C) to stop and save.');
      await new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin });
        const done = () => {
          rl.close();
          resolve();
        };
        rl.once('line', done);
        process.once('SIGINT', done);
        chromeProc.once('exit', done);
      });
    }

    stopping = true;
    await cdp.send('Page.stopScreencast').catch(() => {});
    ffmpegProc.stdin.end();

    await new Promise((resolve, reject) => {
      ffmpegProc.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with ${code}:\n${ffmpegStderr}`));
      });
    });

    console.log(`Captured ${frameCount} frames -> ${rawOut}`);

    if (needsComposite) {
      compositeMedia(rawOut, finalOut, opts);
      fs.unlinkSync(rawOut);
    }

    console.log(`\nSaved vertical clip: ${finalOut}`);
  } finally {
    cleanup();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
