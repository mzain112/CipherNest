import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../services/auth';
import { ApiKey, Consumer, GatewayApi, errorText } from '../../services/gateway-api';
import { SecretBox } from '../shared/secret-box';

@Component({
  selector: 'app-consumers',
  imports: [ReactiveFormsModule, DatePipe, SecretBox],
  templateUrl: './consumers.html',
})
export class Consumers {
  private api = inject(GatewayApi);
  protected canEdit = inject(AuthService).canEdit;

  protected consumers = signal<Consumer[]>([]);
  protected loading = signal(true);
  protected error = signal('');
  protected formError = signal('');
  protected saving = signal(false);
  protected formOpen = signal(false);
  protected newKey = signal<{ consumer: string; value: string } | null>(null);

  protected form = inject(FormBuilder).nonNullable.group({ name: ['', Validators.required], description: [''] });

  constructor() {
    this.load();
  }

  protected load() {
    this.api.consumers().subscribe({
      next: (c) => { this.consumers.set(c); this.loading.set(false); },
      error: (err) => { this.error.set(errorText(err)); this.loading.set(false); },
    });
  }

  protected open() {
    this.form.reset();
    this.formError.set('');
    this.formOpen.set(true);
  }

  protected save() {
    if (this.form.invalid) return this.formError.set('Give the consumer a name.');
    this.saving.set(true);
    this.api.saveConsumer(null, this.form.getRawValue()).subscribe({
      next: () => { this.saving.set(false); this.formOpen.set(false); this.load(); },
      error: (err) => { this.saving.set(false); this.formError.set(errorText(err)); },
    });
  }

  protected createKey(c: Consumer, expiry: string) {
    this.error.set('');
    this.api.createKey(c.id, expiry ? Number(expiry) : null).subscribe({
      next: ({ plainKey }) => { this.newKey.set({ consumer: c.name, value: plainKey }); this.load(); },
      error: (err) => this.error.set(errorText(err)),
    });
  }

  protected revoke(key: ApiKey) {
    if (confirm(`Revoke key ${key.keyPrefix}...? Apps using it stop working immediately. This can't be undone.`)) {
      this.run(this.api.revokeKey(key.id));
    }
  }

  protected toggle(c: Consumer) {
    const suspend = c.status === 'active';
    if (suspend && !confirm(`Suspend ${c.name}? All of its keys stop working.`)) return;
    this.run(this.api.saveConsumer(c.id, { status: suspend ? 'suspended' : 'active' }));
  }

  protected keyStatus(k: ApiKey): 'active' | 'revoked' | 'expired' {
    if (k.revokedAt) return 'revoked';
    return k.expiresAt && new Date(k.expiresAt) <= new Date() ? 'expired' : 'active';
  }

  private run(request: ReturnType<GatewayApi['revokeKey']>) {
    this.error.set('');
    request.subscribe({ next: () => this.load(), error: (err) => this.error.set(errorText(err)) });
  }
}
