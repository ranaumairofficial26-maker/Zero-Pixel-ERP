export interface FinanceMetric {
  status?: string;
  value: number | null;
  message?: string | null;
}

export interface FinancePaymentSummary {
  totalSupplierPayments: FinanceMetric;
  paidThisMonth: FinanceMetric;
  grossPaidThisMonth: number;
  reversedThisMonth: number;
  outstandingPayables: FinanceMetric;
  overduePayables: FinanceMetric;
  totalPaymentTransactions: number;
  cashPayments: FinanceMetric;
  cashPaymentCount: number;
  bankTransferPayments: FinanceMetric;
  bankTransferPaymentCount: number;
  chequePayments: FinanceMetric;
  chequePaymentCount: number;
  reversedPaymentTransactions: number;
  reversedPaymentsAmount: number;
  scopeNote: string;
}

export interface FinancePaymentListItem {
  id: number;
  paymentNumber: string;
  paymentDate: string;
  supplierId: number;
  supplierName: string;
  supplierStatus: string;
  supplierBillId: number;
  internalBillNumber: string;
  supplierInvoiceNumber: string;
  purchaseOrderNumber?: string | null;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'Cheque' | string;
  paymentAccountReference?: string | null;
  transactionReference?: string | null;
  amount: number;
  reversalAmount: number;
  netEffectiveAmount: number;
  status: 'Posted' | 'Reversed' | string;
  reversalReason?: string | null;
  reversedAt?: string | null;
  createdAt: string;
}

export interface FinancePaymentListResponse {
  items: FinancePaymentListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface FinancePaymentDetail {
  id: number;
  paymentNumber: string;
  paymentDate: string;
  amount: number;
  amountInWords: string;
  paymentMethod: string;
  status: string;

  supplierId: number;
  supplierName: string;
  supplierContactPerson?: string | null;
  supplierPhone?: string | null;
  supplierEmail?: string | null;
  supplierAddress?: string | null;
  supplierStatus: string;

  paymentAccountReference?: string | null;
  transactionReference?: string | null;
  notes?: string | null;
  companyAccountMappingStatus: string;

  supplierBillId: number;
  internalBillNumber: string;
  supplierInvoiceNumber: string;
  purchaseOrderNumber?: string | null;
  billDescription?: string | null;
  billDate: string;
  dueDate: string;
  originalBillAmount: number;
  priorSettledAmount: number;
  allocatedPaymentAmount: number;
  remainingBalanceAfterPayment: number;
  currentLiveBillBalance: number;
  currentBillStatus: string;

  attachmentsStatus: string;
  accountingStatus: string;

  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
  reversalReason?: string | null;
  reversedAt?: string | null;
  reversedBy?: string | null;
  recordIntegrityHash?: string | null;
  isIntegrityVerified: boolean;
}

export interface SupplierOutstandingBill {
  billId: number;
  internalBillNumber: string;
  supplierInvoiceNumber: string;
  purchaseOrderNumber?: string | null;
  billDate: string;
  dueDate: string;
  originalBillAmount: number;
  validPaidAmount: number;
  outstandingBalance: number;
  paymentStatus: string;
  isOverdue: boolean;
  daysOverdue: number;
}

export interface SupplierPaymentFormContext {
  supplierId: number;
  supplierName: string;
  contactPerson?: string | null;
  phoneNumber?: string | null;
  supplierStatus: string;
  receivingBankName?: string | null;
  receivingAccountTitle?: string | null;
  maskedReceivingAccountNumber?: string | null;
  totalOutstandingPayable: number;
  outstandingBills: SupplierOutstandingBill[];
}

export interface CreateFinancePaymentRequest {
  supplierId: number;
  supplierBillId: number;
  paymentDate: string;
  amount: number;
  paymentMethod: string;
  paymentAccountReference?: string | null;
  transactionReference?: string | null;
  notes?: string | null;
  idempotencyKey?: string | null;
}

export interface ReverseFinancePaymentRequest {
  reversalReason: string;
}
