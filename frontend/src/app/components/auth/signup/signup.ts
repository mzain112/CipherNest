import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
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

  showPassword = false;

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
    if (this.signupForm.invalid) {
      this.signupForm.markAllAsTouched();
      return;
    }
    const { name, email, password } = this.signupForm.getRawValue();
    this.auth.register({ name, email, password }).subscribe({
      next: () => {
        // navigate to login or home here
      },
      error: (err) => console.error(err),
    });
  }
}

