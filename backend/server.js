// backend/server.js
require('dotenv').config();
const express = require('express');
const multer = require('multer');
const unzipper = require('unzipper');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const AWS = require('aws-sdk');

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ dest: 'uploads/' });

AWS.config.update({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION
});

const s3 = new AWS.S3();

function getContentType(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.html') return 'text/html';
  if (ext === '.css') return 'text/css';
  if (ext === '.js') return 'application/javascript';
  if (ext === '.json') return 'application/json';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.webp') return 'image/webp';
  return 'binary/octet-stream';
}

/**
 * Upload directory recursively to S3 using forward-slash keys.
 * localDir: local folder to upload
 * s3Prefix: prefix used for relative path building (internal recursion)
 * bucketPrefix: top-level prefix inside bucket where files will be placed (must include trailing slash if needed)
 */
async function uploadDirToS3(localDir, s3Prefix = '', bucketPrefix = '') {
  const entries = fs.readdirSync(localDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(localDir, entry.name);
    if (entry.isDirectory()) {
      await uploadDirToS3(fullPath, `${s3Prefix}${entry.name}/`, bucketPrefix);
    } else {
      const body = fs.readFileSync(fullPath);
      const relativeKey = `${s3Prefix}${entry.name}`.split(path.sep).join('/');
      const Key = `${bucketPrefix}${relativeKey}`; // final S3 key
      await s3.putObject({
        Bucket: process.env.S3_BUCKET,
        Key,
        Body: body,
        ContentType: getContentType(fullPath)
      }).promise();
    }
  }
}

// ---------- Validation helpers ----------
const serverIndicators = [
  "server.js", "app.js", "index.js", "manage.py",
  "wsgi.py", ".php", "package.json"
];
const serverDeps = ["express", "koa", "hapi", "fastify", "restify"];

// walk directory and return relative paths (using forward slashes)
function walkDir(dir, base = "") {
  const list = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const p = path.join(dir, e.name);
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) {
      list.push(...walkDir(p, rel));
    } else {
      list.push(rel.split(path.sep).join('/'));
    }
  }
  return list;
}

/**
 * analyzeExtracted(extractDir)
 * Returns: { ok: boolean, uploadSubpath: string, reason?: string, details?: object }
 */
function analyzeExtracted(extractDir) {
  const files = walkDir(extractDir);
  const lowered = files.map(f => f.toLowerCase());

  // 1) index.html at root?
  if (lowered.includes('index.html')) {
    return { ok: true, uploadSubpath: '' };
  }

  // 2) common build directories
  const common = ['build/index.html', 'dist/index.html', 'public/index.html', 'www/index.html'];
  for (const p of common) {
    if (lowered.includes(p)) {
      const folder = p.split('/')[0];
      return { ok: true, uploadSubpath: `${folder}/` };
    }
  }

  // 3) package.json detection
  const pkgPaths = files.filter(f => f.toLowerCase().endsWith('package.json'));
  if (pkgPaths.length > 0) {
    try {
      const pkgRaw = fs.readFileSync(path.join(extractDir, pkgPaths[0]), 'utf8');
      const pkg = JSON.parse(pkgRaw);
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };

      // React source likely: ask to upload build
      if (deps['react'] || deps['react-dom']) {
        return {
          ok: false,
          reason: 'Detected React source (package.json includes react). Please run `npm run build` and upload the build/ folder or a ZIP that contains index.html at root.',
          details: { pkgPath: pkgPaths[0] }
        };
      }

      for (const sd of serverDeps) {
        if (deps[sd]) {
          return {
            ok: false,
            reason: `Detected server-side dependency (${sd}). This service only supports static sites. Provide static build output.`,
            details: { pkgPath: pkgPaths[0], dependency: sd }
          };
        }
      }
    } catch (e) {
      return {
        ok: false,
        reason: 'Found package.json but could not parse it. If this is static output, ensure index.html is present at root or upload the build folder.',
        details: { pkgPath: pkgPaths[0], error: e.message }
      };
    }
  }

  // 4) any HTML anywhere?
  const htmlFiles = lowered.filter(f => f.endsWith('.html'));
  if (htmlFiles.length === 0) {
    const images = lowered.filter(f => /\.(png|jpe?g|gif|svg|webp)$/i.test(f));
    if (images.length > 0) {
      return {
        ok: false,
        reason: 'No HTML files found in the ZIP — it looks like an images-only archive. Upload a site ZIP containing index.html or a build/ folder.'
      };
    }
    return {
      ok: false,
      reason: 'No HTML files found. Please upload a site ZIP that contains index.html at root or a build/ folder with index.html.'
    };
  }

  // 5) fallback: pick the shallowest index.html if present anywhere
  const idxFiles = files.filter(f => f.toLowerCase().endsWith('index.html'));
  if (idxFiles.length) {
    idxFiles.sort((a,b) => a.split('/').length - b.split('/').length);
    const chosen = idxFiles[0];
    const folder = chosen.includes('/') ? chosen.split('/').slice(0,-1).join('/') + '/' : '';
    return { ok: true, uploadSubpath: folder };
  }

  return { ok: false, reason: 'Could not find index.html. Please upload a correct static site ZIP.' };
}

// ---------- S3 utility helpers (with pagination) ----------
async function listAllKeys(bucket, prefix) {
  const all = [];
  let token = null;
  do {
    const params = { Bucket: bucket, Prefix: prefix };
    if (token) params.ContinuationToken = token;
    const res = await s3.listObjectsV2(params).promise();
    if (res && res.Contents) {
      all.push(...res.Contents);
    }
    token = res.IsTruncated ? res.NextContinuationToken : null;
  } while (token);
  return all;
}

async function emptyS3Prefix(bucket, prefix) {
  const items = await listAllKeys(bucket, prefix);
  if (!items.length) return;
  // delete in batches of 1000 (S3 limit)
  const chunkSize = 1000;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize).map(obj => ({ Key: obj.Key }));
    await s3.deleteObjects({ Bucket: bucket, Delete: { Objects: chunk } }).promise();
  }
}

async function copyPrefix(bucket, fromPrefix, toPrefix) {
  const items = await listAllKeys(bucket, fromPrefix);
  for (const obj of items) {
    const relativeKey = obj.Key.substring(fromPrefix.length);
    const targetKey = `${toPrefix}${relativeKey}`.split(path.sep).join('/');
    // Use COPY to preserve metadata where possible
    await s3.copyObject({
      Bucket: bucket,
      CopySource: `${bucket}/${encodeURIComponent(obj.Key)}`,
      Key: targetKey,
      MetadataDirective: 'COPY'
    }).promise();
  }
}

function sanitizeName(name) {
  return (name || 'default-site')
    .toString()
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-]/g, '')
    .replace(/\-+/g, '-')
    .replace(/^\-+|\-+$/g, '');
}

// ---------- Upload endpoint ----------
app.post('/api/upload', upload.single('site'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded (field name must be "site")' });

    const zipPath = req.file.path;
    const extractDir = path.join('uploads', `extract_${Date.now()}`);
    fs.mkdirSync(extractDir, { recursive: true });

    // unzip
    await fs.createReadStream(zipPath)
      .pipe(unzipper.Extract({ path: extractDir }))
      .promise();

    // validate extracted files to find upload subpath
    const analysis = analyzeExtracted(extractDir);
    if (!analysis.ok) {
      // cleanup local files
      try { fs.rmSync(zipPath, { force: true }); } catch(e){}
      try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch(e){}
      return res.status(400).json({ error: analysis.reason, details: analysis.details || null });
    }

    // pick the directory to upload (e.g., '' root, or 'build/')
    const uploadBaseDir = path.join(extractDir, analysis.uploadSubpath);

    // create unique deploy prefix
    const deployPrefix = `deploys/deploy-${Date.now()}/`; // trailing slash

    // upload files from uploadBaseDir into deployPrefix
    await uploadDirToS3(uploadBaseDir, '', deployPrefix);

    // determine stable site name (from form field 'name' if provided)
    const requestedName = (req.body && req.body.name) ? req.body.name : null;
    const safeName = sanitizeName(requestedName) || `site-${Date.now()}`;
    const livePrefix = `sites/${safeName}/`;

    // clean previous stable site and copy new files
    try {
      await emptyS3Prefix(process.env.S3_BUCKET, livePrefix);
    } catch (err) {
      console.warn('Warning: could not fully empty live prefix', err && err.message);
    }

    try {
      // copy from deployPrefix -> livePrefix
      await copyPrefix(process.env.S3_BUCKET, deployPrefix, livePrefix);
    } catch (err) {
      console.error('Error copying deploy to live prefix:', err && err.message);
      // not fatal - keep deploy version available
    }

    // cleanup local files
    try { fs.rmSync(zipPath, { force: true }); } catch(e){}
    try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch(e){}

    const versionedUrl = `http://${process.env.S3_BUCKET}.s3-website.${process.env.AWS_REGION}.amazonaws.com/${deployPrefix}index.html`.replace(/\\/g, '/');
    const stableUrl = `http://${process.env.S3_BUCKET}.s3-website.${process.env.AWS_REGION}.amazonaws.com/${livePrefix}index.html`.replace(/\\/g, '/');

    return res.json({
      message: 'Deployed successfully!',
      url: stableUrl,           // stable URL (use this for teachers)
      versionedUrl
    });
  } catch (err) {
    console.error('Upload error:', err);
    return res.status(500).json({ error: err.message || 'Upload failed' });
  }
});

// health endpoint
app.get('/api/ping', (_, res) => res.send('ok'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log('Backend running on http://localhost:' + PORT));
