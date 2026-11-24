import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isAuthenticated()) {
    router.navigate(['/login'], { queryParams: { returnUrl: state.url } });
    return false;
  }

  if (!authService.canAccessUrl(state.url)) {
    const fallback = authService.getDefaultRoute();
    if (fallback !== state.url) {
      router.navigateByUrl(fallback);
    }
    return false;
  }

  return true;
};
