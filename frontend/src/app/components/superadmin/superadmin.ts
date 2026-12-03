import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { GATEWAY_URL } from '../../config';
import { GatewayApi, HttpMethod, NewApi, Organization, errorText } from '../../services/gateway-api';
import { SecretBox } from '../shared/secret-box';
import { cleanPath, cleanUrl, slugFrom } from './company-url';

const PATH = /^\/[A-Za-z0-9\-._~/:]*$/;

@Component({
  imports: [ReactiveFormsModule, DatePipe, DecimalPipe, NgTemplateOutlet, SecretBox],
  selector: 'app-superadmin',
  styleUrl: './superadmin.less',
  templateUrl: './superadmin.html',
})
export class Superadmin {
  private api = inject(GatewayApi);
  private fb = inject(FormBuilder).nonNullable;
  protected gatewayUrl = GATEWAY_URL;

  protected orgs = signal<Organization[]>([]);
  protected loading = signal(true);
  protected error = signal('');
  protected formError = signal('');
  protected saving = signal(false);
  protected formOpen = signal(false);
  /** The existing company that gets more endpoints */
  protected endpointsFor = signal<Organization | null>(null);
  protected methods: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  protected deleting = signal<Organization | null>(null);
  protected addAdminFor = signal<number | null>(null);
  protected invite = signal<{ email: string; link: string } | null>(null);

  protected totals = computed(() => {
    const orgs = this.orgs();
    const sum = (key: 'requests24h' | 'blocked24h') => orgs.reduce((n, o) => n + o[key], 0);
    return [
      { label: 'Active organizations', value: orgs.filter((o) => o.status === 'active').length },
      { label: 'Endpoints', value: orgs.reduce((n, o) => n + o.endpoints.length, 0) },
      { label: 'Requests (24h)', value: sum('requests24h') },
      { label: 'Blocked (24h)', value: sum('blocked24h') },
    ];
  });

  protected form = this.fb.group({
    name: ['', Validators.required],
    slug: ['', Validators.required],
    adminName: ['', Validators.required],
    adminEmail: ['', [Validators.required, Validators.email]],
    contactEmail: ['', Validators.email],
  });

  /** Company URL and endpoints: used for a new company and for adding to an existing one */
  protected apiForm = this.fb.group({
    baseUrl: ['', Validators.required],
    endpoints: this.fb.array([this.endpointRow()]),
  });

  protected adminForm = this.fb.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
  });

  constructor() {
    this.load();
  }

  protected load() {
    this.api.organizations().subscribe({
      next: (orgs) => { this.orgs.set(orgs); this.loading.set(false); },
      error: (err) => { this.error.set(errorText(err)); this.loading.set(false); },
    });
  }

  /** Suggests the gateway name from the company URL (or its name) until the user types their own. */
  protected suggestSlug() {
    const { name, slug } = this.form.controls;
    if (!slug.dirty) slug.setValue(slugFrom(this.apiForm.controls.baseUrl.value) || slugFrom(name.value));
  }

  /** Also accepts a pasted address: https://softbirds.vercel.app/ becomes softbirds */
  protected tidySlug() {
    const { slug } = this.form.controls;
    slug.setValue(slugFrom(slug.value));
  }

  protected tidyUrl() {
    const { baseUrl } = this.apiForm.controls;
    baseUrl.setValue(cleanUrl(baseUrl.value));
    this.suggestSlug();
  }

  protected addRow() {
    this.apiForm.controls.endpoints.push(this.endpointRow());
  }

  protected openForm() {
    this.form.reset();
    this.resetApi();
    this.endpointsFor.set(null);
    this.addAdminFor.set(null);
    this.deleting.set(null);
    this.formOpen.set(true);
  }

  protected openEndpoints(org: Organization) {
    this.resetApi(org.urls[0]);
    this.formOpen.set(false);
    this.addAdminFor.set(null);
    this.deleting.set(null);
    this.endpointsFor.set(org);
  }

  protected create() {
    this.tidySlug();
    if (this.form.invalid) return this.formError.set('Enter the company name, gateway name, and a name and valid email for the client admin.');
    const api = this.readApi();
    if (!api) return;
    const data = { ...this.form.getRawValue(), ...api };
    this.showInvite(this.api.createOrganization(data), data.adminEmail, () => this.formOpen.set(false));
  }

  protected saveEndpoints(org: Organization) {
    const api = this.readApi();
    if (!api) return;
    if (!api.endpoints.length) return this.formError.set('Enter at least one endpoint path.');
    this.formError.set('');
    this.saving.set(true);
    this.api.addEndpoints(org.id, api).subscribe({
      next: () => { this.saving.set(false); this.endpointsFor.set(null); this.load(); },
      error: (err) => { this.saving.set(false); this.formError.set(errorText(err)); },
    });
  }

  private endpointRow() {
    return this.fb.group({ method: ['GET' as HttpMethod], path: [''] });
  }

  private resetApi(baseUrl = '') {
    this.apiForm.controls.endpoints.clear();
    this.addRow();
    this.apiForm.controls.baseUrl.reset(baseUrl);
    this.formError.set('');
  }

  /** Cleans and checks the URL and endpoints. Empty rows are ignored. */
  private readApi(): NewApi | null {
    const { baseUrl: rawUrl, endpoints: rows } = this.apiForm.getRawValue();
    const baseUrl = cleanUrl(rawUrl);
    if (!/^https:\/\/[^/]+\.[^/]+/.test(baseUrl)) {
      this.formError.set('Enter the company URL, for example https://softbirds.vercel.app');
      return null;
    }
    const endpoints = rows
      .filter((r) => r.path.trim())
      .map((r) => ({ method: r.method, path: cleanPath(r.path, baseUrl) }));
    const bad = endpoints.find((e) => !PATH.test(e.path));
    if (bad) {
      this.formError.set(`"${bad.path}" is not a valid path. Use something like /api/users or /api/users/:id`);
      return null;
    }
    return { baseUrl, endpoints };
  }

  protected openAddAdmin(org: Organization) {
    this.adminForm.reset();
    this.formError.set('');
    this.formOpen.set(false);
    this.endpointsFor.set(null);
    this.deleting.set(null);
    this.addAdminFor.set(org.id);
  }

  protected addAdmin(org: Organization) {
    if (this.adminForm.invalid) return this.formError.set('Enter a name and a valid email.');
    const data = this.adminForm.getRawValue();
    this.showInvite(this.api.addAdmin(org.id, data), data.email, () => this.addAdminFor.set(null));
  }

  protected reinvite(org: Organization, admin: Organization['admins'][number]) {
    if (!confirm(`Create a new password link for ${admin.email}? Any earlier link stops working.`)) return;
    this.showInvite(this.api.reinviteAdmin(org.id, admin.id), admin.email);
  }

  protected toggle(org: Organization) {
    const suspend = org.status === 'active';
    if (suspend && !confirm(`Suspend ${org.name}? All of its API traffic will be refused and its admins lose access.`)) return;
    this.error.set('');
    this.api.updateOrganization(org.id, { status: suspend ? 'suspended' : 'active' }).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(errorText(err)),
    });
  }

  protected openDelete(org: Organization) {
    this.formError.set('');
    this.formOpen.set(false);
    this.endpointsFor.set(null);
    this.addAdminFor.set(null);
    this.deleting.set(org);
  }

  protected remove(org: Organization, typedName: string) {
    if (typedName.trim() !== org.slug) return this.formError.set(`Type ${org.slug} exactly to confirm.`);
    this.formError.set('');
    this.saving.set(true);
    this.api.deleteOrganization(org.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.deleting.set(null);
        this.invite.set(null);   // it may belong to a deleted admin
        this.load();
      },
      error: (err) => { this.saving.set(false); this.formError.set(errorText(err)); },
    });
  }

  private showInvite(request: Observable<{ inviteLink: string }>, email: string, onSuccess?: () => void) {
    this.formError.set('');
    this.error.set('');
    this.saving.set(true);
    request.subscribe({
      next: ({ inviteLink }) => {
        this.saving.set(false);
        this.invite.set({ email, link: inviteLink });
        onSuccess?.();
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        (onSuccess ? this.formError : this.error).set(errorText(err));
      },
    });
  }
}
