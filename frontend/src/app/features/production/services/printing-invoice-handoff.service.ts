import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

export interface PrintingInvoiceHandoff {
  id: number;
  jobNumber: string;
  customerId: number | null;
  customerName: string;
  sentAt: string;
  invoiceId: number | null;
  items: Array<{ productName: string; description?: string; quantity: number; unitPrice: number }>;
}

@Injectable({ providedIn: 'root' })
export class PrintingInvoiceHandoffService {
  private http = inject(HttpClient);

  private get url(): string {
    const local = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
    return `${local ? 'http://localhost:5282/api' : environment.apiUrl}/printing-invoice-handoffs`;
  }

  getMyLink() {
    return this.http.get<{ invoiceUserId: number; invoiceUserName: string } | null>(`${this.url}/my-link`);
  }

  getSent() {
    return this.http.get<Array<{ jobId: number; invoiceId: number | null }>>(`${this.url}/sent`);
  }

  sendJob(jobId: number) {
    return this.http.post(`${this.url}/jobs/${jobId}`, {});
  }

  getInbox() {
    return this.http.get<PrintingInvoiceHandoff[]>(`${this.url}/inbox`);
  }

  getInboxItem(id: number) {
    return this.http.get<PrintingInvoiceHandoff>(`${this.url}/inbox/${id}`);
  }
}
