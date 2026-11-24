import { Service } from '@angular/core';

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Injectable({ providedIn: 'root' })

export class AuthService {
  
    private http = inject(HttpClient);
  
    private baseUrl = 'https://your-api.com/api/auth'; // change this

  login(data: { email: string; password: string; remember: boolean }) {
    return this.http.post(`${this.baseUrl}/login`, data);
  }

  register(data: { name: string; email: string; password: string }) {
    return this.http.post(`${this.baseUrl}/register`, data);
  }
}