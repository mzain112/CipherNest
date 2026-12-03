// Blocks connections to private or internal IPs (SSRF protection)



// gateway/safeAgent.js
// SSRF protection at CONNECTION time. Even if a tenant's DNS name points to a public IP
// when saved and to 169.254.169.254 later (DNS rebinding), the connection is refused.
const dns = require('dns');
const https = require('https');
const ipaddr = require('ipaddr.js');

function isBlockedIp(ip) {
  try {
    let addr = ipaddr.parse(ip);
    if (addr.kind() === 'ipv6' && addr.isIPv4MappedAddress()) addr = addr.toIPv4Address();
    return addr.range() !== 'unicast';   // blocks private, loopback, link-local, CGNAT, multicast, reserved...
  } catch {
    return true;                          // unparseable = blocked
  }
}

function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, options, (err, address, family) => {
    if (err) return callback(err);
    const list = Array.isArray(address) ? address : [{ address, family }];
    if (list.length === 0 || list.some((a) => isBlockedIp(a.address))) {
      return callback(new Error('Blocked upstream address'));
    }
    return callback(null, address, family);
  });
}

const upstreamAgent = new https.Agent({ lookup: safeLookup, keepAlive: true, maxSockets: 256 });

// Node skips `lookup` when the hostname is already an IP, so literals must be checked separately.
function isBlockedHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (/^localhost$|\.(localhost|local|internal)$/i.test(host)) return true;
  return ipaddr.isValid(host) && isBlockedIp(host);
}

// Minimal fetch for tenant-supplied URLs (JWKS). Same SSRF protection, no redirects, small responses only.
function safeFetch(url, { headers, signal } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    if (u.protocol !== 'https:' || isBlockedHost(u.hostname)) return reject(new Error('Blocked address'));
    const plainHeaders = headers ? Object.fromEntries(new Headers(headers)) : {};
    const req = https.get(u, { agent: upstreamAgent, headers: plainHeaders, signal }, (res) => {
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > 256 * 1024) req.destroy(new Error('Response too large'));
        else chunks.push(c);
      });
      res.on('end', () => resolve(new Response(Buffer.concat(chunks), { status: res.statusCode })));
      res.on('error', reject);
    });
    req.on('error', reject);
  });
}

module.exports = { upstreamAgent, isBlockedIp, isBlockedHost, safeFetch };
