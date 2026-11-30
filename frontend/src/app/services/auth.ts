import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, finalize, tap } from 'rxjs/operators';


export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface LoginResponse {
  token: string;
  user: User;
}



@Injectable({ providedIn: 'root' })

export class AuthService {


  private http = inject(HttpClient);
 
  private baseUrl = 'http://localhost:3000/api/auth';

  private router = inject(Router);



  // Holds the current user so components can react to login/logout
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  currentUser$ = this.currentUserSubject.asObservable();


  private TOKEN_KEY = 'auth_token';



  isAuthenticated(): boolean {
    return this.currentUserSubject.value !== null;
  }



  login(data: { email: string; password: string; remember: boolean }) {
    return this.http.post(`${this.baseUrl}/login`,data,
 {
      withCredentials: true
    },);
  }

  register(data: { name: string; email: string; password: string }) {
    return this.http.post(`${this.baseUrl}/register`, data,{
      withCredentials: true
    });
  }
 

  getUser(): Observable<User> {
    return this.http.get<User>(`${this.baseUrl}/me`).pipe(
      tap(user => this.currentUserSubject.next(user))
    );
  }


  logout(): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/logout`, {}).pipe(
      // Even if the server call fails, the user must still be logged out locally



      catchError(() => of(null)),
      finalize(() => this.clearSession())
    );
  }



  // ---------- helpers ----------

  getToken(): string | null {
    return (
      localStorage.getItem(this.TOKEN_KEY) ??
      sessionStorage.getItem(this.TOKEN_KEY)
    );
  }

  isLoggedIn(): boolean {
    return !!this.getToken();
  }
 
  private saveToken(token: string, remember: boolean): void {
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(this.TOKEN_KEY, token);
  }

  private clearSession(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    sessionStorage.removeItem(this.TOKEN_KEY);
    this.currentUserSubject.next(null);
    this.router.navigate(['/login']);
  }




}




