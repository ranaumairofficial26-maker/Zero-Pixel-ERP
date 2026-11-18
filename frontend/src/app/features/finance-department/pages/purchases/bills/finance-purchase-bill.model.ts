export interface FinanceMetric {
  status?: string;
  value: number | null;
  note?: string | null;
}

export interface FinancePurchaseBillSummary {
  totalPurchaseBillsAmount: FinanceMetric;
  totalPaidAmount: FinanceMetric;
  outstandingPayables: FinanceMetric;
  overdueAmount: FinanceMetric;
  totalBillCount: number;
  unpaidBillCount: number;
  partiallyPaidBillCount: number;
  paidBillCount: number;
  scopeNote: string;
}

export interface FinancePurchaseBillListItem {
  id: number;
  internalBillNumber: string;
  supplierInvoiceNumber: string;
  supplierId: number;
  supplierName: string;
  billDate: string;
  dueDate: string;
  classification: string;
  purchaseOrderId?: number | null;
  purchaseOrderNumber?: string | null;
  productionJobNumber?: string | null;
  printingOrderNumber?: string | null;
  billAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  documentStatus: 'Active' | 'Overdue' | 'Cancelled' | string;
  paymentStatus: 'Unpaid' | 'Partially Paid' | 'Paid' | 'Cancelled' | string;
}

export interface FinancePurchaseBillListResponse {
  items: FinancePurchaseBillListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface PurchaseBillLineItem {
  id: number;
  serialNumber: number;
  description: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface PurchaseBillPaymentItem {
  id: number;
  paymentNumber: string;
  paymentDate: string;
  paymentMethod: string;
  transactionReference?: string | null;
  amount: number;
  status: string;
}

export interface FinancePurchaseBillDetail {
  id: number;
  internalBillNumber: string;
  supplierInvoiceNumber: string;
  billDate: string;
  dueDate: string;
  description?: string | null;

  supplierId: number;
  supplierName: string;
  supplierContactPerson?: string | null;
  supplierPhone?: string | null;
  supplierEmail?: string | null;
  supplierAddress?: string | null;

  purchaseOrderId?: number | null;
  purchaseOrderNumber?: string | null;
  productionJobId?: number | null;
  productionJobNumber?: string | null;
  printingOrderId?: number | null;
  printingOrderNumber?: string | null;

  subtotal: number;
  billAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  overdueAmount: number;

  documentStatus: string;
  paymentStatus: string;
  classification: string;

  accountingStatus: string;
  inventoryStatus: string;
  attachmentsStatus: string;

  createdAt: string;
  updatedAt: string;
  cancelledAt?: string | null;

  items: PurchaseBillLineItem[];
  payments: PurchaseBillPaymentItem[];
}

export interface SupplierBillAgingItem {
  billId: number;
  internalBillNumber: string;
  supplierInvoiceNumber: string;
  supplierId: number;
  supplierName: string;
  billDate: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  daysOverdue: number;
  agingCategory: string;
}

export interface SupplierBillAgingReport {
  totalNotYetDue: number;
  total1To30Days: number;
  total31To60Days: number;
  total61To90Days: number;
  totalOver90Days: number;
  totalOutstanding: number;
  items: SupplierBillAgingItem[];
}
