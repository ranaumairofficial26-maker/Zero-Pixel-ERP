import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { CompanyBrandingProfile, CompanyBrandingService } from '../../../../core/services/company-branding.service';
import {
  ProductionJobSheetService,
  ProductionJobSheet,
  ProductionProcessRate
} from '../../services/production-job-sheet.service';
import { PrintingCalculatorService } from '../../../printing-intelligence/services/printing-calculator.service';
import { PrintingMaterial, PrintingMachineRate, PaperSize } from '../../../printing-intelligence/models/printing-calculator.model';
import { SupplierService } from '../../../procurement/services/supplier.service';
import { SupplierListItem } from '../../../procurement/models/supplier.model';
import { CustomerService } from '../../../customers/services/customer.service';
import { Customer } from '../../../customers/models/customer.model';

interface JobCostStageRow {
  key: string;
  label: string;
  detail: string;
  autoCost: number;
  cost: number;
  manualOverride: boolean;
  overrideReason: string;
  lastUpdatedBy: string;
  lastUpdatedAt: string;
  supplierId: number | null;
}

interface SelectedCostItem {
  key: string;
  label: string;
  detail: string;
  cost: number;
}

/**
 * Custom validator to ensure completion date is not earlier than start date
 */
function dateOrderValidator(group: AbstractControl): ValidationErrors | null {
  const start = group.get('printingStartDate')?.value;
  const completion = group.get('printingCompletionDate')?.value;

  if (start && completion) {
    const startDate = new Date(start);
    const completionDate = new Date(completion);
    if (completionDate < startDate) {
      return { completionBeforeStart: true };
    }
  }
  return null;
}

@Component({
  selector: 'app-production-sheet',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, ReactiveFormsModule],
  template: `
    <div class="production-sheet-wrapper">
      
      <!-- ====================================================================== -->
      <!-- SCREEN FORM (Visible on screen, hidden on print) -->
      <!-- ====================================================================== -->
      <div class="screen-view no-print">
        
        <!-- Top Breadcrumbs & Page Header -->
        <header class="page-header">
          <div class="header-left">
            <div class="breadcrumbs">
              <a routerLink="/admin/dashboard">Dashboard</a>
              <span class="sep">/</span>
              <span class="active-crumb">Production Job Sheet</span>
            </div>
            <h1 class="page-title">Production Job Sheet</h1>
            <p class="page-subtitle">Create, manage and store print production job sheets in database.</p>
            <p class="page-instruction">Enter the printing job specifications and production instructions.</p>
          </div>

          <div class="header-right-actions">
            <button 
              type="button" 
              class="btn btn-secondary btn-preview-toggle" 
              (click)="showLivePreview.set(!showLivePreview())"
              title="Toggle printable ticket preview on screen"
            >
              <span>{{ showLivePreview() ? '📝 Hide Sheet Preview' : '👁️ View Sheet Preview' }}</span>
            </button>

            <button 
              type="button" 
              class="btn btn-secondary btn-new" 
              (click)="startNewSheet()"
              title="Create a fresh empty job sheet"
            >
              <span class="btn-icon">➕</span>
              <span>New Job Sheet</span>
            </button>

            <button
              type="button"
              class="btn btn-secondary btn-reset"
              (click)="onResetClick()"
              title="Clear all entered data and reset form"
            >
              <span class="btn-icon">↺</span>
              <span>Reset</span>
            </button>
          </div>
        </header>

        <!-- Saved Job Sheets Bar (Database Selector) -->
        <section class="saved-sheets-bar">
          <div class="saved-sheets-container">
            <div class="saved-field">
              <label for="savedSheetSelect" class="saved-label">
                <span class="label-icon">📂</span> Load Saved Sheet From Database:
              </label>
              <select 
                id="savedSheetSelect" 
                class="saved-dropdown"
                [value]="currentSheetId() ?? ''" 
                (change)="onSelectSavedSheet($event)"
              >
                <option value="">-- Create New (Unsaved Sheet) --</option>
                <option *ngFor="let s of savedSheets()" [value]="s.id">
                  {{ s.jobCardNumber }} - {{ s.customerName }} ({{ s.jobName }}) - [{{ formatDate(s.jobDate) }}]
                </option>
              </select>
            </div>

            <div class="saved-meta" *ngIf="currentSheetId()">
              <span class="db-badge">💾 Saved in DB (ID: #{{ currentSheetId() }})</span>
              <button type="button" class="btn-delete-saved" (click)="deleteCurrentSheet()" title="Delete from Database">
                🗑️ Delete
              </button>
            </div>
          </div>
        </section>

        <!-- Main Form Container -->
        <form [formGroup]="jobSheetForm" (ngSubmit)="onSaveAndPrint()" class="job-sheet-form" novalidate>
          <div class="job-sheet-layout has-a4-sidebar">
            <div class="job-sheet-main-column">

          <!-- STEP 3: Job Information Section -->
          <section class="form-section">
            <div class="section-header">
              <div class="section-icon">📋</div>
              <div>
                <h2 class="section-title">Job Information</h2>
                <p class="section-desc">Basic identification, client, and substrate specifications</p>
              </div>
            </div>

            <div class="fields-grid">
              <!-- Job Card Number -->
              <div class="form-field">
                <label for="jobCardNumber" class="field-label required">Job Card Number</label>
                <input 
                  type="text" 
                  id="jobCardNumber" 
                  formControlName="jobCardNumber" 
                  class="form-control"
                  placeholder="Enter job card number (e.g. JOB-001)"
                  [class.is-invalid]="isFieldInvalid('jobCardNumber')"
                />
                <div class="invalid-feedback" *ngIf="isFieldInvalid('jobCardNumber')">
                  Job card number is required.
                </div>
              </div>

              <!-- Job Date -->
              <div class="form-field">
                <label for="jobDate" class="field-label required">Job Date</label>
                <input 
                  type="date" 
                  id="jobDate" 
                  formControlName="jobDate" 
                  class="form-control"
                  [class.is-invalid]="isFieldInvalid('jobDate')"
                />
                <div class="invalid-feedback" *ngIf="isFieldInvalid('jobDate')">
                  Valid job date is required.
                </div>
              </div>

              <!-- Customer Name (Dropdown + Custom) -->
              <div class="form-field">
                <label for="customerNameSelect" class="field-label required">Customer Name</label>
                <select
                  id="customerNameSelect"
                  class="form-select"
                  [ngModel]="selectedCustomerOption"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="onCustomerOptionChange($event)"
                  [class.is-invalid]="isFieldInvalid('customerName')"
                >
                  <option value="">-- Select Customer --</option>
                  <option *ngFor="let c of customers" [value]="c.companyName">
                    {{ c.companyName }}
                  </option>
                  <option value="__CUSTOM__">Other / Walk-in (Type Manually)</option>
                </select>
                <input
                  *ngIf="selectedCustomerOption === '__CUSTOM__'"
                  type="text"
                  id="customerName"
                  formControlName="customerName"
                  class="form-control"
                  style="margin-top: 0.45rem;"
                  placeholder="Enter walk-in / custom customer name"
                  [class.is-invalid]="isFieldInvalid('customerName')"
                />
                <div class="invalid-feedback" *ngIf="isFieldInvalid('customerName')">
                  Customer name is required.
                </div>
              </div>

              <!-- Job Name / Description -->
              <div class="form-field">
                <label for="jobName" class="field-label required">Job Name / Description</label>
                <select
                  id="jobName" 
                  formControlName="jobName" 
                  class="form-select"
                  (change)="onJobNameChange()"
                  [class.is-invalid]="isFieldInvalid('jobName')"
                >
                  <option value="">-- Select job name --</option>
                  <option value="Brochers">Brochers</option>
                  <option value="Envelope">Envelope</option>
                  <option value="Posters">Posters</option>
                  <option value="Flyers / Leaflets">Flyers / Leaflets</option>
                  <option value="Letter heads / Pads">Letter heads / Pads</option>
                </select>
                <div class="invalid-feedback" *ngIf="isFieldInvalid('jobName')">
                  Job name or description is required.
                </div>
              </div>

              <!-- Job Quantity -->
              <div class="form-field">
                <label for="quantity" class="field-label required">Job Quantity</label>
                <input 
                  type="number" 
                  id="quantity" 
                  formControlName="quantity" 
                  class="form-control"
                  placeholder="Enter required quantity"
                  min="1"
                  [class.is-invalid]="isFieldInvalid('quantity')"
                />
                <div class="invalid-feedback" *ngIf="isFieldInvalid('quantity')">
                  Quantity must be greater than zero.
                </div>
              </div>

              <!-- Job Size (filtered by the selected job name) -->
              <div class="form-field">
                <label for="paperSizeSelect" class="field-label">Job Size</label>
                <select
                  id="paperSizeSelect"
                  class="form-select"
                  [ngModel]="selectedPaperSizeOption"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="onPaperSizeOptionChange($event)"
                  [disabled]="jobSizeOptions.length === 0"
                >
                  <option value="">-- Select Job Size --</option>
                  <option *ngFor="let size of jobSizeOptions" [value]="size">
                    {{ size }}
                  </option>
                </select>
              </div>

              <!-- Paper / Card Type (database-backed dropdown) -->
              <div class="form-field">
                <label for="paperTypeSelect" class="field-label">Paper / Card Type</label>
                <select
                  id="paperTypeSelect"
                  class="form-select"
                  [ngModel]="selectedPaperTypeOption"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="onPaperTypeOptionChange($event)"
                >
                  <option value="">-- Select Paper / Card Type --</option>
                  <option *ngFor="let m of materials" [value]="m.materialName">
                    {{ m.materialName }}
                  </option>
                </select>
              </div>

              <!-- GSM -->
              <div class="form-field">
                <label for="gsm" class="field-label">GSM</label>
                <ng-container *ngIf="gsmOptions as options; else manualGsmInput">
                  <select
                    id="gsmPreset"
                    class="form-select"
                    [ngModel]="isCustomGsm ? '__CUSTOM__' : jobSheetForm.get('gsm')?.value"
                    [ngModelOptions]="{ standalone: true }"
                    (ngModelChange)="onGsmOptionChange($event)"
                    [class.is-invalid]="isFieldInvalid('gsm')"
                  >
                    <option [ngValue]="null">-- Select GSM --</option>
                    <option *ngFor="let gsm of options" [ngValue]="gsm">
                      {{ gsmOptionLabel(gsm) }}
                    </option>
                    <option *ngIf="hasCustomGsmOption" value="__CUSTOM__">Custom</option>
                  </select>
                  <ng-container *ngIf="isCustomGsm" [ngTemplateOutlet]="manualGsmInput"></ng-container>
                </ng-container>
                <ng-template #manualGsmInput>
                  <input
                    type="number"
                    id="gsm"
                    formControlName="gsm"
                    class="form-control"
                    placeholder="Enter GSM manually"
                    min="1"
                    [class.is-invalid]="isFieldInvalid('gsm')"
                  />
                </ng-template>
                <div class="invalid-feedback" *ngIf="isFieldInvalid('gsm')">
                  GSM must be a positive number.
                </div>
              </div>

              <div class="paper-wastage-plate-row">
                <!-- Paper Wastage -->
                <div class="form-field paper-wastage-field">
                  <label for="paperWastagePercent" class="field-label">Paper Wastage</label>
                  <select
                    id="paperWastagePercent"
                    class="form-select"
                    [(ngModel)]="extSpecs.wastagePercent"
                    [ngModelOptions]="{ standalone: true }"
                    (ngModelChange)="onExtSpecChange()"
                  >
                    <option [ngValue]="0">-- No Wastage --</option>
                    <option *ngFor="let percentage of wastagePercentOptions" [ngValue]="percentage">
                      {{ percentage }}%
                    </option>
                  </select>
                </div>

                <!-- Plate / CTP -->
                <div class="job-printing-card plate-ctp-card">
                  <div class="job-printing-card-title">
                    <span>3</span>
                    <div>
                      <strong>Plate / CTP (Prepress)</strong>
                      <small>Select plate method and film type</small>
                    </div>
                  </div>
                  <div class="job-printing-fields plate-grid">
                    <div class="mini-field">
                      <label for="plateType">Plate Type</label>
                      <select id="plateType" class="form-select" [(ngModel)]="extSpecs.plateType" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()">
                        <option value="CTP">CTP</option>
                        <option value="POSITIVE">POSITIVE</option>
                        <option value="NEGITIVE">NEGITIVE</option>
                      </select>
                    </div>
                    <div class="mini-field">
                      <label for="plateSizeCode">Plate Size / Code</label>
                      <select
                        id="plateSizeCode"
                        class="form-select"
                        [ngModel]="selectedMachineOption"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onMachineOptionChange($event)"
                      >
                        <option value="">-- Select Machine --</option>
                        <option *ngFor="let machine of jobSheetMachineOptions" [value]="machine.name">
                          {{ machine.name }} — Rs. {{ machine.ratePerPlate | number:'1.0-0' }} / plate
                        </option>
                      </select>
                    </div>
                  </div>
                  <div class="printing-cost-total" *ngIf="calculatedPositiveNegativePlateCost > 0">
                    <span>{{ extSpecs.plateType }} Prepress · Rs. {{ positiveNegativeRatePerSqIn }}/sq. in.</span>
                    <strong>Rs. {{ calculatedPositiveNegativePlateCost | number:'1.0-2' }}</strong>
                  </div>
                </div>
              </div>

              <!-- Printing Machine -->
              <div class="job-printing-card printing-machine-card">
                <div class="job-printing-card-title">
                  <span>4</span>
                  <div>
                    <strong>Printing Machine</strong>
                    <small>Select machine and per-plate rate</small>
                  </div>
                </div>
                <div class="mini-field">
                  <label for="jobPrintingMachine">Printing Machine</label>
                  <select
                    id="jobPrintingMachine"
                    class="form-select"
                    [ngModel]="selectedMachineOption"
                    [ngModelOptions]="{ standalone: true }"
                    (ngModelChange)="onMachineOptionChange($event)"
                  >
                    <option value="">-- Select Printing Machine --</option>
                    <option *ngFor="let machine of printingMachineOptions" [value]="machine.name">
                      {{ machine.name }} — Rs. {{ machine.ratePerPlate | number:'1.0-0' }} / plate
                    </option>
                  </select>
                </div>
              </div>

              <div class="job-printing-modules">
                <!-- Printing Color -->
                <div class="job-printing-card">
                  <div class="job-printing-card-title">
                    <span>5</span>
                    <div>
                      <strong>Printing Color</strong>
                      <small>Rs. 500 per selected color</small>
                    </div>
                  </div>
                  <div class="printing-color-side-list">
                    <div
                      class="printing-color-side-row"
                      [class.selected]="extSpecs.singleSideColorEnabled"
                    >
                      <label class="printing-side-name">
                        <input
                          type="checkbox"
                          [(ngModel)]="extSpecs.singleSideColorEnabled"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="onPrintingColorSideToggle('single', $event)"
                        />
                        Single Side
                      </label>
                      <div class="printing-color-inputs" *ngIf="extSpecs.singleSideColorEnabled">
                        <select
                          id="singleSidePrintingColors"
                          class="form-select printing-color-select"
                          [(ngModel)]="extSpecs.singleSideColorCount"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="syncPrintingColorSelections()"
                        >
                          <option [ngValue]="null">-- Select Color --</option>
                          <option *ngFor="let count of printingSideColorOptions" [ngValue]="count">
                            {{ count }} {{ count === 1 ? 'Color' : 'Colors' }} — Rs. {{ count * printingSideRatePerColor | number:'1.0-0' }}
                          </option>
                          <option [ngValue]="-1">Custom</option>
                        </select>
                        <div class="custom-printing-color" *ngIf="extSpecs.singleSideColorCount === -1">
                          <input
                            type="number"
                            min="1"
                            class="form-control"
                            [(ngModel)]="extSpecs.singleSideCustomColorCount"
                            [ngModelOptions]="{ standalone: true }"
                            (ngModelChange)="syncPrintingColorSelections()"
                            placeholder="Enter colors"
                          />
                          <small *ngIf="extSpecs.singleSideCustomColorCount">
                            Rs. {{ extSpecs.singleSideCustomColorCount * printingSideRatePerColor | number:'1.0-0' }}
                          </small>
                        </div>
                      </div>
                    </div>

                    <div
                      class="printing-color-side-row"
                      [class.selected]="extSpecs.doubleColorEnabled"
                    >
                      <label class="printing-side-name">
                        <input
                          type="checkbox"
                          [(ngModel)]="extSpecs.doubleColorEnabled"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="onPrintingColorSideToggle('double', $event)"
                        />
                        Double Color
                      </label>
                      <div class="printing-color-inputs" *ngIf="extSpecs.doubleColorEnabled">
                        <select
                          id="doubleSidePrintingColors"
                          class="form-select printing-color-select"
                          [(ngModel)]="extSpecs.doubleColorCount"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="syncPrintingColorSelections()"
                        >
                          <option [ngValue]="null">-- Select Color --</option>
                          <option *ngFor="let count of printingSideColorOptions" [ngValue]="count">
                            {{ count }} {{ count === 1 ? 'Color' : 'Colors' }} — Rs. {{ count * printingSideRatePerColor | number:'1.0-0' }}
                          </option>
                          <option [ngValue]="-1">Custom</option>
                        </select>
                        <div class="custom-printing-color" *ngIf="extSpecs.doubleColorCount === -1">
                          <input
                            type="number"
                            min="1"
                            class="form-control"
                            [(ngModel)]="extSpecs.doubleCustomColorCount"
                            [ngModelOptions]="{ standalone: true }"
                            (ngModelChange)="syncPrintingColorSelections()"
                            placeholder="Enter colors"
                          />
                          <small *ngIf="extSpecs.doubleCustomColorCount">
                            Rs. {{ extSpecs.doubleCustomColorCount * printingSideRatePerColor | number:'1.0-0' }}
                          </small>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Spot Color -->
                <div class="job-printing-card spot-color-card">
                  <div class="job-printing-card-title">
                    <span>6</span>
                    <div>
                      <strong>Add Spot Color</strong>
                      <small>Rs. 1,000 per selected color</small>
                    </div>
                  </div>

                  <label class="spot-color-toggle">
                    <input
                      type="checkbox"
                      [(ngModel)]="extSpecs.spotColorEnabled"
                      [ngModelOptions]="{ standalone: true }"
                      (ngModelChange)="onSpotColorToggle($event)"
                    />
                    <span>Add Spot Color</span>
                  </label>

                  <div class="mini-field spot-color-count" *ngIf="extSpecs.spotColorEnabled">
                    <label for="spotColorCount">Number of Spot Colors (Rs. 1,000 per color)</label>
                    <select
                      id="spotColorCount"
                      class="form-select"
                      [(ngModel)]="extSpecs.spotColorCount"
                      [ngModelOptions]="{ standalone: true }"
                      (ngModelChange)="onExtSpecChange()"
                    >
                      <option [ngValue]="null">-- Select Colors --</option>
                      <option *ngFor="let count of spotColorCountOptions" [ngValue]="count">
                        {{ count }} {{ count === 1 ? 'Color' : 'Colors' }} — Rs. {{ count * spotColorRatePerColor | number:'1.0-0' }}
                      </option>
                    </select>
                  </div>

                  <div class="printing-cost-total" *ngIf="calculatedSpotColorCost > 0">
                    <span>Spot Color Cost</span>
                    <strong>Rs. {{ calculatedSpotColorCost | number:'1.0-2' }}</strong>
                  </div>

                  <div class="ground-color-section">
                    <label class="spot-color-toggle">
                      <input
                        type="checkbox"
                        [(ngModel)]="extSpecs.groundColorEnabled"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onGroundColorToggle($event)"
                      />
                      <span>Add Ground Color</span>
                    </label>

                    <div class="mini-field spot-color-count" *ngIf="extSpecs.groundColorEnabled">
                      <label for="groundColorCount">Number of Ground Colors (Rs. {{ groundColorRatePerColor | number:'1.0-0' }} per color)</label>
                      <select
                        id="groundColorCount"
                        class="form-select"
                        [(ngModel)]="extSpecs.groundColorCount"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onExtSpecChange()"
                      >
                        <option [ngValue]="null">-- Select Colors --</option>
                        <option *ngFor="let count of spotColorCountOptions" [ngValue]="count">
                          {{ count }} {{ count === 1 ? 'Color' : 'Colors' }} — Rs. {{ count * groundColorRatePerColor | number:'1.0-0' }}
                        </option>
                      </select>
                    </div>

                    <div class="printing-cost-total" *ngIf="calculatedGroundColorCost > 0">
                      <span>Ground Color Cost</span>
                      <strong>Rs. {{ calculatedGroundColorCost | number:'1.0-2' }}</strong>
                    </div>
                  </div>
                </div>

                <!-- Lamination -->
                <div class="job-printing-card lamination-cost-card">
                  <div class="job-printing-card-title">
                    <span>7</span>
                    <div>
                      <strong>Lamination</strong>
                      <small>Select lamination type (if required)</small>
                    </div>
                  </div>

                  <div class="cost-method-row">
                    <label>Lamination Type</label>
                    <div class="radio-row">
                      <label class="radio-inline"><input type="radio" formControlName="lamination" value="" /> None</label>
                      <label class="radio-inline"><input type="radio" formControlName="lamination" value="Gloss" /> Glossy</label>
                      <label class="radio-inline"><input type="radio" formControlName="lamination" value="Matte" /> Matte</label>
                    </div>
                  </div>

                  <div class="lamination-cost-grid">
                    <div class="mini-field">
                      <label for="laminationCostRate">Rate (PKR / Sq. Ft.)</label>
                      <input id="laminationCostRate" type="number" class="form-control" [value]="laminationRatePerSqFt" readonly />
                    </div>
                    <div class="mini-field">
                      <label for="laminationCostQuantity">Quantity (Sheets)</label>
                      <input id="laminationCostQuantity" type="number" min="0" class="form-control" [(ngModel)]="extSpecs.laminationCostQuantity" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Uses Job Quantity if blank" />
                    </div>
                    <div class="printing-cost-total lamination-cost-total">
                      <span>Lamination Cost</span>
                      <strong>Rs. {{ calculatedLaminationCost | number:'1.0-2' }}</strong>
                    </div>
                  </div>
                </div>

                <!-- Point 8: Die & Block Making -->
                <div class="job-printing-card die-block-making-card">
                  <div class="job-printing-card-title">
                    <span>8</span>
                    <div>
                      <strong>Die &amp; Block Making</strong>
                      <small>Select the required die or block process</small>
                    </div>
                  </div>

                  <label class="spot-color-toggle die-block-point-toggle">
                    <input
                      type="checkbox"
                      [(ngModel)]="extSpecs.dieBlockMakingEnabled"
                      [ngModelOptions]="{ standalone: true }"
                      (ngModelChange)="onDieBlockMakingEnabledChange($event)"
                    />
                    <span>Die &amp; Block Making</span>
                  </label>

                  <div class="mini-field die-block-point-select" *ngIf="extSpecs.dieBlockMakingEnabled">
                    <label for="dieBlockMakingType">Die &amp; Block Making Type</label>
                    <select
                      id="dieBlockMakingType"
                      class="form-select"
                      [(ngModel)]="extSpecs.dieBlockMakingType"
                      [ngModelOptions]="{ standalone: true }"
                      (ngModelChange)="onExtSpecChange()"
                    >
                      <option value="">-- Select Type --</option>
                      <option *ngFor="let r of dieBlockMakingRates" [value]="r.optionKey">
                        {{ r.optionLabel }} — Rs. {{ r.price | number:'1.0-2' }} / {{ r.pricingUnit }}
                      </option>
                    </select>
                  </div>
                  <div class="printing-cost-total" *ngIf="calculatedDieBlockMakingCost > 0">
                    <span>Die / Block Making Cost</span>
                    <strong>Rs. {{ calculatedDieBlockMakingCost | number:'1.0-2' }}</strong>
                  </div>
                </div>

                <!-- Point 9: Binding / Finishing -->
                <div class="job-printing-card binding-finishing-card">
                  <div class="job-printing-card-title">
                    <span>9</span>
                    <div>
                      <strong>Binding/Finishing</strong>
                      <small>Select the required binding or finishing type</small>
                    </div>
                  </div>

                  <label class="spot-color-toggle die-block-point-toggle">
                    <input
                      type="checkbox"
                      [(ngModel)]="extSpecs.bindingFinishingEnabled"
                      [ngModelOptions]="{ standalone: true }"
                      (ngModelChange)="onBindingFinishingEnabledChange($event)"
                    />
                    <span>Binding/Finishing</span>
                  </label>

                  <div class="mini-field die-block-point-select" *ngIf="extSpecs.bindingFinishingEnabled">
                    <label for="jobBindingFinishing">Binding/Finishing Type</label>
                    <select id="jobBindingFinishing" formControlName="binding" class="form-select">
                      <option value="">-- Select Binding/Finishing --</option>
                      <option *ngFor="let rate of bindingFinishingRates" [value]="rate.optionKey">
                        {{ rate.optionLabel }} — Rs. {{ rate.price | number:'1.0-2' }} / {{ rate.pricingUnit }}
                      </option>
                    </select>
                  </div>
                </div>

                <!-- Point 10: Cutting / Printing Labour -->
                <div class="job-printing-card">
                  <div class="job-printing-card-title">
                    <span>10</span>
                    <div>
                      <strong>Cutting / Printing Labour</strong>
                      <small>Cutting checkbox, Per Rim / Per Packet (Rs. 50/pkt) &amp; Current Job custom</small>
                    </div>
                  </div>

                  <label class="spot-color-toggle">
                    <input
                      type="checkbox"
                      [(ngModel)]="extSpecs.cuttingEnabled"
                      [ngModelOptions]="{ standalone: true }"
                      (ngModelChange)="onExtSpecChange()"
                    />
                    <span>Cutting Required</span>
                  </label>

                  <div *ngIf="extSpecs.cuttingEnabled" style="display: flex; flex-direction: column; gap: 0.65rem; margin-top: 0.65rem;">
                    <div class="mini-field">
                      <label for="cuttingMethod">Labour Pricing Method</label>
                      <select
                        id="cuttingMethod"
                        class="form-select"
                        [(ngModel)]="extSpecs.cuttingMethod"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onExtSpecChange()"
                      >
                        <option value="PerRim">Per Rim (Rs. {{ extSpecs.cuttingRatePerPacket || 50 }} / Packet)</option>
                        <option value="PerPacket">Per Packet (Rs. {{ extSpecs.cuttingRatePerPacket || 50 }} / Packet)</option>
                        <option value="CurrentJob">Current Job (Custom)</option>
                      </select>
                    </div>

                    <div class="mini-field" *ngIf="extSpecs.cuttingMethod === 'CurrentJob'">
                      <label for="cuttingCustomAmount">Custom Job Labour Amount (PKR)</label>
                      <input
                        id="cuttingCustomAmount"
                        type="number"
                        min="0"
                        step="1"
                        class="form-control"
                        [(ngModel)]="extSpecs.cuttingCustomAmount"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onExtSpecChange()"
                        placeholder="Enter custom amount"
                      />
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem;" *ngIf="extSpecs.cuttingMethod !== 'CurrentJob'">
                      <div class="mini-field">
                        <label for="cuttingRatePerPacket">Rate / Packet (PKR)</label>
                        <input
                          id="cuttingRatePerPacket"
                          type="number"
                          min="0"
                          step="1"
                          class="form-control"
                          [(ngModel)]="extSpecs.cuttingRatePerPacket"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="onExtSpecChange()"
                        />
                      </div>
                      <div class="mini-field">
                        <label for="cuttingSheetsPerPacket">Sheets / Packet</label>
                        <input
                          id="cuttingSheetsPerPacket"
                          type="number"
                          min="1"
                          step="1"
                          class="form-control"
                          [(ngModel)]="extSpecs.cuttingSheetsPerPacket"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="onExtSpecChange()"
                        />
                      </div>
                    </div>

                    <div class="printing-cost-total">
                      <span>Cutting Cost</span>
                      <strong>Rs. {{ calculatedCuttingOnlyCost | number:'1.0-2' }}</strong>
                    </div>
                  </div>

                  <!-- Printing Labour (Per Job 1000 / Custom) -->
                  <div style="border-top: 1px dashed #cbd5e1; margin-top: 0.75rem; padding-top: 0.65rem; display: flex; flex-direction: column; gap: 0.5rem;">
                    <label class="spot-color-toggle">
                      <input
                        type="checkbox"
                        [(ngModel)]="extSpecs.labourEnabled"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onExtSpecChange()"
                      />
                      <span>Printing Labour</span>
                    </label>
                    <div *ngIf="extSpecs.labourEnabled" style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem;">
                      <div class="mini-field">
                        <label for="labourMethod">Labour Type</label>
                        <select
                          id="labourMethod"
                          class="form-select"
                          [(ngModel)]="extSpecs.labourMethod"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="onLabourMethodChange($event)"
                        >
                          <option value="PerJob">Per Job (Rs. 1,000)</option>
                          <option value="Custom">Custom</option>
                        </select>
                      </div>
                      <div class="mini-field">
                        <label for="labourAmount">Labour Amount (PKR)</label>
                        <input
                          id="labourAmount"
                          type="number"
                          min="0"
                          step="1"
                          class="form-control"
                          [(ngModel)]="extSpecs.labourAmount"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="onExtSpecChange()"
                        />
                      </div>
                    </div>
                  </div>

                  <!-- Packing (Per Job 1000 / Custom) -->
                  <div style="border-top: 1px dashed #cbd5e1; margin-top: 0.65rem; padding-top: 0.65rem; display: flex; flex-direction: column; gap: 0.5rem;">
                    <label class="spot-color-toggle">
                      <input
                        type="checkbox"
                        [(ngModel)]="extSpecs.packingLabourEnabled"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onExtSpecChange()"
                      />
                      <span>Packing</span>
                    </label>
                    <div *ngIf="extSpecs.packingLabourEnabled" style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem;">
                      <div class="mini-field">
                        <label for="packingLabourMethod">Packing Type</label>
                        <select
                          id="packingLabourMethod"
                          class="form-select"
                          [(ngModel)]="extSpecs.packingLabourMethod"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="onPackingLabourMethodChange($event)"
                        >
                          <option value="PerJob">Per Job (Rs. 1,000)</option>
                          <option value="Custom">Custom</option>
                        </select>
                      </div>
                      <div class="mini-field">
                        <label for="packingLabourAmount">Packing Amount (PKR)</label>
                        <input
                          id="packingLabourAmount"
                          type="number"
                          min="0"
                          step="1"
                          class="form-control"
                          [(ngModel)]="extSpecs.packingLabourAmount"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="onExtSpecChange()"
                        />
                      </div>
                    </div>
                  </div>

                  <div class="printing-cost-total" style="margin-top: 0.65rem;" *ngIf="calculatedCuttingLabourCost > 0">
                    <span>Total Cutting / Labour / Packing</span>
                    <strong>Rs. {{ calculatedCuttingLabourCost | number:'1.0-2' }}</strong>
                  </div>
                </div>

                <!-- Point 11: Rider / Delivery Charges -->
                <div class="job-printing-card">
                  <div class="job-printing-card-title">
                    <span>11</span>
                    <div>
                      <strong>Rider / Delivery Charges</strong>
                      <small>Specify whether delivery is paid by Zero Pixel or the Client</small>
                    </div>
                  </div>

                  <label class="spot-color-toggle">
                    <input
                      type="checkbox"
                      [(ngModel)]="extSpecs.riderEnabled"
                      [ngModelOptions]="{ standalone: true }"
                      (ngModelChange)="onExtSpecChange()"
                    />
                    <span>Rider / Delivery Required</span>
                  </label>

                  <div *ngIf="extSpecs.riderEnabled" style="display: flex; flex-direction: column; gap: 0.65rem; margin-top: 0.65rem;">
                    <div class="mini-field">
                      <label for="riderPaidBy">Delivery Paid By</label>
                      <select
                        id="riderPaidBy"
                        class="form-select"
                        [(ngModel)]="extSpecs.riderPaidBy"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onExtSpecChange()"
                      >
                        <option value="ZeroPixel">Paid by Zero Pixel</option>
                        <option value="Client">Paid by Client</option>
                      </select>
                    </div>

                    <div class="mini-field">
                      <label for="riderAmount">Rider / Delivery Amount (PKR)</label>
                      <input
                        id="riderAmount"
                        type="number"
                        min="0"
                        step="1"
                        class="form-control"
                        [(ngModel)]="extSpecs.riderAmount"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onExtSpecChange()"
                        placeholder="Enter rider charges"
                      />
                    </div>

                    <div class="printing-cost-total">
                      <span>{{ extSpecs.riderPaidBy === 'Client' ? 'Paid by Client' : 'Paid by Zero Pixel' }}</span>
                      <strong>Rs. {{ calculatedRiderCost | number:'1.0-2' }}</strong>
                    </div>
                  </div>
                </div>

              </div>

            </div>
          </section>

          <!-- STEP 4: Printing Details Section -->
          <section class="form-section">
            <div class="section-header">
              <div class="section-icon">🖨️</div>
              <div>
                <h2 class="section-title">Printing Details</h2>
                <p class="section-desc">Press, machine, operator, schedule &amp; estimated printing rates (PKR)</p>
              </div>
            </div>

            <div class="fields-grid">
              <!-- 2.2b Printing Color Type -->
              <div class="form-field">
                <label for="printingColorType" class="field-label">Printing Color Type</label>
                <select
                  id="printingColorType"
                  class="form-select"
                  [(ngModel)]="extSpecs.printingColorType"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="onExtSpecChange()"
                >
                  <option value="">-- Select Color Type --</option>
                  <option value="Process CMYK">Process CMYK</option>
                  <option value="Spot / Pantone Colors">Spot / Pantone Colors</option>
                  <option value="CMYK + Spot Colors">CMYK + Spot Colors</option>
                  <option value="Custom Ink Configuration">Custom Ink Configuration</option>
                </select>
                <input
                  *ngIf="extSpecs.printingColorType === 'Custom Ink Configuration' || extSpecs.printingColorType === 'Spot / Pantone Colors' || extSpecs.printingColorType === 'CMYK + Spot Colors'"
                  type="text"
                  class="form-control"
                  style="margin-top: 0.45rem;"
                  [(ngModel)]="extSpecs.customInkNames"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="onExtSpecChange()"
                  placeholder="e.g. Pantone Red, Metallic Gold, White Ink"
                />
              </div>

              <!-- 2.4 Printing Method (with Proposed Default Rates) -->
              <div class="form-field">
                <label for="printingMethod" class="field-label">Printing Method</label>
                <select id="printingMethod" formControlName="printingMethod" class="form-select">
                  <option value="">-- Select Printing Method --</option>
                  <option value="Offset Printing">Offset Printing — Machine-based (from Rs. {{ getProcessRate('PrintingMethod', 'Offset Printing', 350) | number:'1.0-0' }} / Color)</option>
                  <option value="Digital Printing B&W">Digital Printing B&amp;W — Rs. {{ getProcessRate('PrintingMethod', 'Digital Printing B&W', 12) | number:'1.0-2' }} / A4 Side</option>
                  <option value="Digital Printing Color">Digital Printing Color — Rs. {{ getProcessRate('PrintingMethod', 'Digital Printing Color', 40) | number:'1.0-2' }} / A4 Side</option>
                  <option value="Screen Printing">Screen Printing — Rs. {{ getProcessRate('PrintingMethod', 'Screen Printing', 30) | number:'1.0-2' }} / Impression</option>
                  <option value="Other">Other / Custom — Admin-defined</option>
                </select>
              </div>

              <!-- Conditional: Screen Printing Setup Charge -->
              <div class="form-field" *ngIf="jobSheetForm.get('printingMethod')?.value === 'Screen Printing'">
                <label class="field-label">Screen Setup / Prep Charge (PKR)</label>
                <input
                  type="number"
                  min="0"
                  class="form-control"
                  [(ngModel)]="extSpecs.customMethodSetup"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="onExtSpecChange()"
                  placeholder="e.g. 1500"
                />
              </div>

              <!-- Conditional: Printing Method Other -->
              <div class="form-field full-width" *ngIf="jobSheetForm.get('printingMethod')?.value === 'Other'">
                <label for="printingMethodOther" class="field-label required">Custom Printing Method &amp; Rate Details</label>
                <div class="inline-sub-grid-4">
                  <input type="text" id="printingMethodOther" formControlName="printingMethodOther" class="form-control" placeholder="Custom Method Name" />
                  <input type="number" min="0" class="form-control" [(ngModel)]="extSpecs.customMethodRate" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Custom Rate (PKR)" />
                  <input type="text" class="form-control" [(ngModel)]="extSpecs.customMethodUnit" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Rate Unit (e.g. Impression)" />
                  <input type="number" min="0" class="form-control" [(ngModel)]="extSpecs.customMethodSetup" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Setup Charges (PKR)" />
                </div>
                <input type="text" class="form-control" style="margin-top: 0.4rem;" [(ngModel)]="extSpecs.customMethodNotes" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Additional method notes (optional)" />
              </div>

              <!-- 2.6 Printing Operator + Optional Separate Shift Labour -->
              <div class="form-field">
                <label for="printingOperator" class="field-label">Printing Operator</label>
                <input 
                  type="text" 
                  id="printingOperator" 
                  formControlName="printingOperator" 
                  class="form-control"
                  placeholder="Enter operator name"
                />
                <div class="labour-opt-row no-print">
                  <label class="checkbox-inline">
                    <input type="checkbox" [(ngModel)]="extSpecs.includeOperatorLabour" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" />
                    <span>Add separate labour (Rs. {{ getProcessRate('OperatorLabour', 'Shift', 2000) | number:'1.0-0' }} / Shift)</span>
                  </label>
                  <input
                    *ngIf="extSpecs.includeOperatorLabour"
                    type="number"
                    min="0.5"
                    step="0.5"
                    class="mini-num-input"
                    [(ngModel)]="extSpecs.operatorShifts"
                    [ngModelOptions]="{ standalone: true }"
                    (ngModelChange)="onExtSpecChange()"
                    title="Number of 8-hour shifts"
                  />
                </div>
              </div>

              <!-- 2.7 Printing Schedule -->
              <div class="form-field">
                <label for="printingStartDate" class="field-label">Printing Start Date</label>
                <input 
                  type="date" 
                  id="printingStartDate" 
                  formControlName="printingStartDate" 
                  class="form-control"
                />
              </div>

              <div class="form-field">
                <label for="printingCompletionDate" class="field-label">Printing Completion Date</label>
                <input 
                  type="date" 
                  id="printingCompletionDate" 
                  formControlName="printingCompletionDate" 
                  class="form-control"
                  [class.is-invalid]="hasDateOrderError()"
                />
                <div class="invalid-feedback" *ngIf="hasDateOrderError()">
                  Completion date cannot be earlier than start date.
                </div>
                <span class="field-mini-hint" *ngIf="estimatedPrintingDurationDays !== null && !hasDateOrderError()">
                  Estimated Duration: <strong>{{ estimatedPrintingDurationDays }} {{ estimatedPrintingDurationDays === 1 ? 'Day' : 'Days' }}</strong> (No auto date fee)
                </span>
              </div>

              <!-- Optional Rush Job Surcharge (Admin Only) -->
              <div class="form-field no-print">
                <label class="field-label">Rush Job Surcharge (Optional, PKR)</label>
                <input
                  type="number"
                  min="0"
                  class="form-control"
                  [(ngModel)]="extSpecs.rushSurcharge"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="onExtSpecChange()"
                  placeholder="0 (Only if urgent/rush)"
                />
              </div>

            </div>
          </section>

          <!-- STEP 5: Finishing Details Section -->
          <section class="form-section">
            <div class="section-header">
              <div class="section-icon">✂️</div>
              <div>
                <h2 class="section-title">Finishing Details</h2>
                <p class="section-desc">Post-press treatments, binding, coating, packaging &amp; live estimated rates (PKR)</p>
              </div>
            </div>

            <div class="fields-grid">
              <!-- 3.1 Lamination -->
              <div class="form-field">
                <label for="lamination" class="field-label">Lamination</label>
                <select id="lamination" formControlName="lamination" class="form-select">
                  <option value="">-- Select Lamination --</option>
                  <option value="None">None — Rs. 0</option>
                  <option value="Gloss">Gloss Lamination — Rs. {{ getProcessRate('Lamination', 'Gloss', 2.80) | number:'1.2-2' }} / Sq. Unit</option>
                  <option value="Matte">Matte Lamination — Rs. {{ getProcessRate('Lamination', 'Matte', 3.25) | number:'1.2-2' }} / Sq. Unit</option>
                  <option value="Soft Touch">Soft Touch Lamination — Rs. {{ getProcessRate('Lamination', 'Soft Touch', 7) | number:'1.0-2' }} / Sq. Ft.</option>
                  <option value="Velvet">Velvet Lamination — Rs. {{ getProcessRate('Lamination', 'Velvet', 9) | number:'1.0-2' }} / Sq. Ft.</option>
                  <option value="Other">Other / Custom — Manual</option>
                </select>
                <div class="inline-sub-row no-print" *ngIf="isActiveFinishing(jobSheetForm.get('lamination')?.value)">
                  <select class="form-select" [(ngModel)]="extSpecs.laminationSides" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()">
                    <option value="Single Side">Single Side (1× Area)</option>
                    <option value="Double Side">Double Side (2× Area)</option>
                  </select>
                </div>
              </div>

              <!-- Conditional: Lamination Other -->
              <div class="form-field" *ngIf="jobSheetForm.get('lamination')?.value === 'Other'">
                <label for="laminationOther" class="field-label required">Custom Lamination Name &amp; Rate</label>
                <input type="text" id="laminationOther" formControlName="laminationOther" class="form-control" placeholder="Custom lamination name" />
                <div class="inline-sub-row" style="margin-top: 0.4rem;">
                  <input type="number" min="0" step="0.1" class="form-control" [(ngModel)]="extSpecs.customLaminationRate" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Rate (PKR)" />
                  <input type="text" class="form-control" [(ngModel)]="extSpecs.customLaminationUnit" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Unit (e.g. Sq. Ft.)" />
                </div>
              </div>

              <!-- 3.2 Die Cutting -->
              <div class="form-field">
                <label for="dieCutting" class="field-label">Die Cutting</label>
                <select id="dieCutting" formControlName="dieCutting" class="form-select">
                  <option value="">-- Select Die Cutting --</option>
                  <option value="Not Required">Not Required — Rs. 0</option>
                  <option value="Simple Die Cutting">Simple Die Cutting — Rs. {{ getProcessRate('DieCutting', 'Simple Die Cutting', 2) | number:'1.0-2' }} / Piece</option>
                  <option value="Medium Die Cutting">Medium Die Cutting — Rs. {{ getProcessRate('DieCutting', 'Medium Die Cutting', 4) | number:'1.0-2' }} / Piece</option>
                  <option value="Complex Die Cutting">Complex Die Cutting — Rs. {{ getProcessRate('DieCutting', 'Complex Die Cutting', 8) | number:'1.0-2' }} / Piece</option>
                  <option value="Other">Other / Custom — Manual</option>
                </select>
                <div class="finishing-sub-box no-print" *ngIf="isActiveFinishing(jobSheetForm.get('dieCutting')?.value)">
                  <label class="checkbox-inline">
                    <input type="checkbox" [(ngModel)]="extSpecs.dieToolRequired" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" />
                    <span>New Die Tool Required (unchecked = Reusable die Rs. 0)</span>
                  </label>
                  <div class="inline-sub-grid-3" style="margin-top: 0.4rem;">
                    <input *ngIf="extSpecs.dieToolRequired" type="number" min="0" class="form-control" [(ngModel)]="extSpecs.dieToolCost" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Die Tool (Rs. 4,000)" />
                    <input type="number" min="0" class="form-control" [(ngModel)]="extSpecs.dieCuttingQuantity" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Cut Qty (default Job Qty)" />
                    <input type="number" min="0" class="form-control" [(ngModel)]="extSpecs.dieWastage" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Wastage pcs" />
                    <input *ngIf="jobSheetForm.get('dieCutting')?.value === 'Other'" type="number" min="0" step="0.5" class="form-control" [(ngModel)]="extSpecs.customDieRate" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Custom Rate / Pc" />
                  </div>
                </div>
              </div>

              <!-- 3.3 Binding -->
              <div class="form-field">
                <label for="binding" class="field-label">Binding</label>
                <select id="binding" formControlName="binding" class="form-select">
                  <option value="">-- Select Binding --</option>
                  <option *ngFor="let rate of bindingFinishingRates" [value]="rate.optionKey">
                    {{ rate.optionLabel }} — Rs. {{ rate.price | number:'1.0-2' }} / {{ rate.pricingUnit }}
                  </option>
                </select>
                <div class="finishing-sub-box no-print" *ngIf="isActiveFinishing(jobSheetForm.get('binding')?.value)">
                  <div class="inline-sub-grid-3">
                    <input type="number" min="0" class="form-control" [(ngModel)]="extSpecs.bindingQuantity" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Books Qty (default Job Qty)" />
                    <input type="number" min="0" class="form-control" [(ngModel)]="extSpecs.bindingSetupCost" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Setup / Extra (PKR)" />
                  </div>
                </div>
              </div>

              <!-- 3.4 UV Coating -->
              <div class="form-field">
                <label for="uvCoating" class="field-label">UV Coating</label>
                <select id="uvCoating" formControlName="uvCoating" class="form-select">
                  <option value="">-- Select UV Coating --</option>
                  <option value="Not Required">Not Required — Rs. 0</option>
                  <option value="Full UV Coating">Full UV Coating — Rs. {{ getProcessRate('UvCoating', 'Full UV Coating', 5) | number:'1.0-2' }} / Sq. Ft.</option>
                  <option value="Spot UV Coating">Spot UV Coating — Rs. {{ getProcessRate('UvCoating', 'Spot UV Coating', 12) | number:'1.0-2' }} / Coated Sq. Ft.</option>
                  <option value="Raised UV">Raised UV — Rs. {{ getProcessRate('UvCoating', 'Raised UV', 20) | number:'1.0-2' }} / Coated Sq. Ft.</option>
                  <option value="Other">Other / Custom — Manual</option>
                </select>
                <div class="finishing-sub-box no-print" *ngIf="isActiveFinishing(jobSheetForm.get('uvCoating')?.value)">
                  <div class="inline-sub-grid-3">
                    <input type="number" min="0" step="0.1" class="form-control" [(ngModel)]="extSpecs.uvCoatedAreaSqFt" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Coated Area sq.ft/sheet" />
                    <select class="form-select" [(ngModel)]="extSpecs.uvCoatedSides" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()">
                      <option [ngValue]="1">1 Side Coated</option>
                      <option [ngValue]="2">2 Sides Coated</option>
                    </select>
                    <input type="number" min="0" class="form-control" [(ngModel)]="extSpecs.uvSetupCharge" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Setup Charge (PKR)" />
                    <input *ngIf="jobSheetForm.get('uvCoating')?.value === 'Other'" type="number" min="0" class="form-control" [(ngModel)]="extSpecs.customUvRate" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Custom Rate / Sq.Ft." />
                  </div>
                </div>
              </div>

              <!-- 3.5 Packing -->
              <div class="form-field">
                <label for="packing" class="field-label">Packing</label>
                <select id="packing" formControlName="packing" class="form-select">
                  <option value="">-- Select Packing --</option>
                  <option value="Not Required">Not Required — Rs. 0</option>
                  <option value="Basic Packing">Basic Packing — Rs. {{ getProcessRate('Packing', 'Basic Packing', 3) | number:'1.0-0' }} / Bundle</option>
                  <option value="Shrink Wrapping">Shrink Wrapping — Rs. {{ getProcessRate('Packing', 'Shrink Wrapping', 10) | number:'1.0-0' }} / Bundle</option>
                  <option value="Carton Packing">Carton Packing — Rs. {{ getProcessRate('Packing', 'Carton Packing', 120) | number:'1.0-0' }} / Carton</option>
                  <option value="Custom Packing">Custom Packing — Manual</option>
                </select>
                <div class="finishing-sub-box no-print" *ngIf="isActiveFinishing(jobSheetForm.get('packing')?.value)">
                  <div class="inline-sub-grid-3">
                    <input type="number" min="1" class="form-control" [(ngModel)]="extSpecs.packingUnitsCount" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Bundles / Cartons Qty" />
                    <input *ngIf="jobSheetForm.get('packing')?.value === 'Custom Packing'" type="number" min="0" class="form-control" [(ngModel)]="extSpecs.customPackingRate" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Custom Rate (PKR)" />
                    <input type="number" min="0" class="form-control" [(ngModel)]="extSpecs.deliveryCharges" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onExtSpecChange()" placeholder="Delivery / Logistics (PKR)" />
                  </div>
                </div>
              </div>

              <!-- 3.6 Packing Instructions (Full width) -->
              <div class="form-field full-width">
                <label for="packingInstructions" class="field-label">Packing Instructions</label>
                <textarea 
                  id="packingInstructions" 
                  formControlName="packingInstructions" 
                  class="form-control textarea"
                  rows="3"
                  placeholder="Enter packing instructions (e.g. Pack 500 pieces per carton. Shrink-wrap bundles of 50 pieces.)"
                ></textarea>
              </div>
            </div>
          </section>

          <!-- STEP 6: Special Instructions Section -->
          <section class="form-section">
            <div class="section-header">
              <div class="section-icon">📝</div>
              <div>
                <h2 class="section-title">Special Instructions</h2>
                <p class="section-desc">Additional remarks for quality control and delivery</p>
              </div>
            </div>

            <div class="fields-grid">
              <div class="form-field full-width">
                <label for="specialInstructions" class="field-label">Additional Production Instructions</label>
                <textarea 
                  id="specialInstructions" 
                  formControlName="specialInstructions" 
                  class="form-control textarea"
                  rows="4"
                  placeholder="Enter any special printing, finishing, quality control or delivery instructions."
                ></textarea>
              </div>
            </div>
          </section>

          <!-- STEP 7: Production Approval Section -->
          <section class="form-section">
            <div class="section-header">
              <div class="section-icon">✍️</div>
              <div>
                <h2 class="section-title">Production Approval</h2>
                <p class="section-desc">Verification, sign-off and floor authorization</p>
              </div>
            </div>

            <div class="fields-grid">
              <!-- Production Supervisor -->
              <div class="form-field">
                <label for="productionSupervisor" class="field-label">Production Supervisor</label>
                <input 
                  type="text" 
                  id="productionSupervisor" 
                  formControlName="productionSupervisor" 
                  class="form-control"
                  placeholder="Enter supervisor name"
                />
              </div>

              <!-- Authorized By -->
              <div class="form-field">
                <label for="authorizedBy" class="field-label">Authorized By</label>
                <input 
                  type="text" 
                  id="authorizedBy" 
                  formControlName="authorizedBy" 
                  class="form-control"
                  placeholder="Enter authorized person's name"
                />
              </div>
            </div>
          </section>

            </div>

            <!-- A4 usage stays visible on the right while the job sheet is completed -->
            <aside class="a4-usage-sidebar">
              <div class="paper-usage-box">
                <div class="paper-usage-heading">
                  <span class="paper-usage-icon">📐</span>
                  <div>
                    <strong>Parent Sheet to A4 Calculation</strong>
                    <small>25 × 36 parent sheet · yields 8 A4 sheets</small>
                  </div>
                </div>

                <div class="paper-usage-results">
                  <div class="paper-usage-result">
                    <span>Base Sheets</span>
                    <strong>{{ a4BaseSheetsRequired | number:'1.0-0' }}</strong>
                    <small>Before wastage</small>
                  </div>
                  <div class="paper-usage-result waste-result">
                    <span>Waste Sheets ({{ selectedWastagePercent }}%)</span>
                    <strong>{{ a4WasteSheets | number:'1.0-0' }}</strong>
                    <small>Extra 25 × 36 sheets</small>
                  </div>
                  <div class="paper-usage-result">
                    <span>Total Sheets</span>
                    <strong>{{ a4ParentSheetsRequired | number:'1.0-0' }}</strong>
                    <small>Including wastage</small>
                  </div>
                  <div class="paper-usage-result">
                    <span>Rim Required</span>
                    <strong>{{ a4RimEquivalent | number:'1.0-3' }}</strong>
                    <small>500 sheets per rim · Buy {{ a4FullRimsRequired }} full rim(s)</small>
                  </div>
                </div>

                <div class="paper-usage-formula">
                  {{ jobSheetForm.get('quantity')?.value | number:'1.0-0' }} ÷ 8 =
                  {{ a4BaseSheetsRequired }} base sheets ·
                  {{ a4BaseSheetsRequired }} × {{ selectedWastagePercent }}% =
                  {{ a4WasteSheets }} waste sheets
                </div>
                <div class="paper-usage-formula">
                  {{ a4BaseSheetsRequired }} + {{ a4WasteSheets }} =
                  {{ a4ParentSheetsRequired }} total sheets ·
                  {{ a4ParentSheetsRequired }} ÷ 500 = {{ a4RimEquivalent | number:'1.0-3' }} rim
                </div>
                <div class="paper-usage-formula" *ngIf="a4RimWeightKg !== null">
                  Rim weight: 25 × 36 × {{ jobSheetForm.get('gsm')?.value }} ÷ 3100 =
                  {{ a4RimWeightKg | number:'1.2-2' }} kg
                </div>
                <div class="paper-usage-cost" *ngIf="a4RequiredPaperWeightKg !== null && selectedPaperRatePerKg !== null">
                  <span>Used paper: <strong>{{ a4RequiredPaperWeightKg | number:'1.2-2' }} kg</strong></span>
                  <span>Rate: <strong>Rs. {{ selectedPaperRatePerKg | number:'1.0-2' }}/kg</strong></span>
                  <span>Paper cost: <strong>Rs. {{ a4EstimatedPaperCost | number:'1.0-2' }}</strong></span>
                </div>
              </div>

              <div class="selected-cost-card">
                <div class="selected-cost-heading">
                  <span class="selected-cost-icon">Rs</span>
                  <div>
                    <strong>Selected Items &amp; Cost</strong>
                    <small>Current selections and calculated prices</small>
                  </div>
                </div>

                <div class="selected-cost-empty" *ngIf="selectedCostItems.length === 0">
                  Select production options to see their prices here.
                </div>

                <div class="selected-cost-list" *ngIf="selectedCostItems.length > 0">
                  <div class="selected-cost-item" *ngFor="let item of selectedCostItems">
                    <div>
                      <strong>{{ item.label }}</strong>
                      <small>{{ item.detail }}</small>
                    </div>
                    <span>Rs. {{ item.cost | number:'1.2-2' }}</span>
                  </div>
                </div>

                <div class="selected-cost-total">
                  <span>Total Cost</span>
                  <strong>Rs. {{ totalEstimatedJobCost | number:'1.2-2' }}</strong>
                </div>
              </div>
            </aside>
          </div>

          <!-- INTERNAL COST & SUPPLIER BREAKDOWN (ADMIN ONLY — HIDDEN ON PRINT) -->
          <section class="form-card internal-cost-section no-print">
            <div class="card-section-header" style="justify-content: space-between; flex-wrap: wrap; gap: 0.75rem;">
              <div style="display: flex; align-items: center; gap: 0.75rem;">
                <span class="section-badge" style="background: #fef3c7; color: #b45309;">Rs</span>
                <div>
                  <h2 class="section-title">Internal Production Cost &amp; Supplier Assignment</h2>
                  <p class="section-desc">
                    Proposed default ERP testing rates (editable by Admin — not verified supplier quotes). Hidden when printing for operator.
                  </p>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <button
                  type="button"
                  class="btn-rate-manager"
                  (click)="showRateManager.set(!showRateManager())"
                >
                  {{ showRateManager() ? 'Close Rate Editor' : '⚙ Manage Master Rates' }}
                </button>
                <span class="admin-only-pill">Admin Only · Hidden on Print</span>
              </div>
            </div>

            <!-- Inline Admin Rate Manager Panel -->
            <div class="rate-manager-panel" *ngIf="showRateManager()">
              <div class="rm-header">
                <strong>Edit Default Production Process Rates (PostgreSQL Master)</strong>
                <span>Historical job sheets keep their saved rate snapshots.</span>
              </div>
              <div class="die-block-price-card">
                <div class="die-block-price-card__header">
                  <div>
                    <strong>Die &amp; Block Making Prices</strong>
                    <span>Add, update, or remove dropdown options. Prices are editable when confirmed.</span>
                  </div>
                </div>
                <div class="die-block-price-list">
                  <div class="die-block-price-row" *ngFor="let r of dieBlockMakingRates">
                    <strong>{{ r.optionLabel }}</strong>
                    <input type="number" min="0" step="1" class="cost-num-input" [(ngModel)]="r.price" [ngModelOptions]="{ standalone: true }" aria-label="Price" />
                    <input type="text" class="form-control" [(ngModel)]="r.pricingUnit" [ngModelOptions]="{ standalone: true }" aria-label="Pricing unit" />
                    <button type="button" class="btn-save-rate" (click)="saveMasterRate(r)" [disabled]="savingRateId === r.id">
                      {{ savingRateId === r.id ? '...' : 'Save' }}
                    </button>
                    <button type="button" class="btn-remove-rate" (click)="removeDieBlockMakingRate(r)" [disabled]="removingDieBlockRateId === r.id">
                      {{ removingDieBlockRateId === r.id ? '...' : 'Remove' }}
                    </button>
                  </div>
                </div>
                <div class="die-block-price-add">
                  <input type="text" class="form-control" [(ngModel)]="newDieBlockOptionName" [ngModelOptions]="{ standalone: true }" placeholder="Custom option name" maxlength="80" />
                  <input type="number" min="0" step="1" class="cost-num-input" [(ngModel)]="newDieBlockOptionPrice" [ngModelOptions]="{ standalone: true }" placeholder="Price" />
                  <input type="text" class="form-control" [(ngModel)]="newDieBlockOptionUnit" [ngModelOptions]="{ standalone: true }" placeholder="Unit (e.g. Job)" />
                  <button type="button" class="btn-save-rate" (click)="addDieBlockMakingRate()" [disabled]="addingDieBlockRate">
                    {{ addingDieBlockRate ? 'Adding...' : 'Add Option' }}
                  </button>
                </div>
              </div>
              <div class="rm-table-wrap">
                <table class="rm-table">
                  <thead>
                    <tr>
                      <th>Process</th>
                      <th>Option</th>
                      <th>Unit</th>
                      <th style="width: 120px;">Price (PKR)</th>
                      <th>Source</th>
                      <th style="width: 85px;">Save</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let r of standardProcessRates">
                      <td><span class="rm-proc-tag">{{ r.process }}</span></td>
                      <td><strong>{{ r.optionLabel }}</strong></td>
                      <td>{{ r.pricingUnit }}</td>
                      <td>
                        <input type="number" min="0" step="0.05" class="cost-num-input" style="width: 105px;" [(ngModel)]="r.price" [ngModelOptions]="{ standalone: true }" />
                      </td>
                      <td style="font-size: 0.76rem; color: #64748b;">{{ r.rateSource }}</td>
                      <td>
                        <button type="button" class="btn-save-rate" (click)="saveMasterRate(r)" [disabled]="savingRateId === r.id">
                          {{ savingRateId === r.id ? '...' : 'Save' }}
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Production Cost Stages Table -->
            <div class="internal-cost-table-wrap">
              <table class="internal-cost-table">
                <thead>
                  <tr>
                    <th>Production Stage</th>
                    <th>Selected Specification &amp; Rate</th>
                    <th style="width: 125px; text-align: right;">Auto (PKR)</th>
                    <th style="width: 155px; text-align: right;">Final Cost (PKR)</th>
                    <th style="width: 170px;">Override / Reset</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let row of costStages">
                    <td class="stage-name">{{ row.label }}</td>
                    <td class="stage-detail">{{ row.detail }}</td>
                    <td style="text-align: right; color: #64748b; font-weight: 600;">
                      {{ row.autoCost | number:'1.2-2' }}
                    </td>
                    <td style="text-align: right;">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        class="cost-num-input"
                        [class.is-overridden]="row.manualOverride"
                        [(ngModel)]="row.cost"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="onManualCostChange(row)"
                      />
                    </td>
                    <td>
                      <div *ngIf="row.manualOverride" class="override-cell">
                        <div class="override-top">
                          <span class="override-badge" [title]="'Updated by ' + (row.lastUpdatedBy || 'Admin') + (row.lastUpdatedAt ? ' at ' + row.lastUpdatedAt : '')">
                            Manual
                          </span>
                          <button type="button" class="btn-reset-auto" (click)="resetStageToAuto(row)" title="Reset to auto-calculated amount">
                            ↺ Reset Auto
                          </button>
                        </div>
                        <input
                          type="text"
                          class="override-reason-input"
                          [(ngModel)]="row.overrideReason"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="persistCostAssignments()"
                          placeholder="Override reason..."
                        />
                      </div>
                      <span *ngIf="!row.manualOverride" class="auto-badge">Auto</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- 6.5 Overhead, Markup, Tax & Discount Controls -->
            <div class="margin-controls-grid">
              <div class="mc-field">
                <label>Overhead (PKR)</label>
                <input type="number" min="0" class="form-control" [(ngModel)]="marginConfig.overheadAmount" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onPricingConfigChange()" />
              </div>
              <div class="mc-field">
                <label>Profit / Markup (%)</label>
                <input type="number" min="0" step="1" class="form-control" [(ngModel)]="marginConfig.profitPercent" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onPricingConfigChange()" />
              </div>
              <div class="mc-field">
                <label>Tax (%)</label>
                <input type="number" min="0" step="1" class="form-control" [(ngModel)]="marginConfig.taxPercent" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onPricingConfigChange()" />
              </div>
              <div class="mc-field">
                <label>Discount (PKR)</label>
                <input type="number" min="0" class="form-control" [(ngModel)]="marginConfig.discountAmount" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onPricingConfigChange()" />
              </div>
            </div>

            <!-- Live Production & Selling Price KPIs -->
            <div class="internal-cost-summary kpi-5-grid">
              <div class="ics-item">
                <span>Total Production Cost</span>
                <strong>Rs. {{ totalEstimatedJobCost | number:'1.2-2' }}</strong>
              </div>
              <div class="ics-item">
                <span>Cost Per Piece</span>
                <strong>Rs. {{ perPieceEstimatedCost | number:'1.2-2' }}</strong>
              </div>
              <div class="ics-item">
                <span>Profit Amount</span>
                <strong style="color: #059669;">Rs. {{ estimatedProfitAmount | number:'1.2-2' }}</strong>
              </div>
              <div class="ics-item">
                <span>Estimated Selling Price</span>
                <strong style="color: #0284c7;">Rs. {{ estimatedSellingPrice | number:'1.2-2' }}</strong>
              </div>
              <div class="ics-item">
                <span>Selling Price / Piece</span>
                <strong style="color: #0369a1;">Rs. {{ sellingPricePerPiece | number:'1.2-2' }}</strong>
              </div>
            </div>

            <!-- Single Supplier Assignment & Create Bill Bar for the Whole Job -->
            <div class="job-supplier-bar">
              <div class="job-supplier-field">
                <label for="jobAssignedSupplier" class="field-label" style="margin-bottom: 0.3rem; display: block;">
                  Assigned Supplier (Kis Supplier ke paas kaam karna hai)
                </label>
                <select
                  id="jobAssignedSupplier"
                  class="cost-sup-select"
                  [(ngModel)]="selectedJobSupplierId"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="persistCostAssignments()"
                >
                  <option [ngValue]="null">In-House / No Supplier</option>
                  <option *ngFor="let sup of activeSuppliers" [ngValue]="sup.id">
                    {{ sup.supplierName }}
                  </option>
                </select>
              </div>
              <button
                type="button"
                class="btn-create-stage-bill btn-create-job-bill"
                (click)="createSupplierBillForJob()"
                [disabled]="totalEstimatedJobCost <= 0"
                title="Open Create Supplier Bill pre-filled with this Job Sheet & selected Supplier"
              >
                Create Supplier Bill →
              </button>
            </div>
          </section>

          <!-- STEP 8: Form Action Buttons -->
          <footer class="form-actions-bar">
            <div class="actions-left">
              <button 
                type="button" 
                class="btn btn-secondary btn-reset" 
                (click)="onResetClick()"
                title="Clear all fields in this form"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                  <path d="M3 3v5h5"/>
                </svg>
                <span>Reset Form</span>
              </button>
            </div>

            <div class="actions-right">
              <!-- Save to Database Button -->
              <button 
                type="button" 
                class="btn btn-save" 
                (click)="onSaveToDatabase()"
                [disabled]="isSaving()"
                title="Save current details into database"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                  <polyline points="17 21 17 13 7 13 7 21"/>
                  <polyline points="7 3 7 8 15 8"/>
                </svg>
                <span>{{ isSaving() ? 'Saving...' : (currentSheetId() ? 'Update in Database' : 'Save to Database') }}</span>
              </button>

              <!-- Print / Save & Print Button -->
              <button 
                type="submit" 
                class="btn btn-primary btn-print"
                [disabled]="isSaving()"
                title="Print Job Sheet (Ctrl+P)"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 6 2 18 2 18 9"/>
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
                  <rect x="6" y="14" width="12" height="8"/>
                </svg>
                <span>Print Job Sheet</span>
              </button>
            </div>
          </footer>

        </form>

        <!-- Live Sheet Preview (Optional Screen Preview before print) -->
        <section class="live-preview-section" *ngIf="showLivePreview()">
          <div class="preview-notice-bar">
            <span>📄 <strong>Live Print Sheet Preview:</strong> This is how your document prints on A4 white paper.</span>
            <button type="button" class="btn-print-direct" (click)="onSaveAndPrint()">🖨️ Print Now</button>
          </div>
          <ng-container *ngTemplateOutlet="ticketTemplate"></ng-container>
        </section>

      </div>

      <!-- ====================================================================== -->
      <!-- A4 PRINT DOCUMENT (ALWAYS PRINTS CLEANLY TO A4 PAPER / PDF) -->
      <!-- ====================================================================== -->
      <div class="print-only">
        <ng-container *ngTemplateOutlet="ticketTemplate"></ng-container>
      </div>

      <!-- Reusable Clean Job Ticket Template -->
      <ng-template #ticketTemplate>
        <article class="job-ticket-sheet" id="printable-job-sheet">
          
          <!-- Document Header with Workspace Branding -->
          <header class="sheet-doc-header">
            <div class="brand-block">
              <img
                *ngIf="branding?.showHeaderLogo && branding?.headerLogoDataUrl"
                [src]="branding!.headerLogoDataUrl"
                alt="Company Logo"
                class="sheet-logo-img"
              />
              <div class="brand-text-block">
                <div class="brand-sub" *ngIf="branding?.showCompanyName && branding?.companyName" style="font-size: 1.05rem; font-weight: 800; color: #0f172a;">
                  {{ branding!.companyName }}
                </div>
                <div class="brand-sub">Packaging &amp; Commercial Printing Press</div>
                <div class="brand-contacts" *ngIf="branding?.showCompanyContact && (branding?.companyAddress || branding?.companyPhone || branding?.companyEmail)">
                  <span *ngIf="branding?.companyAddress">📍 {{ branding!.companyAddress }}</span>
                  <span class="sep" *ngIf="branding?.companyAddress && (branding?.companyPhone || branding?.companyEmail)">•</span>
                  <span *ngIf="branding?.companyPhone">📞 {{ branding!.companyPhone }}</span>
                  <span class="sep" *ngIf="branding?.companyPhone && branding?.companyEmail">•</span>
                  <span *ngIf="branding?.companyEmail">✉️ {{ branding!.companyEmail }}</span>
                </div>
              </div>
            </div>

            <div class="ticket-title-block">
              <div class="ticket-badge">PRODUCTION JOB TICKET</div>
              <div class="ticket-job-number">{{ formVal.jobCardNumber || 'JOB-001' }}</div>
              <div class="ticket-meta-print-date">Printed: {{ currentPrintTimestamp }}</div>
            </div>
          </header>

          <div class="divider-line"></div>

          <!-- Highlight Summary Grid (4 KPI Blocks with Brand Accents) -->
          <section class="ticket-summary-grid">
            <div class="summary-cell">
              <span class="cell-label">JOB CARD NUMBER</span>
              <span class="cell-val bold-order">{{ formVal.jobCardNumber || 'JOB-001' }}</span>
            </div>
            <div class="summary-cell">
              <span class="cell-label">JOB DATE</span>
              <span class="cell-val">{{ formatDate(formVal.jobDate) || currentDateFormatted }}</span>
            </div>
            <div class="summary-cell">
              <span class="cell-label">CUSTOMER NAME</span>
              <span class="cell-val">{{ formVal.customerName || '-' }}</span>
            </div>
            <div class="summary-cell">
              <span class="cell-label">JOB QUANTITY</span>
              <span class="cell-val highlight-qty">{{ formVal.quantity ? (formVal.quantity | number) : '-' }} <small>pcs</small></span>
            </div>
          </section>

          <!-- Two-Column Information Section -->
          <section class="info-columns-grid">
            <!-- Left: Customer & Substrate Details -->
            <div class="info-card">
              <div class="card-heading">
                <span class="heading-num">1</span>
                <span>CUSTOMER & SUBSTRATE SPECIFICATIONS</span>
              </div>
              <table class="info-table">
                <tr>
                  <td class="lbl">Customer Name:</td>
                  <td class="val bold-val">{{ formVal.customerName || '-' }}</td>
                </tr>
                <tr>
                  <td class="lbl">Job Description:</td>
                  <td class="val">{{ formVal.jobName || '-' }}</td>
                </tr>
                <tr>
                  <td class="lbl">Job Quantity:</td>
                  <td class="val bold-val highlight-cyan">{{ formVal.quantity ? (formVal.quantity | number) : '-' }} pcs</td>
                </tr>
                <tr>
                  <td class="lbl">Job Size:</td>
                  <td class="val">{{ formVal.paperSize || '-' }}</td>
                </tr>
                <tr>
                  <td class="lbl">Paper / Card Type:</td>
                  <td class="val">{{ formVal.paperType || '-' }}</td>
                </tr>
                <tr>
                  <td class="lbl">GSM Weight:</td>
                  <td class="val bold-val">{{ formVal.gsm ? (formVal.gsm + ' GSM') : '-' }}</td>
                </tr>
              </table>
            </div>

            <!-- Right: Technical Printing Details -->
            <div class="info-card">
              <div class="card-heading">
                <span class="heading-num">2</span>
                <span>PRESS & PRINTING SPECIFICATIONS</span>
              </div>
              <table class="info-table">
                <tr>
                  <td class="lbl">Sheet Size:</td>
                  <td class="val">{{ formVal.printingSheetSize || '-' }}</td>
                </tr>
                <tr>
                  <td class="lbl">Printing Colors:</td>
                  <td class="val bold-val highlight-cyan">{{ formVal.printingColors || 'Standard CMYK' }}</td>
                </tr>
                <tr>
                  <td class="lbl">Printing Side:</td>
                  <td class="val">{{ formVal.printingSide || 'Single Side' }}</td>
                </tr>
                <tr>
                  <td class="lbl">Printing Method:</td>
                  <td class="val">
                    {{ formVal.printingMethod === 'Other' ? (formVal.printingMethodOther || 'Other') : (formVal.printingMethod || 'Offset Printing') }}
                  </td>
                </tr>
                <tr>
                  <td class="lbl">Machine Assigned:</td>
                  <td class="val bold-val">{{ formVal.printingMachine || '-' }}</td>
                </tr>
                <tr>
                  <td class="lbl">Press Operator:</td>
                  <td class="val bold-val">{{ formVal.printingOperator || '-' }}</td>
                </tr>
                <tr>
                  <td class="lbl">Production Dates:</td>
                  <td class="val">{{ formatDate(formVal.printingStartDate) || '-' }} ➔ {{ formatDate(formVal.printingCompletionDate) || '-' }}</td>
                </tr>
              </table>
            </div>
          </section>

          <!-- Section 3: Finishing & Post-Press Table -->
          <section class="specs-table-section">
            <div class="section-heading">
              <span class="heading-num">3</span>
              <span>FINISHING & POST-PRESS PROCESSES</span>
            </div>

            <table class="sheet-data-table">
              <thead>
                <tr>
                  <th>Lamination</th>
                  <th>Die &amp; Block Making</th>
                  <th>Die Cutting</th>
                  <th>Binding</th>
                  <th>UV Coating</th>
                  <th>Packing Method</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="bold-cell">{{ formVal.lamination === 'Other' ? (formVal.laminationOther || 'Other') : (formVal.lamination || 'None') }}</td>
                  <td class="bold-cell">{{ extSpecs.dieBlockMakingEnabled ? (extSpecs.dieBlockMakingType || 'Required — Type Not Selected') : 'Not Required' }}</td>
                  <td class="bold-cell">{{ formVal.dieCutting || 'Not Required' }}</td>
                  <td class="bold-cell">{{ formVal.binding === 'Other' ? (formVal.bindingOther || 'Other') : (formVal.binding || 'None') }}</td>
                  <td class="bold-cell">{{ formVal.uvCoating || 'Not Required' }}</td>
                  <td class="bold-cell">{{ formVal.packing || 'Standard Carton Packing' }}</td>
                </tr>
                <tr *ngIf="formVal.packingInstructions">
                  <td colspan="6" class="packing-inst-row">
                    <strong>Packing Instructions:</strong> {{ formVal.packingInstructions }}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <!-- Section 4: Special Instructions & Quality Checklist -->
          <section class="instructions-section">
            <div class="section-heading">
              <span class="heading-num">4</span>
              <span>SPECIAL FLOOR INSTRUCTIONS & QUALITY CONTROLS</span>
            </div>
            <div class="instructions-box">
              <div *ngIf="formVal.specialInstructions" class="custom-instruction">
                <strong>Special Remarks:</strong> {{ formVal.specialInstructions }}
              </div>
              <div class="standard-instructions">
                <strong>Standard Press & Finishing Checklist:</strong>
                <ol>
                  <li>Inspect CTP plate registration and color balance before full production run.</li>
                  <li>Check substrate caliper, GSM, and grain direction for accurate folding and creasing.</li>
                  <li>Allow sufficient ink curing/drying time before lamination or UV coating.</li>
                  <li>Verify count per packet/bundle and label carton securely with Job Card Number.</li>
                </ol>
              </div>
            </div>
          </section>

          <!-- Section 5: Four Physical Sign-Off Boxes (Floor Accountability) -->
          <footer class="sheet-signoff-section">
            <div class="signoff-box">
              <div class="signoff-title">1. Pre-Press & CTP</div>
              <div class="signoff-sub">Plates checked & approved</div>
              <div class="signoff-line"></div>
              <div class="signoff-meta">Sign & Date</div>
            </div>

            <div class="signoff-box">
              <div class="signoff-title">2. Press Operator</div>
              <div class="signoff-sub">Run sheets: ______ Waste: ______</div>
              <div class="signoff-line"></div>
              <div class="signoff-meta">{{ formVal.printingOperator || 'Operator Sign & Date' }}</div>
            </div>

            <div class="signoff-box">
              <div class="signoff-title">3. Post-Press & QC</div>
              <div class="signoff-sub">Finishing, cut & count verified</div>
              <div class="signoff-line"></div>
              <div class="signoff-meta">QC Inspector Sign</div>
            </div>

            <div class="signoff-box">
              <div class="signoff-title">4. Production Approval</div>
              <div class="signoff-sub">
                {{ formVal.productionSupervisor ? ('Sup: ' + formVal.productionSupervisor) : 'Supervisor' }} / 
                {{ formVal.authorizedBy ? ('Auth: ' + formVal.authorizedBy) : 'Authorized' }}
              </div>
              <div class="signoff-line"></div>
              <div class="signoff-meta">Final Authorizer Sign</div>
            </div>
          </footer>

          <!-- Bottom Footer -->
          <div class="sheet-bottom-bar">
            <span>{{ (branding?.showCompanyName && branding?.companyName) ? (branding!.companyName + ' • ') : '' }}Production Routing &amp; Press Operations System</span>
            <span>Confidential Internal Job Document • Not For Customer Handover</span>
          </div>
        </article>
      </ng-template>

      <div
        class="reset-confirm-backdrop"
        *ngIf="showResetConfirmation()"
        (click)="cancelReset()"
        role="presentation"
      >
        <section
          class="reset-confirm-dialog"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          aria-describedby="reset-dialog-description"
          (click)="$event.stopPropagation()"
        >
          <button
            type="button"
            class="reset-dialog-close"
            (click)="cancelReset()"
            aria-label="Close reset confirmation"
          >
            &times;
          </button>

          <div class="reset-dialog-icon" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
              <path d="M3 3v5h5"/>
            </svg>
          </div>

          <h2 id="reset-dialog-title">Reset this form?</h2>
          <p id="reset-dialog-description">
            All entered job sheet data will be cleared. This action cannot be undone.
          </p>

          <div class="reset-dialog-actions">
            <button type="button" class="reset-dialog-cancel" (click)="cancelReset()">
              Keep Editing
            </button>
            <button type="button" class="reset-dialog-confirm" (click)="confirmReset()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
                <path d="M3 3v5h5"/>
              </svg>
              Reset Form
            </button>
          </div>
        </section>
      </div>

    </div>
  `,
  styles: [`
    /* ==========================================================================
       HOST WRAPPER & SCREEN STYLES
       ========================================================================== */
    .production-sheet-wrapper {
      padding: 24px 32px 48px 32px;
      min-height: 100vh;
      background: #f8fafc;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    }

    .screen-view {
      max-width: 1320px;
      margin: 0 auto;
    }

    /* Page Header */
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 20px;
      flex-wrap: wrap;
      gap: 16px;
    }

    .breadcrumbs {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: #64748b;
      margin-bottom: 6px;

      a {
        color: #64748b;
        text-decoration: none;
        transition: color 0.15s;
        &:hover { color: #0284c7; }
      }

      .sep { color: #94a3b8; }
      .active-crumb {
        color: #0f172a;
        font-weight: 600;
      }
    }

    .page-title {
      font-size: 28px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 4px 0;
      letter-spacing: -0.025em;
    }

    .page-subtitle {
      font-size: 15px;
      font-weight: 600;
      color: #475569;
      margin: 0 0 2px 0;
    }

    .page-instruction {
      font-size: 13px;
      color: #64748b;
      margin: 0;
    }

    .header-right-actions {
      display: flex;
      gap: 10px;
      align-items: center;
    }

    .btn-preview-toggle {
      background: #e0f2fe;
      border: 1px solid #7dd3fc;
      color: #0369a1;
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;

      &:hover {
        background: #bae6fd;
      }
    }

    .btn-new {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      color: #0f172a;
      padding: 8px 16px;
      border-radius: 8px;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
      transition: all 0.15s;

      &:hover {
        background: #f1f5f9;
        border-color: #94a3b8;
      }
    }

    .btn-reset {
      background: #fff1f2;
      border: 1px solid #fecdd3;
      color: #be123c;
      padding: 8px 16px;
      border-radius: 8px;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
      transition: all 0.15s;

      &:hover {
        background: #ffe4e6;
        border-color: #fda4af;
        color: #9f1239;
      }
    }

    .reset-confirm-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(15, 23, 42, 0.62);
      backdrop-filter: blur(4px);
      animation: resetBackdropIn 0.18s ease-out;
    }

    .reset-confirm-dialog {
      position: relative;
      width: min(100%, 430px);
      padding: 30px;
      border: 1px solid #e2e8f0;
      border-radius: 18px;
      background: #ffffff;
      box-shadow: 0 24px 64px rgba(15, 23, 42, 0.3);
      text-align: center;
      animation: resetDialogIn 0.2s ease-out;
    }

    .reset-dialog-close {
      position: absolute;
      top: 14px;
      right: 14px;
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: #64748b;
      font-size: 24px;
      line-height: 1;
      cursor: pointer;
      transition: background 0.15s, color 0.15s;
    }

    .reset-dialog-close:hover {
      background: #f1f5f9;
      color: #0f172a;
    }

    .reset-dialog-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 58px;
      height: 58px;
      margin-bottom: 18px;
      border: 1px solid #fecdd3;
      border-radius: 50%;
      background: #fff1f2;
      color: #e11d48;
    }

    .reset-confirm-dialog h2 {
      margin: 0 0 10px;
      color: #0f172a;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }

    .reset-confirm-dialog p {
      margin: 0 auto 26px;
      max-width: 340px;
      color: #64748b;
      font-size: 14px;
      line-height: 1.6;
    }

    .reset-dialog-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .reset-dialog-cancel,
    .reset-dialog-confirm {
      min-height: 44px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.15s, box-shadow 0.15s, background 0.15s;
    }

    .reset-dialog-cancel {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
    }

    .reset-dialog-cancel:hover {
      background: #f8fafc;
      border-color: #94a3b8;
    }

    .reset-dialog-confirm {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      border: 1px solid #be123c;
      background: #e11d48;
      color: #ffffff;
      box-shadow: 0 7px 16px rgba(225, 29, 72, 0.22);
    }

    .reset-dialog-confirm:hover {
      background: #be123c;
      transform: translateY(-1px);
      box-shadow: 0 9px 20px rgba(225, 29, 72, 0.28);
    }

    .reset-dialog-cancel:focus-visible,
    .reset-dialog-confirm:focus-visible,
    .reset-dialog-close:focus-visible {
      outline: 3px solid rgba(14, 165, 233, 0.3);
      outline-offset: 2px;
    }

    @keyframes resetBackdropIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes resetDialogIn {
      from { opacity: 0; transform: translateY(10px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    @media (max-width: 520px) {
      .reset-confirm-dialog { padding: 26px 20px 20px; }
      .reset-dialog-actions { grid-template-columns: 1fr; }
      .reset-dialog-confirm { order: -1; }
    }

    @media print {
      .reset-confirm-backdrop { display: none !important; }
    }

    /* Saved Sheets Bar (Database Loader) */
    .saved-sheets-bar {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 14px 18px;
      margin-bottom: 22px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
    }

    .saved-sheets-container {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
    }

    .saved-field {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1 1 450px;
    }

    .saved-label {
      font-size: 13px;
      font-weight: 700;
      color: #334155;
      white-space: nowrap;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .saved-dropdown {
      flex: 1;
      padding: 8px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #f8fafc;
      color: #0f172a;
      font-size: 13.5px;
      font-weight: 500;
      outline: none;
      transition: border-color 0.15s;

      &:focus {
        border-color: #0284c7;
        background: #ffffff;
      }
    }

    .saved-meta {
      display: flex;
      align-items: center;
      gap: 10px;

      .db-badge {
        font-size: 12px;
        font-weight: 700;
        background: #dcfce7;
        color: #15803d;
        padding: 4px 10px;
        border-radius: 6px;
      }

      .btn-delete-saved {
        background: #fee2e2;
        border: 1px solid #fca5a5;
        color: #b91c1c;
        padding: 4px 10px;
        font-size: 12px;
        font-weight: 600;
        border-radius: 6px;
        cursor: pointer;
        &:hover {
          background: #ef4444;
          color: #ffffff;
        }
      }
    }

    /* Form Layout */
    .job-sheet-form {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .job-sheet-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }

    .job-sheet-layout.has-a4-sidebar {
      grid-template-columns: minmax(0, 1fr) 380px;
    }

    .job-sheet-main-column {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .a4-usage-sidebar {
      position: sticky;
      top: 18px;
      z-index: 3;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    @media (max-width: 1080px) {
      .job-sheet-layout,
      .job-sheet-layout.has-a4-sidebar {
        grid-template-columns: 1fr;
      }

      .a4-usage-sidebar {
        position: static;
        order: -1;
      }
    }

    /* Form Section Cards */
    .form-section {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 24px 28px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02);
      transition: border-color 0.15s, box-shadow 0.15s;
    }

    .section-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 20px;
      padding-bottom: 14px;
      border-bottom: 1px solid #f1f5f9;

      .section-icon {
        font-size: 22px;
        line-height: 1;
      }

      .section-title {
        font-size: 17px;
        font-weight: 700;
        color: #0f172a;
        margin: 0 0 2px 0;
        letter-spacing: -0.01em;
      }

      .section-desc {
        font-size: 12.5px;
        color: #64748b;
        margin: 0;
      }
    }

    /* Two-Column Form Grid on Desktop */
    .fields-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 18px 24px;

      @media (max-width: 768px) {
        grid-template-columns: 1fr;
        gap: 16px;
      }
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 6px;

      &.full-width {
        grid-column: 1 / -1;
      }
    }

    .paper-wastage-plate-row {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
      gap: 18px 24px;
    }

    .paper-wastage-field {
      padding-top: 14px;
    }

    .plate-ctp-card {
      min-width: 0;
    }

    .printing-machine-card {
      grid-column: 1 / -1;

      .mini-field {
        max-width: 520px;
      }
    }

    @media (max-width: 768px) {
      .paper-wastage-plate-row {
        grid-template-columns: 1fr;
        gap: 16px;
      }

      .paper-wastage-field {
        padding-top: 0;
      }

    }

    .job-printing-modules {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .job-printing-card {
      padding: 14px;
      border: 1px solid #dbe3ee;
      border-radius: 10px;
      background: #ffffff;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);

      &.printing-cost-card {
        grid-column: auto;
      }

      &.lamination-cost-card {
        grid-column: auto;
      }

      &.spot-color-card {
        grid-column: auto;
      }

      &.die-block-making-card {
        border-color: #c4b5fd;
        background: linear-gradient(145deg, #faf5ff 0%, #ffffff 100%);
      }

      &.binding-finishing-card {
        border-color: #c4b5fd;
        background: linear-gradient(145deg, #faf5ff 0%, #ffffff 100%);
      }
    }

    .die-block-point-toggle {
      width: fit-content;
      padding: 8px 10px;
      border: 1px solid #ddd6fe;
      border-radius: 8px;
      background: #ffffff;
    }

    .die-block-point-select {
      max-width: 520px;
      margin-top: 10px;
    }

    .job-printing-card-title {
      display: flex;
      align-items: center;
      gap: 9px;
      padding-bottom: 10px;
      margin-bottom: 11px;
      border-bottom: 1px solid #e2e8f0;

      > span {
        display: grid;
        place-items: center;
        width: 25px;
        height: 25px;
        flex: 0 0 25px;
        border-radius: 50%;
        background: #0284c7;
        color: #ffffff;
        font-size: 11px;
        font-weight: 800;
      }

      strong,
      small {
        display: block;
      }

      strong {
        color: #0f172a;
        font-size: 13px;
      }

      small {
        margin-top: 1px;
        color: #64748b;
        font-size: 9.5px;
      }
    }

    .printing-color-side-list {
      display: grid;
      gap: 9px;
    }

    .printing-color-side-row {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      min-height: 38px;
      padding: 8px 11px;
      border: 1px solid #dbe3ee;
      border-radius: 8px;
      background: #f8fafc;
      cursor: pointer;

      &.selected {
        border-color: #38bdf8;
        background: #f0f9ff;
        box-shadow: 0 0 0 1px rgba(14, 165, 233, 0.08);
      }
    }

    .printing-side-name {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: #334155;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;

      input {
        width: 16px;
        height: 16px;
        margin: 0;
        accent-color: #0284c7;
        cursor: pointer;
      }
    }

    .printing-color-select {
      width: 100%;
      min-width: 0;
      max-width: 100%;
      padding-top: 7px;
      padding-bottom: 7px;
      font-size: 11px;
    }

    .printing-color-inputs {
      display: grid;
      gap: 7px;
      width: 100%;
      min-width: 0;
    }

    .custom-printing-color {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 8px;

      small {
        color: #0369a1;
        font-size: 10px;
        font-weight: 800;
        white-space: nowrap;
      }
    }

    .job-printing-fields {
      display: grid;
      gap: 10px;

      &.two-columns {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      &.plate-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    .mini-field {
      display: flex;
      flex-direction: column;
      gap: 5px;

      > label,
      .cost-method-row > label {
        color: #64748b;
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.03em;
        text-transform: uppercase;
      }
    }

    .film-field {
      min-width: 100px;
    }

    .radio-inline {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: #334155;
      font-size: 11px;
      white-space: nowrap;

      input {
        accent-color: #0284c7;
      }
    }

    .cost-method-row {
      margin-bottom: 10px;

      > label {
        display: block;
        margin-bottom: 7px;
        color: #334155;
        font-size: 11px;
        font-weight: 600;
      }
    }

    .radio-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 18px;
    }

    .printing-cost-total {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 11px;
      padding: 8px 12px;
      border: 1px solid #0284c7;
      border-radius: 7px;
      background: #f0f9ff;
      color: #0369a1;

      span {
        font-size: 9px;
        font-weight: 750;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }

      strong {
        font-size: 16px;
      }
    }

    .lamination-cost-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      align-items: end;
    }

    .lamination-cost-total {
      grid-column: 1 / -1;
      min-height: 39px;
      margin-top: 0;
    }

    .spot-color-toggle {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      width: fit-content;
      color: #0f172a;
      font-size: 12px;
      font-weight: 650;
      cursor: pointer;

      input {
        width: 16px;
        height: 16px;
        margin: 0;
        accent-color: #0284c7;
        cursor: pointer;
      }
    }

    .spot-color-count {
      max-width: 340px;
      margin-top: 13px;
    }

    .ground-color-section {
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px solid #e2e8f0;
    }

    @media (max-width: 900px) {
      .job-printing-modules {
        grid-template-columns: 1fr;
      }

      .job-printing-card.printing-cost-card {
        grid-column: auto;
      }

      .job-printing-card.lamination-cost-card {
        grid-column: auto;
      }

      .job-printing-card.spot-color-card {
        grid-column: auto;
      }

      .lamination-cost-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .lamination-cost-total {
        grid-column: 1 / -1;
      }

      .job-printing-fields.plate-grid {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 560px) {
      .printing-color-side-row {
        grid-template-columns: 1fr;
      }

      .printing-color-select {
        width: 100%;
      }

      .printing-color-inputs {
        width: 100%;
      }

      .job-printing-fields.two-columns {
        grid-template-columns: 1fr;
      }

      .lamination-cost-grid {
        grid-template-columns: 1fr;
      }

      .lamination-cost-total {
        grid-column: auto;
      }
    }

    .paper-usage-box {
      align-self: stretch;
      padding: 14px;
      border: 1px solid #bae6fd;
      border-radius: 10px;
      background: linear-gradient(145deg, #f0f9ff 0%, #ffffff 100%);
      box-shadow: 0 3px 10px rgba(2, 132, 199, 0.08);
    }

    .paper-usage-heading {
      display: flex;
      align-items: center;
      gap: 9px;
      margin-bottom: 12px;
      color: #0c4a6e;

      .paper-usage-icon {
        display: grid;
        place-items: center;
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: #e0f2fe;
        font-size: 17px;
      }

      strong {
        display: block;
        font-size: 13.5px;
      }

      small {
        display: block;
        margin-top: 2px;
        color: #64748b;
        font-size: 10.5px;
      }
    }

    .paper-usage-results {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    .paper-usage-result {
      padding: 9px 10px;
      border: 1px solid #e0f2fe;
      border-radius: 8px;
      background: #ffffff;

      span,
      small {
        display: block;
        color: #64748b;
        font-size: 9.5px;
      }

      strong {
        display: block;
        margin: 2px 0;
        color: #0369a1;
        font-size: 20px;
        line-height: 1.1;
      }
    }

    .paper-usage-result.waste-result {
      border-color: #fed7aa;
      background: #fff7ed;

      strong {
        color: #c2410c;
      }
    }

    .paper-usage-formula {
      margin-top: 8px;
      color: #475569;
      font-size: 10.5px;
      line-height: 1.4;
    }

    .paper-usage-cost {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 12px;
      margin-top: 9px;
      padding-top: 9px;
      border-top: 1px dashed #bae6fd;
      color: #475569;
      font-size: 10.5px;

      strong {
        color: #0369a1;
      }
    }

    .selected-cost-card {
      padding: 14px;
      border: 1px solid #c7d2fe;
      border-radius: 10px;
      background: linear-gradient(145deg, #eef2ff 0%, #ffffff 100%);
      box-shadow: 0 3px 10px rgba(79, 70, 229, 0.08);
    }

    .selected-cost-heading {
      display: flex;
      align-items: center;
      gap: 9px;
      margin-bottom: 10px;
      color: #312e81;

      .selected-cost-icon {
        display: grid;
        place-items: center;
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: #e0e7ff;
        font-size: 11px;
        font-weight: 800;
      }

      strong {
        display: block;
        font-size: 13.5px;
      }

      small {
        display: block;
        margin-top: 2px;
        color: #64748b;
        font-size: 10.5px;
      }
    }

    .selected-cost-empty {
      padding: 12px;
      border: 1px dashed #c7d2fe;
      border-radius: 8px;
      color: #64748b;
      background: rgba(255, 255, 255, 0.75);
      font-size: 11px;
      text-align: center;
    }

    .selected-cost-list {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .selected-cost-item {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 9px;
      border: 1px solid #e0e7ff;
      border-radius: 8px;
      background: #ffffff;

      div {
        min-width: 0;
      }

      strong,
      small {
        display: block;
      }

      strong {
        color: #334155;
        font-size: 11px;
      }

      small {
        margin-top: 2px;
        color: #64748b;
        font-size: 9.5px;
        line-height: 1.35;
        overflow-wrap: anywhere;
      }

      > span {
        flex: 0 0 auto;
        color: #4338ca;
        font-size: 11px;
        font-weight: 700;
        white-space: nowrap;
      }
    }

    .selected-cost-total {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-top: 10px;
      padding: 10px 11px;
      border-radius: 8px;
      background: #312e81;
      color: #ffffff;

      span {
        font-size: 11px;
        font-weight: 600;
      }

      strong {
        font-size: 15px;
      }
    }

    .field-label {
      font-size: 13px;
      font-weight: 600;
      color: #334155;
      display: flex;
      align-items: center;
      gap: 4px;

      &.required::after {
        content: "*";
        color: #ef4444;
        font-weight: bold;
      }
    }

    .form-control,
    .form-select {
      height: 40px;
      padding: 8px 12px;
      font-size: 13.5px;
      font-family: inherit;
      color: #0f172a;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      outline: none;
      transition: border-color 0.15s, box-shadow 0.15s, background-color 0.15s;
      box-sizing: border-box;
      width: 100%;

      &::placeholder {
        color: #94a3b8;
      }

      &:focus {
        border-color: #0284c7;
        box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.15);
      }

      &.is-invalid {
        border-color: #ef4444;
        box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.12);
      }
    }

    .form-control.textarea {
      height: auto;
      min-height: 80px;
      resize: vertical;
      line-height: 1.5;
    }

    .invalid-feedback {
      font-size: 11.5px;
      font-weight: 500;
      color: #ef4444;
      margin-top: 2px;
    }

    /* Form Actions Bar (Bottom) */
    .form-actions-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 16px 24px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
      gap: 16px;
      flex-wrap: wrap;

      .btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 42px;
        padding: 0 20px;
        font-size: 14px;
        font-weight: 600;
        border-radius: 8px;
        border: 1px solid transparent;
        cursor: pointer;
        transition: all 0.15s ease-in-out;

        &:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
      }

      .btn-secondary {
        background: #f1f5f9;
        border-color: #cbd5e1;
        color: #334155;

        &:hover:not(:disabled) {
          background: #e2e8f0;
          color: #0f172a;
          border-color: #94a3b8;
        }
      }

      .btn-save {
        background: #10b981;
        color: #ffffff;
        border-color: #059669;
        box-shadow: 0 2px 4px rgba(16, 185, 129, 0.25);

        &:hover:not(:disabled) {
          background: #059669;
        }
      }

      .btn-primary {
        background: #0284c7;
        color: #ffffff;
        box-shadow: 0 2px 4px rgba(2, 132, 199, 0.25);

        &:hover:not(:disabled) {
          background: #0369a1;
          box-shadow: 0 3px 6px rgba(2, 132, 199, 0.35);
        }
      }

      .actions-right {
        display: flex;
        gap: 12px;
        align-items: center;
      }
    }

    /* Live Preview Section on Screen */
    .live-preview-section {
      margin-top: 32px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 24px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);

      .preview-notice-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: #f0f9ff;
        border: 1px solid #bae6fd;
        padding: 10px 16px;
        border-radius: 8px;
        margin-bottom: 20px;
        font-size: 13.5px;
        color: #0369a1;

        .btn-print-direct {
          background: #0284c7;
          color: #ffffff;
          border: none;
          padding: 6px 14px;
          border-radius: 6px;
          font-weight: 600;
          cursor: pointer;
          font-size: 12.5px;
          &:hover { background: #0369a1; }
        }
      }
    }

    /* Screen vs Print Viewports */
    .print-only {
      display: none;
    }

    /* ==========================================================================
       THE PHYSICAL JOB TICKET SHEET STYLING (BRANDED & HIGH-CONTRAST)
       ========================================================================== */
    .job-ticket-sheet {
      width: 100%;
      background: #ffffff !important;
      color: #0f172a !important;
      border: 2px solid #0099dd !important;
      border-radius: 8px;
      padding: 24px 28px;
      box-sizing: border-box;
      line-height: 1.4;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);

      * {
        color-scheme: light !important;
      }
    }

    /* Header & Brand Logo */
    .sheet-doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 10px;
    }

    .brand-block {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;

      .sheet-logo-img {
        width: 320px;
        max-width: 350px;
        height: auto;
        max-height: 90px;
        object-fit: contain;
        display: block;
      }

      .brand-text-block {
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 3px;
      }

      .brand-sub {
        font-size: 13px;
        font-weight: 800;
        color: #1e293b;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .brand-contacts {
        font-size: 11px;
        color: #64748b;
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 2px;
        flex-wrap: wrap;

        .sep { color: #94a3b8; font-weight: bold; }
      }
    }

    .ticket-title-block {
      text-align: right;

      .ticket-badge {
        display: inline-block;
        background: #0099dd;
        color: #ffffff;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 1.2px;
        padding: 4px 10px;
        border-radius: 4px;
        text-transform: uppercase;
      }

      .ticket-job-number {
        font-size: 24px;
        font-weight: 800;
        letter-spacing: 0.5px;
        color: #0f172a;
        margin-top: 3px;
        font-family: "Courier New", Courier, monospace;
      }

      .ticket-meta-print-date {
        font-size: 10.5px;
        color: #64748b;
        margin-top: 2px;
      }
    }

    .divider-line {
      height: 3px;
      background: #0099dd;
      margin: 12px 0 16px 0;
      border-radius: 2px;
    }

    /* Summary Grid (4 KPI Blocks) */
    .ticket-summary-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }

    .summary-cell {
      border: 1px solid #cbd5e1;
      border-top: 3px solid #0099dd;
      background: #f8fafc !important;
      padding: 8px 12px;
      border-radius: 4px;

      .cell-label {
        display: block;
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.5px;
        color: #64748b;
        margin-bottom: 3px;
        text-transform: uppercase;
      }

      .cell-val {
        font-size: 14px;
        font-weight: 800;
        color: #0f172a;
      }

      .bold-order {
        font-family: "Courier New", Courier, monospace;
        font-size: 15px;
      }

      .highlight-qty {
        color: #0284c7;
      }
    }

    /* Two-Column Info Cards */
    .info-columns-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 16px;
    }

    .info-card {
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      overflow: hidden;
      background: #ffffff !important;

      .card-heading {
        background: #f0f9ff !important;
        border-bottom: 1px solid #bae6fd;
        padding: 7px 12px;
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.5px;
        color: #0284c7;
        display: flex;
        align-items: center;
        gap: 8px;
        text-transform: uppercase;

        .heading-num {
          background: #0284c7;
          color: #ffffff;
          width: 17px;
          height: 17px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          font-size: 10.5px;
          font-weight: bold;
        }
      }
    }

    .info-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      background: #ffffff !important;

      tr {
        background: #ffffff !important;
      }

      td {
        padding: 6px 12px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: top;
        background: #ffffff !important;
        color: #0f172a !important;
      }

      tr:last-child td {
        border-bottom: none;
      }

      .lbl {
        width: 145px;
        color: #334155 !important;
        font-weight: 700;
        background: #f8fafc !important;
        border-right: 1px solid #f1f5f9;
      }

      .val {
        color: #0f172a !important;
        font-weight: 600;
        background: #ffffff !important;
      }

      .bold-val {
        font-weight: 800;
      }

      .highlight-cyan {
        color: #0284c7 !important;
      }
    }

    /* Specs Table */
    .specs-table-section {
      margin-bottom: 16px;

      .section-heading {
        background: #f0f9ff !important;
        border: 1px solid #cbd5e1;
        border-bottom: none;
        border-radius: 4px 4px 0 0;
        padding: 7px 12px;
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.5px;
        color: #0284c7;
        display: flex;
        align-items: center;
        gap: 8px;
        text-transform: uppercase;

        .heading-num {
          background: #0284c7;
          color: #ffffff;
          width: 17px;
          height: 17px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          font-size: 10.5px;
          font-weight: bold;
        }
      }
    }

    .sheet-data-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #cbd5e1;
      font-size: 12px;
      background: #ffffff !important;

      thead {
        background: #0284c7 !important;
        color: #ffffff !important;

        th {
          padding: 7px 12px;
          font-size: 11px;
          font-weight: 800;
          text-align: left;
          letter-spacing: 0.5px;
          border-right: 1px solid #38bdf8;
          color: #ffffff !important;
          background: #0284c7 !important;

          &:last-child {
            border-right: none;
          }
        }
      }

      tbody {
        background: #ffffff !important;

        tr {
          background: #ffffff !important;
        }

        td {
          padding: 8px 12px;
          border-bottom: 1px solid #e2e8f0;
          border-right: 1px solid #e2e8f0;
          background: #ffffff !important;
          color: #0f172a !important;
          font-weight: 600;

          &:last-child {
            border-right: none;
          }
        }

        .bold-cell {
          font-weight: 700;
        }

        .packing-inst-row {
          background: #f8fafc !important;
          color: #334155 !important;
          padding: 8px 12px;
          border-bottom: none;
        }
      }
    }

    /* Instructions Section */
    .instructions-section {
      margin-bottom: 16px;

      .section-heading {
        background: #f0f9ff !important;
        border: 1px solid #cbd5e1;
        border-bottom: none;
        border-radius: 4px 4px 0 0;
        padding: 7px 12px;
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.5px;
        color: #0284c7;
        display: flex;
        align-items: center;
        gap: 8px;
        text-transform: uppercase;

        .heading-num {
          background: #0284c7;
          color: #ffffff;
          width: 17px;
          height: 17px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          font-size: 10.5px;
          font-weight: bold;
        }
      }
    }

    .instructions-box {
      border: 1px solid #cbd5e1;
      border-radius: 0 0 4px 4px;
      padding: 10px 14px;
      background: #f8fafc !important;
      font-size: 11.5px;

      .custom-instruction {
        padding: 8px 12px;
        background: #fef3c7 !important;
        border-left: 4px solid #f59e0b;
        color: #92400e !important;
        font-weight: 700;
        margin-bottom: 8px;
        border-radius: 2px;
      }

      .standard-instructions {
        color: #475569 !important;
        ol {
          margin: 4px 0 0 16px;
          padding: 0;
          li { margin-bottom: 2px; }
        }
      }
    }

    /* Sign-off Boxes */
    .sheet-signoff-section {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-top: 16px;
      padding-top: 12px;
      border-top: 2px dashed #94a3b8;
    }

    .signoff-box {
      border: 1px solid #94a3b8;
      border-radius: 4px;
      padding: 8px 10px;
      background: #ffffff !important;
      min-height: 80px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;

      .signoff-title {
        font-size: 10.5px;
        font-weight: 800;
        color: #0f172a !important;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .signoff-sub {
        font-size: 9px;
        color: #64748b !important;
        margin-top: 2px;
      }

      .signoff-line {
        border-bottom: 1px dotted #94a3b8;
        margin-top: 22px;
      }

      .signoff-meta {
        font-size: 9px;
        color: #475569 !important;
        text-align: right;
        margin-top: 2px;
        font-weight: 600;
      }
    }

    .sheet-bottom-bar {
      display: flex;
      justify-content: space-between;
      margin-top: 12px;
      font-size: 9.5px;
      color: #94a3b8;
      border-top: 1px solid #e2e8f0;
      padding-top: 6px;
    }

    /* ==========================================================================
       INTERNAL COST & SUPPLIER ASSIGNMENT (ADMIN ONLY — HIDDEN ON PRINT)
       ========================================================================== */
    .internal-cost-section {
      border: 1.5px solid #fde68a;
      background: linear-gradient(180deg, #fffbeb 0%, #ffffff 42px);
    }

    .admin-only-pill {
      display: inline-flex;
      align-items: center;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
    }

    .internal-cost-table-wrap {
      overflow-x: auto;
      margin-top: 0.75rem;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      background: #ffffff;
    }

    .internal-cost-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;

      thead th {
        background: #f8fafc;
        color: #475569;
        font-weight: 700;
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 0.65rem 0.85rem;
        text-align: left;
        border-bottom: 1px solid #e2e8f0;
      }

      tbody td {
        padding: 0.6rem 0.85rem;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
        color: #0f172a;
      }

      tbody tr:last-child td {
        border-bottom: none;
      }

      tbody tr:hover {
        background: #f8fafc;
      }

      .stage-name {
        font-weight: 700;
        color: #1e293b;
        white-space: nowrap;
      }

      .stage-detail {
        color: #64748b;
        font-size: 0.82rem;
      }
    }

    .cost-num-input {
      width: 135px;
      padding: 0.42rem 0.6rem;
      border: 1px solid #cbd5e1;
      border-radius: 7px;
      font-size: 0.875rem;
      font-weight: 600;
      text-align: right;
      color: #0f172a;
      background: #ffffff;

      &:focus {
        outline: none;
        border-color: #0284c7;
        box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.14);
      }
    }

    .cost-sup-select {
      width: 100%;
      padding: 0.42rem 0.6rem;
      border: 1px solid #cbd5e1;
      border-radius: 7px;
      font-size: 0.84rem;
      color: #0f172a;
      background: #ffffff;

      &:focus {
        outline: none;
        border-color: #0284c7;
        box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.14);
      }
    }

    .btn-create-stage-bill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.42rem 0.85rem;
      border-radius: 7px;
      border: 1px solid #0284c7;
      background: #0284c7;
      color: #ffffff;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s ease, opacity 0.15s ease;

      &:hover:not(:disabled) {
        background: #0369a1;
      }

      &:disabled {
        opacity: 0.42;
        cursor: not-allowed;
        background: #94a3b8;
        border-color: #94a3b8;
      }
    }

    .internal-cost-summary {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.85rem;
      margin-top: 1rem;
    }

    .job-supplier-bar {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      margin-top: 1rem;
      padding: 0.9rem 1rem;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
    }

    .job-supplier-field {
      flex: 1;
      min-width: 240px;
    }

    .btn-create-job-bill {
      padding: 0.55rem 1.25rem;
      font-size: 0.86rem;
    }

    .field-mini-hint {
      display: block;
      margin-top: 0.3rem;
      font-size: 0.74rem;
      color: #475569;
    }

    .inline-sub-row {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.45rem;
      margin-top: 0.45rem;
    }

    .inline-sub-grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.45rem;
    }

    .inline-sub-grid-4 {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.45rem;
    }

    .finishing-sub-box {
      margin-top: 0.45rem;
      padding: 0.55rem 0.65rem;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
    }

    .labour-opt-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-top: 0.4rem;
    }

    .checkbox-inline {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.76rem;
      font-weight: 600;
      color: #334155;
      cursor: pointer;
    }

    .mini-num-input {
      width: 68px;
      padding: 0.25rem 0.45rem;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 0.8rem;
      text-align: right;
    }

    .btn-rate-manager {
      padding: 0.35rem 0.75rem;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 0.76rem;
      font-weight: 700;
      cursor: pointer;

      &:hover {
        border-color: #0284c7;
        color: #0284c7;
      }
    }

    .rate-manager-panel {
      margin-top: 0.85rem;
      padding: 0.85rem;
      background: #ffffff;
      border: 1.5px solid #bae6fd;
      border-radius: 10px;
    }

    .die-block-making-field {
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
      justify-content: center;
    }

    .die-block-checkbox {
      width: fit-content;
      padding: 0.65rem 0.75rem;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      font-size: 0.88rem;
    }

    .die-block-price-card {
      margin-bottom: 0.85rem;
      padding: 0.8rem;
      border: 1px solid #d8b4fe;
      border-radius: 9px;
      background: #faf5ff;
    }

    .die-block-price-card__header {
      margin-bottom: 0.65rem;

      strong, span { display: block; }
      strong { color: #6b21a8; }
      span { margin-top: 0.15rem; color: #64748b; font-size: 0.74rem; }
    }

    .die-block-price-list {
      display: grid;
      gap: 0.45rem;
    }

    .die-block-price-row,
    .die-block-price-add {
      display: grid;
      grid-template-columns: minmax(150px, 1fr) 110px 110px auto auto;
      gap: 0.45rem;
      align-items: center;
    }

    .die-block-price-add {
      grid-template-columns: minmax(180px, 1fr) 110px 130px auto;
      margin-top: 0.7rem;
      padding-top: 0.7rem;
      border-top: 1px dashed #d8b4fe;
    }

    .btn-remove-rate {
      padding: 0.3rem 0.65rem;
      border-radius: 6px;
      border: 1px solid #fecaca;
      background: #fff;
      color: #b91c1c;
      font-size: 0.74rem;
      font-weight: 700;
      cursor: pointer;

      &:hover:not(:disabled) { background: #fef2f2; }
      &:disabled { opacity: 0.5; cursor: not-allowed; }
    }

    @media (max-width: 900px) {
      .die-block-price-row,
      .die-block-price-add {
        grid-template-columns: 1fr 1fr;
      }
    }

    .rm-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 0.6rem;
      font-size: 0.82rem;
      color: #0369a1;

      span {
        font-size: 0.75rem;
        color: #64748b;
      }
    }

    .rm-table-wrap {
      max-height: 290px;
      overflow-y: auto;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
    }

    .rm-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.8rem;

      th {
        position: sticky;
        top: 0;
        background: #f1f5f9;
        text-align: left;
        padding: 0.45rem 0.65rem;
        font-size: 0.72rem;
        color: #475569;
        text-transform: uppercase;
      }

      td {
        padding: 0.4rem 0.65rem;
        border-top: 1px solid #f1f5f9;
        vertical-align: middle;
      }
    }

    .rm-proc-tag {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      background: #e0f2fe;
      color: #0369a1;
      font-size: 0.7rem;
      font-weight: 700;
    }

    .btn-save-rate {
      padding: 0.3rem 0.65rem;
      border-radius: 6px;
      border: none;
      background: #0284c7;
      color: #ffffff;
      font-size: 0.74rem;
      font-weight: 700;
      cursor: pointer;

      &:hover:not(:disabled) { background: #0369a1; }
      &:disabled { opacity: 0.5; cursor: not-allowed; }
    }

    .cost-num-input.is-overridden {
      border-color: #f59e0b;
      background: #fffbeb;
    }

    .auto-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      background: #dcfce7;
      color: #15803d;
      font-size: 0.7rem;
      font-weight: 700;
    }

    .override-cell {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .override-top {
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }

    .override-badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      background: #fef3c7;
      color: #b45309;
      font-size: 0.68rem;
      font-weight: 700;
    }

    .btn-reset-auto {
      padding: 2px 6px;
      border-radius: 5px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.68rem;
      font-weight: 700;
      cursor: pointer;

      &:hover {
        border-color: #0284c7;
        color: #0284c7;
      }
    }

    .override-reason-input {
      width: 100%;
      padding: 0.22rem 0.4rem;
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      font-size: 0.72rem;
    }

    .margin-controls-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.75rem;
      margin-top: 1rem;
      padding: 0.8rem 0.95rem;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
    }

    .mc-field {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;

      label {
        font-size: 0.73rem;
        font-weight: 700;
        color: #475569;
        text-transform: uppercase;
      }
    }

    .kpi-5-grid {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }

    @media (max-width: 960px) {
      .kpi-5-grid,
      .margin-controls-grid,
      .inline-sub-grid-4,
      .inline-sub-grid-3 {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    .ics-item {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 0.85rem 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;

      span {
        font-size: 0.76rem;
        font-weight: 600;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }

      strong {
        font-size: 1.15rem;
        font-weight: 800;
        color: #0f172a;
      }
    }

    @media screen and (max-width: 768px) {
      .production-sheet-wrapper {
        padding: 14px 12px 32px 12px;
      }
      .page-header {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
      }
      .page-title {
        font-size: 22px;
      }
      .header-right-actions {
        width: 100%;
        flex-wrap: wrap;
      }
      .btn-preview-toggle,
      .btn-new {
        flex: 1 1 auto;
        justify-content: center;
        text-align: center;
      }
      .saved-sheets-bar {
        padding: 12px;
      }
      .saved-field {
        flex-direction: column;
        align-items: stretch;
        flex: 1 1 100%;
        gap: 8px;
      }
      .saved-dropdown {
        width: 100%;
      }
      .saved-meta {
        width: 100%;
        justify-content: space-between;
        flex-wrap: wrap;
      }
      .form-section {
        padding: 16px 14px;
      }
      .section-header {
        flex-wrap: wrap;
        gap: 10px;
      }
      .internal-cost-summary,
      .kpi-5-grid,
      .margin-controls-grid,
      .inline-sub-row,
      .inline-sub-grid-3,
      .inline-sub-grid-4 {
        grid-template-columns: 1fr;
      }
      .labour-opt-row {
        flex-wrap: wrap;
      }
      .internal-cost-table-wrap,
      .rm-table-wrap {
        -webkit-overflow-scrolling: touch;
      }
      .internal-cost-table {
        min-width: 620px;
      }
      .rm-table {
        min-width: 520px;
      }
      .job-supplier-bar {
        flex-direction: column;
        align-items: stretch;
      }
      .job-supplier-field {
        min-width: 100%;
        width: 100%;
      }
      .btn-create-job-bill {
        width: 100%;
        justify-content: center;
      }
      .form-actions-bar {
        flex-direction: column;
        align-items: stretch;
        padding: 14px;
        gap: 10px;
      }
      .form-actions-bar > .btn {
        width: 100%;
        justify-content: center;
      }
      .form-actions-bar .actions-right {
        flex-direction: column;
        width: 100%;
        gap: 10px;
      }
      .form-actions-bar .actions-right .btn {
        width: 100%;
        justify-content: center;
      }
      .live-preview-section {
        padding: 14px 10px;
        margin-top: 20px;
      }
      .live-preview-section .preview-notice-bar {
        flex-direction: column;
        align-items: stretch;
        gap: 10px;
        text-align: center;
      }
      .live-preview-section .btn-print-direct {
        width: 100%;
      }
      .live-preview-section .job-ticket-sheet {
        padding: 14px 12px;
        overflow-x: auto;
      }
      .live-preview-section .sheet-doc-header {
        flex-direction: column;
        align-items: flex-start;
      }
      .live-preview-section .brand-block .sheet-logo-img {
        width: 100%;
        max-width: 240px;
      }
      .live-preview-section .ticket-title-block {
        text-align: left;
        width: 100%;
      }
      .live-preview-section .ticket-summary-grid {
        grid-template-columns: repeat(2, 1fr);
      }
      .live-preview-section .info-columns-grid {
        grid-template-columns: 1fr;
      }
      .live-preview-section .specs-table-section {
        overflow-x: auto;
      }
      .live-preview-section .sheet-data-table {
        min-width: 560px;
      }
      .live-preview-section .sheet-signoff-section {
        grid-template-columns: repeat(2, 1fr);
      }
      .live-preview-section .sheet-bottom-bar {
        flex-direction: column;
        gap: 4px;
      }
    }
    @media screen and (max-width: 480px) {
      .live-preview-section .ticket-summary-grid,
      .live-preview-section .sheet-signoff-section {
        grid-template-columns: 1fr;
      }
    }

    /* ==========================================================================
       DARK MODE OVERRIDES (SCREEN ONLY - NEVER AFFECTS PRINT)
       ========================================================================== */
        /* ==========================================================================
       A4 PRINT MEDIA STYLES (EXACT INDUSTRIAL SHEET TICKET)
       ========================================================================== */
    @media print {
      @page {
        size: A4 portrait;
        margin: 8mm 10mm 8mm 10mm;
      }

      /* Hide screen-only content */
      .no-print,
      .screen-view,
      nav,
      aside,
      header.app-header,
      .sidebar-wrapper,
      .topbar-wrapper {
        display: none !important;
      }

      /* Reset body & wrapper */
      body, html {
        background: #ffffff !important;
        color: #000000 !important;
        font-family: Arial, "Helvetica Neue", Helvetica, sans-serif !important;
        font-size: 10pt !important;
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
      }

      .production-sheet-wrapper {
        background: #ffffff !important;
        color: #000000 !important;
        padding: 0 !important;
        margin: 0 !important;
        min-height: auto !important;
      }

      /* Show print document */
      .print-only {
        display: block !important;
      }

      .job-ticket-sheet {
        width: 100% !important;
        max-width: 100% !important;
        background: #ffffff !important;
        background-color: #ffffff !important;
        color: #0f172a !important;
        border: 2px solid #0099dd !important;
        padding: 14px 18px !important;
        box-sizing: border-box !important;
        page-break-inside: avoid !important;
        box-shadow: none !important;
      }

      .sheet-logo-img {
        width: 300px !important;
        max-width: 340px !important;
        height: auto !important;
        max-height: 85px !important;
        object-fit: contain !important;
        display: block !important;
        margin-bottom: 4px !important;
      }

      .summary-cell {
        background: #f8fafc !important;
        background-color: #f8fafc !important;
        border: 1px solid #cbd5e1 !important;
        border-top: 3px solid #0099dd !important;
      }

      .info-card {
        background: #ffffff !important;
        background-color: #ffffff !important;
        border: 1px solid #cbd5e1 !important;
      }

      .info-card .card-heading {
        background: #f0f9ff !important;
        background-color: #f0f9ff !important;
        color: #0284c7 !important;
        border-bottom: 1px solid #bae6fd !important;
      }

      .info-table {
        background: #ffffff !important;
        background-color: #ffffff !important;
      }

      .info-table tr {
        background: #ffffff !important;
        background-color: #ffffff !important;
      }

      .info-table td {
        background: #ffffff !important;
        background-color: #ffffff !important;
        color: #0f172a !important;
        border-bottom: 1px solid #f1f5f9 !important;
      }

      .info-table td.lbl {
        color: #334155 !important;
        background: #f8fafc !important;
        background-color: #f8fafc !important;
        font-weight: 700 !important;
      }

      .info-table td.val {
        color: #0f172a !important;
        background: #ffffff !important;
        background-color: #ffffff !important;
      }

      .sheet-data-table {
        background: #ffffff !important;
        background-color: #ffffff !important;
        border: 1px solid #cbd5e1 !important;
      }

      .sheet-data-table thead th {
        background: #0284c7 !important;
        background-color: #0284c7 !important;
        color: #ffffff !important;
      }

      .sheet-data-table tbody tr {
        background: #ffffff !important;
        background-color: #ffffff !important;
      }

      .sheet-data-table tbody td {
        background: #ffffff !important;
        background-color: #ffffff !important;
        color: #0f172a !important;
        border-bottom: 1px solid #cbd5e1 !important;
        border-right: 1px solid #cbd5e1 !important;
      }

      .instructions-box {
        background: #f8fafc !important;
        background-color: #f8fafc !important;
        border: 1px solid #cbd5e1 !important;
      }

      .signoff-box {
        background: #ffffff !important;
        background-color: #ffffff !important;
        border: 1px solid #94a3b8 !important;
      }

      /* Force exact printer color output */
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  `]
})
export class ProductionSheetComponent implements OnInit {
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  private authService = inject(AuthService);
  private brandingService = inject(CompanyBrandingService);
  private sheetService = inject(ProductionJobSheetService);

  branding: CompanyBrandingProfile | null = null;
  private calcService = inject(PrintingCalculatorService);
  private supplierService = inject(SupplierService);
  private customerService = inject(CustomerService);
  private router = inject(Router);

  readonly printingSideColorOptions: readonly number[] = [1, 2, 3, 4];
  readonly printingSideRatePerColor = 500;

  // Database saved sheets
  savedSheets = signal<ProductionJobSheet[]>([]);
  currentSheetId = signal<number | null>(null);
  isSaving = signal<boolean>(false);
  showLivePreview = signal<boolean>(false);
  showRateManager = signal<boolean>(false);
  showResetConfirmation = signal<boolean>(false);
  savingRateId: number | null = null;

  // Master Dropdown Lists & Internal Costing (Admin Only — hidden on print)
  customers: Customer[] = [];
  paperSizes: PaperSize[] = [];
  activeSuppliers: SupplierListItem[] = [];
  materials: PrintingMaterial[] = [];
  machineRates: PrintingMachineRate[] = [];
  processRates: ProductionProcessRate[] = [];
  dieBlockMakingRates: ProductionProcessRate[] = [];
  bindingFinishingRates: ProductionProcessRate[] = [];
  standardProcessRates: ProductionProcessRate[] = [];
  newDieBlockOptionName = '';
  newDieBlockOptionPrice: number | null = null;
  newDieBlockOptionUnit = 'Job';
  addingDieBlockRate = false;
  removingDieBlockRateId: number | null = null;
  printingMachineOptions: ReadonlyArray<{ name: string; ratePerPlate: number }> = [
    { name: 'ROTA GTO 46', ratePerPlate: 280 },
    { name: 'ROTA GTO 52', ratePerPlate: 280 },
    { name: 'Solna 125', ratePerPlate: 550 },
    { name: 'Heidelberg', ratePerPlate: 1000 }
  ];

  get jobSheetMachineOptions(): ReadonlyArray<{ name: string; ratePerPlate: number }> {
    const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
    const requiredMachines = ['solna125', 'rotagto46', 'heidelberg'];
    return requiredMachines
      .map(key => this.printingMachineOptions.find(machine => normalize(machine.name) === key))
      .filter((machine): machine is { name: string; ratePerPlate: number } => !!machine);
  }

  private syncPrintingMachineOptions(): void {
    const liveRates = this.machineRates
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map(rate => ({ name: rate.machineName, ratePerPlate: Number(rate.printPerPlate) }));

    if (liveRates.length > 0) this.printingMachineOptions = liveRates;
  }
  readonly wastagePercentOptions: readonly number[] = Array.from({ length: 15 }, (_, index) => index + 1);

  // Dropdown UI selections (supports Master list + '__CUSTOM__' walk-in/manual entry)
  selectedCustomerOption: string = '';
  selectedPaperSizeOption: string = '';
  selectedPrintingSheetSizeOption: string = '';
  selectedPaperTypeOption: string = '';
  selectedMachineOption: string = '';
  selectedJobSupplierId: number | null = null;
  isCustomGsm = false;

  private readonly jobSizesByName: Readonly<Record<string, readonly string[]>> = {
    'Letter heads / Pads': [
      'A5 size',
      'A4 size',
      'Letter size',
      '4.7 x 7 Rough Pads',
      '5.35 x 8.5 N/L Division',
      '7 x 9.5 Center Pads size'
    ],
    'Flyers / Leaflets': [
      'A3',
      'A4',
      'A5',
      'Flyer 1 Letter size (8.125 x 11.125)',
      'Flyer 2 A4 size (8.269 x 11.27)',
      'A5 is Half of A4',
      'A3 is Double of A4',
      'A2 is Double of A3',
      'B1-Fold Leaflet A4',
      'Tri-Fold Leaflet Legal (8.5 x 14)'
    ],
    'Brochers': [
      'Small Profiler 4 pages',
      'Small Profiler 8 pages',
      'Small Profiler 12 pages',
      'Small Profiler 16 pages'
    ],
    'Envelope': [
      '9 x 4',
      '4.7 x 7',
      'A4 size',
      'A5 size',
      'Files folder / Doctor files'
    ],
    'Posters': [
      'A3',
      'A4',
      '1.7 x 2.2',
      '19 x 29',
      '14 x 19',
      '12 x 18'
    ]
  };

  get jobSizeOptions(): readonly string[] {
    const jobName = (this.jobSheetForm?.get('jobName')?.value || '').trim();
    return this.jobSizesByName[jobName] || [];
  }

  private readonly cardGsmOptions: readonly number[] = [
    210, 240, 250, 260, 270, 280, 300, 350
  ];

  private readonly paperGsmOptions: readonly number[] = [
    55, 68, 70, 80, 90, 100, 113, 128, 140
  ];

  get gsmOptions(): readonly number[] | null {
    const materialName = (this.jobSheetForm?.get('paperType')?.value || '').trim().toLowerCase();
    if (materialName.includes('card')) return this.cardGsmOptions;
    if (materialName.includes('paper')) return this.paperGsmOptions;
    return null;
  }

  get hasCustomGsmOption(): boolean {
    return this.gsmOptions !== null;
  }

  gsmOptionLabel(gsm: number): string {
    return gsm === 90 && this.hasCustomGsmOption ? '90/95 GSM' : `${gsm} GSM`;
  }

  get showA4PaperCalculation(): boolean {
    const size = (this.jobSheetForm?.get('paperSize')?.value || '').trim().toLowerCase();
    const quantity = Number(this.jobSheetForm?.get('quantity')?.value) || 0;
    const isA4 = size === 'a4' || size === 'a4 size' || size.startsWith('flyer 2 a4 size');
    return isA4 && quantity > 0;
  }

  get a4BaseSheetsRequired(): number {
    const quantity = Math.max(0, Number(this.jobSheetForm?.get('quantity')?.value) || 0);
    return Math.ceil(quantity / 8);
  }

  get selectedWastagePercent(): number {
    return Math.min(15, Math.max(0, Number(this.extSpecs.wastagePercent) || 0));
  }

  get a4WasteSheets(): number {
    return Math.ceil(this.a4BaseSheetsRequired * (this.selectedWastagePercent / 100));
  }

  get a4ParentSheetsRequired(): number {
    return this.a4BaseSheetsRequired + this.a4WasteSheets;
  }

  get a4RimEquivalent(): number {
    return Math.round((this.a4ParentSheetsRequired / 500) * 1000) / 1000;
  }

  get a4FullRimsRequired(): number {
    return Math.ceil(this.a4ParentSheetsRequired / 500);
  }

  get a4RimWeightKg(): number | null {
    const gsm = Number(this.jobSheetForm?.get('gsm')?.value) || 0;
    if (gsm <= 0) return null;
    return Math.round(((25 * 36 * gsm) / 3100) * 100) / 100;
  }

  get selectedPaperRatePerKg(): number | null {
    const materialName = (this.jobSheetForm?.get('paperType')?.value || '').trim().toLowerCase();
    if (!materialName) return null;
    const material = this.materials.find(m => m.materialName.trim().toLowerCase() === materialName);
    const rate = Number(material?.defaultRatePerKg) || 0;
    return rate > 0 ? rate : null;
  }

  get a4RequiredPaperWeightKg(): number | null {
    const rimWeight = this.a4RimWeightKg;
    if (rimWeight === null) return null;
    return Math.round((rimWeight * (this.a4ParentSheetsRequired / 500)) * 100) / 100;
  }

  get a4EstimatedPaperCost(): number | null {
    const weight = this.a4RequiredPaperWeightKg;
    const rate = this.selectedPaperRatePerKg;
    if (weight === null || rate === null) return null;
    return Math.round(weight * rate * 100) / 100;
  }

  // Extended Printing & Finishing Costing Specs (persisted inside costSnapshotJson)
  extSpecs = this.createDefaultExtSpecs();
  readonly spotColorCountOptions = Array.from({ length: 10 }, (_, index) => index + 1);
  readonly positiveNegativeRatePerSqIn = 6;
  get spotColorRatePerColor(): number {
    return this.getProcessRate('SpotColor', 'Per Color', 1000);
  }
  get groundColorRatePerColor(): number {
    return this.getProcessRate('GroundColor', 'Per Color', 2000);
  }
  marginConfig = {
    overheadAmount: 0,
    profitPercent: 20,
    taxPercent: 0,
    discountAmount: 0
  };

  costStages: JobCostStageRow[] = [
    { key: 'paper', label: 'Paper / Stock', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null },
    { key: 'printing', label: 'Printing & Plates', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null },
    { key: 'lamination', label: 'Lamination', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null },
    { key: 'dieBlockMaking', label: 'Die & Block Making', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null },
    { key: 'cuttingLabour', label: 'Cutting / Printing Labour', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null },
    { key: 'riderDelivery', label: 'Rider / Delivery Charges', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null },
    { key: 'dieCutting', label: 'Die Cutting', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null },
    { key: 'binding', label: 'Binding', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null },
    { key: 'uvCoating', label: 'UV Coating', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null },
    { key: 'packing', label: 'Packing & Delivery', detail: 'Not selected', autoCost: 0, cost: 0, manualOverride: false, overrideReason: '', lastUpdatedBy: '', lastUpdatedAt: '', supplierId: null }
  ];
  selectedCostItems: SelectedCostItem[] = [];

  private createDefaultExtSpecs() {
    return {
      sheetLengthInches: null as number | null,
      sheetWidthInches: null as number | null,
      wastagePercent: 0,
      printingColorType: '',
      customInkNames: '',
      singleSideColorEnabled: false,
      singleSideColorCount: null as number | null,
      singleSideCustomColorCount: null as number | null,
      doubleColorEnabled: false,
      doubleColorCount: null as number | null,
      doubleCustomColorCount: null as number | null,
      plateType: 'CTP',
      plateSizeCode: '',
      filmType: '',
      customMethodRate: null as number | null,
      customMethodUnit: 'Impression',
      customMethodSetup: null as number | null,
      customMethodNotes: '',
      customMachinePrintRate: null as number | null,
      customMachinePlateRate: null as number | null,
      customMachineSetup: null as number | null,
      includeOperatorLabour: false,
      operatorShifts: 1,
      rushSurcharge: 0,
      laminationSides: 'Single Side',
      laminationCostMethod: 'Per Sheet',
      laminationCostRate: 2.75 as number | null,
      laminationCostQuantity: null as number | null,
      spotColorEnabled: false,
      spotColorCount: null as number | null,
      groundColorEnabled: false,
      groundColorCount: null as number | null,
      customLaminationRate: null as number | null,
      customLaminationUnit: 'Sq. Ft.',
      dieBlockMakingEnabled: false,
      cuttingEnabled: false,
      cuttingMethod: 'PerPacket',
      cuttingRatePerPacket: 50,
      cuttingSheetsPerPacket: 100,
      cuttingCustomAmount: 0,
      labourEnabled: false,
      labourMethod: 'PerJob',
      labourAmount: 1000,
      packingLabourEnabled: false,
      packingLabourMethod: 'PerJob',
      packingLabourAmount: 1000,
      riderEnabled: false,
      riderPaidBy: 'ZeroPixel',
      riderAmount: 0,
      dieBlockMakingType: '',
      bindingFinishingEnabled: false,
      dieToolRequired: false,
      dieToolCost: 4000,
      dieCuttingQuantity: null as number | null,
      dieWastage: 0,
      customDieRate: null as number | null,
      bindingQuantity: null as number | null,
      customBindingRate: null as number | null,
      bindingSetupCost: 0,
      uvCoatedAreaSqFt: null as number | null,
      uvCoatedSides: 1,
      uvSetupCharge: 0,
      customUvRate: null as number | null,
      packingUnitsCount: null as number | null,
      customPackingRate: null as number | null,
      deliveryCharges: 0
    };
  }

  // Formatted dates
  currentDateFormatted: string = '';
  currentPrintTimestamp: string = '';

  // Angular Reactive Form Group
  jobSheetForm!: FormGroup;

  ngOnInit(): void {
    this.brandingService.loadMyBranding().subscribe({
      next: (b) => { this.branding = b; },
      error: () => {}
    });
    const today = new Date();
    const isoDate = today.toISOString().substring(0, 10); // YYYY-MM-DD
    this.currentDateFormatted = isoDate;
    this.updatePrintTimestamp();

    // Initialize Form with default values & validators
    this.jobSheetForm = this.fb.group({
      // Step 3: Job Information
      jobCardNumber: ['', [Validators.required, Validators.maxLength(50)]],
      jobDate: [isoDate, [Validators.required]],
      customerName: ['', [Validators.required, Validators.maxLength(100)]],
      jobName: ['', [Validators.required, Validators.maxLength(150)]],
      quantity: [null, [Validators.required, Validators.min(1)]],
      paperSize: [''],
      paperType: [''],
      gsm: [null, [Validators.min(1)]],

      // Step 4: Printing Details
      printingSheetSize: [''],
      printingColors: [''],
      printingSide: [''],
      printingMethod: [''],
      printingMethodOther: [''],
      printingMachine: [''],
      printingOperator: [''],
      printingStartDate: [''],
      printingCompletionDate: [''],

      // Step 5: Finishing Details
      lamination: [''],
      laminationOther: [''],
      dieCutting: [''],
      binding: [''],
      bindingOther: [''],
      uvCoating: [''],
      packing: [''],
      packingInstructions: [''],

      // Step 6: Special Instructions
      specialInstructions: [''],

      // Step 7: Production Approval
      productionSupervisor: [''],
      authorizedBy: ['']
    }, {
      validators: [dateOrderValidator]
    });

    // Live auto-calculation whenever production specs change
    this.jobSheetForm.valueChanges.subscribe(() => {
      this.recalculateCostStages();
      this.saveDraftToStorage();
    });

    this.jobSheetForm.get('binding')?.valueChanges.subscribe(value => {
      if (value) {
        this.extSpecs.bindingFinishingEnabled = true;
      }
    });

    // Load master rates, active suppliers & saved sheets
    this.loadCostMasterData();
    this.loadSavedSheets();
    this.restoreDraftFromStorage();
  }

  private loadCostMasterData(): void {
    this.customerService.getCustomers('', 'active', 1, 500).subscribe({
      next: (res) => {
        this.customers = (res?.items || []).sort((a, b) =>
          (a.companyName || '').localeCompare(b.companyName || '')
        );
        this.syncDropdownStatesFromForm();
      },
      error: () => {}
    });

    this.calcService.getPaperSizes().subscribe({
      next: (list) => {
        this.paperSizes = (list || []).filter(p => p.isActive);
        this.syncDropdownStatesFromForm();
      },
      error: () => {}
    });

    this.calcService.getMaterials().subscribe({
      next: (list) => {
        this.materials = (list || []).filter(m => m.isActive);
        this.syncDropdownStatesFromForm();
        this.recalculateCostStages();
      },
      error: () => {}
    });

    this.calcService.getMachineRates().subscribe({
      next: (list) => {
        this.machineRates = (list || []).filter(r => r.isActive);
        this.syncPrintingMachineOptions();
        this.syncDropdownStatesFromForm();
        this.recalculateCostStages();
      },
      error: () => {}
    });

    this.sheetService.getProcessRates().subscribe({
      next: (list) => {
        this.processRates = list || [];
        this.syncProcessRateLists();
        const dieToolRate = this.getProcessRate('DieCutting', 'Die Tool', 4000);
        if (!this.currentSheetId() && this.extSpecs.dieToolCost === 4000) {
          this.extSpecs.dieToolCost = dieToolRate;
        }
        this.recalculateCostStages();
      },
      error: () => {}
    });

    this.supplierService.getSuppliers('', 1, 200).subscribe({
      next: (res) => {
        this.activeSuppliers = (res?.items || []).filter(s => s.status === 'Active');
      },
      error: () => {}
    });
  }

  getProcessRate(process: string, optionKey: string, fallback: number): number {
    const match = this.processRates.find(r =>
      r.process.toLowerCase() === process.toLowerCase() &&
      (r.optionKey.toLowerCase() === optionKey.toLowerCase() ||
       r.optionLabel.toLowerCase() === optionKey.toLowerCase())
    );
    return match ? Number(match.price) : fallback;
  }

  private getBindingFallbackRate(optionKey: string): number {
    const rates: Record<string, number> = {
      'plain binding': 20,
      'gum binding': 20,
      'spiral binding': 40,
      'hard binding': 100,
      'center pin': 10
    };
    return rates[optionKey.trim().toLowerCase()] ?? 0;
  }

  private syncProcessRateLists(): void {
    this.dieBlockMakingRates = this.processRates
      .filter(r => r.isActive && r.process.toLowerCase() === 'dieblockmaking')
      .sort((a, b) => a.displayOrder - b.displayOrder || a.optionLabel.localeCompare(b.optionLabel));
    this.bindingFinishingRates = this.processRates
      .filter(r => r.isActive && r.process.toLowerCase() === 'binding')
      .sort((a, b) => a.displayOrder - b.displayOrder || a.optionLabel.localeCompare(b.optionLabel));
    this.standardProcessRates = this.processRates
      .filter(r => !['dieblockmaking', 'binding'].includes(r.process.toLowerCase()));
  }

  onDieBlockMakingEnabledChange(enabled: boolean): void {
    if (!enabled) {
      this.extSpecs.dieBlockMakingType = '';
    }
    this.onExtSpecChange();
  }

  onBindingFinishingEnabledChange(enabled: boolean): void {
    if (!enabled) {
      this.jobSheetForm.get('binding')?.setValue('');
    }
    this.onExtSpecChange();
  }

  addDieBlockMakingRate(): void {
    const optionLabel = this.newDieBlockOptionName.trim();
    const price = Math.max(0, Number(this.newDieBlockOptionPrice) || 0);
    const pricingUnit = this.newDieBlockOptionUnit.trim() || 'Job';
    if (!optionLabel) {
      this.toast.error('Enter a Die & Block Making option name.');
      return;
    }

    this.addingDieBlockRate = true;
    this.sheetService.createDieBlockMakingRate({ optionLabel, price, pricingUnit }).subscribe({
      next: (created) => {
        this.processRates = [...this.processRates, created];
        this.syncProcessRateLists();
        this.newDieBlockOptionName = '';
        this.newDieBlockOptionPrice = null;
        this.newDieBlockOptionUnit = 'Job';
        this.addingDieBlockRate = false;
        this.toast.success('Die & Block Making option added.');
      },
      error: (err) => {
        this.addingDieBlockRate = false;
        this.toast.error(err?.error?.message || 'Could not add the option.');
      }
    });
  }

  removeDieBlockMakingRate(rate: ProductionProcessRate): void {
    if (!window.confirm(`Remove "${rate.optionLabel}" from Die & Block Making options?`)) return;

    this.removingDieBlockRateId = rate.id;
    this.sheetService.removeDieBlockMakingRate(rate.id).subscribe({
      next: () => {
        this.processRates = this.processRates.filter(r => r.id !== rate.id);
        this.syncProcessRateLists();
        if (this.extSpecs.dieBlockMakingType === rate.optionKey) {
          this.extSpecs.dieBlockMakingType = '';
          this.recalculateCostStages();
        }
        this.removingDieBlockRateId = null;
        this.toast.success('Die & Block Making option removed.');
      },
      error: (err) => {
        this.removingDieBlockRateId = null;
        this.toast.error(err?.error?.message || 'Could not remove the option.');
      }
    });
  }

  formatColorDropdownLabel(col: string): string {
    const numMatch = (col || '').match(/\d+/);
    const n = numMatch ? Number(numMatch[0]) : 1;
    const rate = this.getProcessRate('PrintingColor', col, n * 500);
    const label = n === 4 ? '4 Colors (CMYK)' : col;
    return `${label} — Rs. ${rate.toLocaleString('en-PK')} / 1,000 Sheets`;
  }

  onPrintingColorSideToggle(side: 'single' | 'double', enabled: boolean): void {
    if (!enabled) {
      if (side === 'single') {
        this.extSpecs.singleSideColorCount = null;
        this.extSpecs.singleSideCustomColorCount = null;
      } else {
        this.extSpecs.doubleColorCount = null;
        this.extSpecs.doubleCustomColorCount = null;
      }
    }
    this.syncPrintingColorSelections();
  }

  syncPrintingColorSelections(): void {
    const single = this.resolvePrintingColorCount('single');
    const double = this.resolvePrintingColorCount('double');
    const colors = [
      single > 0 ? `Single ${single}` : '',
      double > 0 ? `Double ${double}` : ''
    ].filter(Boolean).join(' + ');
    const sides = [
      this.extSpecs.singleSideColorEnabled ? 'Single Side' : '',
      this.extSpecs.doubleColorEnabled ? 'Double Color' : ''
    ].filter(Boolean).join(' + ');

    this.jobSheetForm.patchValue({ printingColors: colors, printingSide: sides });
  }

  private resolvePrintingColorCount(side: 'single' | 'double'): number {
    const enabled = side === 'single'
      ? this.extSpecs.singleSideColorEnabled
      : this.extSpecs.doubleColorEnabled;
    if (!enabled) return 0;

    const selected = Number(side === 'single'
      ? this.extSpecs.singleSideColorCount
      : this.extSpecs.doubleColorCount);
    const value = selected === -1
      ? Number(side === 'single'
          ? this.extSpecs.singleSideCustomColorCount
          : this.extSpecs.doubleCustomColorCount)
      : selected;
    return Math.max(0, Math.floor(value || 0));
  }

  private setRestoredPrintingColor(side: 'single' | 'double', count: number): void {
    const isCustom = count > 4;
    if (side === 'single') {
      this.extSpecs.singleSideColorEnabled = true;
      this.extSpecs.singleSideColorCount = isCustom ? -1 : count;
      this.extSpecs.singleSideCustomColorCount = isCustom ? count : null;
    } else {
      this.extSpecs.doubleColorEnabled = true;
      this.extSpecs.doubleColorCount = isCustom ? -1 : count;
      this.extSpecs.doubleCustomColorCount = isCustom ? count : null;
    }
  }

  private restorePrintingColorSelections(sheet: ProductionJobSheet): void {
    if (this.extSpecs.singleSideColorEnabled || this.extSpecs.doubleColorEnabled) return;

    const colorSummary = sheet.printingColors || '';
    const singleMatch = colorSummary.match(/single\s*(\d+)/i);
    const doubleMatch = colorSummary.match(/double\s*(\d+)/i);
    if (singleMatch || doubleMatch) {
      if (singleMatch) this.setRestoredPrintingColor('single', Math.max(1, Number(singleMatch[1]) || 1));
      if (doubleMatch) this.setRestoredPrintingColor('double', Math.max(1, Number(doubleMatch[1]) || 1));
      return;
    }

    const legacyColor = Number(colorSummary.match(/\d+/)?.[0] || 0);
    if (legacyColor < 1) return;
    const wasDoubleSide = (sheet.printingSide || '').toLowerCase().includes('double');
    this.setRestoredPrintingColor('single', legacyColor);
    if (wasDoubleSide) this.setRestoredPrintingColor('double', legacyColor);
  }

  isActiveFinishing(val?: string | null): boolean {
    if (!val) return false;
    const norm = val.trim().toLowerCase();
    return norm.length > 0 && norm !== 'none' && norm !== 'not required' && norm !== 'no';
  }

  onPrintingSheetSizeOptionChange(value: string): void {
    this.selectedPrintingSheetSizeOption = value;
    const ctrl = this.jobSheetForm.get('printingSheetSize');
    if (!ctrl) return;
    ctrl.setValue(value === '__CUSTOM__' ? '' : value);
    this.recalculateCostStages();
  }

  onExtSpecChange(): void {
    this.recalculateCostStages();
    this.persistCostAssignments();
  }

  onSpotColorToggle(enabled: boolean): void {
    if (!enabled) {
      this.extSpecs.spotColorCount = null;
    }
    this.onExtSpecChange();
  }

  onGroundColorToggle(enabled: boolean): void {
    if (!enabled) {
      this.extSpecs.groundColorCount = null;
    }
    this.onExtSpecChange();
  }

  saveMasterRate(rate: ProductionProcessRate): void {
    this.savingRateId = rate.id;
    this.sheetService.updateProcessRate(rate.id, {
      price: Math.max(0, Number(rate.price) || 0),
      pricingUnit: rate.pricingUnit,
      minimumCharge: Math.max(0, Number(rate.minimumCharge) || 0),
      rateSource: 'Admin Configured',
      isActive: rate.isActive
    }).subscribe({
      next: (updated) => {
        rate.price = updated.price;
        rate.rateSource = updated.rateSource;
        rate.lastUpdated = updated.lastUpdated;
        this.savingRateId = null;
        this.toast.success(`Updated "${rate.optionLabel}" rate to Rs. ${updated.price}`);
        if (!this.currentSheetId()) {
          this.recalculateCostStages();
        }
      },
      error: (err) => {
        this.savingRateId = null;
        this.toast.error(err?.error?.message || 'Failed to update master rate.');
      }
    });
  }

  get computedSheetAreaSqFt(): number {
    let len = Number(this.extSpecs.sheetLengthInches) || 0;
    let wid = Number(this.extSpecs.sheetWidthInches) || 0;
    if (len <= 0 || wid <= 0) {
      const sizeStr = (this.jobSheetForm?.get('printingSheetSize')?.value || this.jobSheetForm?.get('paperSize')?.value || '').trim();
      const matched = this.paperSizes.find(p => sizeStr && p.sizeName.toLowerCase() === sizeStr.toLowerCase());
      if (matched?.lengthInches && matched?.widthInches) {
        len = matched.lengthInches;
        wid = matched.widthInches;
      } else {
        const m = sizeStr.match(/(\d+(?:\.\d+)?)\s*[x×X]\s*(\d+(?:\.\d+)?)/);
        if (m) {
          len = parseFloat(m[1]);
          wid = parseFloat(m[2]);
        }
      }
    }
    if (len <= 0) len = 23;
    if (wid <= 0) wid = 36;
    return Math.round(((len * wid) / 144) * 10000) / 10000;
  }

  get computedRequiredPlates(): number {
    const v = this.jobSheetForm?.value;
    if (!v) return 0;
    const method = (v.printingMethod || '').trim();
    if (method.startsWith('Digital Printing')) return 0;
    return this.getActivePrintingColorCounts().reduce((sum, count) => sum + count, 0);
  }

  get calculatedPositiveNegativePlateCost(): number {
    const plateType = (this.extSpecs.plateType || '').trim().toUpperCase();
    const usesAreaRate = plateType === 'POSITIVE' || plateType === 'NEGITIVE' || plateType === 'NEGATIVE';
    if (!usesAreaRate || this.computedRequiredPlates <= 0) return 0;
    const plateAreaSqIn = this.computedSheetAreaSqFt * 144;
    return Math.round(plateAreaSqIn * this.computedRequiredPlates * this.positiveNegativeRatePerSqIn * 100) / 100;
  }

  private getActivePrintingColorCounts(): number[] {
    const counts: number[] = [];
    const single = this.resolvePrintingColorCount('single');
    const double = this.resolvePrintingColorCount('double');
    if (single > 0) counts.push(single);
    if (double > 0) counts.push(double);
    return counts;
  }

  get calculatedSpotColorCost(): number {
    if (!this.extSpecs.spotColorEnabled) return 0;
    const colorCount = Math.max(0, Number(this.extSpecs.spotColorCount) || 0);
    return colorCount * this.spotColorRatePerColor;
  }

  get calculatedGroundColorCost(): number {
    if (!this.extSpecs.groundColorEnabled) return 0;
    const colorCount = Math.max(0, Number(this.extSpecs.groundColorCount) || 0);
    return colorCount * this.groundColorRatePerColor;
  }

  get calculatedLaminationCost(): number {
    const laminationType = (this.jobSheetForm?.get('lamination')?.value || '').trim();
    if (laminationType !== 'Gloss' && laminationType !== 'Matte') return 0;

    const rate = this.laminationRatePerSqFt;
    const quantity = Math.max(
      0,
      Number(this.extSpecs.laminationCostQuantity) || Number(this.jobSheetForm?.get('quantity')?.value) || 0
    );
    if (rate <= 0) return 0;

    const sides = (this.extSpecs.laminationSides || '').toLowerCase().includes('double') ? 2 : 1;
    const total = this.computedSheetAreaSqFt * rate * quantity * sides;
    return Math.round(total * 100) / 100;
  }

  get laminationRatePerSqFt(): number {
    const laminationType = (this.jobSheetForm?.get('lamination')?.value || '').trim();
    if (laminationType === 'Gloss') return 2.75;
    if (laminationType === 'Matte') return 3.25;
    return 0;
  }

  get calculatedCuttingOnlyCost(): number {
    if (!this.extSpecs.cuttingEnabled) return 0;
    if (this.extSpecs.cuttingMethod === 'CurrentJob') {
      return Math.max(0, Number(this.extSpecs.cuttingCustomAmount) || 0);
    }
    const qty = Math.max(0, Number(this.jobSheetForm?.value?.quantity) || 0);
    const wastagePct = Math.min(50, Math.max(0, Number(this.extSpecs.wastagePercent) || 0));
    const effectiveSheets = qty > 0 ? Math.ceil(qty * (1 + wastagePct / 100)) : 0;
    const sheetsPerPkt = Math.max(1, Number(this.extSpecs.cuttingSheetsPerPacket) || 100);
    const packets = effectiveSheets > 0 ? Math.ceil(effectiveSheets / sheetsPerPkt) : 0;
    const rate = Math.max(0, Number(this.extSpecs.cuttingRatePerPacket) || 0);
    return Math.round(packets * rate * 100) / 100;
  }

  get calculatedCuttingLabourCost(): number {
    const cutting = this.calculatedCuttingOnlyCost;
    const labour = this.extSpecs.labourEnabled ? Math.max(0, Number(this.extSpecs.labourAmount) || 0) : 0;
    const packing = this.extSpecs.packingLabourEnabled ? Math.max(0, Number(this.extSpecs.packingLabourAmount) || 0) : 0;
    return Math.round((cutting + labour + packing) * 100) / 100;
  }

  onLabourMethodChange(method: string): void {
    if (method === 'PerJob') {
      this.extSpecs.labourAmount = 1000;
    }
    this.onExtSpecChange();
  }

  onPackingLabourMethodChange(method: string): void {
    if (method === 'PerJob') {
      this.extSpecs.packingLabourAmount = 1000;
    }
    this.onExtSpecChange();
  }

  get calculatedRiderCost(): number {
    if (!this.extSpecs.riderEnabled) return 0;
    return Math.max(0, Number(this.extSpecs.riderAmount) || 0);
  }

  get calculatedDieBlockMakingCost(): number {
    if (!this.extSpecs.dieBlockMakingEnabled) return 0;
    const optionKey = (this.extSpecs.dieBlockMakingType || '').trim();
    const matchedRate = this.dieBlockMakingRates.find(rate => rate.optionKey === optionKey);
    if (!matchedRate) return 0;

    const rate = Math.max(0, Number(matchedRate.price) || 0);
    const unit = (matchedRate.pricingUnit || '').toLowerCase();
    const usesSquareInches = unit.includes('sq. in') || unit.includes('square inch');
    const total = usesSquareInches ? this.computedSheetAreaSqFt * 144 * rate : rate;
    return Math.round(total * 100) / 100;
  }

  get estimatedPrintingDurationDays(): number | null {
    const start = this.jobSheetForm?.get('printingStartDate')?.value;
    const end = this.jobSheetForm?.get('printingCompletionDate')?.value;
    if (!start || !end) return null;
    const s = new Date(start);
    const e = new Date(end);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return null;
    return Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  }

  onCustomerOptionChange(value: string): void {
    this.selectedCustomerOption = value;
    const ctrl = this.jobSheetForm.get('customerName');
    if (!ctrl) return;
    if (value === '__CUSTOM__') {
      ctrl.setValue('');
      ctrl.markAsTouched();
    } else {
      ctrl.setValue(value);
      ctrl.markAsTouched();
    }
  }

  onPaperSizeOptionChange(value: string): void {
    this.selectedPaperSizeOption = value;
    const ctrl = this.jobSheetForm.get('paperSize');
    if (!ctrl) return;
    ctrl.setValue(value);
  }

  onJobNameChange(): void {
    const currentSize = (this.jobSheetForm.get('paperSize')?.value || '').trim();
    if (currentSize && this.jobSizeOptions.includes(currentSize)) return;

    this.selectedPaperSizeOption = '';
    this.jobSheetForm.get('paperSize')?.setValue('');
  }

  onGsmOptionChange(value: number | string | null): void {
    const gsmCtrl = this.jobSheetForm.get('gsm');
    if (!gsmCtrl) return;

    this.isCustomGsm = value === '__CUSTOM__';
    gsmCtrl.setValue(this.isCustomGsm || value == null || value === '' ? null : Number(value));
  }

  onPaperTypeOptionChange(value: string): void {
    this.selectedPaperTypeOption = value;
    this.isCustomGsm = false;
    const ctrl = this.jobSheetForm.get('paperType');
    if (!ctrl) return;
    ctrl.setValue(value);
    const matched = this.materials.find(m => m.materialName === value);
    const gsmCtrl = this.jobSheetForm.get('gsm');
    if (!gsmCtrl) return;

    const defaultGsm = matched?.defaultGsm ? Number(matched.defaultGsm) : null;
    gsmCtrl.setValue(this.gsmOptions === null && defaultGsm ? defaultGsm : null);
  }

  onMachineOptionChange(value: string): void {
    this.selectedMachineOption = value;
    this.extSpecs.plateSizeCode = value === '__CUSTOM__' ? '' : value;
    const ctrl = this.jobSheetForm.get('printingMachine');
    if (!ctrl) return;
    ctrl.setValue(value === '__CUSTOM__' ? '' : value);
  }

  private syncDropdownStatesFromForm(): void {
    if (!this.jobSheetForm) return;
    const v = this.jobSheetForm.value;

    const custVal = (v.customerName || '').trim();
    if (!custVal) {
      if (this.selectedCustomerOption !== '__CUSTOM__') this.selectedCustomerOption = '';
    } else if (this.customers.some(c => c.companyName === custVal)) {
      this.selectedCustomerOption = custVal;
    } else if (this.customers.length > 0) {
      this.selectedCustomerOption = '__CUSTOM__';
    }

    const sizeVal = (v.paperSize || '').trim();
    if (!sizeVal) {
      this.selectedPaperSizeOption = '';
    } else if (this.jobSizeOptions.includes(sizeVal)) {
      this.selectedPaperSizeOption = sizeVal;
    } else {
      this.selectedPaperSizeOption = '';
    }

    const typeVal = (v.paperType || '').trim();
    if (!typeVal) {
      this.selectedPaperTypeOption = '';
    } else if (this.materials.some(m => m.materialName === typeVal)) {
      this.selectedPaperTypeOption = typeVal;
    } else if (this.materials.length > 0) {
      this.selectedPaperTypeOption = '';
    }

    const gsmValue = Number(v.gsm) || null;
    this.isCustomGsm = !!(
      this.hasCustomGsmOption &&
      gsmValue &&
      !this.gsmOptions?.includes(gsmValue)
    );

    const pSheetVal = (v.printingSheetSize || '').trim();
    if (!pSheetVal) {
      if (this.selectedPrintingSheetSizeOption !== '__CUSTOM__') this.selectedPrintingSheetSizeOption = '';
    } else if (this.paperSizes.some(p => p.sizeName === pSheetVal)) {
      this.selectedPrintingSheetSizeOption = pSheetVal;
    } else if (this.paperSizes.length > 0) {
      this.selectedPrintingSheetSizeOption = '__CUSTOM__';
    }

    const machVal = (v.printingMachine || '').trim();
    if (!machVal) {
      this.selectedMachineOption = '';
    } else if (this.printingMachineOptions.some(machine => machine.name === machVal)) {
      this.selectedMachineOption = machVal;
    } else {
      this.selectedMachineOption = '';
    }
  }

  generateNextJobCardNumber(sheets: ProductionJobSheet[] = this.savedSheets()): string {
    const year = new Date().getFullYear();
    let maxNum = 0;
    for (const s of sheets || []) {
      const m = (s.jobCardNumber || '').match(/(\d+)\s*$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxNum) maxNum = n;
      }
    }
    return `JOB-${year}-${String(maxNum + 1).padStart(3, '0')}`;
  }

  recalculateCostStages(): void {
    if (!this.jobSheetForm) return;
    const v = this.jobSheetForm.value;
    const qty = Math.max(0, Number(v.quantity) || 0);
    const sheetArea = this.computedSheetAreaSqFt;

    // 1. Paper / Stock (with wastage %)
    const wastagePct = Math.min(50, Math.max(0, Number(this.extSpecs.wastagePercent) || 0));
    const effectiveSheets = qty > 0 ? Math.ceil(qty * (1 + wastagePct / 100)) : 0;
    const paperSpec = [
      v.paperType,
      v.gsm ? `${v.gsm} GSM` : '',
      v.paperSize,
      wastagePct > 0 ? `+${wastagePct}% wastage` : ''
    ].filter(Boolean).join(' · ') || 'Not selected';

    let paperCost = 0;
    if (qty > 0 && (v.paperType || v.gsm)) {
      const paperNorm = (v.paperType || '').toLowerCase();
      const matchedMat = this.materials.find(m =>
        paperNorm && m.materialName.toLowerCase().includes(paperNorm)
      ) || this.materials.find(m =>
        paperNorm && paperNorm.includes(m.materialName.toLowerCase())
      ) || this.materials[0];

      let perSheet = 0;
      if (matchedMat) {
        if (matchedMat.pricingMethod === 'PacketPrice' && matchedMat.packetPrice && matchedMat.sheetsPerPacket) {
          perSheet = matchedMat.packetPrice / matchedMat.sheetsPerPacket;
        } else {
          const len = matchedMat.defaultLength || 23;
          const wid = matchedMat.defaultWidth || 36;
          const gsmVal = Number(v.gsm) || matchedMat.defaultGsm || 130;
          const conv = matchedMat.defaultConversionFactor || 15500;
          const rateKg = matchedMat.defaultRatePerKg || 410;
          const rimSheets = matchedMat.defaultSheetsPerRim || 500;
          perSheet = ((len * wid * gsmVal) / conv) * rateKg / rimSheets;
        }
      } else {
        const gsmVal = Number(v.gsm) || 130;
        perSheet = ((23 * 36 * gsmVal) / 15500) * 350 / 500;
      }
      paperCost = Math.round(perSheet * effectiveSheets * 100) / 100;
    }

    // 2. Printing & Plates (Strict non-double-counting between Color baseline and Machine rates)
    const methodVal = (v.printingMethod || '').trim();
    const methodLabel = methodVal === 'Other' ? (v.printingMethodOther || 'Custom Method') : methodVal;
    const activeColorCounts = this.getActivePrintingColorCounts();
    const colorCount = activeColorCounts.reduce((sum, count) => sum + count, 0);
    const sideMult = Math.max(1, activeColorCounts.length);

    let printingCost = 0;
    const printingNotes: string[] = [];
    if (qty > 0 && (v.printingMachine || colorCount > 0 || methodLabel)) {
      if (methodVal === 'Digital Printing B&W') {
        const rate = this.getProcessRate('PrintingMethod', 'Digital Printing B&W', 12);
        printingCost = rate * qty * sideMult;
        printingNotes.push(`Rs. ${rate}/A4 Side`);
      } else if (methodVal === 'Digital Printing Color') {
        const rate = this.getProcessRate('PrintingMethod', 'Digital Printing Color', 40);
        printingCost = rate * qty * sideMult;
        printingNotes.push(`Rs. ${rate}/A4 Side`);
      } else if (methodVal === 'Screen Printing') {
        const rate = this.getProcessRate('PrintingMethod', 'Screen Printing', 30);
        const setup = Math.max(0, Number(this.extSpecs.customMethodSetup) || 0);
        printingCost = (rate * qty * sideMult) + setup;
        printingNotes.push(`Rs. ${rate}/Imp${setup > 0 ? ` + Rs. ${setup} setup` : ''}`);
      } else if (methodVal === 'Other') {
        const rate = Math.max(0, Number(this.extSpecs.customMethodRate) || 0);
        const setup = Math.max(0, Number(this.extSpecs.customMethodSetup) || 0);
        printingCost = (rate * qty * sideMult) + setup;
        if (rate > 0) printingNotes.push(`Rs. ${rate}/${this.extSpecs.customMethodUnit || 'Unit'}`);
      } else {
        // Offset Printing: use machine rate if selected, else reference color baseline (NEVER both!)
        const blocks = Math.max(1, Math.ceil(qty / 1000));
        const colorsEff = activeColorCounts.length > 0 ? activeColorCounts : [4];
        const machineNorm = (v.printingMachine || '').toLowerCase();
        const matchedRate = this.machineRates.find(r =>
          machineNorm && r.machineName.toLowerCase().includes(machineNorm)
        ) || this.machineRates.find(r =>
          machineNorm && machineNorm.includes(r.machineName.toLowerCase())
        );
        const areaBasedPlateCost = this.calculatedPositiveNegativePlateCost;

        if (matchedRate) {
          const plateCost = areaBasedPlateCost > 0
            ? areaBasedPlateCost
            : colorsEff.reduce((sum, count) => sum + (
                count === 4 && matchedRate.platePerSet > 0
                  ? matchedRate.platePerSet
                  : (matchedRate.printingPlate || 0) * count
              ), 0);
          const runCost = colorsEff.reduce((sum, count) => sum + (
            count === 4 && matchedRate.printPerSet > 0
              ? matchedRate.printPerSet * blocks
              : (matchedRate.printPerPlate || 0) * count * blocks
          ), 0);
          printingCost = plateCost + runCost;
          printingNotes.push(`${this.computedRequiredPlates} plates`);
        } else if (this.selectedMachineOption === '__CUSTOM__' && (this.extSpecs.customMachinePrintRate || this.extSpecs.customMachinePlateRate)) {
          const pRate = Math.max(0, Number(this.extSpecs.customMachinePrintRate) || 0);
          const plRate = Math.max(0, Number(this.extSpecs.customMachinePlateRate) || 0);
          const setup = Math.max(0, Number(this.extSpecs.customMachineSetup) || 0);
          const totalColors = colorsEff.reduce((sum, count) => sum + count, 0);
          const plateCost = areaBasedPlateCost > 0 ? areaBasedPlateCost : plRate * totalColors;
          printingCost = plateCost + (pRate * totalColors * blocks) + setup;
        } else if (colorCount > 0) {
          const colorRate = activeColorCounts.reduce((sum, count) => {
            const key = `${count} Color${count === 1 ? '' : 's'}`;
            return sum + this.getProcessRate('PrintingColor', key, count * 500);
          }, 0);
          printingCost = (colorRate * blocks) + areaBasedPlateCost;
          printingNotes.push(`Combined ref Rs. ${colorRate}/1,000`);
        }
        if (areaBasedPlateCost > 0) {
          printingNotes.push(`${this.extSpecs.plateType} Rs. ${this.positiveNegativeRatePerSqIn}/sq. in.`);
        }
      }

      if (this.extSpecs.includeOperatorLabour) {
        const shiftRate = this.getProcessRate('OperatorLabour', 'Shift', 2000);
        const shifts = Math.max(0, Number(this.extSpecs.operatorShifts) || 1);
        printingCost += shiftRate * shifts;
        printingNotes.push(`+${shifts} shift labour`);
      }

      const rush = Math.max(0, Number(this.extSpecs.rushSurcharge) || 0);
      if (rush > 0) {
        printingCost += rush;
        printingNotes.push(`+Rs. ${rush} rush`);
      }
    }

    const spotColorCount = this.extSpecs.spotColorEnabled
      ? Math.max(0, Number(this.extSpecs.spotColorCount) || 0)
      : 0;
    if (spotColorCount > 0) {
      printingCost += spotColorCount * this.spotColorRatePerColor;
      printingNotes.push(`+${spotColorCount} spot ${spotColorCount === 1 ? 'color' : 'colors'} × Rs. ${this.spotColorRatePerColor.toLocaleString('en-PK')}`);
    }
    const groundColorCount = this.extSpecs.groundColorEnabled
      ? Math.max(0, Number(this.extSpecs.groundColorCount) || 0)
      : 0;
    if (groundColorCount > 0) {
      printingCost += groundColorCount * this.groundColorRatePerColor;
      printingNotes.push(`+${groundColorCount} ground ${groundColorCount === 1 ? 'color' : 'colors'} × Rs. ${this.groundColorRatePerColor.toLocaleString('en-PK')}`);
    }
    printingCost = Math.round(printingCost * 100) / 100;

    const printingSpec = [
      methodLabel,
      v.printingMachine,
      v.printingColors,
      this.extSpecs.printingColorType,
      v.printingSide,
      ...printingNotes
    ].filter(Boolean).join(' · ') || 'Not selected';

    // 3. Lamination (Sheet Area × Qty × Sides × Rate)
    const lamOpt = (v.lamination || '').trim();
    const lamSides = (this.extSpecs.laminationSides || '').toLowerCase().includes('double') ? 2 : 1;
    let lamCost = 0;
    let lamDetail = 'Not selected';
    if (qty > 0 && this.isActiveFinishing(lamOpt)) {
      if (lamOpt === 'Gloss' || lamOpt === 'Matte') {
        const lamRate = this.laminationRatePerSqFt;
        const lamQty = Math.max(0, Number(this.extSpecs.laminationCostQuantity) || qty);
        lamCost = this.calculatedLaminationCost;
        lamDetail = `${lamOpt === 'Gloss' ? 'Glossy' : 'Matte'} · ${sheetArea.toFixed(2)} sq. ft. × ${lamQty} sheets × ${lamSides} side × Rs. ${lamRate}`;
      } else {
        const lamRate = lamOpt === 'Other'
          ? Math.max(0, Number(this.extSpecs.customLaminationRate) || 0)
          : this.getProcessRate('Lamination', lamOpt, 2.80);
        const unitLbl = lamOpt === 'Other' ? (this.extSpecs.customLaminationUnit || 'Sq. Ft.') : 'Sq. Ft.';
        lamCost = Math.round(sheetArea * qty * lamSides * lamRate * 100) / 100;
        lamDetail = `${lamOpt === 'Other' ? (v.laminationOther || 'Custom') : lamOpt} · Rs. ${lamRate}/${unitLbl} × ${(sheetArea * qty * lamSides).toFixed(1)}`;
      }
    }

    // Die & Block Making (square-inch options use W × L × rate)
    const dieBlockOpt = (this.extSpecs.dieBlockMakingType || '').trim();
    let dieBlockCost = 0;
    let dieBlockDetail = 'Not selected';
    if (this.extSpecs.dieBlockMakingEnabled) {
      if (dieBlockOpt) {
        const matchedRate = this.dieBlockMakingRates.find(r => r.optionKey === dieBlockOpt);
        dieBlockCost = this.calculatedDieBlockMakingCost;
        const unit = (matchedRate?.pricingUnit || 'Job').toLowerCase();
        const usesSquareInches = unit.includes('sq. in') || unit.includes('square inch');
        const rate = Math.max(0, Number(matchedRate?.price) || 0);
        dieBlockDetail = usesSquareInches
          ? `${matchedRate?.optionLabel || dieBlockOpt} · ${(sheetArea * 144).toFixed(2)} sq. in. × Rs. ${rate}`
          : `${matchedRate?.optionLabel || dieBlockOpt} · Rs. ${dieBlockCost}/${matchedRate?.pricingUnit || 'Job'}`;
      } else {
        dieBlockDetail = 'Required — type not selected';
      }
    }

    // 4. Die Cutting (Cut Qty × Rate + Optional New Die Tool)
    const dieOpt = (v.dieCutting || '').trim();
    let dieCost = 0;
    let dieDetail = 'Not selected';
    if (qty > 0 && this.isActiveFinishing(dieOpt)) {
      const dieQty = Math.max(0, Number(this.extSpecs.dieCuttingQuantity) || qty) + Math.max(0, Number(this.extSpecs.dieWastage) || 0);
      const dieRate = dieOpt === 'Other'
        ? Math.max(0, Number(this.extSpecs.customDieRate) || 0)
        : this.getProcessRate('DieCutting', dieOpt, 2);
      const toolCost = this.extSpecs.dieToolRequired
        ? Math.max(0, Number(this.extSpecs.dieToolCost ?? this.getProcessRate('DieCutting', 'Die Tool', 4000)))
        : 0;
      dieCost = Math.round(((dieQty * dieRate) + toolCost) * 100) / 100;
      dieDetail = `${dieOpt} · ${dieQty} pcs × Rs. ${dieRate}${toolCost > 0 ? ` + Rs. ${toolCost} die tool` : ''}`;
    }

    // 5. Binding (Book Qty × Rate + Setup)
    const bindOpt = (v.binding || '').trim();
    let bindCost = 0;
    let bindDetail = 'Not selected';
    if (qty > 0 && this.isActiveFinishing(bindOpt)) {
      const bindQty = Math.max(0, Number(this.extSpecs.bindingQuantity) || qty);
      const bindRate = bindOpt === 'Other'
        ? Math.max(0, Number(this.extSpecs.customBindingRate) || 0)
        : this.getProcessRate('Binding', bindOpt, this.getBindingFallbackRate(bindOpt));
      const bindSetup = Math.max(0, Number(this.extSpecs.bindingSetupCost) || 0);
      bindCost = Math.round(((bindQty * bindRate) + bindSetup) * 100) / 100;
      bindDetail = `${bindOpt === 'Other' ? (v.bindingOther || 'Custom') : bindOpt} · ${bindQty} books × Rs. ${bindRate}${bindSetup > 0 ? ` + Rs. ${bindSetup}` : ''}`;
    }

    // 6. UV Coating (Coated Area × Qty × Sides × Rate + Setup)
    const uvOpt = (v.uvCoating || '').trim();
    let uvCost = 0;
    let uvDetail = 'Not selected';
    if (qty > 0 && this.isActiveFinishing(uvOpt)) {
      const uvSides = Math.min(2, Math.max(1, Number(this.extSpecs.uvCoatedSides) || 1));
      const uvSetup = Math.max(0, Number(this.extSpecs.uvSetupCharge) || 0);
      const uvRate = uvOpt === 'Other'
        ? Math.max(0, Number(this.extSpecs.customUvRate) || 0)
        : this.getProcessRate('UvCoating', uvOpt, 5);
      const isPartial = uvOpt.toLowerCase().includes('spot') || uvOpt.toLowerCase().includes('raised');
      const areaPerSheet = isPartial
        ? Math.max(0, Number(this.extSpecs.uvCoatedAreaSqFt) || Math.round(sheetArea * 0.25 * 100) / 100)
        : (Number(this.extSpecs.uvCoatedAreaSqFt) > 0 ? Number(this.extSpecs.uvCoatedAreaSqFt) : sheetArea);
      uvCost = Math.round(((areaPerSheet * qty * uvSides * uvRate) + uvSetup) * 100) / 100;
      uvDetail = `${uvOpt} · ${areaPerSheet} sq.ft × ${qty} × ${uvSides}s × Rs. ${uvRate}${uvSetup > 0 ? ` + Rs. ${uvSetup}` : ''}`;
    }

    // 7. Packing & Delivery
    const packOpt = (v.packing || '').trim();
    const delivery = Math.max(0, Number(this.extSpecs.deliveryCharges) || 0);
    let packCost = 0;
    let packDetail = 'Not selected';
    if (this.isActiveFinishing(packOpt)) {
      const units = Math.max(1, Number(this.extSpecs.packingUnitsCount) || Math.max(1, Math.ceil(qty / 500)));
      const packRate = packOpt === 'Custom Packing'
        ? Math.max(0, Number(this.extSpecs.customPackingRate) || 0)
        : this.getProcessRate('Packing', packOpt, 3);
      packCost = Math.round(((units * packRate) + delivery) * 100) / 100;
      packDetail = `${packOpt} · ${units} × Rs. ${packRate}${delivery > 0 ? ` + Rs. ${delivery} delivery` : ''}`;
    } else if (delivery > 0) {
      packCost = Math.round(delivery * 100) / 100;
      packDetail = `Delivery / Logistics · Rs. ${delivery}`;
    }

    const computedMap: Record<string, { detail: string; cost: number }> = {
      paper: { detail: paperSpec, cost: paperCost },
      printing: { detail: printingSpec, cost: printingCost },
      lamination: { detail: lamDetail, cost: lamCost },
      dieBlockMaking: { detail: dieBlockDetail, cost: dieBlockCost },
      dieCutting: { detail: dieDetail, cost: dieCost },
      binding: { detail: bindDetail, cost: bindCost },
      uvCoating: { detail: uvDetail, cost: uvCost },
      packing: { detail: packDetail, cost: packCost },
      cuttingLabour: {
        detail: this.extSpecs.cuttingEnabled
          ? (this.extSpecs.cuttingMethod === 'CurrentJob'
            ? `Current Job Custom · Rs. ${this.calculatedCuttingLabourCost}`
            : `${this.extSpecs.cuttingMethod === 'PerRim' ? 'Per Rim' : 'Per Packet'} · ${effectiveSheets} sheets ÷ ${Math.max(1, Number(this.extSpecs.cuttingSheetsPerPacket) || 100)}/pkt × Rs. ${Number(this.extSpecs.cuttingRatePerPacket) || 0}`)
          : 'Not selected',
        cost: this.calculatedCuttingLabourCost
      },
      riderDelivery: {
        detail: this.extSpecs.riderEnabled
          ? `${this.extSpecs.riderPaidBy === 'Client' ? 'Paid by Client' : 'Paid by Zero Pixel'} · Rs. ${this.calculatedRiderCost}`
          : 'Not selected',
        cost: this.calculatedRiderCost
      }
    };

    for (const row of this.costStages) {
      const next = computedMap[row.key];
      if (!next) continue;
      row.detail = next.detail;
      row.autoCost = next.cost;
      if (!row.manualOverride) {
        row.cost = next.cost;
      }
    }
    this.selectedCostItems = this.buildSelectedCostItems();
  }

  onManualCostChange(row: JobCostStageRow): void {
    const user = this.authService.currentUser();
    row.manualOverride = true;
    row.cost = Math.max(0, Number(row.cost) || 0);
    row.lastUpdatedBy = user?.fullName || user?.email || 'Admin';
    row.lastUpdatedAt = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    this.selectedCostItems = this.buildSelectedCostItems();
    this.persistCostAssignments();
  }

  resetStageToAuto(row: JobCostStageRow): void {
    row.manualOverride = false;
    row.overrideReason = '';
    row.cost = row.autoCost;
    this.selectedCostItems = this.buildSelectedCostItems();
    this.persistCostAssignments();
  }

  onPricingConfigChange(): void {
    this.selectedCostItems = this.buildSelectedCostItems();
    this.persistCostAssignments();
  }

  private buildCostSnapshotObject() {
    return {
      extSpecs: { ...this.extSpecs },
      marginConfig: { ...this.marginConfig },
      selectedJobSupplierId: this.selectedJobSupplierId,
      stages: this.costStages.map(r => ({
        key: r.key,
        detail: r.detail,
        autoCost: r.autoCost,
        cost: r.cost,
        manualOverride: r.manualOverride,
        overrideReason: r.overrideReason,
        lastUpdatedBy: r.lastUpdatedBy,
        lastUpdatedAt: r.lastUpdatedAt,
        supplierId: this.selectedJobSupplierId
      }))
    };
  }

  private applyCostSnapshotJson(json?: string | null): boolean {
    if (!json) return false;
    try {
      const parsed = JSON.parse(json);
      if (parsed?.extSpecs) {
        this.extSpecs = { ...this.createDefaultExtSpecs(), ...parsed.extSpecs };
      }
      if (parsed?.marginConfig) {
        this.marginConfig = { ...this.marginConfig, ...parsed.marginConfig };
      }
      this.selectedJobSupplierId = parsed?.selectedJobSupplierId ?? null;
      if (Array.isArray(parsed?.stages)) {
        for (const item of parsed.stages) {
          const row = this.costStages.find(r => r.key === item.key);
          if (row) {
            row.detail = item.detail || row.detail;
            row.autoCost = Number(item.autoCost) || 0;
            row.cost = Math.max(0, Number(item.cost) || 0);
            row.manualOverride = !!item.manualOverride;
            row.overrideReason = item.overrideReason || '';
            row.lastUpdatedBy = item.lastUpdatedBy || '';
            row.lastUpdatedAt = item.lastUpdatedAt || '';
            row.supplierId = this.selectedJobSupplierId;
          }
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  private getCostStorageKey(jobCardNumber?: string | null): string | null {
    const jc = (jobCardNumber || this.jobSheetForm?.get('jobCardNumber')?.value || '').trim();
    return jc ? `zp_jobsheet_costs_${jc}` : null;
  }

  persistCostAssignments(jobCardNumber?: string | null): void {
    const key = this.getCostStorageKey(jobCardNumber);
    if (!key) return;
    try {
      const payload = this.costStages.map(r => ({
        key: r.key,
        cost: r.cost,
        manualOverride: r.manualOverride,
        overrideReason: r.overrideReason,
        lastUpdatedBy: r.lastUpdatedBy,
        lastUpdatedAt: r.lastUpdatedAt,
        supplierId: this.selectedJobSupplierId
      }));
      localStorage.setItem(key, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  private restoreCostAssignments(jobCardNumber?: string | null, snapshotJson?: string | null): void {
    this.resetCostStageOverrides();
    // 1. Prefer authoritative PostgreSQL historical snapshot (protects historical jobs from later rate changes)
    if (snapshotJson && this.applyCostSnapshotJson(snapshotJson)) {
      return;
    }
    const key = this.getCostStorageKey(jobCardNumber);
    if (!key) {
      this.recalculateCostStages();
      return;
    }
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw) as Array<{ key: string; cost: number; manualOverride: boolean; overrideReason?: string; lastUpdatedBy?: string; lastUpdatedAt?: string; supplierId: number | null }>;
        this.selectedJobSupplierId = saved.find(item => item.supplierId != null)?.supplierId ?? null;
        for (const item of saved) {
          const row = this.costStages.find(r => r.key === item.key);
          if (row) {
            row.supplierId = this.selectedJobSupplierId;
            row.manualOverride = !!item.manualOverride;
            row.overrideReason = item.overrideReason || '';
            row.lastUpdatedBy = item.lastUpdatedBy || '';
            row.lastUpdatedAt = item.lastUpdatedAt || '';
            if (row.manualOverride) {
              row.cost = Math.max(0, Number(item.cost) || 0);
            }
          }
        }
      }
    } catch {
      // Ignore malformed cache
    }
    this.recalculateCostStages();
  }

  private resetCostStageOverrides(): void {
    this.selectedJobSupplierId = null;
    this.extSpecs = this.createDefaultExtSpecs();
    this.marginConfig = { overheadAmount: 0, profitPercent: 20, taxPercent: 0, discountAmount: 0 };
    for (const row of this.costStages) {
      row.manualOverride = false;
      row.overrideReason = '';
      row.lastUpdatedBy = '';
      row.lastUpdatedAt = '';
      row.supplierId = null;
      row.autoCost = 0;
      row.cost = 0;
    }
  }

  createSupplierBillForJob(): void {
    this.persistCostAssignments();
    const v = this.jobSheetForm.value;
    const activeStageLabels = this.costStages
      .filter(r => (Number(r.cost) || 0) > 0)
      .map(r => r.label);
    const stageSummary = activeStageLabels.length > 0 ? activeStageLabels.join(', ') : 'Production Job';

    this.router.navigate(['/admin/procurement/supplier-bills/create'], {
      queryParams: {
        supplierId: this.selectedJobSupplierId || '',
        jobCard: (v.jobCardNumber || '').trim(),
        clientName: (v.customerName || '').trim(),
        jobName: (v.jobName || '').trim(),
        stage: stageSummary,
        amount: Math.round(this.totalEstimatedJobCost * 100) / 100
      }
    });
  }

  get totalEstimatedJobCost(): number {
    const stagesSum = this.costStages.reduce((sum, r) => sum + (Number(r.cost) || 0), 0);
    const overhead = Math.max(0, Number(this.marginConfig.overheadAmount) || 0);
    return Math.round((stagesSum + overhead) * 100) / 100;
  }

  private buildSelectedCostItems(): SelectedCostItem[] {
    if (!this.jobSheetForm) return [];

    const items: SelectedCostItem[] = [];
    const v = this.jobSheetForm.value;
    const qty = Math.max(0, Number(v.quantity) || 0);
    const round = (value: number) => Math.round(value * 100) / 100;
    const stage = (key: string) => this.costStages.find(row => row.key === key);
    const add = (key: string, label: string, detail: string, cost: number) => {
      items.push({ key, label, detail, cost: round(Number(cost) || 0) });
    };
    const addManualAdjustment = (row: JobCostStageRow | undefined) => {
      if (!row?.manualOverride) return;
      const difference = round((Number(row.cost) || 0) - (Number(row.autoCost) || 0));
      if (Math.abs(difference) >= 0.01) {
        add(`${row.key}-manual`, `${row.label} — Manual Adjustment`, row.overrideReason || 'Admin cost override', difference);
      }
    };

    // Paper is split into required stock and wastage so both amounts remain visible.
    const paperRow = stage('paper');
    if (paperRow && paperRow.detail !== 'Not selected') {
      const wastagePct = Math.min(50, Math.max(0, Number(this.extSpecs.wastagePercent) || 0));
      const effectiveSheets = qty > 0 ? Math.ceil(qty * (1 + wastagePct / 100)) : 0;
      const basePaperCost = effectiveSheets > 0
        ? round((Number(paperRow.autoCost) || 0) * qty / effectiveSheets)
        : Number(paperRow.autoCost) || 0;
      const wastageCost = round((Number(paperRow.autoCost) || 0) - basePaperCost);
      const paperName = [v.paperType, v.gsm ? `${v.gsm} GSM` : '', v.paperSize].filter(Boolean).join(' · ');

      add('paper-stock', 'Paper / Stock', `${paperName || 'Selected paper'} · ${qty.toLocaleString('en-PK')} base sheets`, basePaperCost);
      if (wastagePct > 0) {
        add(
          'paper-wastage',
          'Paper Wastage',
          `${wastagePct}% · ${Math.max(0, effectiveSheets - qty).toLocaleString('en-PK')} extra sheets`,
          wastageCost
        );
      }
      addManualAdjustment(paperRow);
    }

    // Printing and plate cost is split into each charge instead of one combined row.
    const printingRow = stage('printing');
    if (printingRow && printingRow.detail !== 'Not selected') {
      const methodVal = (v.printingMethod || '').trim();
      const methodLabel = methodVal === 'Other' ? (v.printingMethodOther || 'Custom Method') : (methodVal || 'Offset Printing');
      const activeColorCounts = this.getActivePrintingColorCounts();
      const colorCount = activeColorCounts.reduce((sum, count) => sum + count, 0);
      const sideMult = Math.max(1, activeColorCounts.length);
      const sideLabel = activeColorCounts.length > 1 ? 'Single Side + Double Color' : (v.printingSide || 'Single Side');
      const printingContext = qty > 0 && (v.printingMachine || colorCount > 0 || methodVal);
      let componentTotal = 0;
      const addPrinting = (key: string, label: string, detail: string, cost: number) => {
        const roundedCost = round(cost);
        componentTotal = round(componentTotal + roundedCost);
        add(key, label, detail, roundedCost);
      };

      if (printingContext) {
        if (methodVal === 'Digital Printing B&W' || methodVal === 'Digital Printing Color') {
          const rate = this.getProcessRate('PrintingMethod', methodVal, methodVal === 'Digital Printing B&W' ? 12 : 40);
          addPrinting('printing-run', methodLabel, `${qty.toLocaleString('en-PK')} sheets × ${sideMult} side × Rs. ${rate}`, rate * qty * sideMult);
        } else if (methodVal === 'Screen Printing') {
          const rate = this.getProcessRate('PrintingMethod', 'Screen Printing', 30);
          const setup = Math.max(0, Number(this.extSpecs.customMethodSetup) || 0);
          addPrinting('printing-run', 'Screen Printing', `${qty.toLocaleString('en-PK')} impressions × ${sideMult} side × Rs. ${rate}`, rate * qty * sideMult);
          if (setup > 0) addPrinting('printing-setup', 'Screen Setup', 'Screen preparation charge', setup);
        } else if (methodVal === 'Other') {
          const rate = Math.max(0, Number(this.extSpecs.customMethodRate) || 0);
          const setup = Math.max(0, Number(this.extSpecs.customMethodSetup) || 0);
          addPrinting('printing-run', methodLabel, `${qty.toLocaleString('en-PK')} × ${sideMult} side × Rs. ${rate}/${this.extSpecs.customMethodUnit || 'Unit'}`, rate * qty * sideMult);
          if (setup > 0) addPrinting('printing-setup', `${methodLabel} Setup`, 'Setup charge', setup);
        } else {
          const blocks = Math.max(1, Math.ceil(qty / 1000));
          const colorsEff = activeColorCounts.length > 0 ? activeColorCounts : [4];
          const machineNorm = (v.printingMachine || '').toLowerCase();
          const matchedRate = this.machineRates.find(rate =>
            machineNorm && rate.machineName.toLowerCase().includes(machineNorm)
          ) || this.machineRates.find(rate =>
            machineNorm && machineNorm.includes(rate.machineName.toLowerCase())
          );
          const areaBasedPlateCost = this.calculatedPositiveNegativePlateCost;

          if (matchedRate) {
            const plateCost = areaBasedPlateCost > 0
              ? areaBasedPlateCost
              : colorsEff.reduce((sum, count) => sum + (
                  count === 4 && matchedRate.platePerSet > 0
                    ? matchedRate.platePerSet
                    : (matchedRate.printingPlate || 0) * count
                ), 0);
            const runCost = colorsEff.reduce((sum, count) => sum + (
              count === 4 && matchedRate.printPerSet > 0
                ? matchedRate.printPerSet * blocks
                : (matchedRate.printPerPlate || 0) * count * blocks
            ), 0);
            const plateDetail = [
              `${this.computedRequiredPlates} plates`,
              this.extSpecs.plateType,
              this.extSpecs.plateSizeCode,
              this.extSpecs.filmType,
              `${sideLabel}`
            ].filter(Boolean).join(' · ');
            addPrinting('printing-plates', 'Plates / CTP', plateDetail, plateCost);
            addPrinting('printing-run', `Printing — ${matchedRate.machineName}`, `${colorCount || 4} total colors × ${blocks} block(s)`, runCost);
          } else if (this.selectedMachineOption === '__CUSTOM__' && (this.extSpecs.customMachinePrintRate || this.extSpecs.customMachinePlateRate)) {
            const printRate = Math.max(0, Number(this.extSpecs.customMachinePrintRate) || 0);
            const plateRate = Math.max(0, Number(this.extSpecs.customMachinePlateRate) || 0);
            const setup = Math.max(0, Number(this.extSpecs.customMachineSetup) || 0);
            const totalColors = colorsEff.reduce((sum, count) => sum + count, 0);
            const plateCost = areaBasedPlateCost > 0 ? areaBasedPlateCost : plateRate * totalColors;
            addPrinting('printing-plates', 'Plates / CTP', areaBasedPlateCost > 0
              ? `${this.extSpecs.plateType} · ${totalColors} plates · Rs. ${this.positiveNegativeRatePerSqIn}/sq. in.`
              : `${totalColors} total colors × Rs. ${plateRate}`, plateCost);
            addPrinting('printing-run', `Printing — ${v.printingMachine || 'Custom Machine'}`, `${totalColors} total colors × ${blocks} block(s) × Rs. ${printRate}`, printRate * totalColors * blocks);
            if (setup > 0) addPrinting('machine-setup', 'Machine Setup', 'Custom machine setup charge', setup);
          } else if (colorCount > 0) {
            const colorRate = activeColorCounts.reduce((sum, count) => {
              const key = `${count} Color${count === 1 ? '' : 's'}`;
              return sum + this.getProcessRate('PrintingColor', key, count * 500);
            }, 0);
            addPrinting('printing-run', `Printing — ${v.printingColors}`, `${blocks} block(s) × combined Rs. ${colorRate}/1,000`, colorRate * blocks);
            if (areaBasedPlateCost > 0) {
              addPrinting('printing-plates', `${this.extSpecs.plateType} Prepress`, `${this.computedRequiredPlates} plates × Rs. ${this.positiveNegativeRatePerSqIn}/sq. in.`, areaBasedPlateCost);
            }
          }
        }

        if (this.extSpecs.includeOperatorLabour) {
          const shiftRate = this.getProcessRate('OperatorLabour', 'Shift', 2000);
          const shifts = Math.max(0, Number(this.extSpecs.operatorShifts) || 1);
          addPrinting('operator-labour', 'Printing Operator Labour', `${shifts} shift(s) × Rs. ${shiftRate}`, shiftRate * shifts);
        }

        const rush = Math.max(0, Number(this.extSpecs.rushSurcharge) || 0);
        if (rush > 0) addPrinting('rush-surcharge', 'Rush Job Surcharge', 'Urgent production charge', rush);
      }

      const spotCount = this.extSpecs.spotColorEnabled ? Math.max(0, Number(this.extSpecs.spotColorCount) || 0) : 0;
      if (spotCount > 0) {
        addPrinting('spot-color', 'Spot Color', `${spotCount} color(s) × Rs. ${this.spotColorRatePerColor.toLocaleString('en-PK')}`, spotCount * this.spotColorRatePerColor);
      }

      const groundCount = this.extSpecs.groundColorEnabled ? Math.max(0, Number(this.extSpecs.groundColorCount) || 0) : 0;
      if (groundCount > 0) {
        addPrinting('ground-color', 'Ground Color', `${groundCount} color(s) × Rs. ${this.groundColorRatePerColor.toLocaleString('en-PK')}`, groundCount * this.groundColorRatePerColor);
      }

      const unallocatedPrinting = round((Number(printingRow.autoCost) || 0) - componentTotal);
      if (Math.abs(unallocatedPrinting) >= 0.01) {
        add('printing-balance', 'Printing / Plate Balance', printingRow.detail, unallocatedPrinting);
      } else if (componentTotal === 0) {
        add('printing-selection', 'Printing Selection', printingRow.detail, 0);
      }
      addManualAdjustment(printingRow);
    }

    const addSimpleStage = (key: string) => {
      const row = stage(key);
      if (!row || row.detail === 'Not selected') return;
      add(key, row.label, row.detail, Number(row.autoCost) || 0);
      addManualAdjustment(row);
    };

    addSimpleStage('lamination');
    addSimpleStage('dieBlockMaking');

    const dieRow = stage('dieCutting');
    if (dieRow && dieRow.detail !== 'Not selected') {
      const toolCost = this.extSpecs.dieToolRequired
        ? Math.max(0, Number(this.extSpecs.dieToolCost ?? this.getProcessRate('DieCutting', 'Die Tool', 4000)))
        : 0;
      add('die-cutting', 'Die Cutting', dieRow.detail, Math.max(0, (Number(dieRow.autoCost) || 0) - toolCost));
      if (toolCost > 0) add('die-tool', 'New Die Tool', 'Die/tool preparation charge', toolCost);
      addManualAdjustment(dieRow);
    }

    const bindingRow = stage('binding');
    if (bindingRow && bindingRow.detail !== 'Not selected') {
      const setup = Math.max(0, Number(this.extSpecs.bindingSetupCost) || 0);
      add('binding', 'Binding', bindingRow.detail, Math.max(0, (Number(bindingRow.autoCost) || 0) - setup));
      if (setup > 0) add('binding-setup', 'Binding Setup', 'Binding setup charge', setup);
      addManualAdjustment(bindingRow);
    }

    const uvRow = stage('uvCoating');
    if (uvRow && uvRow.detail !== 'Not selected') {
      const setup = Math.max(0, Number(this.extSpecs.uvSetupCharge) || 0);
      add('uv-coating', 'UV Coating', uvRow.detail, Math.max(0, (Number(uvRow.autoCost) || 0) - setup));
      if (setup > 0) add('uv-setup', 'UV Setup', 'UV setup charge', setup);
      addManualAdjustment(uvRow);
    }

    const packingRow = stage('packing');
    if (packingRow && packingRow.detail !== 'Not selected') {
      const delivery = Math.max(0, Number(this.extSpecs.deliveryCharges) || 0);
      const packingCost = Math.max(0, (Number(packingRow.autoCost) || 0) - delivery);
      if (packingCost > 0) add('packing', 'Packing', packingRow.detail, packingCost);
      if (delivery > 0) add('delivery', 'Delivery / Logistics', 'Delivery charges', delivery);
      addManualAdjustment(packingRow);
    }

    const overhead = Math.max(0, Number(this.marginConfig.overheadAmount) || 0);
    if (overhead > 0) add('overhead', 'Overhead', 'Additional production overhead', overhead);

    // Preserve an exact match with the authoritative production total, including saved overrides.
    const itemTotal = round(items.reduce((sum, item) => sum + item.cost, 0));
    const balance = round(this.totalEstimatedJobCost - itemTotal);
    if (Math.abs(balance) >= 0.01) {
      add('total-adjustment', 'Total Cost Adjustment', 'Saved or rounded cost difference', balance);
    }

    return items;
  }

  get perPieceEstimatedCost(): number {
    const qty = Number(this.jobSheetForm?.get('quantity')?.value) || 0;
    if (qty <= 0) return 0;
    return Math.round((this.totalEstimatedJobCost / qty) * 100) / 100;
  }

  get estimatedProfitAmount(): number {
    const pct = Math.max(0, Number(this.marginConfig.profitPercent) || 0);
    return Math.round((this.totalEstimatedJobCost * (pct / 100)) * 100) / 100;
  }

  get estimatedSellingPrice(): number {
    const discount = Math.max(0, Number(this.marginConfig.discountAmount) || 0);
    const subtotalAfterDisc = Math.max(0, this.totalEstimatedJobCost + this.estimatedProfitAmount - discount);
    const taxPct = Math.max(0, Number(this.marginConfig.taxPercent) || 0);
    const taxAmt = subtotalAfterDisc * (taxPct / 100);
    return Math.round((subtotalAfterDisc + taxAmt) * 100) / 100;
  }

  get sellingPricePerPiece(): number {
    const qty = Number(this.jobSheetForm?.get('quantity')?.value) || 0;
    if (qty <= 0) return 0;
    return Math.round((this.estimatedSellingPrice / qty) * 100) / 100;
  }

  get totalSupplierAssignedCost(): number {
    return this.selectedJobSupplierId ? this.totalEstimatedJobCost : 0;
  }

  get formVal() {
    return this.jobSheetForm.value;
  }

  isFieldInvalid(fieldName: string): boolean {
    const control = this.jobSheetForm.get(fieldName);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  hasDateOrderError(): boolean {
    return !!(this.jobSheetForm.errors?.['completionBeforeStart'] && 
             (this.jobSheetForm.get('printingCompletionDate')?.touched || this.jobSheetForm.get('printingStartDate')?.touched));
  }

  updatePrintTimestamp(): void {
    const now = new Date();
    this.currentPrintTimestamp = now.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  formatDate(dateStr?: string | null): string {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  }

  /**
   * Load all saved sheets from PostgreSQL database
   */
  loadSavedSheets(): void {
    this.sheetService.getAll().subscribe({
      next: (list) => {
        const sheets = list || [];
        this.savedSheets.set(sheets);
        // Auto-generate next Job Card Number when starting a fresh sheet
        const jcCtrl = this.jobSheetForm.get('jobCardNumber');
        if (!this.currentSheetId() && jcCtrl && !(jcCtrl.value || '').trim()) {
          jcCtrl.setValue(this.generateNextJobCardNumber(sheets));
        }
      },
      error: (err) => {
        console.error('Failed to load saved job sheets from database:', err);
      }
    });
  }

  /**
   * User picks a saved sheet from the dropdown
   */
  onSelectSavedSheet(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const id = select.value ? Number(select.value) : null;

    if (!id) {
      this.startNewSheet();
      return;
    }

    const sheet = this.savedSheets().find(s => s.id === id);
    if (sheet) {
      this.populateFormWithSheet(sheet);
    }
  }

  populateFormWithSheet(s: ProductionJobSheet): void {
    this.currentSheetId.set(s.id ?? null);

    const toIsoDate = (d?: string | null) => d ? new Date(d).toISOString().substring(0, 10) : '';

    this.jobSheetForm.patchValue({
      jobCardNumber: s.jobCardNumber,
      jobDate: toIsoDate(s.jobDate) || this.currentDateFormatted,
      customerName: s.customerName,
      jobName: s.jobName,
      quantity: s.quantity,
      paperSize: s.paperSize || '',
      paperType: s.paperType || '',
      gsm: s.gsm ?? null,

      printingSheetSize: s.printingSheetSize || '',
      printingColors: s.printingColors || '',
      printingSide: s.printingSide || '',
      printingMethod: s.printingMethod || '',
      printingMethodOther: s.printingMethodOther || '',
      printingMachine: s.printingMachine || '',
      printingOperator: s.printingOperator || '',
      printingStartDate: toIsoDate(s.printingStartDate),
      printingCompletionDate: toIsoDate(s.printingCompletionDate),

      lamination: s.lamination || '',
      laminationOther: s.laminationOther || '',
      dieCutting: s.dieCutting || '',
      binding: s.binding || '',
      bindingOther: s.bindingOther || '',
      uvCoating: s.uvCoating || '',
      packing: s.packing || '',
      packingInstructions: s.packingInstructions || '',

      specialInstructions: s.specialInstructions || '',
      productionSupervisor: s.productionSupervisor || '',
      authorizedBy: s.authorizedBy || ''
    });

    this.syncDropdownStatesFromForm();
    this.restoreCostAssignments(s.jobCardNumber, s.costSnapshotJson);
    if (this.selectedMachineOption) this.extSpecs.plateSizeCode = this.selectedMachineOption;
    this.restorePrintingColorSelections(s);
    this.syncPrintingColorSelections();
    this.extSpecs.bindingFinishingEnabled =
      this.extSpecs.bindingFinishingEnabled || !!this.jobSheetForm.get('binding')?.value;
    this.toast.info(`Loaded sheet #${s.jobCardNumber} from database`);
  }

  private saveDraftToStorage(): void {
    if (!this.jobSheetForm || this.currentSheetId()) return;
    try {
      const payload = {
        form: this.jobSheetForm.getRawValue(),
        extSpecs: this.extSpecs,
        selectedCustomerOption: this.selectedCustomerOption,
        selectedPaperSizeOption: this.selectedPaperSizeOption,
        selectedPrintingSheetSizeOption: this.selectedPrintingSheetSizeOption,
        selectedPaperTypeOption: this.selectedPaperTypeOption,
        selectedMachineOption: this.selectedMachineOption
      };
      localStorage.setItem('zp_production_job_sheet_draft', JSON.stringify(payload));
    } catch {}
  }

  private restoreDraftFromStorage(): void {
    try {
      const raw = localStorage.getItem('zp_production_job_sheet_draft');
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.extSpecs) {
        Object.assign(this.extSpecs, data.extSpecs);
      }
      if (data.selectedCustomerOption !== undefined) this.selectedCustomerOption = data.selectedCustomerOption;
      if (data.selectedPaperSizeOption !== undefined) this.selectedPaperSizeOption = data.selectedPaperSizeOption;
      if (data.selectedPrintingSheetSizeOption !== undefined) this.selectedPrintingSheetSizeOption = data.selectedPrintingSheetSizeOption;
      if (data.selectedPaperTypeOption !== undefined) this.selectedPaperTypeOption = data.selectedPaperTypeOption;
      if (data.selectedMachineOption !== undefined) this.selectedMachineOption = data.selectedMachineOption;
      if (data.form) {
        this.jobSheetForm.patchValue(data.form, { emitEvent: false });
      }
      this.recalculateCostStages();
    } catch {}
  }

  /**
   * Start fresh empty job sheet
   */
  startNewSheet(): void {
    try { localStorage.removeItem('zp_production_job_sheet_draft'); } catch {}
    this.currentSheetId.set(null);
    this.resetCostStageOverrides();
    this.selectedCustomerOption = '';
    this.selectedPaperSizeOption = '';
    this.selectedPrintingSheetSizeOption = '';
    this.selectedPaperTypeOption = '';
    this.selectedMachineOption = '';
    this.jobSheetForm.reset({
      jobCardNumber: this.generateNextJobCardNumber(),
      jobDate: this.currentDateFormatted,
      printingColors: '',
      printingSide: ''
    });
    this.recalculateCostStages();
    this.toast.info('New Job Sheet started');
  }

  /**
   * Delete current saved sheet from database
   */
  deleteCurrentSheet(): void {
    const id = this.currentSheetId();
    if (!id) return;

    if (!window.confirm('Are you sure you want to delete this job sheet from the database?')) {
      return;
    }

    this.sheetService.delete(id).subscribe({
      next: () => {
        this.toast.success('Job Sheet deleted from database');
        this.startNewSheet();
        this.loadSavedSheets();
      },
      error: (err) => {
        console.error('Delete failed:', err);
        this.toast.error('Failed to delete job sheet');
      }
    });
  }

  /**
   * Save button handler: saves or updates in database
   */
  onSaveToDatabase(onSuccess?: () => void): void {
    if (this.jobSheetForm.invalid) {
      this.jobSheetForm.markAllAsTouched();
      const firstInvalidEl = document.querySelector('.is-invalid');
      if (firstInvalidEl) {
        firstInvalidEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      this.toast.error('Please fill all required fields correctly before saving.');
      return;
    }

    this.isSaving.set(true);
    const formValue = {
      ...this.jobSheetForm.value,
      costSnapshotJson: JSON.stringify(this.buildCostSnapshotObject())
    };
    const currentId = this.currentSheetId() ?? undefined;

    this.sheetService.save(formValue, currentId).subscribe({
      next: (saved) => {
        this.isSaving.set(false);
        this.currentSheetId.set(saved.id ?? null);
        this.persistCostAssignments(saved.jobCardNumber);
        this.toast.success(`Job Sheet #${saved.jobCardNumber} saved successfully to database!`);
        this.loadSavedSheets();
        if (onSuccess) {
          onSuccess();
        }
      },
      error: (err) => {
        this.isSaving.set(false);
        console.error('Failed to save job sheet to database:', err);
        this.toast.error(err.error?.message || 'Failed to save job sheet to database.');
      }
    });
  }

  /**
   * Print button handler: validates, auto-saves to database, and triggers print dialog
   */
  onSaveAndPrint(): void {
    if (this.jobSheetForm.invalid) {
      this.jobSheetForm.markAllAsTouched();
      const firstInvalidEl = document.querySelector('.is-invalid');
      if (firstInvalidEl) {
        firstInvalidEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    // Auto-save to database, then trigger print
    this.onSaveToDatabase(() => {
      this.updatePrintTimestamp();
      window.print();
    });
  }

  /**
   * Reset Form button handler
   */
  onResetClick(): void {
    const hasData = Object.values(this.jobSheetForm.value).some(val => {
      if (val === null || val === undefined || val === '') return false;
      if (val === this.currentDateFormatted) return false;
      return true;
    });

    if (hasData) {
      this.showResetConfirmation.set(true);
      return;
    }

    this.startNewSheet();
  }

  cancelReset(): void {
    this.showResetConfirmation.set(false);
  }

  confirmReset(): void {
    this.showResetConfirmation.set(false);
    this.startNewSheet();
  }
}
