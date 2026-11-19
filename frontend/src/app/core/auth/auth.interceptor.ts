import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();

  const normalizedUrl = req.url.toLowerCase();
  const isLoginRequest = normalizedUrl.includes('/auth/login');
  const isTrustedApiRequest =
    req.url.startsWith(environment.apiUrl) ||
    req.url.startsWith('http://localhost:5282/api') ||
    req.url.startsWith('https://zeropixel-erp-1.onrender.com/api') ||
    req.url.startsWith('/api');

  let clonedReq = req;
  if (token && isTrustedApiRequest && !isLoginRequest) {
    clonedReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    });
  }

  return next(clonedReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !isLoginRequest) {
        // Token expired or invalid
        authService.logout();
      }
      return throwError(() => error);
    })
  );
};

