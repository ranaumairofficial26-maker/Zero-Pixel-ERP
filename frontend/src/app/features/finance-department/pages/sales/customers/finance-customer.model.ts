import { FinanceMetric, FinanceMetricStatus } from '../../dashboard/finance-dashboard.model';

export interface FinanceCustomerListItem {
  customerId: number;
  companyName: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  isActive: boolean;
  totalInvoices: number;
  totalInvoiced: number;
  totalReceived: number;
  outstandingBalance: number;
  financialStatus: string;
}

export interface FinanceCustomerListResponse {
  items: FinanceCustomerListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  receivedStatus: string;
  receivedNote: string | null;
}

export interface FinanceCustomerSummary {
  totalCustomers: number;
  totalOutstandingReceivables: FinanceMetric;
  customersWithOutstandingBalance: number;
  totalOverdueAmount: FinanceMetric;
}

export interface FinanceCustomerProfile {
  customerId: number;
  companyName: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  isActive: boolean;
  totalInvoices: number;
  totalInvoiced: FinanceMetric;
  totalReceived: FinanceMetric;
  outstandingBalance: FinanceMetric;
  overdueBalance: FinanceMetric;
  lastPaymentDate: FinanceMetric;
}

export interface FinanceCustomerInvoice {
  invoiceId: number;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string | null;
  invoiceAmount: number;
  receivedAmount: number;
  outstandingBalance: number;
  status: string;
}

export interface FinanceCustomerInvoicesResponse {
  items: FinanceCustomerInvoice[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  dueDateNote: string;
}

export interface FinanceCustomerReceipt {
  paymentDate: string;
  receiptReference: string;
  relatedInvoice: string | null;
  paymentMethod: string;
  transactionReference: string | null;
  receivedAmount: number;
  status: string;
}

export interface FinanceCustomerReceiptsResponse {
  status: FinanceMetricStatus;
  message: string;
  advanceNote: string | null;
  items: FinanceCustomerReceipt[];
}

export interface FinanceCustomerLedgerEntry {
  date: string;
  referenceNumber: string;
  transactionType: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export interface FinanceCustomerLedger {
  customerId: number;
  customerName: string;
  status: string;
  coverageNote: string;
  fromDate: string | null;
  toDate: string | null;
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  items: FinanceCustomerLedgerEntry[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
