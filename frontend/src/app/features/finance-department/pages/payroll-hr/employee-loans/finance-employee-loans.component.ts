import { Component } from '@angular/core';

@Component({
  selector: 'app-finance-employee-loans',
  standalone: true,
  template: `<h1 class="page-title">Employee Loans</h1>`,
  styles: [`
    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
    }
  `]
})
export class FinanceEmployeeLoansComponent {}
