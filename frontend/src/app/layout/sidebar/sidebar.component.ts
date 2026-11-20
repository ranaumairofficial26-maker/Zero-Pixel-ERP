import { Component, EventEmitter, Input, Output, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { ActivityNotificationService } from '../../core/services/activity-notification.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  host: {
    '[class.mobile-open]': 'isOpen'
  }
})
export class SidebarComponent implements OnInit {
  private router = inject(Router);
  private activityService = inject(ActivityNotificationService);

  unreadNotificationsCount = this.activityService.unreadCount;

  @Input() isOpen: boolean = false;
  @Output() closeRequested = new EventEmitter<void>();

  salesExpanded = signal<boolean>(false);
  productionExpanded = signal<boolean>(false);
  printingIntelligenceExpanded = signal<boolean>(false);
  procurementExpanded = signal<boolean>(false);
  financeDepartmentExpanded = signal<boolean>(false);
  financeSalesExpanded = signal<boolean>(false);
  financePurchasesExpanded = signal<boolean>(false);
  financeInventoryExpanded = signal<boolean>(false);
  financePayrollHrExpanded = signal<boolean>(false);
  financeAccountingReportsExpanded = signal<boolean>(false);
  financeSystemExpanded = signal<boolean>(false);

  ngOnInit(): void {
    this.syncActiveDropdowns();
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd)
    ).subscribe(() => {
      this.syncActiveDropdowns();
    });
  }

  private syncActiveDropdowns(): void {
    if (this.isSalesRouteActive()) {
      this.salesExpanded.set(true);
    }
    if (this.isProductionRouteActive()) {
      this.productionExpanded.set(true);
    }
    if (this.isPrintingIntelligenceRouteActive()) {
      this.printingIntelligenceExpanded.set(true);
    }
    if (this.isProcurementRouteActive()) {
      this.procurementExpanded.set(true);
    }
    if (this.isFinanceDepartmentRouteActive()) {
      this.financeDepartmentExpanded.set(true);
    }
    if (this.isFinanceSalesRouteActive()) {
      this.financeSalesExpanded.set(true);
    }
    if (this.isFinancePurchasesRouteActive()) {
      this.financePurchasesExpanded.set(true);
    }
    if (this.isFinanceInventoryRouteActive()) {
      this.financeInventoryExpanded.set(true);
    }
    if (this.isFinancePayrollHrRouteActive()) {
      this.financePayrollHrExpanded.set(true);
    }
    if (this.isFinanceAccountingReportsRouteActive()) {
      this.financeAccountingReportsExpanded.set(true);
    }
    if (this.isFinanceSystemRouteActive()) {
      this.financeSystemExpanded.set(true);
    }
  }

  toggleSales(): void {
    this.salesExpanded.update(v => !v);
  }

  toggleProduction(): void {
    this.productionExpanded.update(v => !v);
  }

  togglePrintingIntelligence(): void {
    this.printingIntelligenceExpanded.update(v => !v);
  }

  toggleProcurement(): void {
    this.procurementExpanded.update(v => !v);
  }

  toggleFinanceDepartment(): void {
    this.financeDepartmentExpanded.update(v => !v);
  }

  toggleFinanceSales(): void {
    this.financeSalesExpanded.update(v => !v);
  }

  toggleFinancePurchases(): void {
    this.financePurchasesExpanded.update(v => !v);
  }

  toggleFinanceInventory(): void {
    this.financeInventoryExpanded.update(v => !v);
  }

  toggleFinancePayrollHr(): void {
    this.financePayrollHrExpanded.update(v => !v);
  }

  toggleFinanceAccountingReports(): void {
    this.financeAccountingReportsExpanded.update(v => !v);
  }

  toggleFinanceSystem(): void {
    this.financeSystemExpanded.update(v => !v);
  }

  isSalesRouteActive(): boolean {
    return this.router.url.startsWith('/admin/quotations');
  }

  isProductionRouteActive(): boolean {
    return this.router.url.startsWith('/admin/production/in-house') || 
           this.router.url.startsWith('/admin/production/outsourced');
  }

  isPrintingIntelligenceRouteActive(): boolean {
    return this.router.url.startsWith('/admin/printing-intelligence');
  }

  isProcurementRouteActive(): boolean {
    return this.router.url.startsWith('/admin/procurement');
  }

  isFinanceDepartmentRouteActive(): boolean {
    return this.router.url.startsWith('/admin/finance-department');
  }

  isFinanceSalesRouteActive(): boolean {
    return this.router.url.startsWith('/admin/finance-department/sales');
  }

  isFinancePurchasesRouteActive(): boolean {
    return this.router.url.startsWith('/admin/finance-department/purchases');
  }

  isFinanceInventoryRouteActive(): boolean {
    return this.router.url.startsWith('/admin/finance-department/inventory');
  }

  isFinancePayrollHrRouteActive(): boolean {
    return this.router.url.startsWith('/admin/finance-department/payroll-hr');
  }

  isFinanceAccountingReportsRouteActive(): boolean {
    return this.router.url.startsWith('/admin/finance-department/accounting-reports');
  }

  isFinanceSystemRouteActive(): boolean {
    return this.router.url.startsWith('/admin/finance-department/system');
  }

  isRouteActive(routePath: string): boolean {
    return this.router.url.startsWith(routePath);
  }
}
