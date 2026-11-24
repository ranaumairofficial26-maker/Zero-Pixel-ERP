import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface MonitoringRecord {
  recordId: number;
  reference: string;
  module: string;
  moduleKey: string;
  entityLabel: string;
  subLabel?: string | null;
  createdByUserId: number;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  status: string;
  amount?: number | null;
  details: string;
}

export interface DataExplorerResponse {
  totalCount: number;
  selectedUserId?: number | null;
  selectedUserName: string;
  moduleCounts: Record<string, number>;
  records: MonitoringRecord[];
}

export interface MonitoringActivityEvent {
  timestamp: string;
  userName: string;
  module: string;
  action: string;
  recordReference: string;
  description: string;
  result: string;
}

export interface ActivityHistoryResponse {
  totalCount: number;
  events: MonitoringActivityEvent[];
}

export interface UserPerformanceItem {
  userId: number;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
  recordScope: string;
  customersCreated: number;
  quotationsCreated: number;
  invoicesCreated: number;
  invoicesPaid: number;
  printingOrdersCreated: number;
  productionJobsCreated: number;
  productionJobsCompleted: number;
  productionJobsAssigned: number;
  jobSheetsCreated: number;
  supplierBillsCreated: number;
  receiptsRecorded: number;
  journalsPosted: number;
}

export interface UserPerformanceResponse {
  users: UserPerformanceItem[];
}

@Injectable({
  providedIn: 'root'
})
export class UserMonitoringService {
  private http = inject(HttpClient);

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api/admin/user-monitoring';
    }
    return `${environment.apiUrl || 'http://localhost:5282/api'}/admin/user-monitoring`;
  }

  getDataExplorer(filters: {
    userId?: number | null;
    module?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
  }): Observable<DataExplorerResponse> {
    let params = new HttpParams();
    if (filters.userId && filters.userId > 0) params = params.set('userId', String(filters.userId));
    if (filters.module && filters.module !== 'all') params = params.set('module', filters.module);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    return this.http.get<DataExplorerResponse>(`${this.baseUrl}/data-explorer`, { params });
  }

  getActivityHistory(filters: {
    userId?: number | null;
    module?: string;
    action?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
  }): Observable<ActivityHistoryResponse> {
    let params = new HttpParams();
    if (filters.userId && filters.userId > 0) params = params.set('userId', String(filters.userId));
    if (filters.module && filters.module !== 'all') params = params.set('module', filters.module);
    if (filters.action && filters.action !== 'all') params = params.set('action', filters.action);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    return this.http.get<ActivityHistoryResponse>(`${this.baseUrl}/activity-history`, { params });
  }

  getPerformance(filters: {
    userId?: number | null;
    fromDate?: string;
    toDate?: string;
  }): Observable<UserPerformanceResponse> {
    let params = new HttpParams();
    if (filters.userId && filters.userId > 0) params = params.set('userId', String(filters.userId));
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    return this.http.get<UserPerformanceResponse>(`${this.baseUrl}/performance`, { params });
  }
}
