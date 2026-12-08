import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { map } from 'rxjs';
import { API_URL } from '../config';

export type OrgStatus = 'pending' | 'active' | 'suspended';
export type ItemStatus = 'active' | 'disabled';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type PolicyType = 'API_KEY' | 'RATE_LIMIT' | 'IP_ALLOWLIST' | 'JWT_AUTH' | 'ACCESS_RULES' | 'HTTPS_ONLY';
export type Decision = 'allowed' | 'denied' | 'rate_limited' | 'error';

export interface Organization {
  id: number; name: string; slug: string; status: OrgStatus; contactEmail: string; createdAt: string;
  admins: { id: number; name: string; email: string; role: string; lastLoginAt: string | null }[];
  urls: string[]; endpoints: NewEndpoint[]; requests24h: number; blocked24h: number;
}

export interface NewEndpoint { method: HttpMethod; path: string }
export interface NewApi { baseUrl: string; endpoints: NewEndpoint[] }

export interface Service {
  id: number; name: string; baseUrl: string; description: string | null; timeoutMs: number; status: ItemStatus;
}

export interface Endpoint {
  id: number; serviceId: number; method: HttpMethod; gatewayPath: string; upstreamPath: string;
  status: ItemStatus; policyIds: number[];
}

export interface AccessRule { role: string; effect: 'ALLOW' | 'DENY' }

export interface PolicyConfig {
  limit?: number; windowSeconds?: number; keyBy?: 'api_key' | 'ip';
  cidrs?: string[];
  jwksUrl?: string; issuer?: string; audience?: string; algorithm?: string; roleClaim?: string;
}

export interface Policy {
  id: number; name: string; policyType: PolicyType; configuration: PolicyConfig; status: ItemStatus;
  rules: AccessRule[]; endpointCount: number;
}

export interface ApiKey {
  id: number; keyPrefix: string; expiresAt: string | null; lastUsedAt: string | null; revokedAt: string | null; createdAt: string;
}

export interface Consumer {
  id: number; name: string; description: string | null; status: 'active' | 'suspended' | 'revoked'; keys: ApiKey[];
}

export interface OverviewData {
  services: number; endpoints: number; policies: number; keys: number; unprotected: number; configVersion: number;
  requests: { total: number; allowed: number; blocked: number; errors: number; avgLatencyMs: number | null };
  hourly: { time: string; total: number; blocked: number }[];
  topRoutes: { method: HttpMethod; path: string; requests: number }[];
}

export interface RequestLog {
  id: number; requestId: string; createdAt: string; method: string; path: string; statusCode: number;
  decision: Decision; denyReason: string | null; latencyMs: number | null; clientIp: string | null;
  organizationId: number | null; consumerId: number | null;
  /** The real error message. Only sent to the super admin. */
  errorDetail?: string | null;
  /** Null when there was none, or when it has been deleted since */
  organization: { name: string; slug: string } | null; route: { gatewayPath: string } | null; consumer: { name: string } | null;
}

export interface SecurityEvent {
  id: number; createdAt: string; eventType: string; severity: 'low' | 'medium' | 'high' | 'critical';
  ip: string | null; details: { path?: string } | null;
  organizationId: number | null; organization: { name: string; slug: string } | null;
}

/** Turns an API error into a sentence for the user. */
export function errorText(err: unknown): string {
  if (!(err instanceof HttpErrorResponse)) return 'Something went wrong. Please try again.';
  if (err.status === 0) return 'Cannot reach the gateway. Check that it is running.';
  return err.error?.message || 'Something went wrong. Please try again.';
}

@Injectable({ providedIn: 'root' })
export class GatewayApi {
  private http = inject(HttpClient);
  private sa = `${API_URL}/superadmin`;
  private ca = `${API_URL}/clientadmin`;

  // ---- Super admin ----
  organizations() {
    return this.http.get<{ organizations: Organization[] }>(`${this.sa}/organizations`).pipe(map((r) => r.organizations));
  }
  createOrganization(data: { name: string; slug: string; contactEmail: string; adminName: string; adminEmail: string } & NewApi) {
    return this.http.post<{ inviteLink: string }>(`${this.sa}/organizations`, data);
  }
  updateOrganization(id: number, data: Partial<Pick<Organization, 'name' | 'contactEmail' | 'status'>>) {
    return this.http.patch(`${this.sa}/organizations/${id}`, data);
  }
  deleteOrganization(id: number) {
    return this.http.delete(`${this.sa}/organizations/${id}`);
  }
  addEndpoints(orgId: number, data: NewApi) {
    return this.http.post(`${this.sa}/organizations/${orgId}/endpoints`, data);
  }
  addAdmin(orgId: number, data: { name: string; email: string }) {
    return this.http.post<{ inviteLink: string }>(`${this.sa}/organizations/${orgId}/admins`, data);
  }
  reinviteAdmin(orgId: number, userId: number) {
    return this.http.post<{ inviteLink: string }>(`${this.sa}/organizations/${orgId}/admins/${userId}/invite`, {});
  }

  // ---- Client admin ----
  overview() {
    return this.http.get<OverviewData>(`${this.ca}/overview`);
  }
  /** Latest traffic of the user's own company, or of every company for the super admin. */
  activity(decision: Decision | '', allCompanies = false) {
    return this.http.get<{ events: SecurityEvent[]; requests: RequestLog[] }>(`${allCompanies ? this.sa : this.ca}/activity`, {
      params: decision ? { decision } : {},
    });
  }

  settings() {
    return this.http.get<{ allowedOrigins: string[] }>(`${this.ca}/settings`);
  }
  saveSettings(data: { allowedOrigins: string[] }) {
    return this.http.patch<{ allowedOrigins: string[] }>(`${this.ca}/settings`, data);
  }

  services() {
    return this.http.get<{ services: Service[] }>(`${this.ca}/services`).pipe(map((r) => r.services));
  }
  saveService(id: number | null, data: Partial<Service>) {
    return this.save(`${this.ca}/services`, id, data);
  }
  deleteService(id: number) {
    return this.http.delete(`${this.ca}/services/${id}`);
  }

  endpoints() {
    return this.http.get<{ routes: Endpoint[] }>(`${this.ca}/routes`).pipe(map((r) => r.routes));
  }
  saveEndpoint(id: number | null, data: Partial<Endpoint>) {
    return this.save(`${this.ca}/routes`, id, data);
  }
  deleteEndpoint(id: number) {
    return this.http.delete(`${this.ca}/routes/${id}`);
  }

  policies() {
    return this.http.get<{ policies: Policy[] }>(`${this.ca}/policies`).pipe(map((r) => r.policies));
  }
  savePolicy(id: number | null, data: Partial<Policy>) {
    return this.save(`${this.ca}/policies`, id, data);
  }
  deletePolicy(id: number) {
    return this.http.delete(`${this.ca}/policies/${id}`);
  }

  consumers() {
    return this.http.get<{ consumers: Consumer[] }>(`${this.ca}/consumers`).pipe(map((r) => r.consumers));
  }
  saveConsumer(id: number | null, data: Partial<Consumer>) {
    return this.save(`${this.ca}/consumers`, id, data);
  }
  createKey(consumerId: number, expiresInDays: number | null) {
    return this.http.post<{ plainKey: string }>(`${this.ca}/consumers/${consumerId}/keys`, { expiresInDays });
  }
  revokeKey(id: number) {
    return this.http.delete(`${this.ca}/keys/${id}`);
  }

  private save(url: string, id: number | null, data: object) {
    return id === null ? this.http.post(url, data) : this.http.patch(`${url}/${id}`, data);
  }
}
