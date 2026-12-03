import { Policy, PolicyType } from '../../services/gateway-api';

export const POLICY_TYPES: { type: PolicyType; label: string; help: string }[] = [
  { type: 'API_KEY', label: 'API key', help: 'Callers must send a valid key in the x-api-key header.' },
  { type: 'RATE_LIMIT', label: 'Rate limit', help: 'Limits how many requests a caller can make in a time window.' },
  { type: 'JWT_AUTH', label: 'JWT login', help: "Checks the login token your own system gave to the end user." },
  { type: 'ACCESS_RULES', label: 'Role rules', help: "Allows or denies by the role in the user's token. Use it together with JWT login." },
  { type: 'IP_ALLOWLIST', label: 'IP allowlist', help: 'Only the listed IP addresses can call the endpoint.' },
  { type: 'HTTPS_ONLY', label: 'HTTPS only', help: 'Refuses requests that are not encrypted.' },
];

export const POLICY_LABELS = Object.fromEntries(POLICY_TYPES.map((t) => [t.type, t.label])) as Record<PolicyType, string>;

export function describePolicy(p: Policy): string {
  const c = p.configuration;
  switch (p.policyType) {
    case 'RATE_LIMIT': return `${c.limit} requests per ${c.windowSeconds}s, counted by ${c.keyBy === 'ip' ? 'IP address' : 'API key'}`;
    case 'IP_ALLOWLIST': return (c.cidrs ?? []).join(', ');
    case 'JWT_AUTH': return `Issuer ${c.issuer}, audience ${c.audience}`;
    case 'ACCESS_RULES': return p.rules.map((r) => `${r.effect === 'ALLOW' ? 'Allow' : 'Deny'} ${r.role}`).join(', ');
    case 'API_KEY': return 'Requires a valid x-api-key header';
    case 'HTTPS_ONLY': return 'Requires an encrypted connection';
  }
}
