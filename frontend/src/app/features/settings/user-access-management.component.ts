import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/services/toast.service';
import {
  ERP_MODULES,
  ErpModuleDefinition,
  ErpModuleKey,
  FINANCE_PRESET_MODULES,
  ManagedUser,
  PRINTING_PRESET_MODULES
} from '../../core/auth/auth.model';

interface EditableUserRow extends ManagedUser {
  draftModules: Set<string>;
  draftActive: boolean;
  draftScope: string;
  dirty: boolean;
  saving: boolean;
  showPasswordReset: boolean;
  resetPasswordValue: string;
  showAssignedPassword: boolean;
}

@Component({
  selector: 'app-user-access-management',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="uam-section">
      <div class="uam-head">
        <div>
          <h2 class="uam-title">Users &amp; Module Access Control</h2>
          <p class="uam-sub">Create department logins (Accounts &amp; Finance, Printing, etc.) and tick/untick any module checkbox to grant or restrict access.</p>
        </div>

        <div class="uam-head-actions">
          <button type="button" class="btn-preset fin" (click)="openCreateWithPreset('finance')">
            + Accounts &amp; Finance User
          </button>
          <button type="button" class="btn-preset prt" (click)="openCreateWithPreset('printing')">
            + Printing User
          </button>
        </div>
      </div>
      <div class="uam-create-card">
        <h3>Printing to Invoice Assignment</h3>
        <p>Choose which Invoice user receives work from each Printing user.</p>
        <div class="create-actions">
          <select class="uam-input" [(ngModel)]="selectedPrintingUserId">
            <option [ngValue]="0">Select Printing user</option>
            @for (u of users(); track u.id) {
              @if (u.isActive && u.allowedModules.includes('production')) {
                <option [ngValue]="u.id">{{ u.fullName }}</option>
              }
            }
          </select>
          <select class="uam-input" [(ngModel)]="selectedInvoiceUserId">
            <option [ngValue]="0">Select Invoice user</option>
            @for (u of users(); track u.id) {
              @if (u.isActive && u.allowedModules.includes('invoices')) {
                <option [ngValue]="u.id">{{ u.fullName }}</option>
              }
            }
          </select>
          <button type="button" class="btn-primary" (click)="savePrintingInvoiceLink()">Connect</button>
        </div>
        @for (link of printingInvoiceLinks; track link.printingUserId) {
          <div class="cred-strip">
            <strong>{{ link.printingUserName }} → {{ link.invoiceUserName }}</strong>
            <button type="button" class="link-btn danger" (click)="removePrintingInvoiceLink(link.printingUserId)">Remove</button>
          </div>
        }
      </div>

      <!-- CREATE NEW USER FORM -->
      @if (showCreateForm()) {
        <div class="uam-create-card">
          <div class="create-head">
            <h3>Create New User Account</h3>
            <button type="button" class="btn-close" (click)="showCreateForm.set(false)">✕</button>
          </div>

          <div class="create-grid">
            <div class="field">
              <label>Full Name *</label>
              <input type="text" class="uam-input" [(ngModel)]="newUser.fullName" placeholder="e.g. Accounts Officer" />
            </div>
            <div class="field">
              <label>Login Email *</label>
              <input type="email" class="uam-input" [(ngModel)]="newUser.email" placeholder="e.g. accounts@zeropixel.pk" />
            </div>
            <div class="field">
              <label>Password (min 8 chars) *</label>
              <input type="text" class="uam-input" [(ngModel)]="newUser.password" placeholder="e.g. Finance@123" />
            </div>
            <div class="field">
              <label>Department / Role Label *</label>
              <input type="text" class="uam-input" [(ngModel)]="newUser.role" placeholder="Accounts & Finance / Printing" />
            </div>
          </div>

          <div class="modules-box">
            <div class="modules-box-head">
              <span class="mb-title">Allowed Modules (Tick checkboxes to grant access)</span>
              <div class="mini-presets">
                <button type="button" class="mini-pill" (click)="applyCreatePreset('finance')">Accounts &amp; Finance Preset</button>
                <button type="button" class="mini-pill" (click)="applyCreatePreset('printing')">Printing Preset</button>
                <button type="button" class="mini-pill" (click)="applyCreatePreset('all')">Select All</button>
                <button type="button" class="mini-pill" (click)="applyCreatePreset('none')">Clear</button>
              </div>
            </div>

            <div class="checkbox-grid">
              @for (mod of allModules; track mod.key) {
                <label class="mod-check" [class.checked]="newUserModules.has(mod.key)">
                  <input
                    type="checkbox"
                    [checked]="newUserModules.has(mod.key)"
                    (change)="toggleNewUserModule(mod.key, $any($event.target).checked)"
                  />
                  <div class="mc-text">
                    <strong>{{ mod.label }}</strong>
                    <span>{{ mod.description }}</span>
                  </div>
                </label>
              }
            </div>
          </div>

          @if (createError()) {
            <div class="uam-error">{{ createError() }}</div>
          }

          <div class="create-actions">
            <button type="button" class="btn-outline" (click)="showCreateForm.set(false)" [disabled]="creating()">Cancel</button>
            <button type="button" class="btn-primary" (click)="submitCreateUser()" [disabled]="creating()">
              {{ creating() ? 'Creating User...' : 'Create User Account' }}
            </button>
          </div>
        </div>
      }

      <!-- USERS LIST -->
      @if (loading()) {
        <div class="uam-loading">Loading user accounts...</div>
      } @else {
        <div class="users-list">
          @for (u of users(); track u.id) {
            <div class="user-card" [class.inactive]="!u.draftActive">
              <div class="user-top">
                <div class="user-id">
                  <div class="u-avatar" [class.admin]="isAdminRole(u.role)">{{ getInitials(u.fullName) }}</div>
                  <div>
                    <div class="u-name-row">
                      <strong>{{ u.fullName }}</strong>
                      <span class="u-role" [class.admin]="isAdminRole(u.role)">{{ u.role }}</span>
                      <span class="u-status" [class.off]="!u.draftActive">{{ u.draftActive ? 'Active' : 'Inactive' }}</span>
                    </div>
                    <span class="u-email">{{ u.email }}</span>
                  </div>
                </div>

                @if (!isAdminRole(u.role)) {
                  <div class="user-top-actions">
                    <button type="button" class="mini-pill" (click)="applyRowPreset(u, 'finance')">Finance Preset</button>
                    <button type="button" class="mini-pill" (click)="applyRowPreset(u, 'printing')">Printing Preset</button>
                    <button type="button" class="mini-pill" (click)="applyRowPreset(u, 'all')">All</button>
                  </div>
                }
              </div>

              @if (isAdminRole(u.role)) {
                <div class="admin-full-badge">
                  ✓ Master Administrator — Full access to all modules &amp; User Management.
                </div>
              } @else {
                <!-- Admin-Visible Saved Login Credentials Box -->
                <div class="cred-strip">
                  <div class="cred-item">
                    <span class="cred-lbl">Login Email</span>
                    <strong class="cred-val">{{ u.email }}</strong>
                  </div>
                  <div class="cred-item">
                    <span class="cred-lbl">Password</span>
                    <div class="cred-pwd-row">
                      <strong class="cred-val mono">
                        @if (u.assignedPassword) {
                          {{ u.showAssignedPassword ? u.assignedPassword : '•••••••• (One-Time Reset)' }}
                        } @else {
                          <span class="muted">Existing password cannot be recovered · Use Reset Password</span>
                        }
                      </strong>
                      @if (u.assignedPassword) {
                        <button
                          type="button"
                          class="mini-pill"
                          (click)="u.showAssignedPassword = !u.showAssignedPassword">
                          {{ u.showAssignedPassword ? '🙈 Hide' : '👁 Show' }}
                        </button>
                      }
                    </div>
                  </div>
                  <div class="cred-item">
                    <span class="cred-lbl">Created / Modules</span>
                    <strong class="cred-val">{{ u.createdAt | date:'dd MMM yyyy' }} · {{ u.draftModules.size }} Module(s)</strong>
                  </div>
                  <button type="button" class="btn-copy-creds" (click)="copyUserCredentials(u)">
                    📋 Copy Login Details
                  </button>
                </div>

                <div class="checkbox-grid compact">
                  @for (mod of allModules; track mod.key) {
                    <label class="mod-check compact" [class.checked]="u.draftModules.has(mod.key)">
                      <input
                        type="checkbox"
                        [checked]="u.draftModules.has(mod.key)"
                        (change)="toggleRowModule(u, mod.key, $any($event.target).checked)"
                      />
                      <span class="mc-lbl">{{ mod.label }}</span>
                    </label>
                  }
                </div>

                @if (u.showPasswordReset) {
                  <div class="pwd-reset-bar">
                    <input
                      type="text"
                      class="uam-input"
                      [(ngModel)]="u.resetPasswordValue"
                      placeholder="Enter strong password (8+ chars, Upper+Lower+Digit+Symbol)"
                    />
                    <button type="button" class="btn-primary sm" (click)="saveUserChanges(u)" [disabled]="u.saving">
                      Update Password
                    </button>
                    <button type="button" class="btn-outline sm" (click)="u.showPasswordReset = false; u.resetPasswordValue = ''">
                      Cancel
                    </button>
                  </div>
                }

                <div class="user-footer">
                  <div class="uf-left">
                    <label class="active-switch">
                      <input type="checkbox" [checked]="u.draftActive" (change)="toggleRowActive(u, $any($event.target).checked)" />
                      <span>Account Active</span>
                    </label>
                    <button type="button" class="link-btn" (click)="u.showPasswordReset = !u.showPasswordReset">
                      🔑 Reset Password
                    </button>
                    <button type="button" class="link-btn danger" (click)="deleteUser(u)" [disabled]="u.saving">
                      🗑 Delete
                    </button>
                  </div>

                  <button
                    type="button"
                    class="btn-primary sm"
                    [disabled]="u.saving || (!u.dirty && !u.resetPasswordValue)"
                    (click)="saveUserChanges(u)"
                  >
                    {{ u.saving ? 'Saving...' : 'Save Module Permissions' }}
                  </button>
                </div>
              }
            </div>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    .uam-section {
      margin-top: 1.5rem;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 1.35rem 1.5rem;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
    }

    .uam-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 1rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid #e2e8f0;
    }

    .uam-title {
      margin: 0;
      font-size: 1.15rem;
      font-weight: 800;
      color: #0f172a;
    }

    .uam-sub {
      margin: 4px 0 0;
      font-size: 0.84rem;
      color: #64748b;
    }

    .uam-head-actions {
      display: flex;
      gap: 0.6rem;
      flex-wrap: wrap;
    }

    .btn-preset {
      padding: 0.55rem 0.95rem;
      border-radius: 9px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      border: none;
      color: #ffffff;
      transition: all 0.15s ease;
      &.fin { background: #0284c7; &:hover { background: #0369a1; } }
      &.prt { background: #0f172a; &:hover { background: #1e293b; } }
    }

    .uam-create-card {
      background: #f8fafc;
      border: 1.5px solid #bae6fd;
      border-radius: 12px;
      padding: 1.15rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .create-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      h3 { margin: 0; font-size: 0.98rem; font-weight: 800; color: #0369a1; }
    }

    .btn-close {
      background: transparent;
      border: none;
      font-size: 1.05rem;
      color: #64748b;
      cursor: pointer;
      padding: 2px 6px;
      &:hover { color: #0f172a; }
    }

    .create-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.75rem;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      label {
        font-size: 0.72rem;
        font-weight: 700;
        color: #475569;
        text-transform: uppercase;
      }
    }

    .uam-input {
      padding: 0.5rem 0.72rem;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.84rem;
      color: #0f172a;
      background: #ffffff;
      outline: none;
      &:focus { border-color: #0284c7; }
    }

    .modules-box {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }

    .modules-box-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
      .mb-title { font-size: 0.8rem; font-weight: 800; color: #0f172a; }
    }

    .mini-presets {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
    }

    .mini-pill {
      padding: 3px 9px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.72rem;
      font-weight: 700;
      cursor: pointer;
      &:hover { border-color: #0284c7; color: #0284c7; background: #f0f9ff; }
    }

    .checkbox-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.55rem;
      &.compact {
        grid-template-columns: repeat(5, minmax(0, 1fr));
      }
    }

    .mod-check {
      display: flex;
      align-items: flex-start;
      gap: 0.55rem;
      padding: 0.6rem 0.75rem;
      background: #ffffff;
      border: 1.5px solid #e2e8f0;
      border-radius: 9px;
      cursor: pointer;
      transition: all 0.12s ease;
      input[type="checkbox"] {
        margin-top: 2px;
        width: 15px;
        height: 15px;
        accent-color: #0284c7;
        cursor: pointer;
      }
      &.checked {
        border-color: #38bdf8;
        background: #f0f9ff;
      }
      &.compact {
        align-items: center;
        padding: 0.45rem 0.65rem;
        input[type="checkbox"] { margin-top: 0; }
      }
    }

    .mc-text {
      display: flex;
      flex-direction: column;
      gap: 1px;
      strong { font-size: 0.8rem; color: #0f172a; }
      span { font-size: 0.71rem; color: #64748b; line-height: 1.3; }
    }

    .mc-lbl {
      font-size: 0.76rem;
      font-weight: 700;
      color: #0f172a;
    }

    .uam-error {
      padding: 0.55rem 0.8rem;
      border-radius: 8px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      font-size: 0.8rem;
      font-weight: 600;
    }

    .create-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.6rem;
    }

    .uam-loading {
      text-align: center;
      padding: 1.25rem;
      color: #64748b;
      font-size: 0.85rem;
    }

    .users-list {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }

    .user-card {
      border: 1.5px solid #e2e8f0;
      border-radius: 12px;
      padding: 1rem 1.1rem;
      display: flex;
      flex-direction: column;
      gap: 0.8rem;
      background: #ffffff;
      &.inactive { opacity: 0.75; background: #f8fafc; }
    }

    .user-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.75rem;
    }

    .user-id {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .u-avatar {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      background: #e0f2fe;
      color: #0369a1;
      font-weight: 800;
      font-size: 0.84rem;
      display: flex;
      align-items: center;
      justify-content: center;
      &.admin { background: #0f172a; color: #ffffff; }
    }

    .u-name-row {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
      strong { font-size: 0.92rem; color: #0f172a; }
    }

    .u-role {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      background: #e0f2fe;
      color: #0369a1;
      &.admin { background: #ede9fe; color: #6d28d9; }
    }

    .u-status {
      font-size: 0.69rem;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      background: #dcfce7;
      color: #15803d;
      &.off { background: #fee2e2; color: #b91c1c; }
    }

    .u-email {
      font-size: 0.78rem;
      color: #64748b;
    }

    .user-top-actions {
      display: flex;
      gap: 0.35rem;
      flex-wrap: wrap;
    }

    .admin-full-badge {
      padding: 0.55rem 0.85rem;
      border-radius: 8px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      color: #166534;
      font-size: 0.8rem;
      font-weight: 600;
    }

    .cred-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.75rem 1.25rem;
      padding: 0.7rem 0.9rem;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 9px;
    }

    .cred-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .cred-lbl {
      font-size: 0.67rem;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .cred-val {
      font-size: 0.82rem;
      color: #0f172a;
      &.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
      .muted { color: #94a3b8; font-weight: 500; font-family: inherit; }
    }

    .cred-pwd-row {
      display: flex;
      align-items: center;
      gap: 0.45rem;
    }

    .btn-copy-creds {
      padding: 0.42rem 0.8rem;
      border-radius: 7px;
      border: 1px solid #0284c7;
      background: #e0f2fe;
      color: #0369a1;
      font-size: 0.76rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      &:hover { background: #bae6fd; }
    }

    .pwd-reset-bar {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      align-items: center;
      padding: 0.6rem 0.75rem;
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 8px;
      .uam-input { flex: 1; min-width: 200px; }
    }

    .user-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.6rem;
      padding-top: 0.65rem;
      border-top: 1px solid #f1f5f9;
    }

    .uf-left {
      display: flex;
      align-items: center;
      gap: 0.9rem;
      flex-wrap: wrap;
    }

    .active-switch {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.78rem;
      font-weight: 700;
      color: #334155;
      cursor: pointer;
      input { accent-color: #16a34a; cursor: pointer; }
    }

    .link-btn {
      background: transparent;
      border: none;
      font-size: 0.78rem;
      font-weight: 700;
      color: #0284c7;
      cursor: pointer;
      padding: 2px 4px;
      &:hover { text-decoration: underline; }
      &.danger { color: #dc2626; }
    }

    .btn-primary, .btn-outline {
      padding: 0.52rem 1rem;
      border-radius: 8px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      &:disabled { opacity: 0.5; cursor: not-allowed; }
      &.sm { padding: 0.42rem 0.85rem; font-size: 0.78rem; }
    }

    .btn-primary {
      background: #0284c7;
      color: #ffffff;
      border: 1px solid #0284c7;
      &:hover:not(:disabled) { background: #0369a1; }
    }

    .btn-outline {
      background: #ffffff;
      color: #0f172a;
      border: 1.5px solid #cbd5e1;
      &:hover:not(:disabled) { border-color: #0284c7; color: #0284c7; }
    }

    @media (max-width: 1100px) {
      .create-grid { grid-template-columns: repeat(2, 1fr); }
      .checkbox-grid.compact { grid-template-columns: repeat(3, 1fr); }
    }

    @media (max-width: 680px) {
      .create-grid, .checkbox-grid, .checkbox-grid.compact { grid-template-columns: 1fr; }
    }
  `]
})
export class UserAccessManagementComponent implements OnInit {
  private authService = inject(AuthService);
  private toast = inject(ToastService);
  private http = inject(HttpClient);
  private get handoffUrl(): string {
    const local = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
    return `${local ? 'http://localhost:5282/api' : environment.apiUrl}/printing-invoice-handoffs`;
  }
  printingInvoiceLinks: Array<{ printingUserId: number; printingUserName: string; invoiceUserId: number; invoiceUserName: string }> = [];
  selectedPrintingUserId = 0;
  selectedInvoiceUserId = 0;
  private readonly visiblePasswordsKey = 'zeropixel_admin_visible_user_passwords';

  allModules: ErpModuleDefinition[] = ERP_MODULES;
  users = signal<EditableUserRow[]>([]);
  loading = signal<boolean>(false);

  showCreateForm = signal<boolean>(false);
  creating = signal<boolean>(false);
  createError = signal<string | null>(null);

  newUser = {
    fullName: '',
    email: '',
    password: '',
    role: 'Accounts & Finance',
    recordScope: 'Own'
  };
  newUserModules = new Set<string>(FINANCE_PRESET_MODULES);

  ngOnInit(): void {
    this.loadUsers();
    this.loadPrintingInvoiceLinks();
  }

  loadPrintingInvoiceLinks(): void {
    this.http.get<typeof this.printingInvoiceLinks>(`${this.handoffUrl}/links`).subscribe({
      next: links => this.printingInvoiceLinks = links,
      error: () => this.toast.error('Unable to load Printing to Invoice assignments.')
    });
  }

  savePrintingInvoiceLink(): void {
    if (!this.selectedPrintingUserId || !this.selectedInvoiceUserId) {
      this.toast.error('Select both users.');
      return;
    }
    this.http.put(`${this.handoffUrl}/links`, {
      printingUserId: this.selectedPrintingUserId,
      invoiceUserId: this.selectedInvoiceUserId
    }).subscribe({
      next: () => {
        this.toast.success('Printing to Invoice assignment saved.');
        this.loadPrintingInvoiceLinks();
      },
      error: err => this.toast.error(err?.error?.message || 'Unable to save assignment.')
    });
  }

  removePrintingInvoiceLink(printingUserId: number): void {
    this.http.delete(`${this.handoffUrl}/links/${printingUserId}`).subscribe({
      next: () => this.loadPrintingInvoiceLinks(),
      error: () => this.toast.error('Unable to remove assignment.')
    });
  }

  loadUsers(): void {
    this.loading.set(true);
    this.authService
      .getManagedUsers()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => {
          const visiblePasswords = this.getVisiblePasswords();
          const rows: EditableUserRow[] = (list || []).map(u => ({
            ...u,
            assignedPassword: visiblePasswords[String(u.id)] || null,
            draftModules: new Set<string>(u.allowedModules || []),
            draftActive: u.isActive,
            draftScope: u.recordScope || 'Own',
            dirty: false,
            saving: false,
            showPasswordReset: false,
            resetPasswordValue: '',
            showAssignedPassword: !!visiblePasswords[String(u.id)]
          }));
          this.users.set(rows);
        },
        error: () => {
          this.toast.error('Failed to load user accounts.');
        }
      });
  }

  openCreateWithPreset(preset: 'finance' | 'printing'): void {
    this.createError.set(null);
    if (preset === 'finance') {
      this.newUser = {
        fullName: 'Accounts & Finance',
        email: '',
        password: '',
        role: 'Accounts & Finance',
        recordScope: 'Own'
      };
      this.newUserModules = new Set<string>(FINANCE_PRESET_MODULES);
    } else {
      this.newUser = {
        fullName: 'Printing Operations',
        email: '',
        password: '',
        role: 'Printing',
        recordScope: 'Own'
      };
      this.newUserModules = new Set<string>(PRINTING_PRESET_MODULES);
    }
    this.showCreateForm.set(true);
  }

  applyCreatePreset(preset: 'finance' | 'printing' | 'all' | 'none'): void {
    if (preset === 'finance') {
      this.newUserModules = new Set<string>(FINANCE_PRESET_MODULES);
    } else if (preset === 'printing') {
      this.newUserModules = new Set<string>(PRINTING_PRESET_MODULES);
    } else if (preset === 'all') {
      this.newUserModules = new Set<string>(this.allModules.map(m => m.key));
    } else {
      this.newUserModules = new Set<string>();
    }
  }

  toggleNewUserModule(key: ErpModuleKey, checked: boolean): void {
    if (checked) this.newUserModules.add(key);
    else this.newUserModules.delete(key);
  }

  submitCreateUser(): void {
    this.createError.set(null);
    const fullName = this.newUser.fullName.trim();
    const email = this.newUser.email.trim().toLowerCase();
    const password = this.newUser.password;
    const role = this.newUser.role.trim() || 'Staff';
    const allowedModules = Array.from(this.newUserModules);

    if (fullName.length < 2) {
      this.createError.set('Full Name is required (at least 2 characters).');
      return;
    }
    if (!email || !email.includes('@')) {
      this.createError.set('Please enter a valid Login Email.');
      return;
    }
    if (!password || password.length < 8) {
      this.createError.set('Password must be at least 8 characters long (include uppercase, lowercase, number, and symbol).');
      return;
    }
    if (allowedModules.length === 0) {
      this.createError.set('Please tick at least one module checkbox.');
      return;
    }

    this.creating.set(true);
    this.authService
      .createManagedUser({
        fullName,
        email,
        password,
        role,
        isActive: true,
        allowedModules,
        recordScope: this.newUser.recordScope || 'Own'
      })
      .pipe(finalize(() => this.creating.set(false)))
      .subscribe({
        next: (created) => {
          this.rememberVisiblePassword(created.id, password);
          const createdRow: EditableUserRow = {
            ...created,
            assignedPassword: password,
            draftModules: new Set<string>(created.allowedModules || allowedModules),
            draftActive: created.isActive,
            draftScope: created.recordScope || 'Own',
            dirty: false,
            saving: false,
            showPasswordReset: false,
            resetPasswordValue: '',
            showAssignedPassword: true
          };
          this.users.update(users => [createdRow, ...users]);
          this.toast.success(`User "${created.fullName}" (${created.email}) created successfully.`);
          this.showCreateForm.set(false);
          this.newUser = {
            fullName: '',
            email: '',
            password: '',
            role: 'Accounts & Finance',
            recordScope: 'Own'
          };
        },
        error: (err) => {
          const msg = err?.error?.detail || err?.error?.message || 'Failed to create user.';
          this.createError.set(msg);
          this.toast.error(msg);
        }
      });
  }

  toggleRowModule(u: EditableUserRow, key: string, checked: boolean): void {
    if (checked) u.draftModules.add(key);
    else u.draftModules.delete(key);
    u.dirty = true;
  }

  applyRowPreset(u: EditableUserRow, preset: 'finance' | 'printing' | 'all'): void {
    if (preset === 'finance') u.draftModules = new Set<string>(FINANCE_PRESET_MODULES);
    else if (preset === 'printing') u.draftModules = new Set<string>(PRINTING_PRESET_MODULES);
    else u.draftModules = new Set<string>(this.allModules.map(m => m.key));
    u.dirty = true;
  }

  toggleRowActive(u: EditableUserRow, active: boolean): void {
    u.draftActive = active;
    u.dirty = true;
  }

  saveUserChanges(u: EditableUserRow): void {
    const allowedModules = Array.from(u.draftModules);
    if (allowedModules.length === 0) {
      this.toast.error('Please keep at least one module checked.');
      return;
    }
    if (u.resetPasswordValue && u.resetPasswordValue.length < 8) {
      this.toast.error('New password must be at least 8 characters (uppercase, lowercase, number, and symbol).');
      return;
    }

    const oneTimeResetPwd = u.resetPasswordValue ? u.resetPasswordValue : null;
    u.saving = true;
    this.authService
      .updateManagedUser(u.id, {
        isActive: u.draftActive,
        allowedModules,
        recordScope: 'Own',
        newPassword: u.resetPasswordValue ? u.resetPasswordValue : undefined
      })
      .pipe(finalize(() => (u.saving = false)))
      .subscribe({
        next: (updated) => {
          u.allowedModules = updated.allowedModules;
          u.draftModules = new Set<string>(updated.allowedModules);
          u.recordScope = updated.recordScope || 'Own';
          u.draftScope = updated.recordScope || 'Own';
          u.assignedPassword = oneTimeResetPwd; // In-memory one-time display only; never stored/returned by backend
          u.showAssignedPassword = !!oneTimeResetPwd;
          if (oneTimeResetPwd) {
            this.rememberVisiblePassword(u.id, oneTimeResetPwd);
          }
          u.isActive = updated.isActive;
          u.draftActive = updated.isActive;
          u.dirty = false;
          u.showPasswordReset = false;
          u.resetPasswordValue = '';
          this.toast.success(`Permissions updated for ${updated.fullName}.`);
        },
        error: (err) => {
          const msg = err?.error?.detail || err?.error?.message || 'Failed to update user.';
          this.toast.error(msg);
        }
      });
  }

  deleteUser(u: EditableUserRow): void {
    if (!confirm(`Delete user "${u.fullName}" (${u.email})? They will no longer be able to log in.`)) {
      return;
    }
    u.saving = true;
    this.authService
      .deleteManagedUser(u.id)
      .pipe(finalize(() => (u.saving = false)))
      .subscribe({
        next: () => {
          this.forgetVisiblePassword(u.id);
          this.users.set(this.users().filter(x => x.id !== u.id));
          this.toast.success(`User "${u.fullName}" deleted.`);
        },
        error: (err) => {
          const msg = err?.error?.detail || err?.error?.message || 'Failed to delete user.';
          this.toast.error(msg);
        }
      });
  }

  copyUserCredentials(u: EditableUserRow): void {
    const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';
    const moduleLabels = this.allModules
      .filter(m => u.draftModules.has(m.key))
      .map(m => m.label)
      .join(', ');

    const text = [
      `ZeroPixel ERP — Login Details`,
      `Name: ${u.fullName}`,
      `Department / Role: ${u.role}`,
      `Login URL: ${loginUrl}`,
      `Email: ${u.email}`,
      `Password: ${u.assignedPassword || '(Use Reset Password to view)'}`,
      `Allowed Modules: ${moduleLabels}`
    ].join('\n');

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => this.toast.success(`Login details for ${u.fullName} copied! Ready to share.`),
        () => this.toast.error('Unable to copy to clipboard.')
      );
    }
  }

  private getVisiblePasswords(): Record<string, string> {
    if (typeof sessionStorage === 'undefined') return {};
    try {
      const stored = sessionStorage.getItem(this.visiblePasswordsKey);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  }

  private rememberVisiblePassword(userId: number, password: string): void {
    if (typeof sessionStorage === 'undefined' || !password) return;
    const passwords = this.getVisiblePasswords();
    passwords[String(userId)] = password;
    sessionStorage.setItem(this.visiblePasswordsKey, JSON.stringify(passwords));
  }

  private forgetVisiblePassword(userId: number): void {
    if (typeof sessionStorage === 'undefined') return;
    const passwords = this.getVisiblePasswords();
    delete passwords[String(userId)];
    sessionStorage.setItem(this.visiblePasswordsKey, JSON.stringify(passwords));
  }

  isAdminRole(role: string): boolean {
    return (role || '').trim().toLowerCase() === 'admin';
  }

  getInitials(name: string): string {
    if (!name) return 'US';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
}
