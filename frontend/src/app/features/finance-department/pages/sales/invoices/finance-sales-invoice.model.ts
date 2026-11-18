import { FinanceMetric } from '../../dashboard/finance-dashboard.model';
import { InvoiceItem } from '../../../../invoices/models/invoice.model';

export interface FinanceSalesInvoiceSummary {
  totalInvoicedAmount: FinanceMetric;
  totalReceivedAmount: FinanceMetric;
  totalOutstandingBalance: FinanceMetric;
  totalOverdueAmount: FinanceMetric;
  totalCount: number;
}

export interface FinanceSalesInvoiceListItem {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string | null;
  customerId: number;
  customerName: string;
  companyName: string | null;
  invoiceAmount: number;
  receivedAmount: number;
  outstandingBalance: number;
  documentStatus: string;
  paymentStatus: string;
}

export interface FinanceSalesInvoiceListResponse {
  items: FinanceSalesInvoiceListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  lifecycleNote: string;
}

export interface FinanceSalesInvoiceDetail {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string | null;
  ntnNumber: string | null;
  clientPoNumber: string | null;
  customerId: number;
  customerName: string;
  companyName: string | null;
  contactNumber: string;
  email: string | null;
  billingAddress: string | null;
  subtotal: number;
  adjustmentType: string;
  adjustmentRate: number | null;
  adjustmentAmount: number;
  invoiceAmount: number;
  receivedAmount: number;
  outstandingBalance: number;
  previousBalance: number | null;
  notes: string | null;
  documentStatus: string;
  paymentStatus: string;
  createdAt: string;
  updatedAt: string;
  accountingStatus: string;
  inventoryStatus: string;
  attachmentsStatus: string;
  voidControlStatus: string;
  items: InvoiceItem[];
}
