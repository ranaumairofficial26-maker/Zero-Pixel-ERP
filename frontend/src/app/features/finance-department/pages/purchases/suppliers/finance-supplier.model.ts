import { FinanceMetric } from '../../dashboard/finance-dashboard.model';

export interface FinanceSupplierSummary {
  totalSuppliers: number;
  activeSuppliers: number;
  totalPurchaseBillsAmount: FinanceMetric;
  totalPaymentsAmount: FinanceMetric;
  outstandingPayables: FinanceMetric;
  overduePayables: FinanceMetric;
  scopeNote: string;
}

export interface FinanceSupplierListItem {
  supplierId: number;
  supplierName: string;
  services: string[];
  contactPerson: string | null;
  phoneNumber: string | null;
  totalPurchaseBills: number;
  totalPaidAmount: number;
  outstandingPayable: number;
  overdueAmount: number;
  supplierStatus: string;
  financialStatus: string;
}

export interface FinanceSupplierListResponse {
  items: FinanceSupplierListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface SupplierRecentTx {
  date: string;
  transactionType: string;
  referenceNumber: string;
  amount: number;
  status: string;
}

export interface FinanceSupplierProfile {
  supplierId: number;
  supplierName: string;
  contactPerson: string | null;
  phoneNumber: string | null;
  email: string | null;
  address: string | null;
  leadTimeWorkingDays: number | null;
  supplierStatus: string;
  services: string[];
  bankName: string | null;
  accountName: string | null;
  maskedAccountNumber: string | null;
  totalPurchaseAmount: FinanceMetric;
  totalPaidAmount: FinanceMetric;
  outstandingPayable: FinanceMetric;
  overdueAmount: FinanceMetric;
  totalEligibleBills: number;
  unpaidBillCount: number;
  partiallyPaidBillCount: number;
  latestPaymentDate: string | null;
  recentTransactions: SupplierRecentTx[];
}

export interface SupplierLedgerEntry {
  date: string;
  transactionType: string;
  referenceNumber: string;
  description: string;
  debit: number;
  credit: number;
  runningPayableBalance: number;
}

export interface SupplierLedgerStatement {
  supplierId: number;
  supplierName: string;
  coverageNote: string;
  fromDate: string | null;
  toDate: string | null;
  transactionTypeFilter: string | null;
  isFilteredSubset: boolean;
  openingPayable: number;
  totalPeriodDebits: number;
  totalPeriodCredits: number;
  closingPayable: number;
  items: SupplierLedgerEntry[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface SupplierPurchaseHistoryItem {
  id: number;
  internalBillNumber: string;
  supplierInvoiceNumber: string;
  billDate: string;
  dueDate: string;
  billAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  documentStatus: string;
  paymentStatus: string;
}

export interface SupplierPurchaseHistoryResponse {
  items: SupplierPurchaseHistoryItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface SupplierPaymentHistoryItem {
  id: number;
  paymentNumber: string;
  paymentDate: string;
  supplierBillId: number;
  relatedBillReference: string;
  paymentMethod: string;
  companyPayingAccount: string;
  transactionReference: string | null;
  paidAmount: number;
  paymentStatus: string;
}

export interface SupplierPaymentHistoryResponse {
  items: SupplierPaymentHistoryItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
