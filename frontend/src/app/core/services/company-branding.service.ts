import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CompanyBrandingProfile {
  userId: number;
  hasSavedProfile: boolean;
  companyName?: string | null;
  companyAddress?: string | null;
  companyPhone?: string | null;
  companyEmail?: string | null;
  companyWebsite?: string | null;
  ntnNumber?: string | null;
  strnNumber?: string | null;
  authorizedPersonName?: string | null;
  authorizedPersonDesignation?: string | null;
  footerDisclaimer?: string | null;

  headerLogoDataUrl?: string | null;
  headerLogoFileName?: string | null;
  headerLogoWidthPx?: number | null;
  headerLogoHeightPx?: number | null;
  headerLogoSizeBytes?: number | null;
  headerLogoDisplayWidthMm: number;
  headerLogoDisplayHeightMm: number;
  headerLogoMaintainAspect: boolean;

  footerStampDataUrl?: string | null;
  footerStampFileName?: string | null;
  footerStampWidthPx?: number | null;
  footerStampHeightPx?: number | null;
  footerStampSizeBytes?: number | null;
  footerStampDisplayWidthMm: number;
  footerStampDisplayHeightMm: number;
  footerStampMaintainAspect: boolean;

  signatureDataUrl?: string | null;
  signatureFileName?: string | null;
  signatureWidthPx?: number | null;
  signatureHeightPx?: number | null;
  signatureSizeBytes?: number | null;
  signatureDisplayWidthMm: number;
  signatureDisplayHeightMm: number;
  signatureMaintainAspect: boolean;

  applyToQuotations: boolean;
  applyToInvoices: boolean;
  showHeaderLogo: boolean;
  showCompanyName: boolean;
  showCompanyContact: boolean;
  showFooterStamp: boolean;
  showAuthorizedSignature: boolean;
  showAuthorizedPersonName: boolean;
  showDesignation: boolean;
  showFooterDisclaimer: boolean;
  updatedAt?: string | null;
}

export interface SaveCompanyBrandingRequest {
  companyName?: string | null;
  companyAddress?: string | null;
  companyPhone?: string | null;
  companyEmail?: string | null;
  companyWebsite?: string | null;
  ntnNumber?: string | null;
  strnNumber?: string | null;
  authorizedPersonName?: string | null;
  authorizedPersonDesignation?: string | null;
  footerDisclaimer?: string | null;

  headerLogoBase64?: string | null;
  headerLogoFileName?: string | null;
  removeHeaderLogo?: boolean;
  headerLogoDisplayWidthMm?: number;
  headerLogoDisplayHeightMm?: number;
  headerLogoMaintainAspect?: boolean;

  footerStampBase64?: string | null;
  footerStampFileName?: string | null;
  removeFooterStamp?: boolean;
  footerStampDisplayWidthMm?: number;
  footerStampDisplayHeightMm?: number;
  footerStampMaintainAspect?: boolean;

  signatureBase64?: string | null;
  signatureFileName?: string | null;
  removeSignature?: boolean;
  signatureDisplayWidthMm?: number;
  signatureDisplayHeightMm?: number;
  signatureMaintainAspect?: boolean;

  applyToQuotations: boolean;
  applyToInvoices: boolean;
  showHeaderLogo: boolean;
  showCompanyName: boolean;
  showCompanyContact: boolean;
  showFooterStamp: boolean;
  showAuthorizedSignature: boolean;
  showAuthorizedPersonName: boolean;
  showDesignation: boolean;
  showFooterDisclaimer: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class CompanyBrandingService {
  private http = inject(HttpClient);

  branding = signal<CompanyBrandingProfile | null>(null);
  loading = signal<boolean>(false);

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api/company-branding';
    }
    return `${environment.apiUrl || 'http://localhost:5282/api'}/company-branding`;
  }

  loadMyBranding(): Observable<CompanyBrandingProfile> {
    this.loading.set(true);
    return this.http.get<CompanyBrandingProfile>(`${this.baseUrl}/me?_t=${Date.now()}`).pipe(
      tap({
        next: (profile) => {
          this.branding.set(profile);
          this.loading.set(false);
        },
        error: () => this.loading.set(false)
      })
    );
  }

  getBrandingByUser(userId: number): Observable<CompanyBrandingProfile> {
    return this.http.get<CompanyBrandingProfile>(`${this.baseUrl}/by-user/${userId}?_t=${Date.now()}`);
  }

  saveMyBranding(payload: SaveCompanyBrandingRequest): Observable<CompanyBrandingProfile> {
    return this.http.put<CompanyBrandingProfile>(`${this.baseUrl}/me`, payload).pipe(
      tap((updated) => {
        this.branding.set(updated);
      })
    );
  }

  reset(): void {
    this.branding.set(null);
    this.loading.set(false);
  }
}
