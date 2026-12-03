import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { API_URL } from '../config';
import { AuthService } from '../services/auth';

/** Adds the access token to admin API calls. When it has expired, renews it once and retries. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Never send our token to any other address, and never loop on the auth calls themselves
  if (!req.url.startsWith(`${API_URL}/`) || req.url.startsWith(`${API_URL}/auth/`)) return next(req);

  const auth = inject(AuthService);
  const send = (token: string | null) =>
    next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);

  return send(auth.getToken()).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status !== 401) return throwError(() => err);
      return auth.refresh().pipe(
        switchMap((token) => {
          if (token) return send(token);
          auth.endSession();
          return throwError(() => err);
        }),
      );
    }),
  );
};
