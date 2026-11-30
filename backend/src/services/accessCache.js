// services/accessCache.js
const { RoleAccess } = require('../models');

let cache = new Map();   // role -> [{ prefix, methods }]
let loadedAt = 0;
const TTL_MS = 60 * 1000;

async function load() {
  const rows = await RoleAccess.findAll({ raw: true });
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.role)) map.set(r.role, []);
    map.get(r.role).push({
      prefix: r.pathPrefix,
      methods: r.methods === '*' ? '*' : r.methods.split(',').map((m) => m.trim().toUpperCase()),
    });
  }
  cache = map;
  loadedAt = Date.now();
}

exports.getRules = async (role) => {
  if (Date.now() - loadedAt > TTL_MS) await load();
  return cache.get(role) || [];
};

exports.invalidate = () => { loadedAt = 0; };  // call after any rule change