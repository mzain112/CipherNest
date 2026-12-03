import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Decision, GatewayApi, RequestLog, SecurityEvent, errorText } from '../../services/gateway-api';

const REASONS: Record<string, string> = {
  invalid_key: 'Invalid or missing API key',
  rate_limited: 'Rate limit exceeded',
  ip_blocked: 'IP address not allowed',
  https_required: 'Not using HTTPS',
  jwt_missing: 'No login token',
  jwt_ERR_JWT_EXPIRED: 'Login token expired',
  rule_denied: 'Role is denied',
  no_matching_allow: 'Role is not allowed',
  cors_origin: 'Website is not in your allowed list',
  no_route: 'Endpoint does not exist',
  bad_param: 'Suspicious path parameter',
  internal_error: 'Gateway error',
};

@Component({
  selector: 'app-activity',
  imports: [DatePipe],
  templateUrl: './activity.html',
})
export class Activity {
  private api = inject(GatewayApi);
  protected filters: { value: Decision | ''; label: string }[] = [
    { value: '', label: 'All' },
    { value: 'allowed', label: 'Allowed' },
    { value: 'denied', label: 'Blocked' },
    { value: 'rate_limited', label: 'Rate limited' },
    { value: 'error', label: 'Errors' },
  ];
  protected labels: Record<Decision, string> = { allowed: 'Allowed', denied: 'Blocked', rate_limited: 'Rate limited', error: 'Error' };

  protected filter = signal<Decision | ''>('');
  protected requests = signal<RequestLog[]>([]);
  protected events = signal<SecurityEvent[]>([]);
  protected loading = signal(true);
  protected error = signal('');

  constructor() {
    this.load();
  }

  protected load(filter = this.filter()) {
    this.filter.set(filter);
    this.error.set('');
    this.api.activity(filter).subscribe({
      next: ({ requests, events }) => {
        if (filter !== this.filter()) return;   // a newer filter was chosen meanwhile
        this.requests.set(requests);
        this.events.set(events);
        this.loading.set(false);
      },
      error: (err) => { this.error.set(errorText(err)); this.loading.set(false); },
    });
  }

  protected reason(code: string | null): string {
    if (!code) return '';
    if (REASONS[code]) return REASONS[code];
    if (code.startsWith('jwt_')) return 'Invalid login token';
    if (code.startsWith('upstream_')) return 'Your backend did not respond';
    return code;
  }
}
