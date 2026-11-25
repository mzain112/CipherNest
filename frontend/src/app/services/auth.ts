import { Service } from '@angular/core';

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Injectable({ providedIn: 'root' })

export class AuthService {
  
    private http = inject(HttpClient);
  
console.log('Health check endpoint available at http://localhost:3000/health');
    private baseUrl = 'http://localhost:3000/api/auth';

  login(data: { email: string; password: string; remember: boolean }) {
    return this.http.post(`${this.baseUrl}/login`, data);
  }

  register(data: { name: string; email: string; password: string }) {
    return this.http.post(`${this.baseUrl}/register`, data);
  }
}