import { Routes } from '@angular/router';

export const FINANCE_DEPARTMENT_ROUTES: Routes = [
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./pages/dashboard/finance-dashboard.component').then(m => m.FinanceDashboardComponent)
  },
  // Sales
  {
    path: 'sales/customers',
    loadComponent: () => import('./pages/sales/customers/finance-customers.component').then(m => m.FinanceCustomersComponent)
  },
  {
    path: 'sales/customers/:id',
    loadComponent: () => import('./pages/sales/customers/finance-customer-profile.component').then(m => m.FinanceCustomerProfileComponent)
  },
  {
    path: 'sales/invoices',
    loadComponent: () => import('./pages/sales/invoices/finance-sales-invoices.component').then(m => m.FinanceSalesInvoicesComponent)
  },
  {
    path: 'sales/invoices/:id',
    loadComponent: () => import('./pages/sales/invoices/finance-sales-invoice-detail.component').then(m => m.FinanceSalesInvoiceDetailComponent)
  },
  {
    path: 'sales/receipts',
    loadComponent: () => import('./pages/sales/receipts/finance-receipts.component').then(m => m.FinanceReceiptsComponent)
  },
  {
    path: 'sales/receipts/create',
    loadComponent: () => import('./pages/sales/receipts/finance-receipt-form.component').then(m => m.FinanceReceiptFormComponent)
  },
  {
    path: 'sales/receipts/:id',
    loadComponent: () => import('./pages/sales/receipts/finance-receipt-detail.component').then(m => m.FinanceReceiptDetailComponent)
  },
  // Purchases
  {
    path: 'purchases/suppliers',
    loadComponent: () => import('./pages/purchases/suppliers/finance-suppliers.component').then(m => m.FinanceSuppliersComponent)
  },
  {
    path: 'purchases/suppliers/:id',
    loadComponent: () => import('./pages/purchases/suppliers/finance-supplier-profile.component').then(m => m.FinanceSupplierProfileComponent)
  },
  {
    path: 'purchases/bills',
    loadComponent: () => import('./pages/purchases/bills/finance-purchase-bills.component').then(m => m.FinancePurchaseBillsComponent)
  },
  {
    path: 'purchases/bills/aging',
    loadComponent: () => import('./pages/purchases/bills/finance-purchase-bill-aging.component').then(m => m.FinancePurchaseBillAgingComponent)
  },
  {
    path: 'purchases/bills/:id',
    loadComponent: () => import('./pages/purchases/bills/finance-purchase-bill-detail.component').then(m => m.FinancePurchaseBillDetailComponent)
  },
  {
    path: 'purchases/payments',
    loadComponent: () => import('./pages/purchases/payments/finance-payments.component').then(m => m.FinancePaymentsComponent)
  },
  {
    path: 'purchases/payments/create',
    loadComponent: () => import('./pages/purchases/payments/finance-payment-form.component').then(m => m.FinancePaymentFormComponent)
  },
  {
    path: 'purchases/payments/:id',
    loadComponent: () => import('./pages/purchases/payments/finance-payment-detail.component').then(m => m.FinancePaymentDetailComponent)
  },
  // Accounting & Reports
  {
    path: 'accounting-reports/chart-of-accounts',
    loadComponent: () => import('./pages/accounting-reports/chart-of-accounts/finance-chart-of-accounts.component').then(m => m.FinanceChartOfAccountsComponent)
  },
  {
    path: 'accounting-reports/journal',
    loadComponent: () => import('./pages/accounting-reports/journal/finance-journal.component').then(m => m.FinanceJournalComponent)
  },
  {
    path: 'accounting-reports/reports',
    loadComponent: () => import('./pages/accounting-reports/reports/finance-reports.component').then(m => m.FinanceReportsComponent)
  },
  {
    path: 'accounting-reports/year-end-close',
    loadComponent: () => import('./pages/accounting-reports/year-end-close/finance-year-end-close.component').then(m => m.FinanceYearEndCloseComponent)
  }
];
