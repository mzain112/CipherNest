import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth';
import { GatewayApi, errorText } from '../../services/gateway-api';

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule],
  templateUrl: './settings.html',
})
export class Settings {
  private api = inject(GatewayApi);
  protected canEdit = inject(AuthService).canEdit;

  /** One website address per line */
  protected origins = new FormControl('', { nonNullable: true });
  protected loading = signal(true);
  protected saving = signal(false);
  protected saved = signal(false);
  protected error = signal('');

  constructor() {
    this.api.settings().subscribe({
      next: ({ allowedOrigins }) => { this.show(allowedOrigins); this.loading.set(false); },
      error: (err) => this.error.set(errorText(err)),
    });
  }

  protected save() {
    this.error.set('');
    this.saved.set(false);
    this.saving.set(true);
    this.api.saveSettings({ allowedOrigins: this.origins.value.split(/[\s,]+/).filter(Boolean) }).subscribe({
      next: ({ allowedOrigins }) => { this.show(allowedOrigins); this.saving.set(false); this.saved.set(true); },
      error: (err) => { this.saving.set(false); this.error.set(errorText(err)); },
    });
  }

  private show(allowedOrigins: string[]) {
    this.origins.setValue(allowedOrigins.join('\n'));
  }
}
