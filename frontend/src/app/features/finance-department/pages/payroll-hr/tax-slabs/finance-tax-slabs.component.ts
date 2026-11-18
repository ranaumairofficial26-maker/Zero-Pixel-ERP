import { Component } from '@angular/core';

@Component({
  selector: 'app-finance-tax-slabs',
  standalone: true,
  template: `<h1 class="page-title">Tax Slabs</h1>`,
  styles: [`
    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
    }
  `]
})
export class FinanceTaxSlabsComponent {}
