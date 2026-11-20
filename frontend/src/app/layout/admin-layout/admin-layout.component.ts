import { ChangeDetectionStrategy, Component, HostListener, inject, OnInit, AfterViewInit, ViewChild, ElementRef } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { HeaderComponent } from '../header/header.component';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CommonModule, RouterModule, SidebarComponent, HeaderComponent],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.scss'
})
export class AdminLayoutComponent implements OnInit, AfterViewInit {
  toastService = inject(ToastService);
  private router = inject(Router);
  private location = inject(Location);

  @ViewChild('pageContainer') pageContainer?: ElementRef<HTMLElement>;
  sidebarOpen: boolean = false;
  private navHistory: string[] = [];

  ngOnInit(): void {
    const initialUrl = this.router.url;
    if (initialUrl && !initialUrl.includes('/login')) {
      this.navHistory.push(initialUrl);
    }

    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.sidebarOpen = false;
      this.scrollToTop();
      const url: string | undefined = event?.urlAfterRedirects;
      if (url && !url.includes('/login')) {
        if (this.navHistory[this.navHistory.length - 1] !== url) {
          this.navHistory.push(url);
          if (this.navHistory.length > 50) {
            this.navHistory.shift();
          }
        }
        try {
          sessionStorage.setItem('zp_last_admin_url', url);
        } catch {}
      }
    });
  }

  @HostListener('window:keydown.escape', ['$event'])
  onEscapeKey(event: Event): void {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.defaultPrevented) return;

    // If a mobile sidebar drawer is open, close it first
    if (this.sidebarOpen) {
      this.sidebarOpen = false;
      return;
    }

    // Do not navigate away if a modal/dialog is currently open
    if (typeof document !== 'undefined') {
      const openModal = document.querySelector('.modal-backdrop, .delete-modal-backdrop, [role="dialog"]');
      if (openModal) return;

      // If typing inside an input/textarea/select, blur it first instead of leaving the page
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || active?.isContentEditable) {
        active?.blur();
        return;
      }
    }

    const currentUrl = this.router.url;
    if (!currentUrl || currentUrl === '/admin/dashboard' || currentUrl === '/admin') {
      return;
    }

    keyboardEvent.preventDefault();
    if (this.navHistory.length > 1) {
      this.navHistory.pop();
      this.location.back();
    } else {
      this.router.navigate(['/admin/dashboard']);
    }
  }

  ngAfterViewInit(): void {
    this.scrollToTop();
  }

  toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  closeSidebar(): void {
    this.sidebarOpen = false;
  }

  scrollToTop(): void {
    if (this.pageContainer?.nativeElement) {
      this.pageContainer.nativeElement.scrollTop = 0;
    }
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }
}
