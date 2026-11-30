import { CanActivateFn , Router} from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth';
import { map } from 'rxjs';


// export const authGuard: CanActivateFn = (route, state) => {
//   return true;
// };


export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(['/login']);
};



export const roleGuard: CanActivateFn = (route, state) => {

  const authService = inject(AuthService);
  const router = inject(Router);

  const allowedRoles = route.data['roles'] as string[];

  return authService.getUser().pipe(

    map(user => {

      if (allowedRoles.includes(user.role)) {
        return true;
      }

      return router.createUrlTree(['/unauthorized']);

    })

  );
};
