import { Component, inject } from '@angular/core';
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

  showPassword = false;
  isSubmitting = false;
  successMessage = '';
  errorMessage = '';

  loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    remember: [false],
  });

  onSubmit(): void {
    this.successMessage = '';
    this.errorMessage = '';

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    if (this.isSubmitting) return; // prevent double submit

    const { email, password, remember } = this.loginForm.getRawValue();
    this.isSubmitting = true;

    this.auth
      .login({ email, password, remember })
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: () => {
          this.successMessage = 'Login successful! Redirecting to home...';
          this.loginForm.reset();
          setTimeout(() => this.router.navigate(['/home']), 1500);
        },
        error: (err: HttpErrorResponse) => {
          this.errorMessage = this.getErrorMessage(err);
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