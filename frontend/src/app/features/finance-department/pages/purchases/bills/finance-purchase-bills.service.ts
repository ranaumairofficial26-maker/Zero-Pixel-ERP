import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import {
  FinancePurchaseBillDetail,
  FinancePurchaseBillListResponse,
  FinancePurchaseBillSummary,
  SupplierBillAgingReport
} from './finance-purchase-bill.model';

@Injectable({ providedIn: 'root' })
export class FinancePurchaseBillsService {
  private http = inject(HttpClient);

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api';
    }
    return environment.apiUrl || 'http://localhost:5282/api';
  }

  private get apiUrl(): string {
    return `${this.baseUrl}/finance/purchase-bills`;
  }

  private buildFilterParams(filters: {
    search?: string;
    supplierId?: number | null;
    fromDate?: string;
    toDate?: string;
    documentStatus?: string;
    paymentStatus?: string;
    overdueFilter?: string;
  }): HttpParams {
    let params = new HttpParams();
    if (filters.search && filters.search.trim()) params = params.set('search', filters.search.trim());
    if (filters.supplierId) params = params.set('supplierId', filters.supplierId.toString());
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    if (filters.documentStatus && filters.documentStatus !== 'all') params = params.set('documentStatus', filters.documentStatus);
    if (filters.paymentStatus && filters.paymentStatus !== 'all') params = params.set('paymentStatus', filters.paymentStatus);
    if (filters.overdueFilter && filters.overdueFilter !== 'all') params = params.set('overdueFilter', filters.overdueFilter);
    return params;
  }

  getSummary(filters: {
    search?: string;
    supplierId?: number | null;
    fromDate?: string;
    toDate?: string;
    documentStatus?: string;
    paymentStatus?: string;
    overdueFilter?: string;
  }): Observable<FinancePurchaseBillSummary> {
    const params = this.buildFilterParams(filters);
    return this.http.get<FinancePurchaseBillSummary>(`${this.apiUrl}/summary`, { params });
  }

  getBills(filters: {
    search?: string;
    supplierId?: number | null;
    fromDate?: string;
    toDate?: string;
    documentStatus?: string;
    paymentStatus?: string;
    overdueFilter?: string;
    sortBy?: string;
    isAscending?: boolean;
    page?: number;
    pageSize?: number;
  }): Observable<FinancePurchaseBillListResponse> {
    let params = this.buildFilterParams(filters)
      .set('page', (filters.page ?? 1).toString())
      .set('pageSize', (filters.pageSize ?? 20).toString())
      .set('isAscending', String(filters.isAscending ?? false));

    if (filters.sortBy) params = params.set('sortBy', filters.sortBy);
    return this.http.get<FinancePurchaseBillListResponse>(this.apiUrl, { params });
  }

  getById(id: number): Observable<FinancePurchaseBillDetail> {
    return this.http.get<FinancePurchaseBillDetail>(`${this.apiUrl}/${id}`);
  }

  getAgingReport(): Observable<SupplierBillAgingReport> {
    return this.http.get<SupplierBillAgingReport>(`${this.apiUrl}/aging`);
  }

  downloadPdf(id: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${id}/pdf`, { responseType: 'blob' });
  }

  exportExcel(filters: {
    search?: string;
    supplierId?: number | null;
    fromDate?: string;
    toDate?: string;
    documentStatus?: string;
    paymentStatus?: string;
    overdueFilter?: string;
  }): Observable<Blob> {
    const params = this.buildFilterParams(filters);
    return this.http.get(`${this.apiUrl}/export/excel`, { params, responseType: 'blob' });
  }

  voidBill(id: number): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/${id}/void`, {});
  }

  getSuppliersDropdown(): Observable<{ items: { id: number; supplierName: string }[] }> {
    const params = new HttpParams().set('page', '1').set('pageSize', '200');
    return this.http.get<{ items: { id: number; supplierName: string }[] }>(`${this.baseUrl}/finance/suppliers`, { params });
  }
}
