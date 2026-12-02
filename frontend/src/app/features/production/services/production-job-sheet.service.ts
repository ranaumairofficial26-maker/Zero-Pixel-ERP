import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface ProductionJobSheet {
  id?: number;
  jobCardNumber: string;
  jobDate: string;
  customerName: string;
  jobName: string;
  quantity: number;
  paperSize?: string;
  paperType?: string;
  gsm?: number | null;

  printingSheetSize?: string;
  printingColors?: string;
  printingSide?: string;
  printingMethod?: string;
  printingMethodOther?: string;
  printingMachine?: string;
  printingOperator?: string;
  printingStartDate?: string | null;
  printingCompletionDate?: string | null;

  lamination?: string;
  laminationOther?: string;
  dieCutting?: string;
  binding?: string;
  bindingOther?: string;
  uvCoating?: string;
  packing?: string;
  packingInstructions?: string;

  specialInstructions?: string;
  productionSupervisor?: string;
  authorizedBy?: string;
  costSnapshotJson?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductionProcessRate {
  id: number;
  process: string;
  optionKey: string;
  optionLabel: string;
  price: number;
  currency: string;
  pricingUnit: string;
  minimumCharge: number;
  effectiveDate: string;
  rateSource: string;
  lastUpdated: string;
  isActive: boolean;
  displayOrder: number;
}

export interface UpdateProductionProcessRateRequest {
  price: number;
  pricingUnit?: string;
  minimumCharge: number;
  rateSource?: string;
  isActive: boolean;
}

export interface CreateDieBlockMakingRateRequest {
  optionLabel: string;
  price: number;
  pricingUnit: string;
}

export interface CreateBindingRateRequest {
  optionLabel: string;
  price: number;
  pricingUnit: string;
}

export interface PaperCardPrice {
  materialId: number;
  materialName: string;
  ratePerKg: number;
  updatedAt: string;
}

export interface PrintingMachinePrice {
  id: number;
  machineName: string;
  ratePerPlate: number;
  updatedAt: string;
}

export interface CalculateJobSheetCostRequest {
  quantity: number;
  paperSize?: string;
  paperType?: string;
  gsm?: number | null;
  wastagePercent?: number | null;

  printingSheetSize?: string;
  sheetLengthInches?: number | null;
  sheetWidthInches?: number | null;
  printingColors?: string;
  plateType?: string;
  printingColorType?: string;
  customInkNames?: string;
  printingSide?: string;
  printingMethod?: string;
  printingMethodOther?: string;
  customMethodRate?: number | null;
  customMethodSetup?: number | null;
  printingMachine?: string;
  customMachinePrintRate?: number | null;
  customMachinePlateRate?: number | null;
  customMachineSetup?: number | null;
  includeOperatorLabour?: boolean;
  operatorShifts?: number | null;
  rushSurcharge?: number | null;

  lamination?: string;
  laminationOther?: string;
  laminationSides?: string;
  customLaminationRate?: number | null;

  dieCutting?: string;
  dieToolRequired?: boolean;
  dieToolCost?: number | null;
  dieCuttingQuantity?: number | null;
  dieWastage?: number | null;
  customDieRate?: number | null;

  binding?: string;
  bindingOther?: string;
  bindingQuantity?: number | null;
  customBindingRate?: number | null;
  bindingSetupCost?: number | null;

  uvCoating?: string;
  uvCoatedAreaSqFt?: number | null;
  uvCoatedSides?: number | null;
  uvSetupCharge?: number | null;
  customUvRate?: number | null;

  packing?: string;
  packingUnitsCount?: number | null;
  customPackingRate?: number | null;
  deliveryCharges?: number | null;

  overheadAmount: number;
  profitPercent: number;
  taxPercent: number;
  discountAmount: number;
}

export interface CalculatedStageResult {
  key: string;
  label: string;
  detail: string;
  autoCost: number;
}

export interface CalculateJobSheetCostResponse {
  requiredPlates: number;
  sheetAreaSqFt: number;
  stages: CalculatedStageResult[];
  totalProductionCost: number;
  costPerPiece: number;
  profitAmount: number;
  taxAmount: number;
  estimatedSellingPrice: number;
  sellingPricePerPiece: number;
}

@Injectable({
  providedIn: 'root'
})
export class ProductionJobSheetService {
  private http = inject(HttpClient);

  private get baseUrl(): string {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5282/api';
    }
    return environment.apiUrl || 'http://localhost:5282/api';
  }

  private get apiUrl(): string {
    return `${this.baseUrl}/production-job-sheets`;
  }

  getAll(search?: string): Observable<ProductionJobSheet[]> {
    let params = new HttpParams();
    if (search?.trim()) {
      params = params.set('search', search.trim());
    }
    return this.http.get<ProductionJobSheet[]>(this.apiUrl, { params }).pipe(timeout(15000));
  }

  getById(id: number): Observable<ProductionJobSheet> {
    return this.http.get<ProductionJobSheet>(`${this.apiUrl}/${id}`).pipe(timeout(15000));
  }

  save(data: ProductionJobSheet, id?: number): Observable<ProductionJobSheet> {
    if (id && id > 0) {
      return this.http.put<ProductionJobSheet>(`${this.apiUrl}/${id}`, data).pipe(timeout(15000));
    }
    return this.http.post<ProductionJobSheet>(this.apiUrl, data).pipe(timeout(15000));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`).pipe(timeout(15000));
  }

  getProcessRates(includeInactive: boolean = false): Observable<ProductionProcessRate[]> {
    const params = includeInactive ? new HttpParams().set('includeInactive', 'true') : undefined;
    return this.http.get<ProductionProcessRate[]>(`${this.apiUrl}/rates`, { params }).pipe(timeout(15000));
  }

  updateProcessRate(id: number, payload: UpdateProductionProcessRateRequest): Observable<ProductionProcessRate> {
    return this.http.put<ProductionProcessRate>(`${this.apiUrl}/rates/${id}`, payload).pipe(timeout(15000));
  }

  createDieBlockMakingRate(payload: CreateDieBlockMakingRateRequest): Observable<ProductionProcessRate> {
    return this.http.post<ProductionProcessRate>(`${this.apiUrl}/die-block-making-rates`, payload).pipe(timeout(15000));
  }

  removeDieBlockMakingRate(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/die-block-making-rates/${id}`).pipe(timeout(15000));
  }

  createBindingRate(payload: CreateBindingRateRequest): Observable<ProductionProcessRate> {
    return this.http.post<ProductionProcessRate>(`${this.apiUrl}/binding-rates`, payload).pipe(timeout(15000));
  }

  removeBindingRate(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/binding-rates/${id}`).pipe(timeout(15000));
  }

  getPaperCardPrices(): Observable<PaperCardPrice[]> {
    return this.http.get<PaperCardPrice[]>(`${this.apiUrl}/paper-card-prices`).pipe(timeout(15000));
  }

  updatePaperCardPrice(materialId: number, ratePerKg: number): Observable<PaperCardPrice> {
    return this.http.put<PaperCardPrice>(`${this.apiUrl}/paper-card-prices/${materialId}`, { ratePerKg }).pipe(timeout(15000));
  }

  createPaperCardPrice(materialName: string, ratePerKg: number): Observable<PaperCardPrice> {
    return this.http.post<PaperCardPrice>(`${this.apiUrl}/paper-card-prices`, { materialName, ratePerKg }).pipe(timeout(15000));
  }

  removePaperCardPrice(materialId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/paper-card-prices/${materialId}`).pipe(timeout(15000));
  }

  getPrintingMachinePrices(): Observable<PrintingMachinePrice[]> {
    return this.http.get<PrintingMachinePrice[]>(`${this.apiUrl}/printing-machine-prices`).pipe(timeout(15000));
  }

  updatePrintingMachinePrice(id: number, ratePerPlate: number): Observable<PrintingMachinePrice> {
    return this.http.put<PrintingMachinePrice>(`${this.apiUrl}/printing-machine-prices/${id}`, { ratePerPlate }).pipe(timeout(15000));
  }

  createPrintingMachinePrice(machineName: string, ratePerPlate: number): Observable<PrintingMachinePrice> {
    return this.http.post<PrintingMachinePrice>(`${this.apiUrl}/printing-machine-prices`, { machineName, ratePerPlate }).pipe(timeout(15000));
  }

  removePrintingMachinePrice(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/printing-machine-prices/${id}`).pipe(timeout(15000));
  }

  calculateJobCost(request: CalculateJobSheetCostRequest): Observable<CalculateJobSheetCostResponse> {
    return this.http.post<CalculateJobSheetCostResponse>(`${this.apiUrl}/calculate-cost`, request).pipe(timeout(15000));
  }
}
