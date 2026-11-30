/** Typed mock data. Replace with real API calls later (see gateway.api.ts). */
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';
export type FindingStatus = 'Open' | 'Triaged' | 'Fixing';
export type Area = 'Payments' | 'Auth' | 'Webhooks' | 'GraphQL';

export interface Finding {
  id: string; title: string; endpoint: string; severity: Severity;
  ageHours: number; status: FindingStatus; area: Area;
}


const f = (title: string, endpoint: string, severity: Severity, ageHours: number, status: FindingStatus, area: Area, i: number): Finding =>
  ({ id: `F-${1000 + i}`, title, endpoint, severity, ageHours, status, area });



export const FINDINGS: Finding[] = [
  f('Broken object-level authorization', '/api/v2/payments', 'Critical', 2, 'Open', 'Payments', 1),
  f('Unmasked SSN in response', '/api/v1/users/export', 'Critical', 5, 'Open', 'Auth', 2),
  f('Webhook signature not checked', '/api/v1/webhooks/paypal', 'Critical', 8, 'Triaged', 'Webhooks', 3),
  f('JWT audience not validated', '/api/v2/tokens', 'High', 20, 'Open', 'Auth', 4),
  f('Legacy auth bypass (TLS 1.1)', '/internal/legacy-auth', 'High', 26, 'Triaged', 'Auth', 5),
  f('Stripe webhook replay possible', '/api/v1/webhooks/stripe', 'High', 30, 'Open', 'Webhooks', 6),
  f('GraphQL introspection enabled', '/graphql/admin', 'High', 50, 'Fixing', 'GraphQL', 7),
  f('GraphQL depth limit missing', '/graphql/public', 'Medium', 60, 'Open', 'GraphQL', 8),
  f('Missing rate limit on login', '/api/v2/auth/login', 'Medium', 72, 'Triaged', 'Auth', 9),
  f('Verbose error stack traces', '/api/v2/ledger/balance', 'Medium', 96, 'Fixing', 'Payments', 10),
  f('Outdated CORS allow-list', '/api/v1/partners', 'Low', 144, 'Open', 'Payments', 11),
  f('Deprecated API version exposed', '/api/v0/accounts', 'Low', 200, 'Fixing', 'Payments', 12),
];

export interface Kpi { label: string; value: string; note: string; tone: 'danger' | 'ok' | 'muted' | 'link'; spark: number[]; stroke: string }
export const KPIS: Kpi[] = [
  { label: 'Open Findings', value: String(FINDINGS.length), note: '+4 today', tone: 'danger', spark: [22, 20, 23, 19, 21, 17, 19], stroke: '#4f9bf5' },
  { label: 'Critical', value: String(FINDINGS.filter(x => x.severity === 'Critical').length), note: '+2 in Prod', tone: 'danger', spark: [2, 3, 3, 4, 4, 5, 6], stroke: '#ef5b5b' },
  { label: 'Mean Time to Fix', value: '3.2d', note: '-0.6d vs last wk', tone: 'link', spark: [5, 4.6, 4.4, 4, 3.8, 3.5, 3.2], stroke: '#4f9bf5' },
  { label: 'Active Threats', value: '7', note: '3 blocked · 4 watching', tone: 'muted', spark: [3, 5, 4, 6, 5, 7, 7], stroke: '#0f1b3d' },
];

export const THREAT_ACTIVITY = {
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  detected: [9, 12, 8, 15, 11, 17, 13],
  blocked: [7, 10, 6, 11, 9, 12, 10],
};

// ---- API Gateway (matches the gateway.ts typed API layer in the spec) ----
export interface TopRoute { method: 'GET' | 'POST'; path: string; requests: string }
export interface GatewayHealth {
  status: 'Healthy' | 'Degraded' | 'Down'; activeServices: number; activeRoutes: number;
  configVersion: string; lastPublished: string; draftChanges: number;
}
export interface GatewayStat { label: string; value: string; note: string; tone: 'ok' | 'danger' | 'muted' }
export interface ChecklistItem { label: string; done: boolean; action?: string }

export const GATEWAY = {
  health: { status: 'Healthy', activeServices: 6, activeRoutes: 24, configVersion: 'v42', lastPublished: '2h ago · Elena', draftChanges: 3 } as GatewayHealth,
  stats: [
    { label: 'Requests (24h)', value: '1.28M', note: '+4.2% vs yesterday', tone: 'ok' },
    { label: 'Error rate', value: '0.42%', note: '-0.08% vs yesterday', tone: 'ok' },
    { label: 'p95 latency', value: '184 ms', note: '+12 ms vs yesterday', tone: 'danger' },
    { label: 'Blocked requests', value: '3,914', note: '312 in the last hour', tone: 'muted' },
  ] as GatewayStat[],
  topRoutes: [
    { method: 'POST', path: '/v1/payments/refund', requests: '312k' },
    { method: 'GET', path: '/v2/users/{id}', requests: '268k' },
    { method: 'POST', path: '/v1/auth/token', requests: '204k' },
    { method: 'GET', path: '/v2/ledger/balance', requests: '176k' },
    { method: 'POST', path: '/v1/webhooks/stripe', requests: '91k' },
  ] as TopRoute[],
  checklist: [
    { label: 'Add service', done: true },
    { label: 'Create route', done: true },
    { label: 'Create API key', done: false, action: 'Create key' },
    { label: 'Send test request', done: false },
    { label: 'Connect domain', done: false },
  ] as ChecklistItem[],
  curl: 'curl -X GET \\\n  https://acme.gw.shieldgate.io/v2/users/42 \\\n  -H "x-api-key: sg_live_ab12••••••••" \\\n  -H "accept: application/json"',
};

/** Deterministic sample series for the traffic chart. */
export function trafficSeries(range: '24h' | '7d' | '30d'): { requests: number[]; blocked: number[]; labels: string[] } {
  const n = range === '24h' ? 24 : range === '7d' ? 7 : 30;
  const requests = Array.from({ length: n }, (_, i) => Math.round(26 + 16 * Math.sin(i / 3.2) + 9 * Math.sin(i / 1.3) + i * 0.4));
  const blocked = Array.from({ length: n }, (_, i) => Math.round(2 + 1.5 * Math.sin(i / 2)));
  const labels = range === '24h' ? ['00:00', '06:00', '12:00', '18:00', 'Now'] : range === '7d' ? ['6d ago', '4d', '2d', 'Yesterday', 'Today'] : ['30d ago', '22d', '15d', '7d', 'Today'];
  return { requests, blocked, labels };
}
