import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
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

  showPassword = false;

  loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    remember: [false],
  });

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    this.auth.login(this.loginForm.getRawValue()).subscribe({
      next: () => {
        // navigate to your home page here
      },
      error: (err) => console.error(err),
    });
  }
}