import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class FormDraftService {
  private readonly prefix = 'zp_draft_';

  private userScopedKey(key: string): string {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('zeropixel_admin_user') : null;
      const email = raw ? (JSON.parse(raw)?.email || '').toLowerCase().trim() : '';
      return email ? `${this.prefix}${email}_${key}` : `${this.prefix}${key}`;
    } catch {
      return `${this.prefix}${key}`;
    }
  }

  save<T>(key: string, value: T): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(this.userScopedKey(key), JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  }

  load<T>(key: string): T | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(this.userScopedKey(key));
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  has(key: string): boolean {
    if (typeof localStorage === 'undefined') return false;
    try {
      return localStorage.getItem(this.userScopedKey(key)) !== null;
    } catch {
      return false;
    }
  }

  clear(key: string): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.removeItem(this.userScopedKey(key));
    } catch {
      // Ignore
    }
  }

  clearAll(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(this.prefix)) {
          toRemove.push(k);
        }
      }
      for (const k of toRemove) {
        localStorage.removeItem(k);
      }
    } catch {
      // Ignore
    }
  }
}
