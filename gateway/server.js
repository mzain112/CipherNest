

// gateway/server.js  - the data plane. Run separately from the management API.
require('dotenv').config();
const express = require('express');
const db = require('./src/models');
const store = require('./configStore');
const gatewayHandler = require('./proxyHandler');
const cors = require('cors');
const apiRouter = require('./src/routes');


const app = express();
app.disable('x-powered-by');

// Set to the number of proxies in front (1 if Nginx/ALB sits in front). `false` = use socket IP directly.
// Wrong value = spoofable client IP = broken IP allowlists and rate limits.
app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : false);

app.get('/__health', (req, res) => res.json({ status: 'ok' }));

// Admin API (login, organizations, endpoints, policies). It parses JSON inside its own router.
// "api" is a reserved slug, so this can never clash with a customer's /{slug}/... traffic.
// Only our own dashboard may call it from a browser; customer traffic uses each company's own list (corsPolicy.js).
app.use('/api', cors({ origin: process.env.CLIENT_URL || 'http://localhost:4200', credentials: true }), apiRouter);


// IMPORTANT: no express.json()/bodyParser on this path. The proxy must stream the raw body.
app.use(gatewayHandler);




const PORT = process.env.GATEWAY_PORT || 8080;

(async () => {
  if (!process.env.JWT_ACCESS_SECRET) throw new Error('JWT_ACCESS_SECRET is not set in .env');
  await db.sequelize.authenticate();
  const columns = await db.sequelize.getQueryInterface().describeTable('organizations');
  const logColumns = await db.sequelize.getQueryInterface().describeTable('request_logs');
  if (!columns.allowedOrigins || !logColumns.errorDetail) console.error('\n[!] The database is out of date. Run: npm run setup\n');
  store.startPolling(Number(process.env.CONFIG_POLL_MS) || 5000);
  const server = app.listen(PORT, () => console.log(`CipherNest gateway listening on :${PORT}`));
  server.headersTimeout = 20_000;
  server.requestTimeout = 60_000;
})().catch((e) => { console.error('Gateway failed to start:', e); process.exit(1); });




