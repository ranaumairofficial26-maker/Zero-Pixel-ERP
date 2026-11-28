import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/services/toast.service';
import {
  PaperCardPrice,
  PrintingMachinePrice,
  ProductionProcessRate,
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
          <p>Manage paper, printing machine and color rates used by Production Job Sheet calculations.</p>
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

      <section class="price-card">
        <div class="card-heading">
          <div class="heading-icon">GC</div>
          <div>
            <h2>Ground Color Rate</h2>
            <p>Price per ground color. Job Sheet multiplies this rate by the selected 1 to 10 colors.</p>
          </div>
        </div>

        <div *ngIf="colorsLoading()" class="state-box">Loading ground color price...</div>
        <div *ngIf="!colorsLoading() && !groundColorPrice()" class="state-box error">
          Ground color price could not be loaded.
        </div>

        <div class="price-list" *ngIf="!colorsLoading() && groundColorPrice() as item">
          <div class="price-row">
            <div class="material-info">
              <span class="material-name">{{ item.optionLabel }}</span>
              <span class="material-meta">Editable rate multiplied by selected ground colors</span>
            </div>
            <div class="rate-control">
              <span class="currency">Rs.</span>
              <input type="number" min="0" step="0.01" [(ngModel)]="item.price"
                [disabled]="savingGroundColorId() === item.id" aria-label="Ground color price per color" />
              <span class="unit">/ color</span>
            </div>
            <button type="button" class="save-btn" (click)="saveGroundColor(item)"
              [disabled]="savingGroundColorId() === item.id || item.price < 0">
              {{ savingGroundColorId() === item.id ? 'Saving...' : 'Save Price' }}
            </button>
          </div>

          <div class="spot-color-options">
            <div class="spot-color-options-title">1–10 Ground Color Price Options</div>
            <div class="spot-color-option-grid">
              <div class="spot-color-option" *ngFor="let count of spotColorCountOptions">
                <span>{{ count }} {{ count === 1 ? 'Color' : 'Colors' }}</span>
                <strong>Rs. {{ count * item.price | number:'1.0-2' }}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="price-card">
        <div class="card-heading">
          <div class="heading-icon">SC</div>
          <div>
            <h2>Spot Color Rate</h2>
            <p>Price per spot color. Job Sheet multiplies this rate by the selected 1 to 10 colors.</p>
          </div>
        </div>

        <div *ngIf="colorsLoading()" class="state-box">Loading spot color price...</div>
        <div *ngIf="!colorsLoading() && !spotColorPrice()" class="state-box error">
          Spot color price could not be loaded.
        </div>

        <div class="price-list" *ngIf="!colorsLoading() && spotColorPrice() as item">
          <div class="price-row">
            <div class="material-info">
              <span class="material-name">{{ item.optionLabel }}</span>
              <span class="material-meta">Editable rate multiplied by selected spot colors</span>
            </div>
            <div class="rate-control">
              <span class="currency">Rs.</span>
              <input type="number" min="0" step="0.01" [(ngModel)]="item.price"
                [disabled]="savingSpotColorId() === item.id" aria-label="Spot color price per color" />
              <span class="unit">/ color</span>
            </div>
            <button type="button" class="save-btn" (click)="saveSpotColor(item)"
              [disabled]="savingSpotColorId() === item.id || item.price < 0">
              {{ savingSpotColorId() === item.id ? 'Saving...' : 'Save Price' }}
            </button>
          </div>

          <div class="spot-color-options">
            <div class="spot-color-options-title">1–10 Spot Color Price Options</div>
            <div class="spot-color-option-grid">
              <div class="spot-color-option" *ngFor="let count of spotColorCountOptions">
                <span>{{ count }} {{ count === 1 ? 'Color' : 'Colors' }}</span>
                <strong>Rs. {{ count * item.price | number:'1.0-2' }}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="price-card">
        <div class="card-heading">
          <div class="heading-icon">MC</div>
          <div>
            <h2>Printing Machine Rates</h2>
            <p>Per-plate rates used in Job Sheet printing calculations.</p>
          </div>
        </div>

        <div *ngIf="machinesLoading()" class="state-box">Loading machine prices...</div>
        <div *ngIf="!machinesLoading() && machinePrices().length === 0" class="state-box error">
          Printing machine prices could not be loaded.
        </div>

        <div class="price-list" *ngIf="!machinesLoading() && machinePrices().length > 0">
          <div class="price-row" *ngFor="let item of machinePrices()">
            <div class="material-info">
              <span class="material-name">{{ item.machineName }}</span>
              <span class="material-meta">Printing rate per plate</span>
            </div>
            <div class="rate-control">
              <span class="currency">Rs.</span>
              <input type="number" min="0.01" step="0.01" [(ngModel)]="item.ratePerPlate"
                [disabled]="savingMachineId() === item.id" aria-label="Rate per plate for {{ item.machineName }}" />
              <span class="unit">/ plate</span>
            </div>
            <button type="button" class="save-btn" (click)="saveMachine(item)"
              [disabled]="savingMachineId() === item.id || !(item.ratePerPlate > 0)">
              {{ savingMachineId() === item.id ? 'Saving...' : 'Save Price' }}
            </button>
          </div>
        </div>
      </section>

      <section class="price-card">
        <div class="card-heading">
          <div class="heading-icon">CL</div>
          <div>
            <h2>Printing Color Rates</h2>
            <p>Rates for 1 to 10 printing colors, used automatically in Job Sheet calculations.</p>
          </div>
        </div>

        <div *ngIf="colorsLoading()" class="state-box">Loading color prices...</div>
        <div *ngIf="!colorsLoading() && colorPrices().length === 0" class="state-box error">
          Printing color prices could not be loaded.
        </div>

        <div class="price-list" *ngIf="!colorsLoading() && colorPrices().length > 0">
          <div class="price-row" *ngFor="let item of colorPrices()">
            <div class="material-info">
              <span class="material-name">{{ item.optionLabel }}</span>
              <span class="material-meta">Printing color rate</span>
            </div>
            <div class="rate-control">
              <span class="currency">Rs.</span>
              <input type="number" min="0" step="0.01" [(ngModel)]="item.price"
                [disabled]="savingColorId() === item.id" aria-label="Price for {{ item.optionLabel }}" />
              <span class="unit">/ 1,000 sheets</span>
            </div>
            <button type="button" class="save-btn" (click)="saveColor(item)"
              [disabled]="savingColorId() === item.id || item.price < 0">
              {{ savingColorId() === item.id ? 'Saving...' : 'Save Price' }}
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
    .price-card { margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 14px; background: #fff; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06); overflow: hidden; }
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
    .spot-color-options { margin-top: 4px; padding-top: 16px; border-top: 1px solid #e2e8f0; }
    .spot-color-options-title { margin-bottom: 12px; color: #334155; font-size: 12px; font-weight: 800; }
    .spot-color-option-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
    .spot-color-option { display: flex; flex-direction: column; gap: 5px; padding: 12px; border: 1px solid #dbeafe; border-radius: 9px; background: #f8fbff; }
    .spot-color-option span { color: #64748b; font-size: 11px; font-weight: 700; }
    .spot-color-option strong { color: #0369a1; font-size: 13px; }
    @media (max-width: 720px) {
      .price-page { padding: 16px; }
      .page-header { flex-direction: column; }
      .price-row { grid-template-columns: 1fr; gap: 10px; }
      .save-btn { width: 100%; }
      .spot-color-option-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  `]
})
export class PaperCardPriceComponent implements OnInit {
  private service = inject(ProductionJobSheetService);
  private toast = inject(ToastService);

  prices = signal<PaperCardPrice[]>([]);
  machinePrices = signal<PrintingMachinePrice[]>([]);
  colorPrices = signal<ProductionProcessRate[]>([]);
  spotColorPrice = signal<ProductionProcessRate | null>(null);
  groundColorPrice = signal<ProductionProcessRate | null>(null);
  isLoading = signal(true);
  machinesLoading = signal(true);
  colorsLoading = signal(true);
  savingId = signal<number | null>(null);
  savingMachineId = signal<number | null>(null);
  savingColorId = signal<number | null>(null);
  savingSpotColorId = signal<number | null>(null);
  savingGroundColorId = signal<number | null>(null);
  readonly spotColorCountOptions = Array.from({ length: 10 }, (_, index) => index + 1);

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

    this.machinesLoading.set(true);
    this.service.getPrintingMachinePrices().subscribe({
      next: prices => {
        this.machinePrices.set(prices);
        this.machinesLoading.set(false);
      },
      error: err => {
        this.machinePrices.set([]);
        this.machinesLoading.set(false);
        this.toast.error(err?.error?.message || 'Failed to load printing machine prices.');
      }
    });

    this.colorsLoading.set(true);
    this.service.getProcessRates().subscribe({
      next: rates => {
        this.colorPrices.set(rates
          .filter(rate => rate.process === 'PrintingColor')
          .sort((a, b) => a.displayOrder - b.displayOrder));
        this.spotColorPrice.set(rates.find(rate =>
          rate.process === 'SpotColor' && rate.optionKey === 'Per Color'
        ) ?? null);
        this.groundColorPrice.set(rates.find(rate =>
          rate.process === 'GroundColor' && rate.optionKey === 'Per Color'
        ) ?? null);
        this.colorsLoading.set(false);
      },
      error: err => {
        this.colorPrices.set([]);
        this.spotColorPrice.set(null);
        this.groundColorPrice.set(null);
        this.colorsLoading.set(false);
        this.toast.error(err?.error?.message || 'Failed to load printing color prices.');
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

  saveMachine(item: PrintingMachinePrice): void {
    const rate = Number(item.ratePerPlate);
    if (!(rate > 0)) {
      this.toast.warning('Rate per plate must be greater than zero.');
      return;
    }

    this.savingMachineId.set(item.id);
    this.service.updatePrintingMachinePrice(item.id, rate).subscribe({
      next: updated => {
        this.machinePrices.update(items => items.map(p => p.id === updated.id ? updated : p));
        this.savingMachineId.set(null);
        this.toast.success(`${updated.machineName} rate updated to Rs. ${updated.ratePerPlate}/plate.`);
      },
      error: err => {
        this.savingMachineId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update printing machine price.');
      }
    });
  }

  saveColor(item: ProductionProcessRate): void {
    const price = Number(item.price);
    if (price < 0) {
      this.toast.warning('Color price cannot be negative.');
      return;
    }

    this.savingColorId.set(item.id);
    this.service.updateProcessRate(item.id, {
      price,
      pricingUnit: item.pricingUnit,
      minimumCharge: item.minimumCharge,
      rateSource: item.rateSource,
      isActive: item.isActive
    }).subscribe({
      next: updated => {
        this.colorPrices.update(items => items.map(p => p.id === updated.id ? updated : p));
        this.savingColorId.set(null);
        this.toast.success(`${updated.optionLabel} price updated to Rs. ${updated.price}.`);
      },
      error: err => {
        this.savingColorId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update printing color price.');
      }
    });
  }

  saveSpotColor(item: ProductionProcessRate): void {
    const price = Number(item.price);
    if (price < 0) {
      this.toast.warning('Spot color price cannot be negative.');
      return;
    }

    this.savingSpotColorId.set(item.id);
    this.service.updateProcessRate(item.id, {
      price,
      pricingUnit: item.pricingUnit,
      minimumCharge: item.minimumCharge,
      rateSource: item.rateSource,
      isActive: item.isActive
    }).subscribe({
      next: updated => {
        this.spotColorPrice.set(updated);
        this.savingSpotColorId.set(null);
        this.toast.success(`Spot color rate updated to Rs. ${updated.price} per color.`);
      },
      error: err => {
        this.savingSpotColorId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update spot color price.');
      }
    });
  }

  saveGroundColor(item: ProductionProcessRate): void {
    const price = Number(item.price);
    if (price < 0) {
      this.toast.warning('Ground color price cannot be negative.');
      return;
    }

    this.savingGroundColorId.set(item.id);
    this.service.updateProcessRate(item.id, {
      price,
      pricingUnit: item.pricingUnit,
      minimumCharge: item.minimumCharge,
      rateSource: item.rateSource,
      isActive: item.isActive
    }).subscribe({
      next: updated => {
        this.groundColorPrice.set(updated);
        this.savingGroundColorId.set(null);
        this.toast.success(`Ground color rate updated to Rs. ${updated.price} per color.`);
      },
      error: err => {
        this.savingGroundColorId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update ground color price.');
      }
    });
  }
}
