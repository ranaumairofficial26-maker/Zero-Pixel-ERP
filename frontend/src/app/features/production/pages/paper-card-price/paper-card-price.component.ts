import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/services/toast.service';
import {
  PaperCardPrice,
  ProductionJobSheetService
} from '../../services/production-job-sheet.service';

@Component({
  selector: 'app-paper-card-price',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="price-page">
      <header class="page-header">
        <div>
          <div class="breadcrumbs">
            <a routerLink="/admin/production-sheet">Production Job Sheet</a>
            <span>/</span>
            <span>Paper Card Price</span>
          </div>
          <h1>Paper Card Price</h1>
          <p>Manage the per-kilogram paper rates used by Production Job Sheet calculations.</p>
        </div>
        <a class="back-btn" routerLink="/admin/production-sheet">← Back to Job Sheet</a>
      </header>

      <section class="price-card">
        <div class="card-heading">
          <div class="heading-icon">Rs.</div>
          <div>
            <h2>Paper Rates</h2>
            <p>Changes are saved to PostgreSQL and automatically used in new Job Sheet calculations.</p>
          </div>
        </div>

        <div *ngIf="isLoading()" class="state-box">Loading paper prices...</div>
        <div *ngIf="!isLoading() && prices().length === 0" class="state-box error">
          <span>Paper price records could not be loaded.</span>
          <button type="button" class="retry-btn" (click)="load()">Retry</button>
        </div>

        <div class="price-list" *ngIf="!isLoading() && prices().length > 0">
          <div class="price-row" *ngFor="let item of prices()">
            <div class="material-info">
              <span class="material-name">{{ item.materialName }}</span>
              <span class="material-meta">Rate per kilogram</span>
            </div>

            <div class="rate-control">
              <span class="currency">Rs.</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                [(ngModel)]="item.ratePerKg"
                [disabled]="savingId() === item.materialId"
                aria-label="Rate per kg for {{ item.materialName }}"
              />
              <span class="unit">/ kg</span>
            </div>

            <button
              type="button"
              class="save-btn"
              (click)="save(item)"
              [disabled]="savingId() === item.materialId || !(item.ratePerKg > 0)"
            >
              {{ savingId() === item.materialId ? 'Saving...' : 'Save Price' }}
            </button>
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .price-page { padding: 24px; max-width: 1080px; margin: 0 auto; color: #0f172a; }
    .page-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; margin-bottom: 22px; }
    .breadcrumbs { display: flex; gap: 8px; align-items: center; color: #64748b; font-size: 12px; margin-bottom: 8px; }
    .breadcrumbs a { color: #0284c7; text-decoration: none; font-weight: 600; }
    h1 { margin: 0; font-size: 26px; letter-spacing: -0.02em; }
    .page-header p { margin: 6px 0 0; color: #64748b; font-size: 13px; }
    .back-btn { padding: 9px 13px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; color: #334155; text-decoration: none; font-size: 12px; font-weight: 700; white-space: nowrap; }
    .price-card { border: 1px solid #e2e8f0; border-radius: 14px; background: #fff; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06); overflow: hidden; }
    .card-heading { display: flex; align-items: center; gap: 12px; padding: 18px 20px; border-bottom: 1px solid #e2e8f0; background: linear-gradient(135deg, #f0f9ff, #fff); }
    .heading-icon { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 10px; color: #fff; background: #0284c7; font-size: 13px; font-weight: 800; }
    .card-heading h2 { margin: 0; font-size: 16px; }
    .card-heading p { margin: 3px 0 0; color: #64748b; font-size: 11.5px; }
    .price-list { padding: 6px 20px 20px; }
    .price-row { display: grid; grid-template-columns: minmax(180px, 1fr) minmax(220px, 320px) 120px; align-items: center; gap: 18px; padding: 18px 0; border-bottom: 1px solid #f1f5f9; }
    .price-row:last-child { border-bottom: 0; }
    .material-name, .material-meta { display: block; }
    .material-name { font-size: 14px; font-weight: 750; }
    .material-meta { margin-top: 3px; color: #94a3b8; font-size: 11px; }
    .rate-control { display: grid; grid-template-columns: auto 1fr auto; align-items: center; border: 1px solid #cbd5e1; border-radius: 9px; overflow: hidden; background: #fff; }
    .rate-control:focus-within { border-color: #0284c7; box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.12); }
    .currency, .unit { padding: 10px; background: #f8fafc; color: #64748b; font-size: 12px; font-weight: 700; }
    input { width: 100%; min-width: 0; padding: 10px; border: 0; outline: 0; color: #0f172a; font: inherit; font-size: 13px; box-sizing: border-box; }
    .save-btn { padding: 10px 12px; border: 0; border-radius: 8px; background: #0284c7; color: #fff; font-size: 12px; font-weight: 750; cursor: pointer; }
    .save-btn:hover:not(:disabled) { background: #0369a1; }
    .save-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .state-box { padding: 30px; text-align: center; color: #64748b; }
    .state-box.error { color: #b91c1c; }
    .state-box span { display: block; }
    .retry-btn { margin-top: 10px; padding: 8px 14px; border: 1px solid #fecaca; border-radius: 7px; background: #fff; color: #b91c1c; font-weight: 700; cursor: pointer; }
    @media (max-width: 720px) {
      .price-page { padding: 16px; }
      .page-header { flex-direction: column; }
      .price-row { grid-template-columns: 1fr; gap: 10px; }
      .save-btn { width: 100%; }
    }
  `]
})
export class PaperCardPriceComponent implements OnInit {
  private service = inject(ProductionJobSheetService);
  private toast = inject(ToastService);

  prices = signal<PaperCardPrice[]>([]);
  isLoading = signal(true);
  savingId = signal<number | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.service.getPaperCardPrices().subscribe({
      next: prices => {
        this.prices.set(prices);
        this.isLoading.set(false);
      },
      error: err => {
        this.prices.set([]);
        this.isLoading.set(false);
        this.toast.error(err?.error?.message || 'Failed to load paper prices.');
      }
    });
  }

  save(item: PaperCardPrice): void {
    const rate = Number(item.ratePerKg);
    if (!(rate > 0)) {
      this.toast.warning('Rate per kg must be greater than zero.');
      return;
    }

    this.savingId.set(item.materialId);
    this.service.updatePaperCardPrice(item.materialId, rate).subscribe({
      next: updated => {
        this.prices.update(prices => prices.map(p =>
          p.materialId === updated.materialId ? updated : p
        ));
        this.savingId.set(null);
        this.toast.success(`${updated.materialName} rate updated to Rs. ${updated.ratePerKg}/kg.`);
      },
      error: err => {
        this.savingId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update paper price.');
      }
    });
  }
}
