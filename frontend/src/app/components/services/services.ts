import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../services/auth';
import { GatewayApi, Service, errorText } from '../../services/gateway-api';

@Component({
  selector: 'app-services',
  imports: [ReactiveFormsModule],
  templateUrl: './services.html',
})
export class Services {
  private api = inject(GatewayApi);
  protected canEdit = inject(AuthService).canEdit;

  protected services = signal<Service[]>([]);
  protected loading = signal(true);
  protected error = signal('');
  protected formError = signal('');
  protected saving = signal(false);
  /** undefined = closed, null = new, otherwise the service being edited */
  protected editing = signal<Service | null | undefined>(undefined);

  protected form = inject(FormBuilder).nonNullable.group({
    name: ['', Validators.required],
    baseUrl: ['', [Validators.required, Validators.pattern(/^https:\/\/.+/i)]],
    description: [''],
    timeoutSeconds: [10, [Validators.required, Validators.min(1), Validators.max(60)]],
  });

  constructor() {
    this.load();
  }

  protected load() {
    this.api.services().subscribe({
      next: (s) => { this.services.set(s); this.loading.set(false); },
      error: (err) => { this.error.set(errorText(err)); this.loading.set(false); },
    });
  }

  protected open(service: Service | null) {
    this.form.reset(service
      ? { name: service.name, baseUrl: service.baseUrl, description: service.description ?? '', timeoutSeconds: service.timeoutMs / 1000 }
      : undefined);
    this.formError.set('');
    this.editing.set(service);
  }

  protected save() {
    if (this.form.invalid) return this.formError.set('Enter a name, an https:// address and a timeout from 1 to 60 seconds.');
    const { timeoutSeconds, ...rest } = this.form.getRawValue();
    this.saving.set(true);
    this.api.saveService(this.editing()?.id ?? null, { ...rest, timeoutMs: Math.round(timeoutSeconds * 1000) }).subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.load(); },
      error: (err) => { this.saving.set(false); this.formError.set(errorText(err)); },
    });
  }

  protected toggle(s: Service) {
    const disable = s.status === 'active';
    if (disable && !confirm(`Disable ${s.name}? All endpoints that use it will return "Not found".`)) return;
    this.run(this.api.saveService(s.id, { status: disable ? 'disabled' : 'active' }));
  }

  protected remove(s: Service) {
    if (confirm(`Delete ${s.name}?`)) this.run(this.api.deleteService(s.id));
  }

  private run(request: ReturnType<GatewayApi['deleteService']>) {
    this.error.set('');
    request.subscribe({ next: () => this.load(), error: (err) => this.error.set(errorText(err)) });
  }
}
