import { ChangeDetectorRef, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import {
  CompanyBrandingProfile,
  CompanyBrandingService,
  SaveCompanyBrandingRequest
} from '../../core/services/company-branding.service';
import { ToastService } from '../../core/services/toast.service';

type SizeUnit = 'mm' | 'cm' | 'px';
type AssetSlot = 'header' | 'stamp' | 'signature';

interface AssetDraft {
  previewDataUrl: string | null;
  pendingBase64: string | null;
  removeRequested: boolean;
  fileName: string | null;
  widthPx: number | null;
  heightPx: number | null;
  sizeBytes: number | null;
  displayWidthMm: number;
  displayHeightMm: number;
  maintainAspect: boolean;
  unit: SizeUnit;
  showAdvanced: boolean;
}

const MM_PER_INCH = 25.4;
const PRINT_DPI = 300;

@Component({
  selector: 'app-company-branding-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="cb-card">
      <div class="cb-head">
        <div>
          <h2 class="cb-title">Company Profile &amp; Document Branding (Optional)</h2>
          <p class="cb-sub">
            Configure your own workspace company details, header logo, footer stamp, and authorized signature.
            All fields are 100% optional — saved branding applies automatically to both your Quotations and Invoices.
          </p>
        </div>
        <div class="cb-head-actions">
          <button type="button" class="btn-outline" (click)="openPreview('quotation')">👁 Preview Quotation</button>
          <button type="button" class="btn-outline" (click)="openPreview('invoice')">👁 Preview Invoice</button>
        </div>
      </div>

      @if (loading()) {
        <div class="cb-loading">Loading company branding profile...</div>
      } @else {
        <!-- 1. OPTIONAL COMPANY DETAILS -->
        <div class="cb-block">
          <h3 class="block-title">1. Optional Company Details</h3>
          <div class="form-grid-3">
            <div class="field">
              <label>Company Name</label>
              <input type="text" class="cb-input" [(ngModel)]="form.companyName" placeholder="Optional" />
            </div>
            <div class="field">
              <label>Phone Number</label>
              <input type="text" class="cb-input" [(ngModel)]="form.companyPhone" placeholder="Optional" />
            </div>
            <div class="field">
              <label>Company Email</label>
              <input type="email" class="cb-input" [(ngModel)]="form.companyEmail" placeholder="Optional" />
            </div>
            <div class="field">
              <label>Website</label>
              <input type="text" class="cb-input" [(ngModel)]="form.companyWebsite" placeholder="Optional" />
            </div>
            <div class="field">
              <label>NTN Number</label>
              <input type="text" class="cb-input" [(ngModel)]="form.ntnNumber" placeholder="Optional" />
            </div>
            <div class="field">
              <label>STRN Number</label>
              <input type="text" class="cb-input" [(ngModel)]="form.strnNumber" placeholder="Optional" />
            </div>
            <div class="field span-3">
              <label>Company Address</label>
              <input type="text" class="cb-input" [(ngModel)]="form.companyAddress" placeholder="Optional" />
            </div>
            <div class="field span-3">
              <label>Footer Disclaimer / Signature Note (Optional)</label>
              <input
                type="text"
                class="cb-input"
                [(ngModel)]="form.footerDisclaimer"
                placeholder="Optional (e.g. This signature is valid for this digitally generated document only and is not authorized for any other use.)"
              />
            </div>
          </div>
        </div>

        <!-- 2. THREE INDEPENDENT PNG UPLOADS -->
        <div class="cb-block">
          <h3 class="block-title">2. Optional Document Images (PNG Uploads)</h3>
          <div class="assets-grid">
            <!-- A. HEADER COMPANY LOGO -->
            <div class="asset-card">
              <div class="asset-head">
                <strong>Header Company Logo</strong>
                <span class="placement-tag">Top-Left Header</span>
              </div>

              <div class="preview-box" [class.has-img]="!!headerAsset.previewDataUrl">
                @if (headerAsset.previewDataUrl) {
                  <img
                    [src]="headerAsset.previewDataUrl"
                    alt="Header Logo Preview"
                    [style.max-width.mm]="headerAsset.displayWidthMm"
                    [style.max-height.mm]="headerAsset.displayHeightMm"
                  />
                } @else {
                  <span class="empty-txt">No Header Logo Uploaded</span>
                }
              </div>

              <div class="upload-actions">
                <label class="btn-upload">
                  {{ headerAsset.previewDataUrl ? 'Replace PNG' : 'Upload PNG' }}
                  <input type="file" accept="image/png" hidden (change)="onFileSelected($event, 'header')" />
                </label>
                @if (headerAsset.previewDataUrl) {
                  <button type="button" class="btn-remove" (click)="removeAsset('header')">Remove</button>
                }
                <button type="button" class="btn-adv" (click)="headerAsset.showAdvanced = !headerAsset.showAdvanced">
                  ⚙ Size ({{ headerAsset.displayWidthMm }} × {{ headerAsset.displayHeightMm }} mm)
                </button>
              </div>

              @if (headerAsset.previewDataUrl && headerAsset.widthPx) {
                <div class="actual-meta">
                  <div><strong>Uploaded:</strong> {{ headerAsset.fileName }}</div>
                  <div><strong>Actual Dimensions:</strong> {{ headerAsset.widthPx }} × {{ headerAsset.heightPx }} px · <strong>Size:</strong> {{ formatKb(headerAsset.sizeBytes) }} · <strong>Format:</strong> PNG</div>
                  <div><strong>Document Placement:</strong> {{ headerAsset.displayWidthMm }} × {{ headerAsset.displayHeightMm }} mm</div>
                </div>
              }

              @if (headerAsset.showAdvanced) {
                <div class="adv-box">
                  <div class="adv-row">
                    <label>Unit
                      <select class="cb-input sm" [(ngModel)]="headerAsset.unit">
                        <option value="mm">mm</option>
                        <option value="cm">cm</option>
                        <option value="px">px (300 DPI)</option>
                      </select>
                    </label>
                    <label>Width ({{ headerAsset.unit }})
                      <input type="number" step="0.5" class="cb-input sm"
                        [ngModel]="toUnit(headerAsset.displayWidthMm, headerAsset.unit)"
                        (ngModelChange)="onSizeChange('header', 'w', $event)" />
                    </label>
                    <label>Height ({{ headerAsset.unit }})
                      <input type="number" step="0.5" class="cb-input sm"
                        [ngModel]="toUnit(headerAsset.displayHeightMm, headerAsset.unit)"
                        (ngModelChange)="onSizeChange('header', 'h', $event)" />
                    </label>
                  </div>
                  <div class="adv-foot">
                    <label class="chk-inline">
                      <input type="checkbox" [(ngModel)]="headerAsset.maintainAspect" />
                      <span>Maintain Aspect Ratio</span>
                    </label>
                    <button type="button" class="link-reset" (click)="resetAssetSize('header')">Reset Default (60 × 30 mm)</button>
                  </div>
                </div>
              }

              <div class="spec-box">
                <div><strong>Recommended Resolution:</strong> 709 × 354 pixels</div>
                <div><strong>Print Size:</strong> 60 × 30 mm (6 × 3 cm) · <strong>300 DPI</strong></div>
                <div><strong>Format:</strong> PNG · <strong>Max Size:</strong> 5 MB · Transparent Background Recommended</div>
              </div>
            </div>

            <!-- B. FOOTER LOGO / COMPANY STAMP -->
            <div class="asset-card">
              <div class="asset-head">
                <strong>Footer Logo / Company Stamp</strong>
                <span class="placement-tag">Bottom-Left</span>
              </div>

              <div class="preview-box" [class.has-img]="!!stampAsset.previewDataUrl">
                @if (stampAsset.previewDataUrl) {
                  <img
                    [src]="stampAsset.previewDataUrl"
                    alt="Company Stamp Preview"
                    [style.max-width.mm]="stampAsset.displayWidthMm"
                    [style.max-height.mm]="stampAsset.displayHeightMm"
                  />
                } @else {
                  <span class="empty-txt">No Stamp / Footer Logo Uploaded</span>
                }
              </div>

              <div class="upload-actions">
                <label class="btn-upload">
                  {{ stampAsset.previewDataUrl ? 'Replace PNG' : 'Upload PNG' }}
                  <input type="file" accept="image/png" hidden (change)="onFileSelected($event, 'stamp')" />
                </label>
                @if (stampAsset.previewDataUrl) {
                  <button type="button" class="btn-remove" (click)="removeAsset('stamp')">Remove</button>
                }
                <button type="button" class="btn-adv" (click)="stampAsset.showAdvanced = !stampAsset.showAdvanced">
                  ⚙ Size ({{ stampAsset.displayWidthMm }} × {{ stampAsset.displayHeightMm }} mm)
                </button>
              </div>

              @if (stampAsset.previewDataUrl && stampAsset.widthPx) {
                <div class="actual-meta">
                  <div><strong>Uploaded:</strong> {{ stampAsset.fileName }}</div>
                  <div><strong>Actual Dimensions:</strong> {{ stampAsset.widthPx }} × {{ stampAsset.heightPx }} px · <strong>Size:</strong> {{ formatKb(stampAsset.sizeBytes) }} · <strong>Format:</strong> PNG</div>
                  <div><strong>Document Placement:</strong> {{ stampAsset.displayWidthMm }} × {{ stampAsset.displayHeightMm }} mm</div>
                </div>
              }

              @if (stampAsset.showAdvanced) {
                <div class="adv-box">
                  <div class="adv-row">
                    <label>Unit
                      <select class="cb-input sm" [(ngModel)]="stampAsset.unit">
                        <option value="mm">mm</option>
                        <option value="cm">cm</option>
                        <option value="px">px (300 DPI)</option>
                      </select>
                    </label>
                    <label>Width ({{ stampAsset.unit }})
                      <input type="number" step="0.5" class="cb-input sm"
                        [ngModel]="toUnit(stampAsset.displayWidthMm, stampAsset.unit)"
                        (ngModelChange)="onSizeChange('stamp', 'w', $event)" />
                    </label>
                    <label>Height ({{ stampAsset.unit }})
                      <input type="number" step="0.5" class="cb-input sm"
                        [ngModel]="toUnit(stampAsset.displayHeightMm, stampAsset.unit)"
                        (ngModelChange)="onSizeChange('stamp', 'h', $event)" />
                    </label>
                  </div>
                  <div class="adv-foot">
                    <label class="chk-inline">
                      <input type="checkbox" [(ngModel)]="stampAsset.maintainAspect" />
                      <span>Maintain Aspect Ratio</span>
                    </label>
                    <button type="button" class="link-reset" (click)="resetAssetSize('stamp')">Reset Default (30 × 30 mm)</button>
                  </div>
                </div>
              }

              <div class="spec-box">
                <div><strong>Recommended Resolution:</strong> 354 × 354 pixels</div>
                <div><strong>Print Size:</strong> 30 × 30 mm (3 × 3 cm) · <strong>300 DPI</strong></div>
                <div><strong>Format:</strong> PNG · <strong>Max Size:</strong> 5 MB · Round/Square/Rect Shapes Supported</div>
              </div>
            </div>

            <!-- C. AUTHORIZED SIGNATURE -->
            <div class="asset-card">
              <div class="asset-head">
                <strong>Authorized Signature</strong>
                <span class="placement-tag">Bottom-Left</span>
              </div>

              <div class="preview-box" [class.has-img]="!!signatureAsset.previewDataUrl">
                @if (signatureAsset.previewDataUrl) {
                  <img
                    [src]="signatureAsset.previewDataUrl"
                    alt="Authorized Signature Preview"
                    [style.max-width.mm]="signatureAsset.displayWidthMm"
                    [style.max-height.mm]="signatureAsset.displayHeightMm"
                  />
                } @else {
                  <span class="empty-txt">No Signature Uploaded</span>
                }
              </div>

              <div class="upload-actions">
                <label class="btn-upload">
                  {{ signatureAsset.previewDataUrl ? 'Replace PNG' : 'Upload PNG' }}
                  <input type="file" accept="image/png" hidden (change)="onFileSelected($event, 'signature')" />
                </label>
                @if (signatureAsset.previewDataUrl) {
                  <button type="button" class="btn-remove" (click)="removeAsset('signature')">Remove</button>
                }
                <button type="button" class="btn-adv" (click)="signatureAsset.showAdvanced = !signatureAsset.showAdvanced">
                  ⚙ Size ({{ signatureAsset.displayWidthMm }} × {{ signatureAsset.displayHeightMm }} mm)
                </button>
              </div>

              @if (signatureAsset.previewDataUrl && signatureAsset.widthPx) {
                <div class="actual-meta">
                  <div><strong>Uploaded:</strong> {{ signatureAsset.fileName }}</div>
                  <div><strong>Actual Dimensions:</strong> {{ signatureAsset.widthPx }} × {{ signatureAsset.heightPx }} px · <strong>Size:</strong> {{ formatKb(signatureAsset.sizeBytes) }} · <strong>Format:</strong> PNG</div>
                  <div><strong>Document Placement:</strong> {{ signatureAsset.displayWidthMm }} × {{ signatureAsset.displayHeightMm }} mm</div>
                </div>
              }

              @if (signatureAsset.showAdvanced) {
                <div class="adv-box">
                  <div class="adv-row">
                    <label>Unit
                      <select class="cb-input sm" [(ngModel)]="signatureAsset.unit">
                        <option value="mm">mm</option>
                        <option value="cm">cm</option>
                        <option value="px">px (300 DPI)</option>
                      </select>
                    </label>
                    <label>Width ({{ signatureAsset.unit }})
                      <input type="number" step="0.5" class="cb-input sm"
                        [ngModel]="toUnit(signatureAsset.displayWidthMm, signatureAsset.unit)"
                        (ngModelChange)="onSizeChange('signature', 'w', $event)" />
                    </label>
                    <label>Height ({{ signatureAsset.unit }})
                      <input type="number" step="0.5" class="cb-input sm"
                        [ngModel]="toUnit(signatureAsset.displayHeightMm, signatureAsset.unit)"
                        (ngModelChange)="onSizeChange('signature', 'h', $event)" />
                    </label>
                  </div>
                  <div class="adv-foot">
                    <label class="chk-inline">
                      <input type="checkbox" [(ngModel)]="signatureAsset.maintainAspect" />
                      <span>Maintain Aspect Ratio</span>
                    </label>
                    <button type="button" class="link-reset" (click)="resetAssetSize('signature')">Reset Default (50 × 20 mm)</button>
                  </div>
                </div>
              }

              <div class="spec-box">
                <div><strong>Recommended Resolution:</strong> 591 × 236 pixels</div>
                <div><strong>Print Size:</strong> 50 × 20 mm (5 × 2 cm) · <strong>300 DPI</strong></div>
                <div><strong>Format:</strong> PNG · <strong>Max Size:</strong> 5 MB · Transparent Background Recommended</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 3. DOCUMENT BRANDING CONTROLS -->
        <div class="cb-block">
          <h3 class="block-title">3. Document Branding Visibility Controls</h3>
          <div class="toggles-grid">
            <label class="toggle-chip" [class.active]="form.applyToQuotations"><input type="checkbox" [(ngModel)]="form.applyToQuotations" (ngModelChange)="markDirty()" /><span>Apply Branding to Quotations</span></label>
            <label class="toggle-chip" [class.active]="form.applyToInvoices"><input type="checkbox" [(ngModel)]="form.applyToInvoices" (ngModelChange)="markDirty()" /><span>Apply Branding to Invoices</span></label>
            <label class="toggle-chip" [class.active]="form.showHeaderLogo"><input type="checkbox" [(ngModel)]="form.showHeaderLogo" (ngModelChange)="markDirty()" /><span>Show Header Logo</span></label>
            <label class="toggle-chip" [class.active]="form.showCompanyName"><input type="checkbox" [(ngModel)]="form.showCompanyName" (ngModelChange)="markDirty()" /><span>Show Company Name</span></label>
            <label class="toggle-chip" [class.active]="form.showCompanyContact"><input type="checkbox" [(ngModel)]="form.showCompanyContact" (ngModelChange)="markDirty()" /><span>Show Company Contact Info</span></label>
            <label class="toggle-chip" [class.active]="form.showFooterStamp"><input type="checkbox" [(ngModel)]="form.showFooterStamp" (ngModelChange)="markDirty()" /><span>Show Footer Logo / Stamp</span></label>
            <label class="toggle-chip" [class.active]="form.showAuthorizedSignature"><input type="checkbox" [(ngModel)]="form.showAuthorizedSignature" (ngModelChange)="markDirty()" /><span>Show Authorized Signature</span></label>
            <label class="toggle-chip" [class.active]="form.showFooterDisclaimer"><input type="checkbox" [(ngModel)]="form.showFooterDisclaimer" (ngModelChange)="markDirty()" /><span>Show Footer Disclaimer</span></label>
          </div>
        </div>

        <!-- FOOTER ACTIONS -->
        <div class="cb-footer">
          <div class="cb-status-wrap">
            <span class="cb-saved-at" *ngIf="lastUpdatedAt()">
              Last saved: {{ lastUpdatedAt() | date:'medium' }}
            </span>
            @if (hasUnsavedChanges()) {
              <span class="cb-unsaved-badge">Unsaved changes — click "Save Changes &amp; Apply Branding" to apply on Quotations &amp; Invoices</span>
            }
          </div>
          <button type="button" class="btn-save-primary" (click)="saveBranding()" [disabled]="saving()">
            {{ saving() ? 'Saving Branding...' : 'Save Changes & Apply Branding' }}
          </button>
        </div>
      }

      <!-- LIVE LOCAL PREVIEW MODAL (QUOTATION / INVOICE) -->
      @if (previewMode()) {
        <div class="preview-backdrop" (click)="previewMode.set(null)">
          <div class="preview-sheet" (click)="$event.stopPropagation()">
            <div class="ps-bar">
              <div>
                <strong>{{ previewMode() === 'quotation' ? 'Quotation' : 'Invoice' }} Branding Preview</strong>
                <span class="ps-note">Local preview (click "Save Changes &amp; Apply Branding" to activate on official documents)</span>
              </div>
              <button type="button" class="btn-close-x" (click)="previewMode.set(null)">✕</button>
            </div>

            <div class="a4-mock">
              <!-- Top Header -->
              <div class="mock-header">
                <div class="mock-brand">
                  @if (isPreviewEnabled() && form.showHeaderLogo && headerAsset.previewDataUrl) {
                    <img
                      [src]="headerAsset.previewDataUrl"
                      alt="Header Logo"
                      [style.max-width.mm]="headerAsset.displayWidthMm"
                      [style.max-height.mm]="headerAsset.displayHeightMm"
                      class="mock-img"
                    />
                  }
                  @if (isPreviewEnabled() && form.showCompanyName && form.companyName?.trim()) {
                    <div class="mock-company-name">{{ form.companyName }}</div>
                  }
                  @if (isPreviewEnabled() && form.showCompanyContact) {
                    @if (form.companyAddress?.trim()) {
                      <div class="mock-contact">{{ form.companyAddress }}</div>
                    }
                    @if (contactLine()) {
                      <div class="mock-contact">{{ contactLine() }}</div>
                    }
                    @if (regLine()) {
                      <div class="mock-reg">{{ regLine() }}</div>
                    }
                  }
                </div>
                <div class="mock-doc-meta">
                  <div class="mock-doc-title">{{ previewMode() === 'quotation' ? 'QUOTATION' : 'INVOICE' }}</div>
                  <div class="mock-meta-line">{{ previewMode() === 'quotation' ? 'Quote #: QT-PREVIEW' : 'Invoice No: INV-PREVIEW' }}</div>
                  <div class="mock-meta-line">Date: Today</div>
                </div>
              </div>

              <!-- Minimal Structural Body Placeholder (no fake customer/financial data) -->
              <div class="mock-body">
                <div class="mock-table-hdr">
                  <span>Sr</span><span>Description</span><span>Qty</span><span>Rate</span><span>Amount</span>
                </div>
                <div class="mock-table-placeholder">
                  Document line items &amp; totals appear here (layout &amp; calculations preserved).
                </div>
              </div>

              <!-- Bottom Left Branding -->
              <div class="mock-footer">
                @if (isPreviewEnabled()) {
                  <div class="mock-footer-imgs">
                    @if (form.showFooterStamp && stampAsset.previewDataUrl) {
                      <img
                        [src]="stampAsset.previewDataUrl"
                        alt="Company Stamp"
                        [style.max-width.mm]="stampAsset.displayWidthMm"
                        [style.max-height.mm]="stampAsset.displayHeightMm"
                        class="mock-img"
                      />
                    }
                    @if (form.showAuthorizedSignature && signatureAsset.previewDataUrl) {
                      <img
                        [src]="signatureAsset.previewDataUrl"
                        alt="Signature"
                        [style.max-width.mm]="signatureAsset.displayWidthMm"
                        [style.max-height.mm]="signatureAsset.displayHeightMm"
                        class="mock-img"
                      />
                    }
                  </div>
                  @if (form.showFooterDisclaimer && form.footerDisclaimer?.trim()) {
                    <div class="mock-disclaimer">{{ form.footerDisclaimer }}</div>
                  }
                } @else {
                  <div class="mock-disabled-note">Branding toggle for {{ previewMode() === 'quotation' ? 'Quotations' : 'Invoices' }} is currently OFF.</div>
                }
              </div>
            </div>
          </div>
        </div>
      }
    </section>
  `,
  styles: [`
    .cb-card {
      margin-top: 0;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 1.4rem 1.5rem;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .cb-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 1rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid #e2e8f0;
    }
    .cb-title { margin: 0; font-size: 1.15rem; font-weight: 800; color: #0f172a; }
    .cb-sub { margin: 4px 0 0; font-size: 0.83rem; color: #64748b; max-width: 720px; }
    .cb-head-actions { display: flex; gap: 0.55rem; flex-wrap: wrap; }
    .cb-loading { text-align: center; padding: 1.5rem; color: #64748b; font-size: 0.86rem; }
    .cb-block { display: flex; flex-direction: column; gap: 0.8rem; }
    .block-title { margin: 0; font-size: 0.9rem; font-weight: 800; color: #0369a1; text-transform: uppercase; letter-spacing: 0.03em; }
    .form-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 4px;
      &.span-2 { grid-column: span 2; }
      &.span-3 { grid-column: 1 / -1; }
      label { font-size: 0.72rem; font-weight: 700; color: #475569; text-transform: uppercase; }
    }
    .cb-input {
      padding: 0.5rem 0.72rem;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.84rem;
      color: #0f172a;
      background: #ffffff;
      outline: none;
      &:focus { border-color: #0284c7; }
      &.sm { padding: 0.35rem 0.5rem; font-size: 0.78rem; width: 100%; }
    }
    .assets-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.9rem; }
    .asset-card {
      border: 1.5px solid #e2e8f0;
      border-radius: 12px;
      padding: 0.95rem;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }
    .asset-head { display: flex; justify-content: space-between; align-items: center; gap: 6px;
      strong { font-size: 0.88rem; color: #0f172a; }
    }
    .placement-tag { font-size: 0.68rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #e0f2fe; color: #0369a1; }
    .preview-box {
      height: 110px;
      border-radius: 9px;
      border: 1.5px dashed #cbd5e1;
      background: repeating-conic-gradient(#f1f5f9 0% 25%, #ffffff 0% 50%) 50% / 14px 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 8px;
      overflow: hidden;
      &.has-img { border-style: solid; border-color: #bae6fd; }
      img { max-width: 100%; max-height: 94px; object-fit: contain; display: block; }
    }
    .empty-txt { font-size: 0.76rem; color: #94a3b8; font-weight: 600; }
    .upload-actions { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .btn-upload {
      padding: 0.4rem 0.75rem; border-radius: 7px; background: #0284c7; color: #fff;
      font-size: 0.75rem; font-weight: 700; cursor: pointer;
      &:hover { background: #0369a1; }
    }
    .btn-remove {
      padding: 0.4rem 0.7rem; border-radius: 7px; border: 1px solid #fecaca;
      background: #fef2f2; color: #b91c1c; font-size: 0.75rem; font-weight: 700; cursor: pointer;
    }
    .btn-adv {
      padding: 0.4rem 0.7rem; border-radius: 7px; border: 1px solid #cbd5e1;
      background: #fff; color: #334155; font-size: 0.73rem; font-weight: 700; cursor: pointer;
    }
    .actual-meta {
      padding: 0.5rem 0.65rem; border-radius: 7px; background: #ecfdf5; border: 1px solid #a7f3d0;
      font-size: 0.72rem; color: #065f46; line-height: 1.45;
    }
    .adv-box {
      padding: 0.6rem; border-radius: 8px; background: #ffffff; border: 1px solid #cbd5e1;
      display: flex; flex-direction: column; gap: 0.5rem;
    }
    .adv-row { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.45rem;
      label { display: flex; flex-direction: column; gap: 2px; font-size: 0.68rem; font-weight: 700; color: #475569; }
    }
    .adv-foot { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; }
    .chk-inline { display: inline-flex; align-items: center; gap: 4px; font-size: 0.72rem; font-weight: 600; color: #334155; cursor: pointer; }
    .link-reset { background: none; border: none; color: #0284c7; font-size: 0.71rem; font-weight: 700; cursor: pointer; &:hover { text-decoration: underline; } }
    .spec-box {
      padding: 0.55rem 0.65rem; border-radius: 7px; background: #ffffff; border: 1px solid #e2e8f0;
      font-size: 0.71rem; color: #475569; line-height: 1.45;
    }
    .toggles-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.55rem; }
    .toggle-chip {
      display: flex; align-items: center; gap: 0.5rem; padding: 0.55rem 0.75rem;
      border-radius: 9px; border: 1.5px solid #e2e8f0; background: #f8fafc;
      font-size: 0.8rem; font-weight: 700; color: #64748b; cursor: pointer;
      transition: border-color 0.15s, background 0.15s, color 0.15s;
      input { accent-color: #0284c7; width: 15px; height: 15px; cursor: pointer; }
      &.active { border-color: #7dd3fc; background: #f0f9ff; color: #0f172a; }
    }
    .cb-footer {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem;
      padding-top: 0.9rem; border-top: 1px solid #e2e8f0;
    }
    .cb-status-wrap { display: flex; flex-direction: column; gap: 3px; }
    .cb-saved-at { font-size: 0.76rem; color: #64748b; }
    .cb-unsaved-badge { font-size: 0.75rem; font-weight: 700; color: #b45309; }
    .btn-outline {
      padding: 0.5rem 0.9rem; border-radius: 8px; border: 1.5px solid #cbd5e1; background: #fff;
      color: #0f172a; font-size: 0.8rem; font-weight: 700; cursor: pointer;
      &:hover { border-color: #0284c7; color: #0284c7; background: #f0f9ff; }
    }
    .btn-save-primary {
      padding: 0.65rem 1.35rem; border-radius: 9px; border: none; background: #0284c7; color: #fff;
      font-size: 0.86rem; font-weight: 800; cursor: pointer;
      &:hover:not(:disabled) { background: #0369a1; }
      &:disabled { opacity: 0.55; cursor: not-allowed; }
    }
    .preview-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55);
      display: flex; align-items: center; justify-content: center; padding: 1.25rem; z-index: 1200;
    }
    .preview-sheet {
      background: #f1f5f9; border-radius: 14px; max-width: 780px; width: 100%; max-height: 90vh;
      overflow-y: auto; padding: 1rem; box-shadow: 0 24px 48px rgba(15, 23, 42, 0.28);
    }
    .ps-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; gap: 8px;
      strong { display: block; font-size: 0.95rem; color: #0f172a; }
      .ps-note { font-size: 0.73rem; color: #64748b; }
    }
    .btn-close-x { background: #fff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 4px 9px; cursor: pointer; font-weight: 700; }
    .a4-mock {
      background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 1.5rem;
      display: flex; flex-direction: column; gap: 1.25rem;
    }
    .mock-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; padding-bottom: 0.9rem; border-bottom: 1.5px solid #e2e8f0; }
    .mock-brand { display: flex; flex-direction: column; gap: 3px; }
    .mock-img { object-fit: contain; display: block; }
    .mock-company-name { font-size: 1.15rem; font-weight: 800; color: #0f172a; margin-top: 3px; }
    .mock-contact { font-size: 0.76rem; color: #64748b; }
    .mock-reg { font-size: 0.75rem; font-weight: 700; color: #334155; }
    .mock-doc-meta { text-align: right; }
    .mock-doc-title { font-size: 1.4rem; font-weight: 900; color: #0284c7; }
    .mock-meta-line { font-size: 0.78rem; color: #475569; }
    .mock-body { border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; }
    .mock-table-hdr { display: grid; grid-template-columns: 0.5fr 3fr 1fr 1fr 1fr; background: #0f172a; color: #fff; font-size: 0.73rem; font-weight: 700; padding: 0.45rem 0.65rem; }
    .mock-table-placeholder { padding: 1.4rem; text-align: center; font-size: 0.78rem; color: #94a3b8; }
    .mock-footer { padding-top: 0.85rem; border-top: 1px dashed #cbd5e1; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
    .mock-footer-imgs { display: flex; align-items: flex-end; gap: 1rem; flex-wrap: wrap; }
    .mock-signer-name { font-size: 0.85rem; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .mock-signer-desig { font-size: 0.74rem; color: #64748b; }
    .mock-disclaimer { width: 100%; margin-top: 6px; padding-top: 6px; border-top: 1px solid #e2e8f0; font-size: 0.73rem; font-weight: 700; color: #334155; }
    .mock-disabled-note { font-size: 0.78rem; color: #b45309; font-weight: 600; }

    @media (max-width: 1100px) { .assets-grid, .form-grid-3, .toggles-grid { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 680px) { .assets-grid, .form-grid-3, .toggles-grid { grid-template-columns: 1fr; } .field.span-2 { grid-column: span 1; } }
  `]
})
export class CompanyBrandingSettingsComponent implements OnInit {
  private brandingService = inject(CompanyBrandingService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  loading = signal<boolean>(true);
  saving = signal<boolean>(false);
  hasUnsavedChanges = signal<boolean>(false);
  lastUpdatedAt = signal<string | null>(null);
  previewMode = signal<'quotation' | 'invoice' | null>(null);

  form = {
    companyName: '',
    companyAddress: '',
    companyPhone: '',
    companyEmail: '',
    companyWebsite: '',
    ntnNumber: '',
    strnNumber: '',
    authorizedPersonName: '',
    authorizedPersonDesignation: '',
    footerDisclaimer: '',
    applyToQuotations: true,
    applyToInvoices: true,
    showHeaderLogo: true,
    showCompanyName: true,
    showCompanyContact: true,
    showFooterStamp: true,
    showAuthorizedSignature: true,
    showAuthorizedPersonName: true,
    showDesignation: true,
    showFooterDisclaimer: true
  };

  headerAsset: AssetDraft = this.makeEmptyAsset(60, 30);
  stampAsset: AssetDraft = this.makeEmptyAsset(30, 30);
  signatureAsset: AssetDraft = this.makeEmptyAsset(50, 20);

  ngOnInit(): void {
    this.loading.set(true);
    this.brandingService
      .loadMyBranding()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (p) => this.hydrateFromProfile(p),
        error: () => this.toast.error('Failed to load company branding profile.')
      });
  }

  private makeEmptyAsset(wMm: number, hMm: number): AssetDraft {
    return {
      previewDataUrl: null,
      pendingBase64: null,
      removeRequested: false,
      fileName: null,
      widthPx: null,
      heightPx: null,
      sizeBytes: null,
      displayWidthMm: wMm,
      displayHeightMm: hMm,
      maintainAspect: true,
      unit: 'mm',
      showAdvanced: false
    };
  }

  private hydrateFromProfile(p: CompanyBrandingProfile): void {
    this.form = {
      companyName: p.companyName || '',
      companyAddress: p.companyAddress || '',
      companyPhone: p.companyPhone || '',
      companyEmail: p.companyEmail || '',
      companyWebsite: p.companyWebsite || '',
      ntnNumber: p.ntnNumber || '',
      strnNumber: p.strnNumber || '',
      authorizedPersonName: p.authorizedPersonName || '',
      authorizedPersonDesignation: p.authorizedPersonDesignation || '',
      footerDisclaimer: p.footerDisclaimer || '',
      applyToQuotations: p.applyToQuotations ?? true,
      applyToInvoices: p.applyToInvoices ?? true,
      showHeaderLogo: p.showHeaderLogo ?? true,
      showCompanyName: p.showCompanyName ?? true,
      showCompanyContact: p.showCompanyContact ?? true,
      showFooterStamp: p.showFooterStamp ?? true,
      showAuthorizedSignature: p.showAuthorizedSignature ?? true,
      showAuthorizedPersonName: p.showAuthorizedPersonName ?? true,
      showDesignation: p.showDesignation ?? true,
      showFooterDisclaimer: p.showFooterDisclaimer ?? true
    };

    this.headerAsset = {
      ...this.makeEmptyAsset(p.headerLogoDisplayWidthMm || 60, p.headerLogoDisplayHeightMm || 30),
      previewDataUrl: p.headerLogoDataUrl || null,
      fileName: p.headerLogoFileName || null,
      widthPx: p.headerLogoWidthPx ?? null,
      heightPx: p.headerLogoHeightPx ?? null,
      sizeBytes: p.headerLogoSizeBytes ?? null,
      maintainAspect: p.headerLogoMaintainAspect ?? true
    };

    this.stampAsset = {
      ...this.makeEmptyAsset(p.footerStampDisplayWidthMm || 30, p.footerStampDisplayHeightMm || 30),
      previewDataUrl: p.footerStampDataUrl || null,
      fileName: p.footerStampFileName || null,
      widthPx: p.footerStampWidthPx ?? null,
      heightPx: p.footerStampHeightPx ?? null,
      sizeBytes: p.footerStampSizeBytes ?? null,
      maintainAspect: p.footerStampMaintainAspect ?? true
    };

    this.signatureAsset = {
      ...this.makeEmptyAsset(p.signatureDisplayWidthMm || 50, p.signatureDisplayHeightMm || 20),
      previewDataUrl: p.signatureDataUrl || null,
      fileName: p.signatureFileName || null,
      widthPx: p.signatureWidthPx ?? null,
      heightPx: p.signatureHeightPx ?? null,
      sizeBytes: p.signatureSizeBytes ?? null,
      maintainAspect: p.signatureMaintainAspect ?? true
    };

    this.lastUpdatedAt.set(p.updatedAt || null);
    this.hasUnsavedChanges.set(false);
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  markDirty(): void {
    this.hasUnsavedChanges.set(true);
    this.cdr.markForCheck();
  }

  onFileSelected(event: Event, slot: AssetSlot): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    if (file.type !== 'image/png' && !file.name.toLowerCase().endsWith('.png')) {
      this.toast.error('Only PNG (.png) files are supported.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.toast.error('File exceeds the 5 MB maximum limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const asset = this.getAsset(slot);
        asset.previewDataUrl = dataUrl;
        asset.pendingBase64 = dataUrl;
        asset.removeRequested = false;
        asset.fileName = file.name;
        asset.widthPx = img.naturalWidth;
        asset.heightPx = img.naturalHeight;
        asset.sizeBytes = file.size;
        this.hasUnsavedChanges.set(true);
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      };
      img.onerror = () => {
        this.toast.error('Corrupted or invalid PNG file.');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  removeAsset(slot: AssetSlot): void {
    const asset = this.getAsset(slot);
    asset.previewDataUrl = null;
    asset.pendingBase64 = null;
    asset.removeRequested = true;
    asset.fileName = null;
    asset.widthPx = null;
    asset.heightPx = null;
    asset.sizeBytes = null;
    this.hasUnsavedChanges.set(true);
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  resetAssetSize(slot: AssetSlot): void {
    const asset = this.getAsset(slot);
    if (slot === 'header') { asset.displayWidthMm = 60; asset.displayHeightMm = 30; }
    else if (slot === 'stamp') { asset.displayWidthMm = 30; asset.displayHeightMm = 30; }
    else { asset.displayWidthMm = 50; asset.displayHeightMm = 20; }
  }

  toUnit(mm: number, unit: SizeUnit): number {
    if (unit === 'cm') return Math.round((mm / 10) * 100) / 100;
    if (unit === 'px') return Math.round((mm / MM_PER_INCH) * PRINT_DPI);
    return Math.round(mm * 100) / 100;
  }

  onSizeChange(slot: AssetSlot, dim: 'w' | 'h', rawVal: number): void {
    const val = Number(rawVal);
    if (!Number.isFinite(val) || val <= 0) return;
    const asset = this.getAsset(slot);
    const mm = asset.unit === 'cm' ? val * 10 : asset.unit === 'px' ? (val / PRINT_DPI) * MM_PER_INCH : val;
    const roundedMm = Math.round(mm * 100) / 100;

    const ratio = asset.widthPx && asset.heightPx ? asset.widthPx / asset.heightPx : (asset.displayWidthMm / (asset.displayHeightMm || 1));

    if (dim === 'w') {
      asset.displayWidthMm = roundedMm;
      if (asset.maintainAspect && ratio > 0) {
        asset.displayHeightMm = Math.round((roundedMm / ratio) * 100) / 100;
      }
    } else {
      asset.displayHeightMm = roundedMm;
      if (asset.maintainAspect && ratio > 0) {
        asset.displayWidthMm = Math.round((roundedMm * ratio) * 100) / 100;
      }
    }
  }

  saveBranding(): void {
    if (this.saving()) return;
    this.saving.set(true);

    const payload: SaveCompanyBrandingRequest = {
      companyName: this.form.companyName,
      companyAddress: this.form.companyAddress,
      companyPhone: this.form.companyPhone,
      companyEmail: this.form.companyEmail,
      companyWebsite: this.form.companyWebsite,
      ntnNumber: this.form.ntnNumber,
      strnNumber: this.form.strnNumber,
      authorizedPersonName: '',
      authorizedPersonDesignation: '',
      footerDisclaimer: this.form.footerDisclaimer,

      headerLogoBase64: this.headerAsset.pendingBase64,
      headerLogoFileName: this.headerAsset.fileName,
      removeHeaderLogo: this.headerAsset.removeRequested,
      headerLogoDisplayWidthMm: this.headerAsset.displayWidthMm,
      headerLogoDisplayHeightMm: this.headerAsset.displayHeightMm,
      headerLogoMaintainAspect: this.headerAsset.maintainAspect,

      footerStampBase64: this.stampAsset.pendingBase64,
      footerStampFileName: this.stampAsset.fileName,
      removeFooterStamp: this.stampAsset.removeRequested,
      footerStampDisplayWidthMm: this.stampAsset.displayWidthMm,
      footerStampDisplayHeightMm: this.stampAsset.displayHeightMm,
      footerStampMaintainAspect: this.stampAsset.maintainAspect,

      signatureBase64: this.signatureAsset.pendingBase64,
      signatureFileName: this.signatureAsset.fileName,
      removeSignature: this.signatureAsset.removeRequested,
      signatureDisplayWidthMm: this.signatureAsset.displayWidthMm,
      signatureDisplayHeightMm: this.signatureAsset.displayHeightMm,
      signatureMaintainAspect: this.signatureAsset.maintainAspect,

      applyToQuotations: this.form.applyToQuotations,
      applyToInvoices: this.form.applyToInvoices,
      showHeaderLogo: this.form.showHeaderLogo,
      showCompanyName: this.form.showCompanyName,
      showCompanyContact: this.form.showCompanyContact,
      showFooterStamp: this.form.showFooterStamp,
      showAuthorizedSignature: this.form.showAuthorizedSignature,
      showAuthorizedPersonName: false,
      showDesignation: false,
      showFooterDisclaimer: this.form.showFooterDisclaimer
    };

    this.brandingService
      .saveMyBranding(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.hydrateFromProfile(saved);
          this.toast.success('Company branding saved and applied to your Quotations & Invoices.');
        },
        error: (err) => {
          const msg = err?.error?.detail || err?.error?.message || 'Failed to save company branding.';
          this.toast.error(msg);
        }
      });
  }

  openPreview(mode: 'quotation' | 'invoice'): void {
    this.previewMode.set(mode);
  }

  isPreviewEnabled(): boolean {
    return this.previewMode() === 'quotation' ? this.form.applyToQuotations : this.form.applyToInvoices;
  }

  contactLine(): string {
    return [this.form.companyPhone?.trim(), this.form.companyEmail?.trim(), this.form.companyWebsite?.trim()]
      .filter(Boolean)
      .join('  |  ');
  }

  regLine(): string {
    const parts: string[] = [];
    if (this.form.ntnNumber?.trim()) parts.push(`NTN: ${this.form.ntnNumber.trim()}`);
    if (this.form.strnNumber?.trim()) parts.push(`STRN: ${this.form.strnNumber.trim()}`);
    return parts.join('  |  ');
  }

  formatKb(bytes: number | null): string {
    if (!bytes) return '0 KB';
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  private getAsset(slot: AssetSlot): AssetDraft {
    if (slot === 'header') return this.headerAsset;
    if (slot === 'stamp') return this.stampAsset;
    return this.signatureAsset;
  }
}
