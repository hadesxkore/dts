/**
 * Small security helpers (no extra dependencies):
 *  - getJwtSecret(): the JWT signing secret, never a guessable default
 *  - clientIp(req): the caller's IP behind the hosting proxy
 *  - createRateLimiter(): in-memory fixed-window limiter
 *  - securityHeaders: basic hardening headers
 *  - stripMongoOperators: removes "$..." / dotted keys from body, query and params
 */
const crypto = require('crypto');

/* ---------- JWT secret ---------- */
let generatedSecret = null;

function getJwtSecret() {
  const fromEnv = String(process.env.JWT_SECRET || '').trim();
  if (fromEnv) return fromEnv;
  // A hard-coded fallback would let anyone forge an admin token. Without a
  // configured secret, use a random one: tokens then last until the next restart.
  if (!generatedSecret) {
    generatedSecret = crypto.randomBytes(48).toString('hex');
    console.warn(
      'WARNING: JWT_SECRET is not set. Using a random secret; everyone will be logged out when the server restarts. Set JWT_SECRET in the environment.'
    );
  }
  return generatedSecret;
}

/* ---------- client IP ---------- */
function clientIp(req) {
  // Behind the hosting proxy, the right-most X-Forwarded-For entry is the client
  // IP the proxy saw (entries further left can be forged by the client).
  const xff = String(req.headers['x-forwarded-for'] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return xff.length ? xff[xff.length - 1] : req.ip || req.socket?.remoteAddress || 'unknown';
}

/* ---------- rate limiter ---------- */
/**
 * @param {object} opts
 * @param {number} opts.windowMs
 * @param {number} opts.max                requests allowed per key per window
 * @param {(req) => string} [opts.key]     defaults to the client IP
 * @param {string} [opts.message]
 * @param {boolean} [opts.countOnly]       if true, the middleware only checks; call limiter.hit(req) to count
 */
function createRateLimiter({ windowMs, max, key = clientIp, message = 'Too many requests. Please try again later.', countOnly = false }) {
  const hits = new Map();

  const sweep = (now) => {
    if (hits.size < 10000) return;
    for (const [k, v] of hits) if (now - v.start > windowMs) hits.delete(k);
  };

  const entryFor = (k, now) => {
    let entry = hits.get(k);
    if (!entry || now - entry.start > windowMs) {
      entry = { start: now, count: 0 };
      hits.set(k, entry);
    }
    return entry;
  };

  const middleware = (req, res, next) => {
    const now = Date.now();
    sweep(now);
    const k = key(req);
    const entry = entryFor(k, now);
    if (!countOnly) entry.count += 1;
    // countOnly: `count` failures were already recorded, so block at `max`.
    if (countOnly ? entry.count >= max : entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.start + windowMs - now) / 1000)));
      return res.status(429).json({ message });
    }
    next();
  };

  middleware.hit = (req) => {
    const now = Date.now();
    entryFor(key(req), now).count += 1;
  };
  middleware.reset = (req) => {
    hits.delete(key(req));
  };

  return middleware;
}

/* ---------- headers ---------- */
function securityHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
  if (process.env.NODE_ENV === 'production') {
    res.set('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
}

/* ---------- NoSQL operator injection ---------- */
function clean(value, depth = 0) {
  if (depth > 20 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) value[i] = clean(value[i], depth + 1);
    return value;
  }
  for (const k of Object.keys(value)) {
    if (k.startsWith('$') || k.includes('.') || k === '__proto__' || k === 'constructor' || k === 'prototype') {
      delete value[k];
    } else {
      value[k] = clean(value[k], depth + 1);
    }
  }
  return value;
}

/** Removes keys such as {"$ne": ...} or {"a.b": ...} so request data cannot become query operators. */
function stripMongoOperators(req, res, next) {
  if (req.body && typeof req.body === 'object') clean(req.body);
  if (req.params && typeof req.params === 'object') clean(req.params);
  if (req.query && typeof req.query === 'object') clean(req.query);
  next();
}

module.exports = { getJwtSecret, clientIp, createRateLimiter, securityHeaders, stripMongoOperators };
