import { HttpInterceptorFn, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, retry, tap, throwError, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { ActivityNotificationService } from '../services/activity-notification.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const activityService = inject(ActivityNotificationService);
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

  // Only retry safe read-only requests (GET/HEAD) on transient Render cold-start or network errors.
  // Never retry POST/PUT/PATCH/DELETE financial or business write operations.
  const isSafeReadRequest = req.method === 'GET' || req.method === 'HEAD';

  return next(clonedReq).pipe(
    tap(event => {
      if (event instanceof HttpResponse && !isSafeReadRequest && isTrustedApiRequest) {
        activityService.recordFromHttp(
          req.method,
          req.url,
          req.body,
          event.body,
          authService.currentUser()
        );
      }
    }),
    retry({
      count: isSafeReadRequest ? 2 : 0,
      delay: (error: HttpErrorResponse, retryCount: number) => {
        const isTransient =
          error.status === 0 ||
          error.status === 502 ||
          error.status === 503 ||
          error.status === 504;
        if (!isTransient) {
          return throwError(() => error);
        }
        return timer(retryCount * 1500);
      }
    }),
    catchError((error: HttpErrorResponse) => {
      // Only terminate session on genuine 401 Unauthorized (never on status 0 / 5xx cold starts).
      if (error.status === 401 && !isLoginRequest) {
        authService.logout(router.url);
      }
      return throwError(() => error);
    })
  );
};

