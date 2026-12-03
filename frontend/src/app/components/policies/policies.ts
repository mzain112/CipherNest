import { Component, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth';
import { AccessRule, GatewayApi, Policy, PolicyConfig, PolicyType, errorText } from '../../services/gateway-api';
import { POLICY_LABELS, POLICY_TYPES, describePolicy } from './policy-types';

@Component({
  selector: 'app-policies',
  imports: [ReactiveFormsModule],
  templateUrl: './policies.html',
})
export class Policies {
  private api = inject(GatewayApi);
  private fb = inject(FormBuilder).nonNullable;
  protected canEdit = inject(AuthService).canEdit;
  protected types = POLICY_TYPES;
  protected typeLabels = POLICY_LABELS;
  protected describe = describePolicy;
  protected algorithms = ['RS256', 'RS384', 'RS512', 'ES256', 'ES384', 'ES512', 'PS256', 'PS384', 'PS512'];

  protected policies = signal<Policy[]>([]);
  protected loading = signal(true);
  protected error = signal('');
  protected formError = signal('');
  protected saving = signal(false);
  /** undefined = closed, null = new, otherwise the policy being edited */
  protected editing = signal<Policy | null | undefined>(undefined);
  protected type = signal<PolicyType>('API_KEY');

  protected form = this.fb.group({
    name: [''],
    limit: [100],
    windowSeconds: [60],
    keyBy: ['api_key' as 'api_key' | 'ip'],
    cidrs: [''],
    jwksUrl: [''],
    issuer: [''],
    audience: [''],
    algorithm: ['RS256'],
    roleClaim: ['role'],
    rules: this.fb.array([this.ruleGroup()]),
  });

  constructor() {
    this.load();
  }

  protected get rules(): FormArray {
    return this.form.controls.rules;
  }

  protected load() {
    this.api.policies().subscribe({
      next: (p) => { this.policies.set(p); this.loading.set(false); },
      error: (err) => { this.error.set(errorText(err)); this.loading.set(false); },
    });
  }

  protected open(policy: Policy | null) {
    this.form.reset();
    this.rules.clear();
    (policy?.rules.length ? policy.rules : [undefined]).forEach((r) => this.addRule(r));
    if (policy) {
      const { cidrs, ...config } = policy.configuration;
      this.form.patchValue({ ...config, name: policy.name, cidrs: (cidrs ?? []).join('\n') });
    }
    this.type.set(policy?.policyType ?? 'API_KEY');
    this.formError.set('');
    this.editing.set(policy);
  }

  protected addRule(rule?: AccessRule) {
    this.rules.push(this.ruleGroup(rule));
  }

  protected save() {
    const { name, rules } = this.form.getRawValue();
    if (!name.trim()) return this.formError.set('Give the policy a name.');

    const policyType = this.type();
    this.saving.set(true);
    this.api
      .savePolicy(this.editing()?.id ?? null, {
        name: name.trim(),
        policyType,
        configuration: this.configuration(policyType),
        ...(policyType === 'ACCESS_RULES' ? { rules } : {}),
      })
      .subscribe({
        next: () => { this.saving.set(false); this.editing.set(undefined); this.load(); },
        error: (err) => { this.saving.set(false); this.formError.set(errorText(err)); },
      });
  }

  protected toggle(p: Policy) {
    const disable = p.status === 'active';
    if (disable && p.endpointCount && !confirm(`Disable ${p.name}? It stops protecting ${p.endpointCount} endpoint(s) immediately.`)) return;
    this.run(this.api.savePolicy(p.id, { status: disable ? 'disabled' : 'active' }));
  }

  protected remove(p: Policy) {
    if (confirm(`Delete ${p.name}?`)) this.run(this.api.deletePolicy(p.id));
  }

  private ruleGroup(rule: AccessRule = { role: '', effect: 'ALLOW' }) {
    return this.fb.group({ role: [rule.role], effect: [rule.effect] });
  }

  private configuration(type: PolicyType): PolicyConfig {
    const v = this.form.getRawValue();
    switch (type) {
      case 'RATE_LIMIT': return { limit: v.limit, windowSeconds: v.windowSeconds, keyBy: v.keyBy };
      case 'IP_ALLOWLIST': return { cidrs: v.cidrs.split(/[\s,]+/).filter(Boolean) };
      case 'JWT_AUTH': return { jwksUrl: v.jwksUrl, issuer: v.issuer, audience: v.audience, algorithm: v.algorithm, roleClaim: v.roleClaim };
      default: return {};
    }
  }

  private run(request: ReturnType<GatewayApi['deletePolicy']>) {
    this.error.set('');
    request.subscribe({ next: () => this.load(), error: (err) => this.error.set(errorText(err)) });
  }
}
