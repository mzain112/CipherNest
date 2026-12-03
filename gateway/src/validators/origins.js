const AppError = require('../utils/AppError');

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

// Turns user input into exact browser origins: "https://App.example.com/" -> "https://app.example.com"
exports.cleanOrigins = (input) => {
  if (!Array.isArray(input) || input.length > 50) throw new AppError('Add at most 50 website addresses.', 422);

  return [...new Set(input.map((value) => {
    const fail = (why) => { throw new AppError(`"${String(value).slice(0, 80)}" ${why}`, 422); };
    let u;
    try { u = new URL(typeof value === 'string' ? value.trim() : ''); } catch { return fail('is not a full address like https://app.example.com.'); }
    if (u.hostname.includes('*')) fail('uses a wildcard. List each website separately.');
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL_HOSTS.includes(u.hostname))) fail('must start with https:// (http:// works only for localhost).');
    if (u.pathname !== '/' || u.search || u.hash || u.username || u.password) fail('must be only the website address, without a path.');
    return u.origin;
  }))];
};
