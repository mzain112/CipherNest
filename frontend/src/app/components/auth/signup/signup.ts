import { Component, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../services/auth';
import { passwordMatchValidator } from '../../../validators/password-match.validator';

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-signup',
  standalone: true,
  styleUrl: './signup.less',
  templateUrl: './signup.html',
})
export class Signup {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);

  
  showPassword = false;
  isSubmitting = false;
  successMessage = '';
  errorMessage = '';


  signupForm = this.fb.nonNullable.group(
    {
      name: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required],
      terms: [false, Validators.requiredTrue],
    },
    { validators: passwordMatchValidator }
  );

  onSubmit(): void {
    this.successMessage = '';
    this.errorMessage = '';

    if (this.signupForm.invalid) {
      this.signupForm.markAllAsTouched();
      return;
    }
    if (this.isSubmitting) return; // it will stop from double clicking 

    const { name, email, password } = this.signupForm.getRawValue();
    this.isSubmitting = true;


  
    
    this.auth
      .register({ name, email, password })
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: () => {
          this.successMessage = 'Account created successfully! Redirecting to login...';
          this.signupForm.reset();
          setTimeout(() => this.router.navigate(['/login']), 1500);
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
    if (err.status === 409) {
      return err.error?.message || 'An account with this email already exists.';
    }
    if (err.status === 422 || err.status === 400) {
      // Matches the backend validate middleware: { errors: [{ field, message }] }
      const first = err.error?.errors?.[0];
      return first ? `${first.field}: ${first.message}` : err.error?.message || 'Invalid data.';
    }
    if (err.status >= 500) {
      return 'Something went wrong on our side. Please try again later.';
    }
    return err.error?.message || 'Registration failed. Please try again.';
  }
}