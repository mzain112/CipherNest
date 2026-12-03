import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../services/auth';

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-login',
  styleUrl: './login.less',
  templateUrl: './login.html',
})
export class Login {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);

  showPassword = signal(false);
  isSubmitting = signal(false);
  errorMessage = signal('');

  loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    remember: [false],
  });

  onSubmit(): void {
    this.errorMessage.set('');

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    if (this.isSubmitting()) return; // prevent double submit

    const { email, password, remember } = this.loginForm.getRawValue();
    this.isSubmitting.set(true);

    this.auth
      .login({ email, password, remember })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (user) => {
          if (!user.role) {
            this.errorMessage.set('Your account is not linked to an organization. Contact your administrator.');
            return;
          }
          this.router.navigateByUrl(this.auth.homeUrl());
        },
        error: (err: HttpErrorResponse) => {
          this.errorMessage.set(this.getErrorMessage(err));
        },
      });
  }

  private getErrorMessage(err: HttpErrorResponse): string {
    if (err.status === 0) {
      return 'Cannot reach the server. Please check your connection and try again.';
    }
    if (err.status === 401) {
      return err.error?.message || 'Invalid email or password.';
    }
    if (err.status === 422 || err.status === 400) {
      const first = err.error?.errors?.[0];
      return first ? `${first.field}: ${first.message}` : err.error?.message || 'Invalid data.';
    }
    if (err.status === 429) {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    if (err.status >= 500) {
      return 'Something went wrong on our side. Please try again later.';
    }
    return err.error?.message || 'Login failed. Please try again.';
  }
}