import { FinanceMetric } from '../../dashboard/finance-dashboard.model';

export interface ReceiptListItem {
  id: number;
  receiptNumber: string;
  receiptDate: string;
  customerId: number;
  customerName: string;
  invoiceCount: number;
  relatedInvoiceNumber: string | null;
  paymentMethod: string;
  receivingAccountLabel: string;
  paymentReference: string | null;
  amount: number;
  status: string;
}

export interface FinanceReceiptsListResponse {
  schemaReady: boolean;
  schemaNote: string | null;
  items: ReceiptListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface ReceiptSummary {
  schemaReady: boolean;
  periodLabel: string;
  totalReceipts: FinanceMetric;
  cashReceipts: FinanceMetric;
  bankReceipts: FinanceMetric;
  receiptsCount: number;
  totalOutstandingReceivables: FinanceMetric;
}

export interface OutstandingInvoice {
  invoiceId: number;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string | null;
  invoiceAmount: number;
  previouslyReceived: number;
  outstandingBalance: number;
}

interface ReceiptAllocationRequest {
  invoiceId: number;
  allocatedAmount: number;
  incomeTaxAmount: number;
  salesTaxAmount: number;
}

export interface CreateReceiptRequest {
  customerId: number;
  receiptDate: string;
  paymentMethod: string;
  receivingAccountId: number | null;
  paymentReference: string | null;
  amount: number;
  remarks: string | null;
  idempotencyKey: string;
  allocations: ReceiptAllocationRequest[];
}

interface ReceiptAllocationDetail {
  invoiceId: number;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceAmount: number;
  outstandingBefore: number;
  allocatedAmount: number;
  incomeTaxAmount: number;
  salesTaxAmount: number;
  outstandingAfter: number;
  currentInvoiceStatus: string;
}

export interface ReceiptDetail {
  id: number;
  receiptNumber: string;
  receiptDate: string;
  customerId: number;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  customerAddress: string | null;
  amount: number;
  paymentMethod: string;
  receivingAccountLabel: string;
  paymentReference: string | null;
  remarks: string | null;
  status: string;
  accountingIntegrationStatus: string;
  journalReference: string | null;
  createdBy: string | null;
  createdAt: string;
  reversalReference: string | null;
  reversalDate: string | null;
  reversalReason: string | null;
  reversedBy: string | null;
  allocations: ReceiptAllocationDetail[];
}
