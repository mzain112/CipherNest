import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService, Role } from '../services/auth';

/** Requires a login. With `data: { roles: [...] }` it also requires one of those roles. */
export const authGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.ensureSession().pipe(
    map((loggedIn) => {
      if (!loggedIn) return router.createUrlTree(['/login']);
      const roles = route.data['roles'] as Role[] | undefined;
      const role = auth.user()?.role;
      if (!roles || (role && roles.includes(role))) return true;
      return router.createUrlTree([auth.homeUrl()]);
    }),
  );
};

/** Sends people who are already logged in straight to their dashboard. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureSession().pipe(
    map((loggedIn) => (loggedIn && auth.homeUrl() !== '/login' ? router.createUrlTree([auth.homeUrl()]) : true)),
  );
};
