// In-memory rate limiting


// gateway/rateLimiter.js
// Fixed-window counter in memory. Fine for ONE gateway instance.
// For several instances, replace hit() with Redis INCR + EXPIRE.



const buckets = new Map();   // key -> { count, resetAt }

function hit(key, limit, windowSeconds) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowSeconds * 1000 };
    buckets.set(key, b);
  }
  b.count += 1;
  return {
    allowed: b.count <= limit,
    remaining: Math.max(limit - b.count, 0),
    retryAfter: Math.ceil((b.resetAt - now) / 1000),
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}, 30000).unref();

module.exports = { hit };
