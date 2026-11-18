import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import {
  FinanceCustomerInvoicesResponse,
  FinanceCustomerLedger,
  FinanceCustomerListResponse,
  FinanceCustomerProfile,
  FinanceCustomerReceiptsResponse,
  FinanceCustomerSummary
} from './finance-customer.model';

@Injectable({ providedIn: 'root' })
export class FinanceCustomersService {
  private http = inject(HttpClient);

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api';
    }
    return environment.apiUrl || 'http://localhost:5282/api';
  }

  private get apiUrl(): string {
    return `${this.baseUrl}/finance/customers`;
  }

  getSummary(): Observable<FinanceCustomerSummary> {
    return this.http.get<FinanceCustomerSummary>(`${this.apiUrl}/summary`);
  }

  getCustomers(
    search?: string,
    status?: string,
    financialStatus?: string,
    page: number = 1,
    pageSize: number = 10
  ): Observable<FinanceCustomerListResponse> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    if (search && search.trim()) params = params.set('search', search.trim());
    if (status && status !== 'all') params = params.set('status', status);
    if (financialStatus && financialStatus !== 'all') params = params.set('financialStatus', financialStatus);

    return this.http.get<FinanceCustomerListResponse>(this.apiUrl, { params });
  }

  getProfile(customerId: number): Observable<FinanceCustomerProfile> {
    return this.http.get<FinanceCustomerProfile>(`${this.apiUrl}/${customerId}`);
  }

  getLedger(
    customerId: number,
    fromDate?: string,
    toDate?: string,
    page: number = 1,
    pageSize: number = 25
  ): Observable<FinanceCustomerLedger> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    if (fromDate) params = params.set('from', fromDate);
    if (toDate) params = params.set('to', toDate);

    return this.http.get<FinanceCustomerLedger>(`${this.apiUrl}/${customerId}/ledger`, { params });
  }

  getInvoices(customerId: number, page: number = 1, pageSize: number = 10): Observable<FinanceCustomerInvoicesResponse> {
    const params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    return this.http.get<FinanceCustomerInvoicesResponse>(`${this.apiUrl}/${customerId}/invoices`, { params });
  }

  getReceipts(customerId: number): Observable<FinanceCustomerReceiptsResponse> {
    return this.http.get<FinanceCustomerReceiptsResponse>(`${this.apiUrl}/${customerId}/receipts`);
  }

  getStatementPdf(customerId: number, fromDate?: string, toDate?: string): Observable<Blob> {
    let params = new HttpParams();
    if (fromDate) params = params.set('from', fromDate);
    if (toDate) params = params.set('to', toDate);

    return this.http.get(`${this.apiUrl}/${customerId}/statement/pdf`, {
      params,
      responseType: 'blob'
    });
  }
}
