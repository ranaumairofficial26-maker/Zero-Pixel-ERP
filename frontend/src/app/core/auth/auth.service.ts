import { Injectable, Injector, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ActivityNotificationService } from '../services/activity-notification.service';
import { FormDraftService } from '../services/form-draft.service';
import { CompanyBrandingService } from '../services/company-branding.service';
import { FinanceAccountingStoreService } from '../../features/finance-department/services/finance-accounting-store.service';
import {
  AuthResponse,
  LoginRequest,
  AdminUser,
  AdminProfileResponse,
  UpdateAdminProfileRequest,
  ChangeAdminPasswordRequest,
  ChangePasswordResponse,
  ManagedUser,
  CreateManagedUserRequest,
  UpdateManagedUserRequest,
  ERP_MODULES,
  ErpModuleKey
} from './auth.model';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private injector = inject(Injector);

  private readonly TOKEN_KEY = 'zeropixel_admin_token';
  private readonly USER_KEY = 'zeropixel_admin_user';

  currentUser = signal<AdminUser | null>(this.getStoredUser());
  token = signal<string | null>(this.getValidStoredToken());

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === this.TOKEN_KEY) {
          const nextToken = this.getValidStoredToken();
          this.token.set(nextToken);
          if (!nextToken) {
            this.currentUser.set(null);
            if (!this.router.url.startsWith('/login')) {
              this.router.navigate(['/login']);
            }
          } else {
            this.currentUser.set(this.getStoredUser());
          }
        } else if (event.key === this.USER_KEY) {
          this.currentUser.set(this.getStoredUser());
        }
      });
    }
  }

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api';
    }
    return environment.apiUrl || 'http://localhost:5282/api';
  }

  login(credentials: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/auth/login`, credentials).pipe(
      tap(res => {
        this.setSession(res);
      })
    );
  }

  getAdminProfile(): Observable<AdminProfileResponse> {
    return this.http.get<AdminProfileResponse>(`${this.baseUrl}/admin/settings/profile`).pipe(
      tap(profile => {
        this.syncUserFromProfile(profile);
      })
    );
  }

  updateAdminProfile(payload: UpdateAdminProfileRequest): Observable<AdminProfileResponse> {
    return this.http.put<AdminProfileResponse>(`${this.baseUrl}/admin/settings/profile`, payload).pipe(
      tap(profile => {
        this.syncUserFromProfile(profile);
      })
    );
  }

  changeAdminPassword(payload: ChangeAdminPasswordRequest): Observable<ChangePasswordResponse> {
    return this.http.post<ChangePasswordResponse>(`${this.baseUrl}/admin/settings/change-password`, payload).pipe(
      tap(res => {
        if (res.token) {
          localStorage.setItem(this.TOKEN_KEY, res.token);
          this.token.set(res.token);
        }
      })
    );
  }

  // ==================== USER & MODULE PERMISSIONS MANAGEMENT ====================

  getManagedUsers(): Observable<ManagedUser[]> {
    return this.http.get<ManagedUser[]>(`${this.baseUrl}/admin/settings/users`);
  }

  createManagedUser(payload: CreateManagedUserRequest): Observable<ManagedUser> {
    return this.http.post<ManagedUser>(`${this.baseUrl}/admin/settings/users`, payload);
  }

  updateManagedUser(id: number, payload: UpdateManagedUserRequest): Observable<ManagedUser> {
    return this.http.put<ManagedUser>(`${this.baseUrl}/admin/settings/users/${id}`, payload);
  }

  deleteManagedUser(id: number): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.baseUrl}/admin/settings/users/${id}`);
  }

  // ==================== MODULE ACCESS HELPERS ====================

  isAdmin(): boolean {
    const user = this.currentUser();
    if (!user) return false;
    return (user.role || '').trim().toLowerCase() === 'admin';
  }

  hasModuleAccess(moduleKey: ErpModuleKey | string): boolean {
    const user = this.currentUser();
    if (!user) return false;
    if (this.isAdmin()) return true;
    const mods = user.allowedModules;
    if (!Array.isArray(mods)) return true; // Backwards-compatible fallback if old session has no field
    return mods.includes(moduleKey.toLowerCase());
  }

  getModuleForUrl(url: string): ErpModuleKey | 'settings' | null {
    const clean = (url || '').split('?')[0].toLowerCase();
    if (clean.startsWith('/admin/settings')) return 'settings';
    if (clean.startsWith('/admin/finance-department')) return 'finance';
    if (clean.startsWith('/admin/invoices')) return 'invoices';
    if (clean.startsWith('/admin/invoice-backup')) return 'backup';
    if (clean.startsWith('/admin/notifications')) return 'notifications';
    if (clean.startsWith('/admin/dashboard')) return 'dashboard';
    if (clean.startsWith('/admin/customers')) return 'customers';
    if (clean.startsWith('/admin/quotations')) return 'sales';
    if (clean.startsWith('/admin/production')) return 'production';
    if (clean.startsWith('/admin/printing-intelligence')) return 'printing_intelligence';
    if (clean.startsWith('/admin/procurement')) return 'procurement';
    return null;
  }

  canAccessUrl(url: string): boolean {
    if (this.isAdmin()) return true;
    const mod = this.getModuleForUrl(url);
    if (!mod || mod === 'settings') return true;
    return this.hasModuleAccess(mod);
  }

  getDefaultRoute(): string {
    if (this.isAdmin()) return '/admin/dashboard';
    const user = this.currentUser();
    const mods = user?.allowedModules;
    if (Array.isArray(mods) && mods.length > 0) {
      if (mods.includes('dashboard')) return '/admin/dashboard';
      if (mods.includes('finance')) return '/admin/finance-department/dashboard';
      for (const def of ERP_MODULES) {
        if (mods.includes(def.key)) return def.defaultRoute;
      }
    }
    return '/admin/settings';
  }

  logout(returnUrl?: string): void {
    if (this.token()) {
      this.http.post(`${this.baseUrl}/auth/logout`, {}).subscribe({ error: () => {} });
    }
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.token.set(null);
    this.currentUser.set(null);
    this.clearUserScopedCaches(null);
    if (returnUrl && returnUrl !== '/' && !returnUrl.startsWith('/login')) {
      this.router.navigate(['/login'], { queryParams: { returnUrl } });
    } else {
      this.router.navigate(['/login']);
    }
  }

  isAuthenticated(): boolean {
    const validToken = this.getValidStoredToken();
    if (!validToken) {
      if (this.token()) {
        this.token.set(null);
        this.currentUser.set(null);
      }
      return false;
    }
    if (this.token() !== validToken) {
      this.token.set(validToken);
    }
    if (!this.currentUser()) {
      this.currentUser.set(this.getStoredUser());
    }
    return true;
  }

  getToken(): string | null {
    return this.getValidStoredToken();
  }

  private setSession(authResult: AuthResponse): void {
    this.clearUserScopedCaches(authResult.email);
    localStorage.setItem(this.TOKEN_KEY, authResult.token);
    const user: AdminUser = {
      email: authResult.email,
      fullName: authResult.fullName,
      role: authResult.role,
      allowedModules: authResult.allowedModules ?? null,
      recordScope: authResult.recordScope ?? 'Own'
    };
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    this.token.set(authResult.token);
    this.currentUser.set(user);
  }

  private clearUserScopedCaches(nextUserEmail: string | null): void {
    try {
      this.injector.get(FinanceAccountingStoreService).reset();
    } catch {}
    try {
      this.injector.get(FormDraftService).clearAll();
    } catch {}
    try {
      this.injector.get(ActivityNotificationService).switchUserSession(nextUserEmail);
    } catch {}
    try {
      this.injector.get(CompanyBrandingService).reset();
    } catch {}
  }

  private syncUserFromProfile(profile: AdminProfileResponse): void {
    if (profile.token) {
      localStorage.setItem(this.TOKEN_KEY, profile.token);
      this.token.set(profile.token);
    }
    const updatedUser: AdminUser = {
      email: profile.email,
      fullName: profile.adminName || profile.fullName,
      role: profile.role || 'Admin',
      allowedModules: profile.allowedModules ?? null,
      recordScope: profile.recordScope ?? 'Own'
    };
    localStorage.setItem(this.USER_KEY, JSON.stringify(updatedUser));
    this.currentUser.set(updatedUser);
  }

  private getStoredToken(): string | null {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(this.TOKEN_KEY);
  }

  private getValidStoredToken(): string | null {
    const raw = this.getStoredToken();
    if (!raw) return null;
    if (this.isTokenExpired(raw)) {
      localStorage.removeItem(this.TOKEN_KEY);
      localStorage.removeItem(this.USER_KEY);
      return null;
    }
    return raw;
  }

  private isTokenExpired(token: string): boolean {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return true;
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded));
      if (typeof payload?.exp !== 'number') return false;
      return payload.exp * 1000 <= Date.now();
    } catch {
      return true;
    }
  }

  private getStoredUser(): AdminUser | null {
    if (typeof localStorage === 'undefined') return null;
    const userJson = localStorage.getItem(this.USER_KEY);
    if (!userJson) return null;
    try {
      const user = JSON.parse(userJson);
      if (user && (user.fullName === 'Zero Pixel Admin' || !user.fullName)) {
        user.fullName = 'Naveed Ahmad';
        localStorage.setItem(this.USER_KEY, JSON.stringify(user));
      }
      return user;
    } catch {
      return null;
    }
  }
}
