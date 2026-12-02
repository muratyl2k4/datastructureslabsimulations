const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { runStudentMain, evaluateSubmission, findJavaBinaries, checkJdkHealth, getQueueStats } = require('./engine/javaRunner');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = __dirname;
const LABS_DIR = path.join(ROOT_DIR, 'labs');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

fs.mkdirSync(LABS_DIR, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.java': 'text/plain; charset=utf-8'
};

// Simple per-IP sliding-window rate limiter for compile/run endpoints (20 req/min)
const rateBuckets = new Map();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_EXEC = Number(process.env.RATE_MAX_EXEC_PER_MIN || 25);

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const list = (rateBuckets.get(ip) || []).filter(ts => now - ts < RATE_WINDOW_MS);
  if (list.length >= RATE_MAX_EXEC) {
    rateBuckets.set(ip, list);
    return false;
  }
  list.push(now);
  rateBuckets.set(ip, list);
  // Periodic cleanup if many IPs visited
  if (rateBuckets.size > 500) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.every(ts => now - ts >= RATE_WINDOW_MS)) rateBuckets.delete(k);
    }
  }
  return true;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Kod dosyası çok büyük (maksimum 256 KB).'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        reject(new Error('Geçersiz JSON isteği'));
      }
    });
    req.on('error', reject);
  });
}

function loadLab(labId) {
  if (!/^[a-zA-Z0-9_-]+$/.test(labId)) return null;
  const labDir = path.join(LABS_DIR, labId);
  const metaPath = path.join(labDir, 'meta.json');
  if (!fs.existsSync(metaPath)) return null;

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const descPath = path.join(labDir, 'description.html');
  const rulesPath = path.join(labDir, 'rules.json');
  const starterPath = path.join(labDir, 'starter', meta.fileName);

  const descriptionHtml = fs.existsSync(descPath) ? fs.readFileSync(descPath, 'utf8') : '';
  const rules = fs.existsSync(rulesPath) ? JSON.parse(fs.readFileSync(rulesPath, 'utf8')) : {};
  const starterCode = fs.existsSync(starterPath) ? fs.readFileSync(starterPath, 'utf8') : '';

  return { labDir, meta, rules, descriptionHtml, starterCode };
}

function listLabs() {
  if (!fs.existsSync(LABS_DIR)) return [];
  const entries = fs.readdirSync(LABS_DIR, { withFileTypes: true });
  const labs = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const loaded = loadLab(e.name);
    if (!loaded) continue;
    labs.push({ ...loaded.meta });
  }
  return labs.sort((a, b) => (a.number || 0) - (b.number || 0));
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method;

  if (method === 'GET' && pathname === '/api/health') {
    const jdk = checkJdkHealth();
    return sendJson(res, 200, { ok: true, jdk, queue: getQueueStats() });
  }

  if (method === 'GET' && pathname === '/api/labs') {
    return sendJson(res, 200, { labs: listLabs() });
  }

  const match = pathname.match(/^\/api\/labs\/([a-zA-Z0-9_-]+)(?:\/([a-zA-Z0-9_-]+))?$/);
  if (!match) {
    return sendJson(res, 404, { error: 'Not found' });
  }

  const labId = match[1];
  const action = match[2] || '';
  const lab = loadLab(labId);
  if (!lab) {
    return sendJson(res, 404, { error: `Lab not found: ${labId}` });
  }

  // GET /api/labs/:id — stateless lab payload (drafts/submissions live per-user in browser localStorage)
  if (method === 'GET' && action === '') {
    return sendJson(res, 200, {
      meta: lab.meta,
      rules: lab.rules,
      descriptionHtml: lab.descriptionHtml,
      starterCode: lab.starterCode
    });
  }

  // GET /api/labs/:id/download — downloads starter LabXX.java
  if (method === 'GET' && action === 'download') {
    const content = lab.starterCode;
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${lab.meta.fileName}"`,
      'Content-Length': Buffer.byteLength(content)
    });
    return res.end(content);
  }

  // POST /api/labs/:id/run — stateless isolated execution of student's main()
  if (method === 'POST' && action === 'run') {
    const ip = getClientIp(req);
    if (!checkRateLimit(ip)) {
      return sendJson(res, 429, { error: 'Çok hızlı istek gönderildi. Lütfen birkaç saniye bekleyip tekrar dene.' });
    }
    const body = await readJsonBody(req);
    const code = typeof body.code === 'string' ? body.code : '';
    const stdin = typeof body.stdin === 'string' ? body.stdin : '';

    const result = await runStudentMain({
      fileName: lab.meta.fileName,
      mainClass: lab.meta.mainClass,
      code,
      stdin
    });
    return sendJson(res, 200, result);
  }

  // POST /api/labs/:id/evaluate — stateless isolated evaluation against unit tests
  if (method === 'POST' && action === 'evaluate') {
    const ip = getClientIp(req);
    if (!checkRateLimit(ip)) {
      return sendJson(res, 429, { error: 'Çok hızlı değerlendirme isteği. Lütfen birkaç saniye bekleyip tekrar dene.' });
    }
    const body = await readJsonBody(req);
    const code = typeof body.code === 'string' ? body.code : '';

    const evalResult = await evaluateSubmission({
      labDir: lab.labDir,
      meta: lab.meta,
      rules: lab.rules,
      code
    });

    const submissionRecord = {
      id: `sub-${Date.now()}`,
      submittedAt: evalResult.evaluatedAt,
      fileName: lab.meta.fileName,
      code,
      ...evalResult
    };
    return sendJson(res, 200, submissionRecord);
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
}

function serveStatic(req, res, urlObj) {
  let reqPath = urlObj.pathname === '/' ? '/index.html' : urlObj.pathname;
  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 Not Found');
  }

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(fullPath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': content.length
  });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
    } else {
      serveStatic(req, res, urlObj);
    }
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, HOST, () => {
  const bins = findJavaBinaries();
  console.log(`\n  CSE201 Data Structures VPL Sandbox running at:`);
  console.log(`  -> http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`  -> JDK detected: ${bins.javac}`);
  console.log(`  -> Mode: Multi-user stateless (per-browser drafts & submissions)\n`);
});
