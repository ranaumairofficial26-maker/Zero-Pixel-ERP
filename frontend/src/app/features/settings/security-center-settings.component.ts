import { ChangeDetectorRef, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/services/toast.service';

export interface SecurityOverviewResponse {
  metrics: {
    failedLoginsToday: number;
    currentlyLockedAccounts: number;
    activeSessionsCount: number;
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
    twoFactorEnabledCount: number;
    lastBackupAtUtc?: string | null;
    lastBackupByEmail?: string | null;
    totalBackupsCreated: number;
  };
  configuration: {
    passwordHashing: string;
    reversiblePasswordsStored: boolean;
    loginBruteForceProtection: string;
    jwtRevocation: string;
    workspaceIsolation: string;
    pngUploadProtection: string;
    securityHeaders: string;
  };
  activeSessions: Array<{
    sessionId: string;
    userId: number;
    email: string;
    fullName: string;
    role: string;
    createdAtUtc: string;
    lastActivityAtUtc: string;
    expiresAtUtc: string;
    clientIp?: string | null;
    userAgent?: string | null;
    isCurrentSession: boolean;
  }>;
  recentEvents: Array<{
    eventId: string;
    actorUserId?: number | null;
    actorEmail?: string | null;
    targetUserId?: number | null;
    targetEmail?: string | null;
    workspaceId?: number | null;
    action: string;
    timestampUtc: string;
    result: string;
    severity: string;
    correlationId?: string | null;
    clientIp?: string | null;
    description: string;
  }>;
}

@Component({
  selector: 'app-security-center-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="sc-wrap">
      <!-- 1. PERSONAL SESSION & 2FA CONTROLS (ALL AUTHENTICATED USERS) -->
      <section class="sc-card">
        <div class="sc-head">
          <div>
            <h2 class="sc-title">My Account Security, Sessions &amp; Two-Factor Authentication</h2>
            <p class="sc-sub">Manage your active login sessions across devices and configure optional TOTP Authenticator 2FA.</p>
          </div>
          <div class="sc-actions">
            <button type="button" class="btn-outline-danger" (click)="logoutAllMyDevices()" [disabled]="revokingAll()">
              {{ revokingAll() ? 'Revoking...' : 'Logout From All Devices' }}
            </button>
          </div>
        </div>

        <div class="tfa-box">
          <div class="tfa-info">
            <div class="tfa-badge-row">
              <strong>Two-Factor Authentication (TOTP Authenticator)</strong>
              <span class="status-pill" [class.on]="myTwoFactorEnabled()" [class.off]="!myTwoFactorEnabled()">
                {{ myTwoFactorEnabled() ? 'Enabled' : 'Optional (Not Enabled)' }}
              </span>
            </div>
            <p class="tfa-desc">
              Protect your account with Google Authenticator, Microsoft Authenticator, or Authy (RFC 6238 TOTP, zero SMS fees).
            </p>
          </div>

          @if (!myTwoFactorEnabled() && !pending2faSecret()) {
            <button type="button" class="btn-primary-sc" (click)="start2faSetup()">Enable 2FA</button>
          }
        </div>

        @if (pending2faSecret()) {
          <div class="tfa-setup-panel">
            <h4>Step 1: Add Secret Key in Your Authenticator App</h4>
            <p class="sc-sub">Open Google/Microsoft Authenticator &rarr; Add Account &rarr; Enter Setup Key (Time-based):</p>
            <div class="secret-code-box">{{ pending2faSecret() }}</div>
            <div class="tfa-verify-row">
              <input
                type="text"
                maxlength="6"
                class="sc-input"
                [(ngModel)]="totpVerifyCode"
                placeholder="Enter 6-digit code from app"
              />
              <button type="button" class="btn-primary-sc" (click)="confirm2faSetup()">Verify &amp; Activate</button>
              <button type="button" class="btn-cancel-sc" (click)="pending2faSecret.set(null)">Cancel</button>
            </div>
          </div>
        }

        @if (generatedRecoveryCodes().length > 0) {
          <div class="recovery-panel">
            <strong>Save Your 2FA Recovery Codes (Shown Once Only):</strong>
            <div class="recovery-grid">
              @for (c of generatedRecoveryCodes(); track c) {
                <code>{{ c }}</code>
              }
            </div>
          </div>
        }

        @if (myTwoFactorEnabled()) {
          <div class="tfa-disable-row">
            <input
              type="password"
              class="sc-input"
              [(ngModel)]="disable2faPassword"
              placeholder="Confirm current password to disable 2FA"
            />
            <button type="button" class="btn-outline-danger" (click)="disable2fa()">Disable 2FA</button>
          </div>
        }
      </section>

      <!-- 2. SUPER ADMIN ENTERPRISE SECURITY CENTER -->
      @if (isSuperAdmin) {
        <section class="sc-card">
          <div class="sc-head">
            <div>
              <h2 class="sc-title">Enterprise Security Center (Super Admin Only)</h2>
              <p class="sc-sub">
                Live brute-force login telemetry, active JWT session control, verified database backup export, and security audit log.
              </p>
            </div>
            <div class="sc-actions">
              <button type="button" class="btn-outline-sc" (click)="loadOverview()">↻ Refresh Telemetry</button>
              <button type="button" class="btn-primary-sc" (click)="downloadVerifiedBackup()" [disabled]="exportingBackup()">
                {{ exportingBackup() ? 'Exporting Backup...' : '⬇ Export Verified DB Backup' }}
              </button>
            </div>
          </div>

          @if (loadingOverview()) {
            <div class="sc-loading">Loading live security telemetry...</div>
          } @else if (overview()) {
            <!-- KPI METRICS (VERIFIED ONLY — NO FAKE SCORES) -->
            <div class="kpi-grid">
              <div class="kpi-box">
                <span class="kpi-lbl">Failed Logins Today</span>
                <strong class="kpi-val" [class.warn]="overview()!.metrics.failedLoginsToday > 0">
                  {{ overview()!.metrics.failedLoginsToday }}
                </strong>
                <span class="kpi-sub">{{ overview()!.metrics.currentlyLockedAccounts }} account(s) currently rate-limited</span>
              </div>
              <div class="kpi-box">
                <span class="kpi-lbl">Active JWT Sessions</span>
                <strong class="kpi-val">{{ overview()!.metrics.activeSessionsCount }}</strong>
                <span class="kpi-sub">Across {{ overview()!.metrics.activeUsers }} active user account(s)</span>
              </div>
              <div class="kpi-box">
                <span class="kpi-lbl">Blocked / Inactive Users</span>
                <strong class="kpi-val">{{ overview()!.metrics.blockedUsers }}</strong>
                <span class="kpi-sub">Total registered: {{ overview()!.metrics.totalUsers }}</span>
              </div>
              <div class="kpi-box">
                <span class="kpi-lbl">Accounts with 2FA</span>
                <strong class="kpi-val">{{ overview()!.metrics.twoFactorEnabledCount }}</strong>
                <span class="kpi-sub">Optional RFC 6238 TOTP</span>
              </div>
              <div class="kpi-box">
                <span class="kpi-lbl">Last Verified Backup</span>
                <strong class="kpi-val sm">
                  {{ overview()!.metrics.lastBackupAtUtc ? (overview()!.metrics.lastBackupAtUtc | date:'short') : 'None in session' }}
                </strong>
                <span class="kpi-sub">Total exported: {{ overview()!.metrics.totalBackupsCreated }}</span>
              </div>
            </div>

            <!-- VERIFIED SECURITY CONFIGURATION -->
            <div class="sc-subblock">
              <h3 class="sub-title">Verified Security Controls Configuration</h3>
              <div class="cfg-grid">
                <div class="cfg-item"><strong>Password Hashing:</strong> {{ overview()!.configuration.passwordHashing }}</div>
                <div class="cfg-item">
                  <strong>Reversible Passwords Stored:</strong>
                  <span [style.color]="overview()!.configuration.reversiblePasswordsStored ? '#b91c1c' : '#15803d'" style="font-weight:800;">
                    {{ overview()!.configuration.reversiblePasswordsStored ? 'Yes (Action Required)' : 'None (0 Plaintext/Reversible Passwords)' }}
                  </span>
                </div>
                <div class="cfg-item"><strong>Login Protection:</strong> {{ overview()!.configuration.loginBruteForceProtection }}</div>
                <div class="cfg-item"><strong>Session Revocation:</strong> {{ overview()!.configuration.jwtRevocation }}</div>
                <div class="cfg-item"><strong>Workspace Isolation:</strong> {{ overview()!.configuration.workspaceIsolation }}</div>
                <div class="cfg-item"><strong>Upload Protection:</strong> {{ overview()!.configuration.pngUploadProtection }}</div>
              </div>
            </div>

            <!-- ACTIVE SESSIONS TABLE -->
            <div class="sc-subblock">
              <h3 class="sub-title">Active Sessions ({{ overview()!.activeSessions.length }})</h3>
              <div class="table-wrap">
                <table class="sc-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>IP Address</th>
                      <th>Issued (UTC)</th>
                      <th>Last Activity</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (s of overview()!.activeSessions; track s.sessionId) {
                      <tr>
                        <td>
                          <strong>{{ s.fullName }}</strong>
                          <div class="muted-xs">{{ s.email }}</div>
                        </td>
                        <td><span class="role-tag">{{ s.role }}</span></td>
                        <td class="mono-xs">{{ s.clientIp || 'local' }}</td>
                        <td class="muted-xs">{{ s.createdAtUtc | date:'short' }}</td>
                        <td class="muted-xs">{{ s.lastActivityAtUtc | date:'shortTime' }}</td>
                        <td>
                          @if (s.isCurrentSession) {
                            <span class="curr-tag">Current Session</span>
                          } @else {
                            <button type="button" class="btn-revoke-xs" (click)="revokeSession(s.sessionId)">Revoke</button>
                          }
                        </td>
                      </tr>
                    } @empty {
                      <tr><td colspan="6" class="empty-cell">No active tracked sessions in memory.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- SECURITY ACTIVITY LOG -->
            <div class="sc-subblock">
              <div class="sub-head-row">
                <h3 class="sub-title">Security Activity Log ({{ overview()!.recentEvents.length }})</h3>
                <select class="sc-input sm" [(ngModel)]="severityFilter" (change)="loadOverview()">
                  <option value="all">All Severities</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Info">Info</option>
                </select>
              </div>
              <div class="table-wrap">
                <table class="sc-table">
                  <thead>
                    <tr>
                      <th>Time (UTC)</th>
                      <th>Action</th>
                      <th>Severity</th>
                      <th>Actor / Target</th>
                      <th>Result</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (ev of overview()!.recentEvents; track ev.eventId) {
                      <tr>
                        <td class="muted-xs">{{ ev.timestampUtc | date:'dd MMM HH:mm:ss' }}</td>
                        <td class="mono-xs"><strong>{{ ev.action }}</strong></td>
                        <td>
                          <span class="sev-badge" [attr.data-sev]="ev.severity.toLowerCase()">{{ ev.severity }}</span>
                        </td>
                        <td class="muted-xs">{{ ev.actorEmail || ev.targetEmail || 'system' }}</td>
                        <td class="muted-xs">{{ ev.result }}</td>
                        <td>{{ ev.description }}</td>
                      </tr>
                    } @empty {
                      <tr><td colspan="6" class="empty-cell">No security events recorded yet.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        </section>
      }
    </div>
  `,
  styles: [`
    .sc-wrap { display: flex; flex-direction: column; gap: 1.25rem; }
    .sc-card {
      background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;
      padding: 1.35rem 1.5rem; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
      display: flex; flex-direction: column; gap: 1.15rem;
    }
    .sc-head { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem; padding-bottom: 0.9rem; border-bottom: 1px solid #e2e8f0; }
    .sc-title { margin: 0; font-size: 1.1rem; font-weight: 800; color: #0f172a; }
    .sc-sub { margin: 4px 0 0; font-size: 0.82rem; color: #64748b; }
    .sc-actions { display: flex; gap: 0.55rem; flex-wrap: wrap; }
    .tfa-box { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; padding: 0.95rem 1.1rem; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0; }
    .tfa-badge-row { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; strong { font-size: 0.9rem; color: #0f172a; } }
    .tfa-desc { margin: 4px 0 0; font-size: 0.78rem; color: #64748b; }
    .status-pill { font-size: 0.72rem; font-weight: 800; padding: 2px 9px; border-radius: 999px;
      &.on { background: #dcfce7; color: #166534; }
      &.off { background: #f1f5f9; color: #475569; }
    }
    .tfa-setup-panel { padding: 1rem; border-radius: 12px; background: #f0f9ff; border: 1px solid #bae6fd; display: flex; flex-direction: column; gap: 0.65rem; h4 { margin: 0; font-size: 0.9rem; color: #0369a1; } }
    .secret-code-box { font-family: monospace; font-size: 1rem; font-weight: 800; letter-spacing: 0.08em; padding: 0.6rem 0.9rem; background: #fff; border: 1px dashed #0284c7; border-radius: 8px; color: #0f172a; width: fit-content; }
    .tfa-verify-row, .tfa-disable-row { display: flex; gap: 0.55rem; align-items: center; flex-wrap: wrap; }
    .recovery-panel { padding: 0.9rem 1rem; border-radius: 10px; background: #fffbeb; border: 1px solid #fde68a; font-size: 0.8rem; color: #92400e; }
    .recovery-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.45rem; margin-top: 0.5rem; code { background: #fff; padding: 4px 8px; border-radius: 6px; border: 1px solid #fcd34d; font-weight: 700; text-align: center; } }
    .sc-input { padding: 0.5rem 0.75rem; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 0.83rem; &.sm { padding: 0.35rem 0.6rem; font-size: 0.78rem; } }
    .btn-primary-sc { padding: 0.52rem 1rem; border-radius: 8px; border: none; background: #0284c7; color: #fff; font-size: 0.81rem; font-weight: 700; cursor: pointer; &:hover:not(:disabled) { background: #0369a1; } }
    .btn-outline-sc { padding: 0.5rem 0.9rem; border-radius: 8px; border: 1.5px solid #cbd5e1; background: #fff; color: #0f172a; font-size: 0.8rem; font-weight: 700; cursor: pointer; }
    .btn-outline-danger { padding: 0.5rem 0.9rem; border-radius: 8px; border: 1px solid #fecaca; background: #fef2f2; color: #b91c1c; font-size: 0.8rem; font-weight: 700; cursor: pointer; }
    .btn-cancel-sc { padding: 0.5rem 0.85rem; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; color: #475569; font-size: 0.8rem; font-weight: 700; cursor: pointer; }
    .kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.75rem; }
    .kpi-box { padding: 0.85rem 1rem; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 3px; }
    .kpi-lbl { font-size: 0.71rem; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .kpi-val { font-size: 1.4rem; font-weight: 900; color: #0f172a; &.warn { color: #b91c1c; } &.sm { font-size: 0.95rem; } }
    .kpi-sub { font-size: 0.71rem; color: #64748b; }
    .sc-subblock { display: flex; flex-direction: column; gap: 0.6rem; }
    .sub-head-row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .sub-title { margin: 0; font-size: 0.88rem; font-weight: 800; color: #0369a1; text-transform: uppercase; letter-spacing: 0.03em; }
    .cfg-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.55rem; }
    .cfg-item { padding: 0.6rem 0.8rem; border-radius: 9px; background: #f8fafc; border: 1px solid #e2e8f0; font-size: 0.79rem; color: #334155; }
    .table-wrap { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px; }
    .sc-table { width: 100%; border-collapse: collapse; font-size: 0.8rem;
      th { background: #f8fafc; text-align: left; padding: 0.55rem 0.75rem; font-size: 0.72rem; text-transform: uppercase; color: #475569; border-bottom: 1px solid #e2e8f0; }
      td { padding: 0.55rem 0.75rem; border-bottom: 1px solid #f1f5f9; color: #0f172a; }
    }
    .muted-xs { font-size: 0.73rem; color: #64748b; }
    .mono-xs { font-family: monospace; font-size: 0.75rem; }
    .role-tag { font-size: 0.7rem; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: #e0f2fe; color: #0369a1; }
    .curr-tag { font-size: 0.71rem; font-weight: 700; color: #15803d; }
    .btn-revoke-xs { padding: 3px 9px; border-radius: 6px; border: 1px solid #fecaca; background: #fef2f2; color: #b91c1c; font-size: 0.72rem; font-weight: 700; cursor: pointer; }
    .sev-badge { font-size: 0.69rem; font-weight: 800; padding: 2px 8px; border-radius: 999px; background: #f1f5f9; color: #334155;
      &[data-sev="high"], &[data-sev="critical"] { background: #fee2e2; color: #b91c1c; }
      &[data-sev="medium"] { background: #fef3c7; color: #b45309; }
    }
    .empty-cell { text-align: center; color: #94a3b8; padding: 1.2rem !important; }
    @media (max-width: 1024px) { .kpi-grid { grid-template-columns: repeat(2, 1fr); } .cfg-grid { grid-template-columns: 1fr; } }
  `]
})
export class SecurityCenterSettingsComponent implements OnInit {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  myTwoFactorEnabled = signal<boolean>(false);
  pending2faSecret = signal<string | null>(null);
  generatedRecoveryCodes = signal<string[]>([]);
  totpVerifyCode = '';
  disable2faPassword = '';
  revokingAll = signal<boolean>(false);

  loadingOverview = signal<boolean>(false);
  exportingBackup = signal<boolean>(false);
  overview = signal<SecurityOverviewResponse | null>(null);
  severityFilter = 'all';

  get isSuperAdmin(): boolean {
    return this.authService.isAdmin();
  }

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api/admin/security';
    }
    return `${environment.apiUrl || 'http://localhost:5282/api'}/admin/security`;
  }

  private get authUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api/auth';
    }
    return `${environment.apiUrl || 'http://localhost:5282/api'}/auth`;
  }

  ngOnInit(): void {
    this.loadMyStatus();
    if (this.isSuperAdmin) {
      this.loadOverview();
    }
  }

  loadMyStatus(): void {
    this.http.get<any>(`${this.baseUrl}/my-status`).subscribe({
      next: (res) => {
        this.myTwoFactorEnabled.set(!!res?.twoFactorEnabled);
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  loadOverview(): void {
    if (!this.isSuperAdmin) return;
    this.loadingOverview.set(true);
    this.http
      .get<SecurityOverviewResponse>(`${this.baseUrl}/overview?severity=${this.severityFilter}&limit=100`)
      .pipe(finalize(() => this.loadingOverview.set(false)))
      .subscribe({
        next: (res) => {
          this.overview.set(res);
          this.cdr.markForCheck();
        },
        error: () => this.toast.error('Failed to load security telemetry.')
      });
  }

  start2faSetup(): void {
    this.http.post<any>(`${this.baseUrl}/2fa/setup`, {}).subscribe({
      next: (res) => {
        this.pending2faSecret.set(res.secretBase32);
        this.totpVerifyCode = '';
        this.cdr.markForCheck();
      },
      error: () => this.toast.error('Could not initialize 2FA setup.')
    });
  }

  confirm2faSetup(): void {
    if (!this.totpVerifyCode.trim()) return;
    this.http.post<any>(`${this.baseUrl}/2fa/confirm`, { code: this.totpVerifyCode.trim() }).subscribe({
      next: (res) => {
        this.myTwoFactorEnabled.set(true);
        this.pending2faSecret.set(null);
        this.generatedRecoveryCodes.set(res.recoveryCodes || []);
        this.toast.success('Two-Factor Authentication enabled!');
        if (this.isSuperAdmin) this.loadOverview();
      },
      error: (err) => this.toast.error(err?.error?.detail || 'Invalid authenticator code.')
    });
  }

  disable2fa(): void {
    if (!this.disable2faPassword) {
      this.toast.error('Enter your current password to disable 2FA.');
      return;
    }
    this.http.post<any>(`${this.baseUrl}/2fa/disable`, { currentPassword: this.disable2faPassword }).subscribe({
      next: () => {
        this.myTwoFactorEnabled.set(false);
        this.generatedRecoveryCodes.set([]);
        this.disable2faPassword = '';
        this.toast.success('Two-Factor Authentication disabled.');
        if (this.isSuperAdmin) this.loadOverview();
      },
      error: (err) => this.toast.error(err?.error?.detail || 'Failed to disable 2FA.')
    });
  }

  logoutAllMyDevices(): void {
    this.revokingAll.set(true);
    this.http
      .post<any>(`${this.authUrl}/logout-all`, {})
      .pipe(finalize(() => this.revokingAll.set(false)))
      .subscribe({
        next: () => {
          this.toast.success('All active sessions revoked. Please sign in again.');
          this.authService.logout();
        },
        error: () => this.toast.error('Failed to revoke sessions.')
      });
  }

  revokeSession(sessionId: string): void {
    this.http.post<any>(`${this.baseUrl}/sessions/${sessionId}/revoke`, {}).subscribe({
      next: () => {
        this.toast.success('Session revoked.');
        this.loadOverview();
      },
      error: () => this.toast.error('Failed to revoke session.')
    });
  }

  downloadVerifiedBackup(): void {
    if (this.exportingBackup()) return;
    this.exportingBackup.set(true);
    this.http
      .get(`${this.baseUrl}/backup/export`, { responseType: 'blob' })
      .pipe(finalize(() => this.exportingBackup.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `ZeroPixelERP_VerifiedBackup_${new Date().toISOString().slice(0, 10)}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          this.toast.success('Verified database snapshot backup downloaded.');
          this.loadOverview();
        },
        error: () => this.toast.error('Failed to export database backup.')
      });
  }
}
