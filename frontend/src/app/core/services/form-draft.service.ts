import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class FormDraftService {
  private readonly prefix = 'zp_draft_';

  save<T>(key: string, value: T): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(this.prefix + key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  }

  load<T>(key: string): T | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(this.prefix + key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  has(key: string): boolean {
    if (typeof localStorage === 'undefined') return false;
    try {
      return localStorage.getItem(this.prefix + key) !== null;
    } catch {
      return false;
    }
  }

  clear(key: string): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.removeItem(this.prefix + key);
    } catch {
      // Ignore
    }
  }
}
