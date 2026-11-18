import { Component } from '@angular/core';

@Component({
  selector: 'app-finance-year-end-close',
  standalone: true,
  template: `<h1 class="page-title">Year-End Close</h1>`,
  styles: [`
    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
    }
  `]
})
export class FinanceYearEndCloseComponent {}
