import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import {
  CreateFinancePaymentRequest,
  FinancePaymentDetail,
  FinancePaymentListResponse,
  FinancePaymentSummary,
  ReverseFinancePaymentRequest,
  SupplierPaymentFormContext
} from './finance-payment.model';

@Injectable({ providedIn: 'root' })
export class FinancePaymentsService {
  private http = inject(HttpClient);

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api';
    }
    return environment.apiUrl || 'http://localhost:5282/api';
  }

  private get apiUrl(): string {
    return `${this.baseUrl}/finance/payments`;
  }

  private buildFilterParams(filters: {
    search?: string;
    supplierId?: number | null;
    fromDate?: string;
    toDate?: string;
    paymentMethod?: string;
    status?: string;
    payingAccount?: string;
  }): HttpParams {
    let params = new HttpParams();
    if (filters.search && filters.search.trim()) params = params.set('search', filters.search.trim());
    if (filters.supplierId) params = params.set('supplierId', filters.supplierId.toString());
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    if (filters.paymentMethod && filters.paymentMethod !== 'all') params = params.set('paymentMethod', filters.paymentMethod);
    if (filters.status && filters.status !== 'all') params = params.set('status', filters.status);
    if (filters.payingAccount && filters.payingAccount !== 'all') params = params.set('payingAccount', filters.payingAccount);
    return params;
  }

  getSummary(filters: {
    search?: string;
    supplierId?: number | null;
    fromDate?: string;
    toDate?: string;
    paymentMethod?: string;
    status?: string;
    payingAccount?: string;
  }): Observable<FinancePaymentSummary> {
    const params = this.buildFilterParams(filters);
    return this.http.get<FinancePaymentSummary>(`${this.apiUrl}/summary`, { params });
  }

  getPayments(filters: {
    search?: string;
    supplierId?: number | null;
    fromDate?: string;
    toDate?: string;
    paymentMethod?: string;
    status?: string;
    payingAccount?: string;
    sortBy?: string;
    isAscending?: boolean;
    page?: number;
    pageSize?: number;
  }): Observable<FinancePaymentListResponse> {
    let params = this.buildFilterParams(filters)
      .set('page', (filters.page ?? 1).toString())
      .set('pageSize', (filters.pageSize ?? 20).toString())
      .set('isAscending', String(filters.isAscending ?? false));

    if (filters.sortBy) params = params.set('sortBy', filters.sortBy);
    return this.http.get<FinancePaymentListResponse>(this.apiUrl, { params });
  }

  getById(id: number): Observable<FinancePaymentDetail> {
    return this.http.get<FinancePaymentDetail>(`${this.apiUrl}/${id}`);
  }

  getNextPaymentNumber(): Observable<{ paymentNumber: string }> {
    return this.http.get<{ paymentNumber: string }>(`${this.apiUrl}/next-number`);
  }

  getPayingAccounts(): Observable<string[]> {
    return this.http.get<string[]>(`${this.apiUrl}/accounts`);
  }

  getSupplierOutstandingBills(supplierId: number): Observable<SupplierPaymentFormContext> {
    return this.http.get<SupplierPaymentFormContext>(`${this.apiUrl}/suppliers/${supplierId}/outstanding-bills`);
  }

  createPayment(request: CreateFinancePaymentRequest): Observable<any> {
    return this.http.post<any>(this.apiUrl, request);
  }

  reversePayment(id: number, request: ReverseFinancePaymentRequest): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/${id}/reverse`, request);
  }

  downloadVoucherPdf(id: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${id}/voucher/pdf`, { responseType: 'blob' });
  }

  exportExcel(filters: {
    search?: string;
    supplierId?: number | null;
    fromDate?: string;
    toDate?: string;
    paymentMethod?: string;
    status?: string;
    payingAccount?: string;
  }): Observable<Blob> {
    const params = this.buildFilterParams(filters);
    return this.http.get(`${this.apiUrl}/export/excel`, { params, responseType: 'blob' });
  }

  exportPdf(filters: {
    search?: string;
    supplierId?: number | null;
    fromDate?: string;
    toDate?: string;
    paymentMethod?: string;
    status?: string;
    payingAccount?: string;
  }): Observable<Blob> {
    const params = this.buildFilterParams(filters);
    return this.http.get(`${this.apiUrl}/export/pdf`, { params, responseType: 'blob' });
  }

  getSuppliersDropdown(): Observable<{ items: { id: number; supplierName: string; supplierStatus: string; outstandingPayable: number }[] }> {
    const params = new HttpParams().set('page', '1').set('pageSize', '200');
    return this.http.get<{ items: { id: number; supplierName: string; supplierStatus: string; outstandingPayable: number }[] }>(
      `${this.baseUrl}/finance/suppliers`,
      { params }
    );
  }
}
