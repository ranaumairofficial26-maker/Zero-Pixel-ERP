import { Component } from '@angular/core';

@Component({
  selector: 'app-finance-employees',
  standalone: true,
  template: `<h1 class="page-title">Employees</h1>`,
  styles: [`
    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
    }
  `]
})
export class FinanceEmployeesComponent {}
