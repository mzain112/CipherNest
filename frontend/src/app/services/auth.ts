import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { catchError, finalize, map, shareReplay, tap } from 'rxjs/operators';
import { API_URL } from '../config';

export type Role = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'TENANT_VIEWER';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role | null;
  organization: { id: number; name: string; slug: string; status: string } | null;
}

interface SessionResponse {
  accessToken: string;
  user: User;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private baseUrl = `${API_URL}/auth`;

  // The access token stays in memory only. After a page reload the httpOnly refresh cookie restores the session.
  private token = signal<string | null>(null);
  private currentUser = signal<User | null>(null);
  readonly user = this.currentUser.asReadonly();
  readonly canEdit = computed(() => this.user()?.role === 'TENANT_ADMIN');

  private pendingRefresh: Observable<string | null> | null = null;

  getToken(): string | null {
    return this.token();
  }

  isAuthenticated(): boolean {
    return this.user() !== null;
  }

  /** The start page for the logged-in user's role. */
  homeUrl(): string {
    switch (this.user()?.role) {
      case 'SUPER_ADMIN': return '/superadmin';
      case 'TENANT_ADMIN':
      case 'TENANT_VIEWER': return '/clientadmin';
      default: return '/login';
    }
  }

  login(data: { email: string; password: string; remember: boolean }): Observable<User> {
    return this.http
      .post<SessionResponse>(`${this.baseUrl}/login`, data, { withCredentials: true })
      .pipe(tap((s) => this.setSession(s)), map((s) => s.user));
  }

  /** Only used by the old Signup page, which has no route any more: admins now join through invite links. */
  register(data: { name: string; email: string; password: string }): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/register`, data);
  }

  setPassword(token: string, password: string): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/set-password`, { token, password });
  }

  /** Gets a new access token from the refresh cookie. Simultaneous callers share one request. */
  refresh(): Observable<string | null> {
    this.pendingRefresh ??= this.http
      .post<SessionResponse>(`${this.baseUrl}/refresh`, {}, { withCredentials: true })
      .pipe(
        tap((s) => this.setSession(s)),
        map((s) => s.accessToken),
        catchError(() => {
          this.setSession(null);
          return of(null);
        }),
        finalize(() => (this.pendingRefresh = null)),
        shareReplay(1),
      );
    return this.pendingRefresh;
  }

  /** True when logged in, restoring the session after a page reload if possible. */
  ensureSession(): Observable<boolean> {
    return this.isAuthenticated() ? of(true) : this.refresh().pipe(map((token) => token !== null));
  }

  logout(): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/logout`, {}, { withCredentials: true }).pipe(
      // Even if the server call fails, the user must still be logged out locally
      catchError(() => of(null)),
      finalize(() => this.endSession()),
    );
  }

  endSession(): void {
    this.setSession(null);
    this.router.navigate(['/login']);
  }

  private setSession(session: SessionResponse | null): void {
    this.token.set(session?.accessToken ?? null);
    this.currentUser.set(session?.user ?? null);
  }
}
