import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import {
  CreateReceiptRequest,
  FinanceReceiptsListResponse,
  OutstandingInvoice,
  ReceiptDetail,
  ReceiptSummary
} from './finance-receipt.model';

@Injectable({ providedIn: 'root' })
export class FinanceReceiptsService {
  private http = inject(HttpClient);

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api';
    }
    return environment.apiUrl || 'http://localhost:5282/api';
  }

  private get apiUrl(): string {
    return `${this.baseUrl}/finance/receipts`;
  }

  getSummary(): Observable<ReceiptSummary> {
    return this.http.get<ReceiptSummary>(`${this.apiUrl}/summary`);
  }

  getReceipts(
    search?: string,
    customerId?: number | null,
    fromDate?: string,
    toDate?: string,
    paymentMethod?: string,
    status?: string,
    page: number = 1,
    pageSize: number = 10
  ): Observable<FinanceReceiptsListResponse> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    if (search && search.trim()) params = params.set('search', search.trim());
    if (customerId && customerId > 0) params = params.set('customerId', customerId.toString());
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    if (paymentMethod && paymentMethod !== 'all') params = params.set('paymentMethod', paymentMethod);
    if (status && status !== 'all') params = params.set('status', status);

    return this.http.get<FinanceReceiptsListResponse>(this.apiUrl, { params });
  }

  getOutstandingInvoices(customerId: number): Observable<OutstandingInvoice[]> {
    return this.http.get<OutstandingInvoice[]>(`${this.apiUrl}/customers/${customerId}/outstanding-invoices`);
  }

  getById(id: number): Observable<ReceiptDetail> {
    return this.http.get<ReceiptDetail>(`${this.apiUrl}/${id}`);
  }

  createReceipt(payload: CreateReceiptRequest): Observable<ReceiptDetail> {
    return this.http.post<ReceiptDetail>(this.apiUrl, payload);
  }

  reverseReceipt(id: number, reversalReason: string): Observable<ReceiptDetail> {
    return this.http.post<ReceiptDetail>(`${this.apiUrl}/${id}/reverse`, { reversalReason });
  }

  deleteReceipt(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  getPdfBlob(id: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${id}/pdf`, { responseType: 'blob' });
  }
}
