export type ErpModuleKey =
  | 'dashboard'
  | 'customers'
  | 'sales'
  | 'production'
  | 'printing_intelligence'
  | 'procurement'
  | 'invoices'
  | 'finance'
  | 'backup'
  | 'notifications';

export interface ErpModuleDefinition {
  key: ErpModuleKey;
  label: string;
  description: string;
  defaultRoute: string;
  group: 'Finance & Billing' | 'Printing & Operations' | 'General';
}

export const ERP_MODULES: ErpModuleDefinition[] = [
  {
    key: 'finance',
    label: 'Finance Department (All)',
    description: 'Finance Dashboard, Sales, Purchases, Accounting, Journal, Reports & Year-End Close',
    defaultRoute: '/admin/finance-department/dashboard',
    group: 'Finance & Billing'
  },
  {
    key: 'invoices',
    label: 'Invoices',
    description: 'Create, edit, view, print & manage sales invoices',
    defaultRoute: '/admin/invoices',
    group: 'Finance & Billing'
  },
  {
    key: 'dashboard',
    label: 'Main Dashboard',
    description: 'Overall ERP overview & KPIs',
    defaultRoute: '/admin/dashboard',
    group: 'Printing & Operations'
  },
  {
    key: 'customers',
    label: 'Customers',
    description: 'Client directory & customer profiles',
    defaultRoute: '/admin/customers',
    group: 'Printing & Operations'
  },
  {
    key: 'sales',
    label: 'Sales (Smart Quotations)',
    description: 'Quotations, revisions & client approvals',
    defaultRoute: '/admin/quotations',
    group: 'Printing & Operations'
  },
  {
    key: 'production',
    label: 'Production',
    description: 'In-House, Outsourced & Production Job Sheets',
    defaultRoute: '/admin/production/in-house',
    group: 'Printing & Operations'
  },
  {
    key: 'printing_intelligence',
    label: 'Printing Intelligence',
    description: 'Printing cost estimator & calculator',
    defaultRoute: '/admin/printing-intelligence/printing-calculator',
    group: 'Printing & Operations'
  },
  {
    key: 'procurement',
    label: 'Procurement',
    description: 'Suppliers, Quotes, POs, Supplier Bills & Payments',
    defaultRoute: '/admin/procurement/suppliers-directory',
    group: 'Printing & Operations'
  },
  {
    key: 'backup',
    label: 'Backup (Deleted Invoices/Receipts)',
    description: 'Restore or permanently remove deleted invoices & receipts',
    defaultRoute: '/admin/invoice-backup',
    group: 'General'
  },
  {
    key: 'notifications',
    label: 'Notifications',
    description: 'Activity & system notifications feed',
    defaultRoute: '/admin/notifications',
    group: 'General'
  }
];

export const FINANCE_PRESET_MODULES: ErpModuleKey[] = [
  'finance',
  'invoices'
];

export const PRINTING_PRESET_MODULES: ErpModuleKey[] = [
  'dashboard',
  'customers',
  'sales',
  'production',
  'printing_intelligence',
  'procurement',
  'backup',
  'notifications'
];

export interface LoginRequest {
  email: string;
  password: string;
}

export type RecordScopeType = 'Own' | 'Assigned' | 'All';

export interface AuthResponse {
  token: string;
  email: string;
  fullName: string;
  role: string;
  allowedModules?: string[] | null;
  recordScope?: RecordScopeType | string;
  expiresAt: string;
}

export interface AdminUser {
  email: string;
  fullName: string;
  role: string;
  allowedModules?: string[] | null;
  recordScope?: RecordScopeType | string;
}

export interface AdminProfileResponse {
  adminName: string;
  fullName: string;
  email: string;
  role: string;
  allowedModules?: string[] | null;
  recordScope?: RecordScopeType | string;
  updatedAt: string;
  token?: string;
}

export interface UpdateAdminProfileRequest {
  adminName: string;
  email: string;
}

export interface ChangeAdminPasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface ChangePasswordResponse {
  success: boolean;
  message: string;
  token?: string;
}

export interface ManagedUser {
  id: number;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
  allowedModules: string[];
  recordScope: RecordScopeType | string;
  assignedPassword?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateManagedUserRequest {
  fullName: string;
  email: string;
  password: string;
  role: string;
  isActive: boolean;
  allowedModules: string[];
  recordScope?: RecordScopeType | string;
}

export interface UpdateManagedUserRequest {
  fullName?: string;
  email?: string;
  role?: string;
  isActive?: boolean;
  allowedModules?: string[];
  recordScope?: RecordScopeType | string;
  newPassword?: string;
}
