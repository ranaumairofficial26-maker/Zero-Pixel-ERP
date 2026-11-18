import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import {
  FinanceSupplierListResponse,
  FinanceSupplierProfile,
  FinanceSupplierSummary,
  SupplierLedgerStatement,
  SupplierPaymentHistoryResponse,
  SupplierPurchaseHistoryResponse
} from './finance-supplier.model';

@Injectable({ providedIn: 'root' })
export class FinanceSuppliersService {
  private http = inject(HttpClient);

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api';
    }
    return environment.apiUrl || 'http://localhost:5282/api';
  }

  private get apiUrl(): string {
    return `${this.baseUrl}/finance/suppliers`;
  }

  getSummary(fromDate?: string, toDate?: string): Observable<FinanceSupplierSummary> {
    let params = new HttpParams();
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    return this.http.get<FinanceSupplierSummary>(`${this.apiUrl}/summary`, { params });
  }

  getServiceCategories(): Observable<string[]> {
    return this.http.get<string[]>(`${this.apiUrl}/services`);
  }

  getSuppliers(
    search?: string,
    supplierStatus?: string,
    financialStatus?: string,
    serviceCategory?: string,
    fromDate?: string,
    toDate?: string,
    sortBy?: string,
    isAscending: boolean = true,
    page: number = 1,
    pageSize: number = 10
  ): Observable<FinanceSupplierListResponse> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString())
      .set('isAscending', String(isAscending));

    if (search && search.trim()) params = params.set('search', search.trim());
    if (supplierStatus && supplierStatus !== 'all') params = params.set('supplierStatus', supplierStatus);
    if (financialStatus && financialStatus !== 'all') params = params.set('financialStatus', financialStatus);
    if (serviceCategory && serviceCategory !== 'all') params = params.set('serviceCategory', serviceCategory);
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    if (sortBy) params = params.set('sortBy', sortBy);

    return this.http.get<FinanceSupplierListResponse>(this.apiUrl, { params });
  }

  getProfile(supplierId: number): Observable<FinanceSupplierProfile> {
    return this.http.get<FinanceSupplierProfile>(`${this.apiUrl}/${supplierId}`);
  }

  getLedger(
    supplierId: number,
    fromDate?: string,
    toDate?: string,
    transactionType?: string,
    page: number = 1,
    pageSize: number = 25
  ): Observable<SupplierLedgerStatement> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    if (transactionType && transactionType !== 'all') params = params.set('transactionType', transactionType);

    return this.http.get<SupplierLedgerStatement>(`${this.apiUrl}/${supplierId}/ledger`, { params });
  }

  getPurchaseBills(supplierId: number, page: number = 1, pageSize: number = 10): Observable<SupplierPurchaseHistoryResponse> {
    const params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());
    return this.http.get<SupplierPurchaseHistoryResponse>(`${this.apiUrl}/${supplierId}/purchase-bills`, { params });
  }

  getPayments(supplierId: number, page: number = 1, pageSize: number = 10): Observable<SupplierPaymentHistoryResponse> {
    const params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());
    return this.http.get<SupplierPaymentHistoryResponse>(`${this.apiUrl}/${supplierId}/payments`, { params });
  }

  getStatementPdf(supplierId: number, fromDate?: string, toDate?: string, transactionType?: string): Observable<Blob> {
    let params = new HttpParams();
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    if (transactionType && transactionType !== 'all') params = params.set('transactionType', transactionType);
    return this.http.get(`${this.apiUrl}/${supplierId}/statement/pdf`, { params, responseType: 'blob' });
  }

  getStatementExcel(supplierId: number, fromDate?: string, toDate?: string, transactionType?: string): Observable<Blob> {
    let params = new HttpParams();
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    if (transactionType && transactionType !== 'all') params = params.set('transactionType', transactionType);
    return this.http.get(`${this.apiUrl}/${supplierId}/statement/excel`, { params, responseType: 'blob' });
  }
}
