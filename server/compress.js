// Gzip پاسخ‌های متنی (HTML/CSS/JS/JSON) با zlib داخلی Node — بدون وابستگی
// جدید. دلیل: باندل SPA حدود ۱٫۳۵ مگابایت خام است و بدون فشرده‌سازی روی
// اینترنت کند ایران دیر بالا می‌آمد. مسیرهای long-poll رویدادها مستثنی‌اند
// تا پاسخ زنده معطل بافر نشود.
const zlib = require('zlib');
const { createHash } = require('node:crypto');

const COMPRESSIBLE = /^(text\/|application\/(json|javascript|xml)|image\/svg)/;
const SKIP_PATH = /\/events(\?|$)/;
const MIN_BYTES = 1024;
const MAX_BUFFER = 4 * 1024 * 1024;

// Gzip cache for immutable hashed assets: without it every request
// re-gzipped the SPA bundle/CSS on a shared CPU (main awake slowness).
const gzipCache = new Map();
const GZIP_CACHE_MAX = 64;
function gzipCached(buf, etag) {
  if (!etag) return zlib.gzipSync(buf, { level: 6 });
  // Static weak ETags are based on size/mtime; separate files checked out
  // together may have identical ETags. Key by actual body identity instead.
  const key = createHash('sha256').update(buf).digest('base64url');
  const hit = gzipCache.get(key);
  if (hit) { gzipCache.delete(key); gzipCache.set(key, hit); return hit; }
  const gz = zlib.gzipSync(buf, { level: 6 });
  gzipCache.set(key, gz);
  while (gzipCache.size > GZIP_CACHE_MAX) gzipCache.delete(gzipCache.keys().next().value);
  return gz;
}

function compress() {
  return (req, res, next) => {
    const accept = String(req.headers['accept-encoding'] || '');
    if (!/\bgzip\b/.test(accept) || req.headers.range || SKIP_PATH.test(req.path || req.url || '')) {
      return next();
    }
    const chunks = [];
    let total = 0;
    let passthrough = false;
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    const flushRaw = () => {
      passthrough = true;
      for (const c of chunks) origWrite(c);
      chunks.length = 0;
    };

    res.write = (chunk, encoding, cb) => {
      if (passthrough) return origWrite(chunk, encoding, cb);
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? encoding : undefined);
      chunks.push(buf);
      total += buf.length;
      if (total > MAX_BUFFER) flushRaw();
      if (typeof encoding === 'function') encoding();
      else if (typeof cb === 'function') cb();
      return true;
    };

    res.end = (chunk, encoding, cb) => {
      if (typeof chunk === 'function') { cb = chunk; chunk = null; }
      else if (typeof encoding === 'function') { cb = encoding; encoding = null; }
      if (chunk && !passthrough) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? encoding : undefined);
        chunks.push(buf);
        total += buf.length;
      }
      if (passthrough) return origEnd(chunk && passthrough ? chunk : undefined, cb);

      const type = String(res.getHeader('Content-Type') || '');
      const already = res.getHeader('Content-Encoding');
      const status = res.statusCode || 200;
      if (total < MIN_BYTES || already || status !== 200 || !COMPRESSIBLE.test(type) || /text\/event-stream/.test(type)) {
        for (const c of chunks) origWrite(c);
        return origEnd(cb);
      }
      let gz;
      try {
        gz = gzipCached(Buffer.concat(chunks), res.getHeader('ETag'));
      } catch {
        for (const c of chunks) origWrite(c);
        return origEnd(cb);
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', gz.length);
      const vary = String(res.getHeader('Vary') || '');
      if (!/accept-encoding/i.test(vary)) res.setHeader('Vary', vary ? `${vary}, Accept-Encoding` : 'Accept-Encoding');
      const etag = res.getHeader('ETag');
      if (etag) res.setHeader('ETag', String(etag).replace(/"$/, '-gz"'));
      origWrite(gz);
      return origEnd(cb);
    };
    next();
  };
}

module.exports = { compress };
