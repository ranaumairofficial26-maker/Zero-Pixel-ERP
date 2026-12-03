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
          <p>Manage paper, machine, color, UV, Die/Block and Binding/Finishing rates used by Production Job Sheet calculations.</p>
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

            <div class="row-actions">
              <button type="button" class="save-btn" (click)="save(item)"
                [disabled]="savingId() === item.materialId || !(item.ratePerKg > 0)">
                {{ savingId() === item.materialId ? 'Saving...' : 'Save Price' }}
              </button>
              <button type="button" class="remove-btn" (click)="removePaper(item)"
                [disabled]="removingPaperId() === item.materialId">
                {{ removingPaperId() === item.materialId ? 'Removing...' : 'Remove' }}
              </button>
            </div>
          </div>

          <div class="custom-option-box paper-custom-box">
            <div class="custom-option-heading">
              <strong>Add Custom Paper / Card</strong>
              <span>The new material will appear in Production Job Sheet paper dropdowns.</span>
            </div>
            <div class="custom-option-grid fixed-unit-grid">
              <label>
                <span>Paper / Card Name</span>
                <input type="text" [(ngModel)]="newPaperName" maxlength="150" placeholder="e.g. Kraft Paper" />
              </label>
              <label>
                <span>Price (PKR)</span>
                <input type="number" min="0.01" step="0.01" [(ngModel)]="newPaperPrice" placeholder="0" />
              </label>
              <div class="fixed-unit"><span>Pricing Unit</span><strong>kg</strong></div>
              <button type="button" class="save-btn add-option-btn" (click)="addPaper()"
                [disabled]="addingPaper() || !newPaperName.trim() || !(newPaperPrice && newPaperPrice > 0)">
                {{ addingPaper() ? 'Adding...' : 'Add Custom Option' }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="price-card die-block-card">
        <div class="card-heading">
          <div class="heading-icon">DB</div>
          <div>
            <h2>Die &amp; Block Making Prices</h2>
            <p>Set prices for Point 7 dropdown options, or add and remove custom options.</p>
          </div>
        </div>

        <div *ngIf="dieBlockLoading()" class="state-box">Loading Die &amp; Block Making prices...</div>
        <div *ngIf="!dieBlockLoading() && dieBlockPrices().length === 0" class="state-box error">
          No Die &amp; Block Making options found. Add a custom option below.
        </div>

        <div class="price-list" *ngIf="!dieBlockLoading()">
          <div class="price-row die-block-row" *ngFor="let item of dieBlockPrices()">
            <div class="material-info">
              <span class="material-name">{{ item.optionLabel }}</span>
              <span class="material-meta">Point 7 dropdown option</span>
            </div>

            <div class="rate-control">
              <span class="currency">Rs.</span>
              <input type="number" min="0" step="0.01" [(ngModel)]="item.price"
                [disabled]="savingDieBlockId() === item.id" aria-label="Price for {{ item.optionLabel }}" />
              <span class="unit">/ {{ item.pricingUnit }}</span>
            </div>

            <div class="row-actions">
              <button type="button" class="save-btn" (click)="saveDieBlock(item)"
                [disabled]="savingDieBlockId() === item.id || item.price < 0">
                {{ savingDieBlockId() === item.id ? 'Saving...' : 'Save Price' }}
              </button>
              <button type="button" class="remove-btn" (click)="removeDieBlock(item)"
                [disabled]="removingDieBlockId() === item.id">
                {{ removingDieBlockId() === item.id ? 'Removing...' : 'Remove' }}
              </button>
            </div>
          </div>

          <div class="custom-option-box">
            <div class="custom-option-heading">
              <strong>Add Custom Option</strong>
              <span>This option will appear in the Production Job Sheet Point 7 dropdown.</span>
            </div>
            <div class="custom-option-grid">
              <label>
                <span>Option Name</span>
                <input type="text" [(ngModel)]="newDieBlockName" maxlength="80" placeholder="e.g. Wooden Block" />
              </label>
              <label>
                <span>Price (PKR)</span>
                <input type="number" min="0" step="0.01" [(ngModel)]="newDieBlockPrice" placeholder="0" />
              </label>
              <label>
                <span>Pricing Unit</span>
                <select [(ngModel)]="newDieBlockUnit">
                  <option value="Job">Job</option>
                  <option value="Sq. In.">Sq. In. (Square per Inch)</option>
                </select>
              </label>
              <button type="button" class="save-btn add-option-btn" (click)="addDieBlock()"
                [disabled]="addingDieBlock() || !newDieBlockName.trim()">
                {{ addingDieBlock() ? 'Adding...' : 'Add Custom Option' }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="price-card binding-card">
        <div class="card-heading">
          <div class="heading-icon">BF</div>
          <div>
            <h2>Binding / Finishing Prices</h2>
            <p>Manage prices and options used by the Production Job Sheet Point 8 dropdown.</p>
          </div>
        </div>

        <div *ngIf="bindingLoading()" class="state-box">Loading Binding/Finishing prices...</div>
        <div *ngIf="!bindingLoading() && bindingPrices().length === 0" class="state-box error">
          No Binding/Finishing options found. Add an option below.
        </div>

        <div class="price-list" *ngIf="!bindingLoading()">
          <div class="price-row binding-row" *ngFor="let item of bindingPrices()">
            <div class="material-info">
              <span class="material-name">{{ item.optionLabel }}</span>
              <span class="material-meta">Point 8 dropdown option</span>
            </div>

            <div class="rate-control">
              <span class="currency">Rs.</span>
              <input type="number" min="0" step="0.01" [(ngModel)]="item.price"
                [disabled]="savingBindingId() === item.id" aria-label="Price for {{ item.optionLabel }}" />
              <span class="unit">/ {{ item.pricingUnit }}</span>
            </div>

            <div class="row-actions">
              <button type="button" class="save-btn" (click)="saveBinding(item)"
                [disabled]="savingBindingId() === item.id || item.price < 0">
                {{ savingBindingId() === item.id ? 'Saving...' : 'Save Price' }}
              </button>
              <button type="button" class="remove-btn" (click)="removeBinding(item)"
                [disabled]="removingBindingId() === item.id">
                {{ removingBindingId() === item.id ? 'Removing...' : 'Remove' }}
              </button>
            </div>
          </div>

          <div class="custom-option-box">
            <div class="custom-option-heading">
              <strong>Add Binding / Finishing Option</strong>
              <span>The new option will appear in the Production Job Sheet Point 8 dropdown.</span>
            </div>
            <div class="custom-option-grid">
              <label>
                <span>Option Name</span>
                <input type="text" [(ngModel)]="newBindingName" maxlength="80" placeholder="e.g. Thread Binding" />
              </label>
              <label>
                <span>Price (PKR)</span>
                <input type="number" min="0" step="0.01" [(ngModel)]="newBindingPrice" placeholder="0" />
              </label>
              <label>
                <span>Pricing Unit</span>
                <input type="text" [(ngModel)]="newBindingUnit" maxlength="60" placeholder="Book" />
              </label>
              <button type="button" class="save-btn add-option-btn" (click)="addBinding()"
                [disabled]="addingBinding() || !newBindingName.trim()">
                {{ addingBinding() ? 'Adding...' : 'Add Custom Option' }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="price-card standalone-process-price-card">
        <div class="card-heading">
          <div class="heading-icon">VC</div>
          <div>
            <h2>Varnish Coating / Die Punching Prices</h2>
            <p>Set the rates used by the Production Job Sheet when either process is selected.</p>
          </div>
        </div>

        <div *ngIf="standaloneProcessLoading()" class="state-box">Loading process prices...</div>
        <div *ngIf="!standaloneProcessLoading() && standaloneProcessPrices().length === 0" class="state-box error">
          Varnish Coating and Die Punching prices could not be loaded.
        </div>

        <div class="price-list" *ngIf="!standaloneProcessLoading() && standaloneProcessPrices().length > 0">
          <div class="price-row" *ngFor="let item of standaloneProcessPrices()">
            <div class="material-info">
              <span class="material-name">{{ item.optionLabel }}</span>
              <span class="material-meta">
                {{ item.optionKey === 'Varnish Coating' ? 'Production Job Sheet Module 8' : 'Production Job Sheet Module 11' }}
              </span>
            </div>
            <div class="rate-control">
              <span class="currency">Rs.</span>
              <input type="number" min="0" step="0.01" [(ngModel)]="item.price"
                [disabled]="savingStandaloneProcessId() === item.id" aria-label="Price for {{ item.optionLabel }}" />
              <span class="unit">/ {{ item.optionKey === 'Varnish Coating' ? 'sheet' : 'piece' }}</span>
            </div>
            <button type="button" class="save-btn" (click)="saveStandaloneProcess(item)"
              [disabled]="savingStandaloneProcessId() === item.id || item.price < 0">
              {{ savingStandaloneProcessId() === item.id ? 'Saving...' : 'Save Price' }}
            </button>
          </div>
        </div>
      </section>

      <section class="price-card uv-process-price-card">
        <div class="card-heading">
          <div class="heading-icon">UV</div>
          <div>
            <h2>Spot UV / Drip Off Prices</h2>
            <p>Prices start at zero. Set the per-sheet rate here when required by the Production Job Sheet.</p>
          </div>
        </div>

        <div *ngIf="uvProcessLoading()" class="state-box">Loading UV process prices...</div>
        <div *ngIf="!uvProcessLoading() && uvProcessPrices().length === 0" class="state-box error">
          Spot UV and Drip Off prices could not be loaded.
        </div>

        <div class="price-list" *ngIf="!uvProcessLoading() && uvProcessPrices().length > 0">
          <div class="price-row" *ngFor="let item of uvProcessPrices()">
            <div class="material-info">
              <span class="material-name">{{ item.optionLabel }}</span>
              <span class="material-meta">Production Job Sheet Module 5</span>
            </div>
            <div class="rate-control">
              <span class="currency">Rs.</span>
              <input type="number" min="0" step="0.01" [(ngModel)]="item.price"
                [disabled]="savingUvProcessId() === item.id" aria-label="Price for {{ item.optionLabel }}" />
              <span class="unit">/ sheet</span>
            </div>
            <button type="button" class="save-btn" (click)="saveUvProcess(item)"
              [disabled]="savingUvProcessId() === item.id || item.price < 0">
              {{ savingUvProcessId() === item.id ? 'Saving...' : 'Save Price' }}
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
            <div class="row-actions">
              <button type="button" class="save-btn" (click)="saveMachine(item)"
                [disabled]="savingMachineId() === item.id || !(item.ratePerPlate > 0)">
                {{ savingMachineId() === item.id ? 'Saving...' : 'Save Price' }}
              </button>
              <button type="button" class="remove-btn" (click)="removeMachine(item)"
                [disabled]="removingMachineId() === item.id">
                {{ removingMachineId() === item.id ? 'Removing...' : 'Remove' }}
              </button>
            </div>
          </div>

          <div class="custom-option-box machine-custom-box">
            <div class="custom-option-heading">
              <strong>Add Custom Printing Machine</strong>
              <span>The new machine will appear in Production Job Sheet machine dropdowns.</span>
            </div>
            <div class="custom-option-grid fixed-unit-grid">
              <label>
                <span>Machine Name</span>
                <input type="text" [(ngModel)]="newMachineName" maxlength="100" placeholder="e.g. Komori 4 Color" />
              </label>
              <label>
                <span>Price (PKR)</span>
                <input type="number" min="0.01" step="0.01" [(ngModel)]="newMachinePrice" placeholder="0" />
              </label>
              <div class="fixed-unit"><span>Pricing Unit</span><strong>plate</strong></div>
              <button type="button" class="save-btn add-option-btn" (click)="addMachine()"
                [disabled]="addingMachine() || !newMachineName.trim() || !(newMachinePrice && newMachinePrice > 0)">
                {{ addingMachine() ? 'Adding...' : 'Add Custom Option' }}
              </button>
            </div>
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

      <div class="action-popup" *ngIf="actionPopup() as popup" [class.error]="popup.type === 'error'">
        <div class="popup-icon">{{ popup.type === 'error' ? '!' : '✓' }}</div>
        <div>
          <strong>{{ popup.type === 'error' ? 'Action Failed' : 'Success' }}</strong>
          <span>{{ popup.message }}</span>
        </div>
        <button type="button" (click)="actionPopup.set(null)" aria-label="Close notification">×</button>
      </div>

      <div class="confirm-backdrop" *ngIf="confirmDialog() as dialog" (click)="closeConfirmDialog()">
        <div class="confirm-dialog" (click)="$event.stopPropagation()" role="dialog" aria-modal="true">
          <div class="confirm-icon">!</div>
          <h3>{{ dialog.title }}</h3>
          <p>{{ dialog.message }}</p>
          <div class="confirm-actions">
            <button type="button" class="cancel-btn" (click)="closeConfirmDialog()">Cancel</button>
            <button type="button" class="confirm-remove-btn" (click)="confirmRemoval()">Remove</button>
          </div>
        </div>
      </div>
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
    .die-block-card .card-heading { background: linear-gradient(135deg, #faf5ff, #fff); }
    .die-block-card .heading-icon { background: #7c3aed; }
    .die-block-row { grid-template-columns: minmax(180px, 1fr) minmax(220px, 320px) 220px; }
    .row-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .remove-btn { padding: 10px 12px; border: 1px solid #fecaca; border-radius: 8px; background: #fff; color: #b91c1c; font-size: 12px; font-weight: 750; cursor: pointer; }
    .remove-btn:hover:not(:disabled) { background: #fef2f2; }
    .remove-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .custom-option-box { margin-top: 8px; padding: 18px; border: 1px dashed #c4b5fd; border-radius: 11px; background: #faf5ff; }
    .custom-option-heading strong, .custom-option-heading span { display: block; }
    .custom-option-heading strong { color: #5b21b6; font-size: 14px; }
    .custom-option-heading span { margin-top: 3px; color: #64748b; font-size: 11px; }
    .custom-option-grid { display: grid; grid-template-columns: minmax(180px, 1fr) 150px minmax(160px, 190px) auto; gap: 12px; align-items: end; margin-top: 14px; }
    .custom-option-grid label > span { display: block; margin-bottom: 5px; color: #475569; font-size: 11px; font-weight: 750; }
    .custom-option-grid input, .custom-option-grid select { width: 100%; height: 39px; padding: 0 10px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; box-sizing: border-box; font-size: 13px; color: #0f172a; }
    .custom-option-grid input:focus, .custom-option-grid select:focus { outline: none; border-color: #7c3aed; box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.1); }
    .fixed-unit { min-height: 39px; padding: 7px 10px; border: 1px solid #ddd6fe; border-radius: 8px; background: #fff; box-sizing: border-box; }
    .fixed-unit span, .fixed-unit strong { display: block; }
    .fixed-unit span { color: #64748b; font-size: 9px; font-weight: 700; }
    .fixed-unit strong { margin-top: 2px; color: #5b21b6; font-size: 12px; }
    .paper-custom-box, .machine-custom-box { background: #f8fbff; border-color: #93c5fd; }
    .paper-custom-box .custom-option-heading strong, .machine-custom-box .custom-option-heading strong { color: #0369a1; }
    .paper-custom-box .add-option-btn, .machine-custom-box .add-option-btn { background: #0284c7; }
    .add-option-btn { background: #7c3aed; white-space: nowrap; }
    .add-option-btn:hover:not(:disabled) { background: #6d28d9; }
    .action-popup { position: fixed; z-index: 1200; top: 22px; right: 22px; display: grid; grid-template-columns: 38px minmax(220px, 1fr) auto; align-items: center; gap: 11px; max-width: 390px; padding: 14px 15px; border: 1px solid #86efac; border-radius: 12px; background: #f0fdf4; color: #14532d; box-shadow: 0 18px 45px rgba(15, 23, 42, 0.22); animation: popup-in 180ms ease-out; }
    .action-popup.error { border-color: #fca5a5; background: #fef2f2; color: #7f1d1d; }
    .popup-icon { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: #16a34a; color: #fff; font-size: 20px; font-weight: 900; }
    .action-popup.error .popup-icon { background: #dc2626; }
    .action-popup strong, .action-popup span { display: block; }
    .action-popup strong { font-size: 13px; }
    .action-popup span { margin-top: 2px; font-size: 11.5px; line-height: 1.4; }
    .action-popup > button { border: 0; background: transparent; color: currentColor; font-size: 22px; cursor: pointer; }
    .confirm-backdrop { position: fixed; z-index: 1300; inset: 0; display: grid; place-items: center; padding: 20px; background: rgba(15, 23, 42, 0.58); backdrop-filter: blur(4px); animation: fade-in 150ms ease-out; }
    .confirm-dialog { width: min(420px, 100%); padding: 26px; border: 1px solid #fecaca; border-radius: 16px; background: #fff; text-align: center; box-shadow: 0 25px 70px rgba(15, 23, 42, 0.35); animation: dialog-in 180ms ease-out; }
    .confirm-icon { display: grid; place-items: center; width: 52px; height: 52px; margin: 0 auto 14px; border-radius: 50%; background: #fee2e2; color: #dc2626; font-size: 27px; font-weight: 900; }
    .confirm-dialog h3 { margin: 0; color: #0f172a; font-size: 19px; }
    .confirm-dialog p { margin: 9px 0 22px; color: #64748b; font-size: 13px; line-height: 1.5; }
    .confirm-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .cancel-btn, .confirm-remove-btn { padding: 11px 14px; border-radius: 9px; font-size: 12px; font-weight: 800; cursor: pointer; }
    .cancel-btn { border: 1px solid #cbd5e1; background: #fff; color: #334155; }
    .confirm-remove-btn { border: 1px solid #dc2626; background: #dc2626; color: #fff; }
    .confirm-remove-btn:hover { background: #b91c1c; }
    @keyframes popup-in { from { opacity: 0; transform: translateY(-10px) scale(.98); } to { opacity: 1; transform: none; } }
    @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes dialog-in { from { opacity: 0; transform: translateY(12px) scale(.96); } to { opacity: 1; transform: none; } }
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
      .die-block-row { grid-template-columns: 1fr; }
      .custom-option-grid { grid-template-columns: 1fr; }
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
  dieBlockPrices = signal<ProductionProcessRate[]>([]);
  bindingPrices = signal<ProductionProcessRate[]>([]);
  standaloneProcessPrices = signal<ProductionProcessRate[]>([]);
  uvProcessPrices = signal<ProductionProcessRate[]>([]);
  isLoading = signal(true);
  machinesLoading = signal(true);
  colorsLoading = signal(true);
  dieBlockLoading = signal(true);
  bindingLoading = signal(true);
  standaloneProcessLoading = signal(true);
  uvProcessLoading = signal(true);
  savingId = signal<number | null>(null);
  removingPaperId = signal<number | null>(null);
  addingPaper = signal(false);
  savingMachineId = signal<number | null>(null);
  removingMachineId = signal<number | null>(null);
  addingMachine = signal(false);
  savingColorId = signal<number | null>(null);
  savingSpotColorId = signal<number | null>(null);
  savingGroundColorId = signal<number | null>(null);
  savingDieBlockId = signal<number | null>(null);
  removingDieBlockId = signal<number | null>(null);
  addingDieBlock = signal(false);
  savingBindingId = signal<number | null>(null);
  removingBindingId = signal<number | null>(null);
  addingBinding = signal(false);
  savingUvProcessId = signal<number | null>(null);
  savingStandaloneProcessId = signal<number | null>(null);
  newDieBlockName = '';
  newDieBlockPrice: number | null = null;
  newDieBlockUnit = 'Job';
  newBindingName = '';
  newBindingPrice: number | null = null;
  newBindingUnit = 'Book';
  newPaperName = '';
  newPaperPrice: number | null = null;
  newMachineName = '';
  newMachinePrice: number | null = null;
  actionPopup = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  confirmDialog = signal<{ title: string; message: string; onConfirm: () => void } | null>(null);
  private actionPopupTimer: ReturnType<typeof setTimeout> | null = null;
  readonly spotColorCountOptions = Array.from({ length: 10 }, (_, index) => index + 1);

  ngOnInit(): void {
    this.load();
  }

  private showActionPopup(message: string, type: 'success' | 'error' = 'success'): void {
    if (this.actionPopupTimer) clearTimeout(this.actionPopupTimer);
    this.actionPopup.set({ message, type });
    this.actionPopupTimer = setTimeout(() => this.actionPopup.set(null), 3500);
  }

  private openConfirmDialog(title: string, message: string, onConfirm: () => void): void {
    this.confirmDialog.set({ title, message, onConfirm });
  }

  closeConfirmDialog(): void {
    this.confirmDialog.set(null);
  }

  confirmRemoval(): void {
    const dialog = this.confirmDialog();
    if (!dialog) return;
    this.confirmDialog.set(null);
    dialog.onConfirm();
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
    this.dieBlockLoading.set(true);
    this.bindingLoading.set(true);
    this.standaloneProcessLoading.set(true);
    this.uvProcessLoading.set(true);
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
        this.dieBlockPrices.set(rates
          .filter(rate => rate.process === 'DieBlockMaking' && rate.optionKey !== 'Die Punching')
          .sort((a, b) => a.displayOrder - b.displayOrder));
        this.bindingPrices.set(rates
          .filter(rate => rate.process === 'Binding')
          .sort((a, b) => a.displayOrder - b.displayOrder));
        this.uvProcessPrices.set(rates
          .filter(rate => rate.process === 'UvCoating' && ['Spot UV', 'Drip Off'].includes(rate.optionKey))
          .sort((a, b) => a.displayOrder - b.displayOrder));
        this.standaloneProcessPrices.set(rates
          .filter(rate =>
            (rate.process === 'VarnishCoating' && rate.optionKey === 'Varnish Coating') ||
            (rate.process === 'DieBlockMaking' && rate.optionKey === 'Die Punching')
          )
          .sort((a, b) => a.optionKey === 'Varnish Coating' ? -1 : b.optionKey === 'Varnish Coating' ? 1 : 0));
        this.colorsLoading.set(false);
        this.dieBlockLoading.set(false);
        this.bindingLoading.set(false);
        this.standaloneProcessLoading.set(false);
        this.uvProcessLoading.set(false);
      },
      error: err => {
        this.colorPrices.set([]);
        this.spotColorPrice.set(null);
        this.groundColorPrice.set(null);
        this.dieBlockPrices.set([]);
        this.bindingPrices.set([]);
        this.standaloneProcessPrices.set([]);
        this.uvProcessPrices.set([]);
        this.colorsLoading.set(false);
        this.dieBlockLoading.set(false);
        this.bindingLoading.set(false);
        this.standaloneProcessLoading.set(false);
        this.uvProcessLoading.set(false);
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
        this.showActionPopup(`${updated.materialName} rate updated to Rs. ${updated.ratePerKg}/kg.`);
      },
      error: err => {
        this.savingId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update paper price.');
      }
    });
  }

  addPaper(): void {
    const materialName = this.newPaperName.trim();
    const ratePerKg = Number(this.newPaperPrice);
    if (!materialName || !(ratePerKg > 0)) {
      this.toast.warning('Enter a paper/card name and a price greater than zero.');
      return;
    }

    this.addingPaper.set(true);
    this.service.createPaperCardPrice(materialName, ratePerKg).subscribe({
      next: created => {
        this.prices.update(items => [...items, created]);
        this.newPaperName = '';
        this.newPaperPrice = null;
        this.addingPaper.set(false);
        this.showActionPopup(`${created.materialName} added to paper options.`);
      },
      error: err => {
        this.addingPaper.set(false);
        this.toast.error(err?.error?.message || 'Failed to add custom paper/card.');
      }
    });
  }

  removePaper(item: PaperCardPrice): void {
    this.openConfirmDialog(
      'Remove Paper / Card?',
      `Are you sure you want to remove "${item.materialName}" from paper options?`,
      () => this.confirmRemovePaper(item)
    );
  }

  private confirmRemovePaper(item: PaperCardPrice): void {
    this.removingPaperId.set(item.materialId);
    this.service.removePaperCardPrice(item.materialId).subscribe({
      next: () => {
        this.prices.update(items => items.filter(p => p.materialId !== item.materialId));
        this.removingPaperId.set(null);
        this.showActionPopup(`${item.materialName} removed.`);
      },
      error: err => {
        this.removingPaperId.set(null);
        this.toast.error(err?.error?.message || 'Failed to remove custom paper/card.');
      }
    });
  }

  saveDieBlock(item: ProductionProcessRate): void {
    const price = Number(item.price);
    if (price < 0) {
      this.toast.warning('Die & Block Making price cannot be negative.');
      return;
    }

    this.savingDieBlockId.set(item.id);
    this.service.updateProcessRate(item.id, {
      price,
      pricingUnit: item.pricingUnit || 'Job',
      minimumCharge: item.minimumCharge,
      rateSource: 'Admin Configured',
      isActive: true
    }).subscribe({
      next: updated => {
        this.dieBlockPrices.update(items => items.map(p => p.id === updated.id ? updated : p));
        this.savingDieBlockId.set(null);
        this.showActionPopup(`${updated.optionLabel} price updated to Rs. ${updated.price}.`);
      },
      error: err => {
        this.savingDieBlockId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update Die & Block Making price.');
      }
    });
  }

  addDieBlock(): void {
    const optionLabel = this.newDieBlockName.trim();
    const price = Math.max(0, Number(this.newDieBlockPrice) || 0);
    const pricingUnit = this.newDieBlockUnit.trim() || 'Job';
    if (!optionLabel) {
      this.toast.warning('Custom option name is required.');
      return;
    }

    this.addingDieBlock.set(true);
    this.service.createDieBlockMakingRate({ optionLabel, price, pricingUnit }).subscribe({
      next: created => {
        this.dieBlockPrices.update(items => [...items, created]
          .sort((a, b) => a.displayOrder - b.displayOrder));
        this.newDieBlockName = '';
        this.newDieBlockPrice = null;
        this.newDieBlockUnit = 'Job';
        this.addingDieBlock.set(false);
        this.showActionPopup(`${created.optionLabel} added to Point 7 dropdown.`);
      },
      error: err => {
        this.addingDieBlock.set(false);
        this.toast.error(err?.error?.message || 'Failed to add custom option.');
      }
    });
  }

  removeDieBlock(item: ProductionProcessRate): void {
    this.openConfirmDialog(
      'Remove Die & Block Option?',
      `Are you sure you want to remove "${item.optionLabel}" from the Point 7 dropdown?`,
      () => this.confirmRemoveDieBlock(item)
    );
  }

  private confirmRemoveDieBlock(item: ProductionProcessRate): void {
    this.removingDieBlockId.set(item.id);
    this.service.removeDieBlockMakingRate(item.id).subscribe({
      next: () => {
        this.dieBlockPrices.update(items => items.filter(p => p.id !== item.id));
        this.removingDieBlockId.set(null);
        this.showActionPopup(`${item.optionLabel} removed.`);
      },
      error: err => {
        this.removingDieBlockId.set(null);
        this.toast.error(err?.error?.message || 'Failed to remove the option.');
      }
    });
  }

  saveBinding(item: ProductionProcessRate): void {
    const price = Number(item.price);
    if (price < 0) {
      this.toast.warning('Binding/Finishing price cannot be negative.');
      return;
    }

    this.savingBindingId.set(item.id);
    this.service.updateProcessRate(item.id, {
      price,
      pricingUnit: item.pricingUnit || 'Book',
      minimumCharge: item.minimumCharge,
      rateSource: 'Admin Configured',
      isActive: true
    }).subscribe({
      next: updated => {
        this.bindingPrices.update(items => items.map(p => p.id === updated.id ? updated : p));
        this.savingBindingId.set(null);
        this.showActionPopup(`${updated.optionLabel} price updated to Rs. ${updated.price}.`);
      },
      error: err => {
        this.savingBindingId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update Binding/Finishing price.');
      }
    });
  }

  saveUvProcess(item: ProductionProcessRate): void {
    const price = Number(item.price);
    if (price < 0) {
      this.toast.warning('UV process price cannot be negative.');
      return;
    }

    this.savingUvProcessId.set(item.id);
    this.service.updateProcessRate(item.id, {
      price,
      pricingUnit: 'Sheet',
      minimumCharge: item.minimumCharge,
      rateSource: 'Admin Configured',
      isActive: true
    }).subscribe({
      next: updated => {
        this.uvProcessPrices.update(items => items.map(rate => rate.id === updated.id ? updated : rate));
        this.savingUvProcessId.set(null);
        this.showActionPopup(`${updated.optionLabel} price updated to Rs. ${updated.price} per sheet.`);
      },
      error: err => {
        this.savingUvProcessId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update UV process price.');
      }
    });
  }

  saveStandaloneProcess(item: ProductionProcessRate): void {
    const price = Number(item.price);
    if (price < 0) {
      this.toast.warning(`${item.optionLabel} price cannot be negative.`);
      return;
    }

    const pricingUnit = item.optionKey === 'Varnish Coating' ? 'Sheet' : 'Piece';
    this.savingStandaloneProcessId.set(item.id);
    this.service.updateProcessRate(item.id, {
      price,
      pricingUnit,
      minimumCharge: item.minimumCharge,
      rateSource: 'Admin Configured',
      isActive: true
    }).subscribe({
      next: updated => {
        this.standaloneProcessPrices.update(items =>
          items.map(rate => rate.id === updated.id ? updated : rate)
        );
        this.savingStandaloneProcessId.set(null);
        this.showActionPopup(`${updated.optionLabel} price updated to Rs. ${updated.price} per ${pricingUnit.toLowerCase()}.`);
      },
      error: err => {
        this.savingStandaloneProcessId.set(null);
        this.toast.error(err?.error?.message || `Failed to update ${item.optionLabel} price.`);
      }
    });
  }

  addBinding(): void {
    const optionLabel = this.newBindingName.trim();
    const price = Math.max(0, Number(this.newBindingPrice) || 0);
    const pricingUnit = this.newBindingUnit.trim() || 'Book';
    if (!optionLabel) {
      this.toast.warning('Binding/Finishing option name is required.');
      return;
    }

    this.addingBinding.set(true);
    this.service.createBindingRate({ optionLabel, price, pricingUnit }).subscribe({
      next: created => {
        this.bindingPrices.update(items => [...items, created]
          .sort((a, b) => a.displayOrder - b.displayOrder));
        this.newBindingName = '';
        this.newBindingPrice = null;
        this.newBindingUnit = 'Book';
        this.addingBinding.set(false);
        this.showActionPopup(`${created.optionLabel} added to Point 8 dropdown.`);
      },
      error: err => {
        this.addingBinding.set(false);
        this.toast.error(err?.error?.message || 'Failed to add Binding/Finishing option.');
      }
    });
  }

  removeBinding(item: ProductionProcessRate): void {
    this.openConfirmDialog(
      'Remove Binding / Finishing Option?',
      `Are you sure you want to remove "${item.optionLabel}" from the Point 8 dropdown?`,
      () => this.confirmRemoveBinding(item)
    );
  }

  private confirmRemoveBinding(item: ProductionProcessRate): void {
    this.removingBindingId.set(item.id);
    this.service.removeBindingRate(item.id).subscribe({
      next: () => {
        this.bindingPrices.update(items => items.filter(p => p.id !== item.id));
        this.removingBindingId.set(null);
        this.showActionPopup(`${item.optionLabel} removed.`);
      },
      error: err => {
        this.removingBindingId.set(null);
        this.toast.error(err?.error?.message || 'Failed to remove Binding/Finishing option.');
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
        this.showActionPopup(`${updated.machineName} rate updated to Rs. ${updated.ratePerPlate}/plate.`);
      },
      error: err => {
        this.savingMachineId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update printing machine price.');
      }
    });
  }

  addMachine(): void {
    const machineName = this.newMachineName.trim();
    const ratePerPlate = Number(this.newMachinePrice);
    if (!machineName || !(ratePerPlate > 0)) {
      this.toast.warning('Enter a machine name and a price greater than zero.');
      return;
    }

    this.addingMachine.set(true);
    this.service.createPrintingMachinePrice(machineName, ratePerPlate).subscribe({
      next: created => {
        this.machinePrices.update(items => [...items, created]);
        this.newMachineName = '';
        this.newMachinePrice = null;
        this.addingMachine.set(false);
        this.showActionPopup(`${created.machineName} added to machine options.`);
      },
      error: err => {
        this.addingMachine.set(false);
        this.toast.error(err?.error?.message || 'Failed to add custom printing machine.');
      }
    });
  }

  removeMachine(item: PrintingMachinePrice): void {
    this.openConfirmDialog(
      'Remove Printing Machine?',
      `Are you sure you want to remove "${item.machineName}" from printing machine options?`,
      () => this.confirmRemoveMachine(item)
    );
  }

  private confirmRemoveMachine(item: PrintingMachinePrice): void {
    this.removingMachineId.set(item.id);
    this.service.removePrintingMachinePrice(item.id).subscribe({
      next: () => {
        this.machinePrices.update(items => items.filter(p => p.id !== item.id));
        this.removingMachineId.set(null);
        this.showActionPopup(`${item.machineName} removed.`);
      },
      error: err => {
        this.removingMachineId.set(null);
        this.toast.error(err?.error?.message || 'Failed to remove custom printing machine.');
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
        this.showActionPopup(`${updated.optionLabel} price updated to Rs. ${updated.price}.`);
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
        this.showActionPopup(`Spot color rate updated to Rs. ${updated.price} per color.`);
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
        this.showActionPopup(`Ground color rate updated to Rs. ${updated.price} per color.`);
      },
      error: err => {
        this.savingGroundColorId.set(null);
        this.toast.error(err?.error?.message || 'Failed to update ground color price.');
      }
    });
  }
}
