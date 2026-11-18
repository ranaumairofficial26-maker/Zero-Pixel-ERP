import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import {
  FinanceSalesInvoiceDetail,
  FinanceSalesInvoiceListResponse,
  FinanceSalesInvoiceSummary
} from './finance-sales-invoice.model';

@Injectable({ providedIn: 'root' })
export class FinanceSalesInvoicesService {
  private http = inject(HttpClient);

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api';
    }
    return environment.apiUrl || 'http://localhost:5282/api';
  }

  private get apiUrl(): string {
    return `${this.baseUrl}/finance/sales-invoices`;
  }

  private buildFilterParams(
    search?: string,
    customerId?: number | null,
    fromDate?: string,
    toDate?: string,
    paymentStatus?: string
  ): HttpParams {
    let params = new HttpParams();
    if (search && search.trim()) params = params.set('search', search.trim());
    if (customerId && customerId > 0) params = params.set('customerId', customerId.toString());
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    if (paymentStatus && paymentStatus !== 'all') params = params.set('paymentStatus', paymentStatus);
    return params;
  }

  getSummary(
    search?: string,
    customerId?: number | null,
    fromDate?: string,
    toDate?: string,
    paymentStatus?: string
  ): Observable<FinanceSalesInvoiceSummary> {
    const params = this.buildFilterParams(search, customerId, fromDate, toDate, paymentStatus);
    return this.http.get<FinanceSalesInvoiceSummary>(`${this.apiUrl}/summary`, { params });
  }

  getInvoices(
    search?: string,
    customerId?: number | null,
    fromDate?: string,
    toDate?: string,
    paymentStatus?: string,
    page: number = 1,
    pageSize: number = 10
  ): Observable<FinanceSalesInvoiceListResponse> {
    const params = this.buildFilterParams(search, customerId, fromDate, toDate, paymentStatus)
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    return this.http.get<FinanceSalesInvoiceListResponse>(this.apiUrl, { params });
  }

  getById(id: number): Observable<FinanceSalesInvoiceDetail> {
    return this.http.get<FinanceSalesInvoiceDetail>(`${this.apiUrl}/${id}`);
  }

  getPdfBlob(id: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${id}/pdf`, { responseType: 'blob' });
  }
}
