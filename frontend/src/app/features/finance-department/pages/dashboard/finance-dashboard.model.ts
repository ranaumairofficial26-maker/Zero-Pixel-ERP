export type FinanceMetricStatus = 'Available' | 'IntegrationPending' | 'Error';

export interface FinanceMetric {
  status: FinanceMetricStatus;
  value: number | null;
  message: string | null;
}

export interface FinanceProfitLoss {
  status: FinanceMetricStatus;
  periodLabel: string;
  timeZone: string;
  monthlyIncome: number | null;
  monthlyExpenses: number | null;
  monthlyNetProfitLoss: number | null;
  message: string | null;
}

export interface FinanceLowStockAlert {
  itemName: string;
  availableStock: number;
  reorderLevel: number;
  unit: string;
  status: 'Out of Stock' | 'Low Stock';
}

export interface FinanceLowStockSection {
  status: FinanceMetricStatus;
  message: string | null;
  items: FinanceLowStockAlert[];
}

export interface FinanceTransaction {
  date: string;
  referenceNumber: string;
  transactionType: string;
  party: string | null;
  amount: number;
  status: string;
  cashDirection: 'Incoming' | 'Outgoing' | null;
}

export interface FinanceTransactionsSection {
  status: FinanceMetricStatus;
  message: string | null;
  items: FinanceTransaction[];
}

export interface FinanceDashboard {
  cashBalance: FinanceMetric;
  bankBalance: FinanceMetric;
  accountsReceivable: FinanceMetric;
  accountsPayable: FinanceMetric;
  inventoryValuation: FinanceMetric;
  monthlyProfitLoss: FinanceProfitLoss;
  lowStockAlerts: FinanceLowStockSection;
  recentTransactions: FinanceTransactionsSection;
  generatedAtUtc: string;
}
