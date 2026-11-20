import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ActivityNotificationService,
  ActivityNotification,
  ActivityActionType
} from '../../core/services/activity-notification.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-activity-notifications',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="notif-page">
      <header class="notif-header">
        <div>
          <h1 class="notif-title">Activity &amp; Notifications</h1>
          <p class="notif-subtitle">
            Live record of every action performed across ZeroPixel ERP — User, Time, and Details.
          </p>
        </div>

        <div class="notif-header-actions">
          <button
            type="button"
            class="btn-outline"
            (click)="markAllRead()"
            [disabled]="unreadCount() === 0"
          >
            Mark All Read ({{ unreadCount() }})
          </button>
          <button
            type="button"
            class="btn-danger-outline"
            (click)="clearAll()"
            [disabled]="allNotifications().length === 0"
          >
            Clear Log
          </button>
        </div>
      </header>

      <!-- Filters Bar -->
      <section class="notif-filters">
        <input
          type="text"
          class="notif-search"
          [ngModel]="searchTerm()"
          (ngModelChange)="searchTerm.set($event)"
          placeholder="Search by user, invoice #, customer, supplier, job card, or action..."
        />

        <select
          class="notif-select"
          [ngModel]="selectedModule()"
          (ngModelChange)="selectedModule.set($event)"
        >
          <option value="ALL">All Modules</option>
          <option *ngFor="let mod of availableModules()" [value]="mod">{{ mod }}</option>
        </select>

        <select
          class="notif-select"
          [ngModel]="selectedAction()"
          (ngModelChange)="selectedAction.set($event)"
        >
          <option value="ALL">All Actions</option>
          <option value="Created">Created</option>
          <option value="Updated">Updated</option>
          <option value="Paid">Paid</option>
          <option value="Reversed">Reversed</option>
          <option value="Deleted">Deleted</option>
          <option value="Login">Login</option>
        </select>
      </section>

      <!-- Empty State -->
      <div class="notif-empty" *ngIf="filteredNotifications().length === 0">
        <div class="empty-icon">🔔</div>
        <h3>No Activity Notifications Yet</h3>
        <p>
          As soon as any user creates, edits, marks paid, reverses, or deletes records in the ERP,
          it will appear here with user name and exact timestamp.
        </p>
      </div>

      <!-- Notification Feed -->
      <div class="notif-list" *ngIf="filteredNotifications().length > 0">
        <div
          class="notif-card"
          *ngFor="let item of filteredNotifications()"
          [class.unread]="!item.read"
          (click)="markRead(item)"
        >
          <div class="notif-badge-icon" [ngClass]="'act-' + item.action.toLowerCase()">
            {{ getActionIcon(item.action) }}
          </div>

          <div class="notif-body">
            <div class="notif-top-row">
              <div class="notif-title-group">
                <span class="unread-dot" *ngIf="!item.read" title="Unread"></span>
                <strong class="item-title">{{ item.title }}</strong>
                <span class="pill-module">{{ item.module }}</span>
                <span class="pill-action" [ngClass]="'pill-' + item.action.toLowerCase()">
                  {{ item.action }}
                </span>
              </div>
              <span class="notif-time" [title]="formatFullTime(item.timestamp)">
                {{ formatRelativeTime(item.timestamp) }}
              </span>
            </div>

            <div class="notif-details" *ngIf="item.details">
              {{ item.details }}
            </div>

            <div class="notif-meta">
              <span class="meta-user">
                👤 <strong>{{ item.userName }}</strong>
                <span class="meta-email" *ngIf="item.userEmail && item.userEmail !== item.userName">
                  ({{ item.userEmail }})
                </span>
              </span>
              <span class="meta-sep">•</span>
              <span class="meta-clock">🕒 {{ formatFullTime(item.timestamp) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Styled Clear Confirmation Modal -->
      <div class="clear-modal-backdrop" *ngIf="showClearModal()" (click)="closeClearModal()">
        <div class="clear-modal-card" (click)="$event.stopPropagation()">
          <div class="clear-modal-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
              <path d="M10 11v6"></path>
              <path d="M14 11v6"></path>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
            </svg>
          </div>
          <h3 class="clear-modal-title">Clear All Notifications?</h3>
          <p class="clear-modal-desc">
            You are about to remove <strong>{{ allNotifications().length }}</strong> activity
            {{ allNotifications().length === 1 ? 'notification' : 'notifications' }} from this log.
            This action cannot be undone.
          </p>
          <div class="clear-modal-actions">
            <button type="button" class="btn-modal-cancel" (click)="closeClearModal()">
              Cancel
            </button>
            <button type="button" class="btn-modal-confirm" (click)="confirmClearAll()">
              Yes, Clear All
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .notif-page {
      padding: 1.5rem 2rem;
      max-width: 1120px;
      margin: 0 auto;
    }

    .notif-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1.25rem;
    }

    .notif-title {
      font-size: 1.55rem;
      font-weight: 800;
      color: #0f172a;
      margin: 0;
    }

    .notif-subtitle {
      margin: 0.25rem 0 0;
      font-size: 0.875rem;
      color: #64748b;
    }

    .notif-header-actions {
      display: flex;
      gap: 0.6rem;
      flex-wrap: wrap;
    }

    .btn-outline,
    .btn-danger-outline {
      padding: 0.5rem 0.95rem;
      border-radius: 8px;
      font-size: 0.825rem;
      font-weight: 700;
      cursor: pointer;
      background: #ffffff;
      transition: all 0.15s ease;

      &:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
    }

    .btn-outline {
      border: 1.5px solid #cbd5e1;
      color: #0f172a;
      &:hover:not(:disabled) {
        border-color: #0284c7;
        color: #0284c7;
      }
    }

    .btn-danger-outline {
      border: 1.5px solid #fecdd3;
      color: #be123c;
      &:hover:not(:disabled) {
        background: #fff1f2;
        border-color: #fda4af;
      }
    }

    .notif-filters {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
      margin-bottom: 1.25rem;
      background: #ffffff;
      padding: 0.85rem;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
    }

    .notif-search {
      flex: 1;
      min-width: 240px;
      padding: 0.55rem 0.85rem;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.86rem;
      outline: none;

      &:focus {
        border-color: #0284c7;
        box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.14);
      }
    }

    .notif-select {
      padding: 0.55rem 0.85rem;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.85rem;
      background: #ffffff;
      color: #0f172a;
      min-width: 155px;
    }

    .notif-empty {
      background: #ffffff;
      border: 1px dashed #cbd5e1;
      border-radius: 14px;
      padding: 3rem 1.5rem;
      text-align: center;
      color: #64748b;

      .empty-icon {
        font-size: 2.25rem;
        margin-bottom: 0.5rem;
      }

      h3 {
        margin: 0 0 0.35rem;
        color: #0f172a;
        font-size: 1.05rem;
      }

      p {
        margin: 0;
        font-size: 0.875rem;
      }
    }

    .notif-list {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }

    .notif-card {
      display: flex;
      align-items: flex-start;
      gap: 0.9rem;
      padding: 0.95rem 1.15rem;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      cursor: pointer;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;

      &:hover {
        border-color: #94a3b8;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);
      }

      &.unread {
        background: #f0f9ff;
        border-color: #bae6fd;
      }
    }

    .notif-badge-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1rem;
      flex-shrink: 0;
      font-weight: 700;

      &.act-created { background: #dcfce7; color: #15803d; }
      &.act-updated { background: #dbeafe; color: #1d4ed8; }
      &.act-paid { background: #d1fae5; color: #047857; }
      &.act-reversed { background: #fef3c7; color: #b45309; }
      &.act-deleted { background: #ffe4e6; color: #be123c; }
      &.act-login { background: #e0e7ff; color: #4338ca; }
      &.act-other { background: #f1f5f9; color: #475569; }
    }

    .notif-body {
      flex: 1;
      min-width: 0;
    }

    .notif-top-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .notif-title-group {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .unread-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #0284c7;
      display: inline-block;
    }

    .item-title {
      font-size: 0.94rem;
      color: #0f172a;
    }

    .pill-module {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      background: #f1f5f9;
      color: #334155;
      border: 1px solid #e2e8f0;
    }

    .pill-action {
      font-size: 0.68rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      padding: 2px 7px;
      border-radius: 6px;

      &.pill-created { background: #dcfce7; color: #15803d; }
      &.pill-updated { background: #dbeafe; color: #1d4ed8; }
      &.pill-paid { background: #d1fae5; color: #047857; }
      &.pill-reversed { background: #fef3c7; color: #b45309; }
      &.pill-deleted { background: #ffe4e6; color: #be123c; }
      &.pill-login { background: #e0e7ff; color: #4338ca; }
      &.pill-other { background: #f1f5f9; color: #475569; }
    }

    .notif-time {
      font-size: 0.78rem;
      font-weight: 600;
      color: #64748b;
      white-space: nowrap;
    }

    .notif-details {
      margin-top: 0.3rem;
      font-size: 0.86rem;
      color: #334155;
      font-weight: 500;
      word-break: break-word;
    }

    .notif-meta {
      margin-top: 0.4rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      font-size: 0.78rem;
      color: #64748b;

      strong {
        color: #1e293b;
      }

      .meta-email {
        color: #94a3b8;
      }
    }

    /* Styled Clear Confirmation Modal */
    .clear-modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1050;
      background: rgba(15, 23, 42, 0.52);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
      animation: fadeInBackdrop 0.16s ease-out;
    }

    .clear-modal-card {
      width: 100%;
      max-width: 410px;
      background: #ffffff;
      border-radius: 16px;
      padding: 1.75rem 1.5rem 1.4rem;
      box-shadow: 0 24px 48px rgba(15, 23, 42, 0.22);
      border: 1px solid #e2e8f0;
      text-align: center;
      animation: popInModal 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .clear-modal-icon {
      width: 56px;
      height: 56px;
      margin: 0 auto 1rem;
      border-radius: 14px;
      background: #fff1f2;
      color: #e11d48;
      border: 1.5px solid #fecdd3;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .clear-modal-title {
      margin: 0 0 0.45rem;
      font-size: 1.15rem;
      font-weight: 800;
      color: #0f172a;
    }

    .clear-modal-desc {
      margin: 0 0 1.4rem;
      font-size: 0.875rem;
      line-height: 1.55;
      color: #475569;

      strong {
        color: #0f172a;
      }
    }

    .clear-modal-actions {
      display: flex;
      gap: 0.65rem;
      justify-content: center;
    }

    .btn-modal-cancel,
    .btn-modal-confirm {
      flex: 1;
      padding: 0.65rem 1rem;
      border-radius: 10px;
      font-size: 0.875rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .btn-modal-cancel {
      background: #f8fafc;
      color: #334155;
      border: 1.5px solid #cbd5e1;

      &:hover {
        background: #f1f5f9;
        border-color: #94a3b8;
      }
    }

    .btn-modal-confirm {
      background: linear-gradient(135deg, #e11d48 0%, #be123c 100%);
      color: #ffffff;
      border: none;
      box-shadow: 0 4px 12px rgba(225, 29, 72, 0.28);

      &:hover {
        filter: brightness(1.05);
        transform: translateY(-1px);
      }
    }

    @keyframes fadeInBackdrop {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes popInModal {
      from { opacity: 0; transform: scale(0.94) translateY(8px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
  `]
})
export class ActivityNotificationsComponent {
  private activityService = inject(ActivityNotificationService);
  private toast = inject(ToastService);

  allNotifications = this.activityService.notifications;
  unreadCount = this.activityService.unreadCount;

  searchTerm = signal<string>('');
  selectedModule = signal<string>('ALL');
  selectedAction = signal<string>('ALL');
  showClearModal = signal<boolean>(false);

  availableModules = computed(() => {
    const set = new Set<string>();
    for (const n of this.allNotifications()) {
      if (n.module) set.add(n.module);
    }
    return Array.from(set).sort();
  });

  filteredNotifications = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const mod = this.selectedModule();
    const act = this.selectedAction();

    return this.allNotifications().filter(n => {
      if (mod !== 'ALL' && n.module !== mod) return false;
      if (act !== 'ALL' && n.action !== act) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.details.toLowerCase().includes(q) ||
        n.userName.toLowerCase().includes(q) ||
        n.userEmail.toLowerCase().includes(q) ||
        n.module.toLowerCase().includes(q)
      );
    });
  });

  markRead(item: ActivityNotification): void {
    if (!item.read) {
      this.activityService.markRead(item.id);
    }
  }

  markAllRead(): void {
    this.activityService.markAllRead();
  }

  clearAll(): void {
    this.showClearModal.set(true);
  }

  closeClearModal(): void {
    this.showClearModal.set(false);
  }

  confirmClearAll(): void {
    this.activityService.clearAll();
    this.showClearModal.set(false);
    this.toast.success('Activity notifications log cleared.');
  }

  getActionIcon(action: ActivityActionType): string {
    switch (action) {
      case 'Created': return '+';
      case 'Updated': return '✎';
      case 'Paid': return '✓';
      case 'Reversed': return '↺';
      case 'Deleted': return '✕';
      case 'Login': return '→';
      default: return '•';
    }
  }

  formatFullTime(iso: string): string {
    try {
      const d = new Date(iso);
      return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      });
    } catch {
      return iso;
    }
  }

  formatRelativeTime(iso: string): string {
    try {
      const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
      if (diffSec < 60) return 'Just now';
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
      if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
      return `${Math.floor(diffSec / 86400)}d ago`;
    } catch {
      return '';
    }
  }
}
