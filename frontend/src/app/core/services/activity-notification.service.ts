import { Injectable, signal, computed } from '@angular/core';
import { AdminUser } from '../auth/auth.model';

export type ActivityActionType =
  | 'Created'
  | 'Updated'
  | 'Deleted'
  | 'Paid'
  | 'Reversed'
  | 'Login'
  | 'Other';

export interface ActivityNotification {
  id: string;
  timestamp: string;
  userName: string;
  userEmail: string;
  module: string;
  action: ActivityActionType;
  title: string;
  details: string;
  method: string;
  read: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class ActivityNotificationService {
  private readonly STORAGE_PREFIX = 'zp_erp_activity_notifications_v2_';
  private readonly MAX_ITEMS = 300;
  private activeUserKey = this.resolveCurrentUserKey();

  notifications = signal<ActivityNotification[]>(this.loadFromStorage());
  unreadCount = computed(() => this.notifications().filter(n => !n.read).length);

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === this.getStorageKey()) {
          this.notifications.set(this.loadFromStorage());
        }
      });
    }
  }

  private resolveCurrentUserKey(): string {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return 'anon';
      const raw = window.localStorage.getItem('zeropixel_admin_user');
      if (!raw) return 'anon';
      const parsed = JSON.parse(raw);
      return (parsed?.email || 'anon').toString().trim().toLowerCase();
    } catch {
      return 'anon';
    }
  }

  private getStorageKey(): string {
    return `${this.STORAGE_PREFIX}${this.activeUserKey || 'anon'}`;
  }

  switchUserSession(email?: string | null): void {
    this.activeUserKey = email ? email.trim().toLowerCase() : 'anon';
    if (!email) {
      this.notifications.set([]);
    } else {
      this.notifications.set(this.loadFromStorage());
    }
  }

  private loadFromStorage(): ActivityNotification[] {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return [];
      const raw = window.localStorage.getItem(this.getStorageKey());
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveToStorage(list: ActivityNotification[]): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(this.getStorageKey(), JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }

  addNotification(entry: Omit<ActivityNotification, 'id' | 'timestamp' | 'read'>): void {
    const item: ActivityNotification = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      read: false
    };
    const updated = [item, ...this.notifications()].slice(0, this.MAX_ITEMS);
    this.notifications.set(updated);
    this.saveToStorage(updated);
  }

  markRead(id: string): void {
    const updated = this.notifications().map(n => (n.id === id ? { ...n, read: true } : n));
    this.notifications.set(updated);
    this.saveToStorage(updated);
  }

  markAllRead(): void {
    const updated = this.notifications().map(n => ({ ...n, read: true }));
    this.notifications.set(updated);
    this.saveToStorage(updated);
  }

  clearAll(): void {
    this.notifications.set([]);
    this.saveToStorage([]);
  }

  recordFromHttp(
    method: string,
    url: string,
    reqBody: any,
    resBody: any,
    user: AdminUser | null
  ): void {
    const upperMethod = (method || '').toUpperCase();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(upperMethod)) return;

    const path = this.extractApiPath(url);
    // Skip non-mutating calculation preview calls
    if (path.includes('/printing-calculator/calculate')) return;

    const userName =
      user?.fullName ||
      resBody?.user?.fullName ||
      resBody?.fullName ||
      user?.email ||
      resBody?.user?.email ||
      reqBody?.email ||
      'Admin User';

    const userEmail =
      user?.email ||
      resBody?.user?.email ||
      reqBody?.email ||
      '';

    const { module, entityLabel } = this.classifyModule(path);
    const { action, title } = this.classifyAction(upperMethod, path, entityLabel);
    const details = this.extractDetails(reqBody, resBody, path);

    this.addNotification({
      userName,
      userEmail,
      module,
      action,
      title,
      details,
      method: upperMethod
    });
  }

  private extractApiPath(url: string): string {
    const lower = (url || '').toLowerCase();
    const idx = lower.indexOf('/api/');
    const path = idx >= 0 ? lower.slice(idx + 4) : lower;
    return path.split('?')[0];
  }

  private classifyModule(path: string): { module: string; entityLabel: string } {
    if (path.includes('/auth/login')) return { module: 'Auth', entityLabel: 'Session' };
    if (path.includes('/admin/settings')) return { module: 'Settings', entityLabel: 'Admin Settings' };
    if (path.includes('/finance/accounting/journals')) {
      return { module: 'Accounting', entityLabel: 'Journal Entry' };
    }
    if (path.includes('/finance/accounting/accounts')) {
      return { module: 'Accounting', entityLabel: 'Chart of Account' };
    }
    if (path.includes('/invoice-backup')) return { module: 'Backup', entityLabel: 'Backup Record' };
    if (path.includes('/invoices') || path.includes('/finance/sales/invoices')) {
      return { module: 'Invoices', entityLabel: 'Invoice' };
    }
    if (path.includes('/receipts')) return { module: 'Receipts', entityLabel: 'Customer Receipt' };
    if (path.includes('/clients') || path.includes('/finance/customers')) {
      return { module: 'Customers', entityLabel: 'Customer' };
    }
    if (path.includes('/quotations')) return { module: 'Quotations', entityLabel: 'Quotation' };
    if (path.includes('/production-job-sheets')) return { module: 'Production', entityLabel: 'Production Job Sheet' };
    if (path.includes('/production-jobs')) return { module: 'Production', entityLabel: 'Production Job' };
    if (path.includes('/printing-calculator')) return { module: 'Printing Calculator', entityLabel: 'Printing Estimate' };
    if (path.includes('/supplier-bills') || path.includes('/finance/purchase-bills')) {
      return { module: 'Procurement', entityLabel: 'Supplier Bill' };
    }
    if (path.includes('/supplier-payments') || path.includes('/finance/payments')) {
      return { module: 'Procurement', entityLabel: 'Supplier Payment' };
    }
    if (path.includes('/purchase-orders')) return { module: 'Procurement', entityLabel: 'Purchase Order' };
    if (path.includes('/supplier-quotes')) return { module: 'Procurement', entityLabel: 'Supplier Quote' };
    if (path.includes('/suppliers') || path.includes('/finance/suppliers')) {
      return { module: 'Procurement', entityLabel: 'Supplier' };
    }
    return { module: 'General', entityLabel: 'Record' };
  }

  private classifyAction(
    method: string,
    path: string,
    entityLabel: string
  ): { action: ActivityActionType; title: string } {
    if (path.includes('/auth/login')) return { action: 'Login', title: 'Logged into ZeroPixel ERP' };
    if (path.includes('/change-password')) return { action: 'Updated', title: 'Changed Admin Password' };
    if (path.includes('/mark-paid')) return { action: 'Paid', title: `Marked ${entityLabel} as Paid` };
    if (path.includes('/reverse-paid') || path.includes('/reverse')) {
      return { action: 'Reversed', title: `Reversed ${entityLabel}` };
    }
    if (path.includes('/post')) return { action: 'Updated', title: `Posted ${entityLabel}` };
    if (path.includes('/restore')) return { action: 'Updated', title: `Restored ${entityLabel}` };
    if (path.includes('/opening-balance')) return { action: 'Updated', title: 'Updated Customer Opening Balance' };
    if (path.includes('/convert')) return { action: 'Created', title: `Converted ${entityLabel}` };
    if (path.includes('/duplicate')) return { action: 'Created', title: `Duplicated ${entityLabel}` };

    if (method === 'POST') return { action: 'Created', title: `Created ${entityLabel}` };
    if (method === 'PUT' || method === 'PATCH') return { action: 'Updated', title: `Updated ${entityLabel}` };
    if (method === 'DELETE') return { action: 'Deleted', title: `Deleted ${entityLabel}` };
    return { action: 'Other', title: `${entityLabel} Action` };
  }

  private extractDetails(reqBody: any, resBody: any, path: string): string {
    const src = (obj: any) => (obj && typeof obj === 'object' ? obj : {});
    const req = src(reqBody);
    const res = src(resBody);

    const parts: string[] = [];

    const ref =
      res.journalReference ||
      req.reference ||
      res.code ||
      res.invoiceNumber ||
      req.invoiceNumber ||
      res.quotationNumber ||
      req.quotationNumber ||
      res.receiptNumber ||
      res.internalBillNumber ||
      res.supplierInvoiceNumber ||
      req.supplierInvoiceNumber ||
      res.paymentNumber ||
      res.poNumber ||
      res.jobCardNumber ||
      req.jobCardNumber ||
      res.estimateNumber;
    if (ref) parts.push(String(ref));

    const name =
      res.description ||
      req.description ||
      res.name ||
      req.name ||
      res.customerName ||
      req.customerName ||
      res.companyName ||
      req.companyName ||
      res.supplierName ||
      req.supplierName ||
      res.jobName ||
      req.jobName ||
      res.estimateTitle ||
      req.estimateTitle ||
      res.fullName ||
      req.fullName;
    if (name) parts.push(String(name));

    const rawAmount =
      res.totalDebit ??
      res.total ??
      req.total ??
      res.amount ??
      req.amount ??
      res.totalAmount ??
      req.totalAmount ??
      res.grandTotal ??
      req.openingBalance;
    if (rawAmount !== undefined && rawAmount !== null && !isNaN(Number(rawAmount)) && Number(rawAmount) > 0) {
      parts.push(`Rs. ${Number(rawAmount).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`);
    }

    if (parts.length === 0) {
      const cleanPath = path.replace(/^\//, '');
      return cleanPath || 'ERP Action';
    }
    return parts.join(' · ');
  }
}
