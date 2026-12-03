import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth';
import { errorText } from '../../../services/gateway-api';

/** Opened from an invite link: /set-password#<one-time token> */
@Component({
  selector: 'app-set-password',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './set-password.html',
})
export class SetPassword {
  private auth = inject(AuthService);
  protected token = inject(ActivatedRoute).snapshot.fragment ?? '';

  protected saving = signal(false);
  protected done = signal(false);
  protected error = signal('');

  protected form = inject(FormBuilder).nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(72)]],
    confirm: ['', Validators.required],
  });

  protected submit() {
    const { password, confirm } = this.form.getRawValue();
    if (this.form.controls.password.invalid) return this.error.set('Use a password between 10 and 72 characters.');
    if (password !== confirm) return this.error.set("The passwords don't match.");

    this.error.set('');
    this.saving.set(true);
    this.auth.setPassword(this.token, password).subscribe({
      next: () => this.done.set(true),
      error: (err) => {
        this.saving.set(false);
        this.error.set(errorText(err));
      },
    });
  }
}
