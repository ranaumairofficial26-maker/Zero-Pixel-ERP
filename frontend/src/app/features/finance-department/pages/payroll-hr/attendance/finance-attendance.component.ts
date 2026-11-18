import { Component } from '@angular/core';

@Component({
  selector: 'app-finance-attendance',
  standalone: true,
  template: `<h1 class="page-title">Attendance</h1>`,
  styles: [`
    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
    }
  `]
})
export class FinanceAttendanceComponent {}
