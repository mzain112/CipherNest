import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { GATEWAY_URL } from '../../config';
import { AuthService } from '../../services/auth';
import { Endpoint, GatewayApi, HttpMethod, Policy, Service, errorText } from '../../services/gateway-api';
import { POLICY_LABELS } from '../policies/policy-types';

const PATH = /^\/[A-Za-z0-9\-._~/:]*$/;

@Component({
  selector: 'app-endpoints',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './endpoints.html',
})
export class Endpoints {
  private api = inject(GatewayApi);
  private auth = inject(AuthService);
  protected canEdit = this.auth.canEdit;
  protected publicBase = computed(() => `${GATEWAY_URL}/${this.auth.user()?.organization?.slug ?? ''}`);
  protected methods: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  protected typeLabels = POLICY_LABELS;

  protected endpoints = signal<Endpoint[]>([]);
  protected services = signal<Service[]>([]);
  protected policies = signal<Policy[]>([]);
  protected loading = signal(true);
  protected error = signal('');
  protected formError = signal('');
  protected saving = signal(false);
  /** undefined = closed, null = new, otherwise the endpoint being edited */
  protected editing = signal<Endpoint | null | undefined>(undefined);
  protected selected = signal<ReadonlySet<number>>(new Set());

  private serviceById = computed(() => new Map(this.services().map((s) => [s.id, s])));
  private policyById = computed(() => new Map(this.policies().map((p) => [p.id, p])));

  protected rows = computed(() =>
    this.endpoints().map((e) => {
      const policies = e.policyIds.map((id) => this.policyById().get(id)).filter((p) => p !== undefined);
      return {
        endpoint: e,
        service: this.serviceById().get(e.serviceId),
        policies,
        unprotected: !policies.some((p) => p.status === 'active'),
      };
    }),
  );

  /** Role rules read the role from a verified token, so without a JWT policy they block everyone. */
  protected rulesWithoutJwt = computed(() => {
    const types = new Set([...this.selected()].map((id) => this.policyById().get(id)?.policyType));
    return types.has('ACCESS_RULES') && !types.has('JWT_AUTH');
  });

  protected form = inject(FormBuilder).nonNullable.group({
    serviceId: [0, Validators.min(1)],
    method: ['GET' as HttpMethod],
    gatewayPath: ['', [Validators.required, Validators.pattern(PATH)]],
    upstreamPath: ['', [Validators.required, Validators.pattern(PATH)]],
  });

  constructor() {
    this.load();
  }

  protected load() {
    forkJoin([this.api.endpoints(), this.api.services(), this.api.policies()]).subscribe({
      next: ([endpoints, services, policies]) => {
        this.endpoints.set(endpoints);
        this.services.set(services);
        this.policies.set(policies);
        this.loading.set(false);
      },
      error: (err) => { this.error.set(errorText(err)); this.loading.set(false); },
    });
  }

  protected open(e: Endpoint | null) {
    this.form.reset(e
      ? { serviceId: e.serviceId, method: e.method, gatewayPath: e.gatewayPath, upstreamPath: e.upstreamPath }
      : { serviceId: this.services()[0]?.id ?? 0 });
    this.selected.set(new Set(e?.policyIds));
    this.formError.set('');
    this.editing.set(e);
  }

  /** Most backends use the same path, so copy it until the user types a different one. */
  protected copyPath() {
    const { gatewayPath, upstreamPath } = this.form.controls;
    if (!this.editing() && !upstreamPath.dirty) upstreamPath.setValue(gatewayPath.value);
  }

  protected togglePolicy(id: number) {
    this.selected.update((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  protected save() {
    if (this.form.invalid) return this.formError.set('Choose a service and enter both paths. Paths start with / and can contain parameters like :id.');
    this.saving.set(true);
    this.api.saveEndpoint(this.editing()?.id ?? null, { ...this.form.getRawValue(), policyIds: [...this.selected()] }).subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.load(); },
      error: (err) => { this.saving.set(false); this.formError.set(errorText(err)); },
    });
  }

  protected toggle(e: Endpoint) {
    this.run(this.api.saveEndpoint(e.id, { status: e.status === 'active' ? 'disabled' : 'active' }));
  }

  protected remove(e: Endpoint) {
    if (confirm(`Delete ${e.method} ${e.gatewayPath}? Requests to it will be refused.`)) this.run(this.api.deleteEndpoint(e.id));
  }

  private run(request: ReturnType<GatewayApi['deleteEndpoint']>) {
    this.error.set('');
    request.subscribe({ next: () => this.load(), error: (err) => this.error.set(errorText(err)) });
  }
}
