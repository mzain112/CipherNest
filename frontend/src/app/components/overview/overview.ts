import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { GATEWAY_URL } from '../../config';
import { AuthService } from '../../services/auth';
import { GatewayApi, OverviewData, errorText } from '../../services/gateway-api';

@Component({
  imports: [RouterLink, DatePipe, DecimalPipe],
  selector: 'app-overview',
  styleUrl: './overview.less',
  templateUrl: './overview.html',
})
export class Overview {
  private api = inject(GatewayApi);
  private slug = inject(AuthService).user()?.organization?.slug ?? '';
  protected publicBase = `${GATEWAY_URL}/${this.slug}`;

  protected data = signal<OverviewData | null>(null);
  protected error = signal('');

  protected stats = computed(() => {
    const d = this.data();
    if (!d) return [];
    return [
      { label: 'Requests (24h)', value: d.requests.total, unit: '' },
      { label: 'Blocked (24h)', value: d.requests.blocked, unit: '' },
      { label: 'Errors (24h)', value: d.requests.errors, unit: '' },
      { label: 'Average response time', value: d.requests.avgLatencyMs, unit: ' ms' },
    ];
  });

  protected steps = computed(() => {
    const d = this.data();
    if (!d) return [];
    return [
      { label: 'Add your backend as a service', link: '../services', done: d.services > 0 },
      { label: 'Create a security policy', link: '../policies', done: d.policies > 0 },
      { label: 'Add an endpoint', link: '../endpoints', done: d.endpoints > 0 },
      { label: 'Create an API key for your app', link: '../consumers', done: d.keys > 0 },
      { label: 'Send your first request', link: '../activity', done: d.requests.total > 0 },
    ];
  });
  protected setupDone = computed(() => this.steps().every((s) => s.done));

  protected peak = computed(() => Math.max(1, ...(this.data()?.hourly ?? []).map((h) => h.total)));

  constructor() {
    this.load();
  }

  protected load() {
    this.error.set('');
    this.api.overview().subscribe({
      next: (d) => this.data.set(d),
      error: (err) => this.error.set(errorText(err)),
    });
  }
}
