export type ServiceKey =
  | "Visa"
  | "Hotel"
  | "Ticket"
  | "Haramain"
  | "Vehicle"
  | "LA / City Tour"
  | "LA B2B";

export const SERVICE_KEYS = [
  "Visa",
  "Hotel",
  "Ticket",
  "Haramain",
  "Vehicle",
  "LA / City Tour",
  "LA B2B",
] as const;

export interface QuantityField {
  key: string;
  label: string;
  unit: string;
  min: number;
  step: number;
}

export interface ServiceFormula {
  label: string;
  formulaText: string;
  quantityFields: QuantityField[];
  sellLabel: string;
  costLabel: string;
  compute: (
    quantities: Record<string, number>,
    sellRate: number,
    costRate: number
  ) => { sell: number; hpp: number };
}

// ---------------------------------------------------------------------------
// FORMULA HPP VISA ALL-IN ARMADA
// ---------------------------------------------------------------------------
export function visaArmadaPerPax(
  fullGroup: number,
  pax: number,
  chargeSeat: number,
  hppVisaOnly: number
): number {
  if (pax <= 0) return 0;
  const emptySeats = Math.max(0, fullGroup - pax);
  const emptySeatChargeTotal = emptySeats * chargeSeat;
  const chargePerPax = emptySeatChargeTotal / pax;
  return chargePerPax + hppVisaOnly;
}

// ---------------------------------------------------------------------------
// DATE UTILITY HELPER
// ---------------------------------------------------------------------------
export function addDays(dateStr: string, days: number): string {
  try {
    const d = new Date(`${dateStr}T12:00:00`);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  } catch {
    return dateStr;
  }
}

// ---------------------------------------------------------------------------
// MATRIX FORMULA 7 PRODUK TAMIMA
// ---------------------------------------------------------------------------
export const SERVICE_FORMULAS: Record<ServiceKey, ServiceFormula> = {
  Visa: {
    label: "Visa",
    formulaText: "Pax × Rate (Atau All-In Armada Formula)",
    quantityFields: [{ key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 }],
    sellLabel: "Harga Jual / Pax",
    costLabel: "HPP Dasar / Pax",
    compute: (q, sellRate, costRate) => ({
      sell: (q.pax || 0) * sellRate,
      hpp: (q.pax || 0) * costRate,
    }),
  },
  Hotel: {
    label: "Hotel",
    formulaText: "Jumlah Kamar × Jumlah Malam × Rate / Kamar / Malam",
    quantityFields: [
      { key: "rooms", label: "Jumlah Kamar", unit: "kamar", min: 1, step: 1 },
      { key: "nights", label: "Jumlah Malam", unit: "malam", min: 1, step: 1 },
    ],
    sellLabel: "Harga Jual / Kamar / Malam",
    costLabel: "HPP / Kamar / Malam",
    compute: (q, sellRate, costRate) => {
      const multiplier = (q.rooms || 0) * (q.nights || 0);
      return { sell: multiplier * sellRate, hpp: multiplier * costRate };
    },
  },
  Ticket: {
    label: "Tiket Pesawat",
    formulaText: "Jumlah Penumpang (Pax) × Rate / Pax",
    quantityFields: [{ key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 }],
    sellLabel: "Harga Jual Tiket / Pax",
    costLabel: "HPP Tiket / Pax",
    compute: (q, sellRate, costRate) => ({
      sell: (q.pax || 0) * sellRate,
      hpp: (q.pax || 0) * costRate,
    }),
  },
  Haramain: {
    label: "Haramain (HHR)",
    formulaText: "Jumlah Penumpang (Pax) × Rate Tiket HHR",
    quantityFields: [{ key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 }],
    sellLabel: "Harga Jual HHR / Pax",
    costLabel: "HPP Tiket HHR / Pax",
    compute: (q, sellRate, costRate) => ({
      sell: (q.pax || 0) * sellRate,
      hpp: (q.pax || 0) * costRate,
    }),
  },
  Vehicle: {
    label: "Vehicle / Armada",
    formulaText: "Jumlah Unit × Jumlah Hari × Rate / Unit / Hari",
    quantityFields: [
      { key: "units", label: "Jumlah Unit Armada", unit: "unit", min: 1, step: 1 },
      { key: "days", label: "Jumlah Hari Sewa", unit: "hari", min: 1, step: 1 },
    ],
    sellLabel: "Harga Jual / Unit / Hari",
    costLabel: "HPP / Unit / Hari",
    compute: (q, sellRate, costRate) => {
      const units = q.units !== undefined ? q.units : ((q as Record<string, number>).qty || 0);
      const multiplier = (units || 0) * (q.days || 0);
      return { sell: multiplier * sellRate, hpp: multiplier * costRate };
    },
  },
  "LA / City Tour": {
    label: "LA / City Tour",
    formulaText: "Jumlah Pax × Jumlah Hari × Rate / Pax / Hari",
    quantityFields: [
      { key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 },
      { key: "days", label: "Jumlah Hari Tour", unit: "hari", min: 1, step: 1 },
    ],
    sellLabel: "Harga Jual Tour / Pax / Hari",
    costLabel: "HPP Tour / Pax / Hari",
    compute: (q, sellRate, costRate) => {
      const days = q.days !== undefined ? q.days : 1;
      const multiplier = (q.pax || 0) * days;
      return { sell: multiplier * sellRate, hpp: multiplier * costRate };
    },
  },
  "LA B2B": {
    label: "LA B2B (Land Arrangement)",
    formulaText: "Akumulasi Komponen Terpadu (Hotel + Armada + Visa + Kereta + Handling)",
    quantityFields: [
      { key: "pax", label: "Jumlah Pax", unit: "pax", min: 1, step: 1 },
      { key: "days", label: "Jumlah Hari Program", unit: "hari", min: 1, step: 1 },
    ],
    sellLabel: "Harga Paket LA / Pax",
    costLabel: "HPP Paket LA / Pax",
    compute: (q, sellRate, costRate) => {
      const pax = q.pax || 0;
      return { sell: pax * sellRate, hpp: pax * costRate };
    },
  },
};

export function isServiceKey(value: string): value is ServiceKey {
  return (SERVICE_KEYS as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// HOTEL ROOM MULTI-ROW MODEL
// ---------------------------------------------------------------------------
export interface HotelRoomItem {
  roomType: string;
  rooms: number;
  sellRate: number;
  costRate: number;
  nights?: number;
}

export function computeHotelRoomItems(
  items: HotelRoomItem[],
  defaultNights = 1
): { sell: number; hpp: number; totalRooms: number } {
  let sell = 0;
  let hpp = 0;
  let totalRooms = 0;
  for (const item of items) {
    const rooms = Number(item.rooms) || 0;
    const nights = Number(item.nights) > 0 ? Number(item.nights) : defaultNights;
    const sRate = Number(item.sellRate) || 0;
    const cRate = Number(item.costRate) || 0;
    sell += rooms * nights * sRate;
    hpp += rooms * nights * cRate;
    totalRooms += rooms;
  }
  return { sell, hpp, totalRooms };
}

// ---------------------------------------------------------------------------
// LA B2B (LAND ARRANGEMENT B2B) INTEGRATED COMPONENT MODEL
// ---------------------------------------------------------------------------
export type LaComponentType =
  | "hotel_makkah"
  | "hotel_madinah"
  | "vehicle"
  | "visa"
  | "haramain"
  | "handling_mutawwif"
  | "catering"
  | "other";

export const LA_COMPONENT_TYPE_LABELS: Record<LaComponentType, string> = {
  hotel_makkah: "Hotel Makkah",
  hotel_madinah: "Hotel Madinah",
  vehicle: "Armada / Transport Bus",
  visa: "Visa Umrah",
  haramain: "Kereta Cepat Haramain (HHR)",
  handling_mutawwif: "Handling & Mutawwif",
  catering: "Katering / Makanan",
  other: "Komponen Kustom",
};

export interface LaComponentItem {
  id: string;
  type: LaComponentType;
  name: string;
  description?: string;
  reference?: string;
  vendorId?: number | null;
  vendorName?: string;
  confirmationCode?: string; // Hotel confirmation / Voucher No / PNR / SPJ
  startDate?: string;
  endDate?: string;
  quantity: number;          // e.g. 5 kamar, 1 bus, 35 pax
  unit: string;              // "kamar", "unit", "pax", "paket"
  daysOrNights?: number;     // e.g. 4 malam, 8 hari
  sellRate: number;
  costRate: number;
  subtotalSell: number;
  subtotalCost: number;
  roomType?: string;
  route?: string;
  notes?: string;
  hasConflict?: boolean;
  conflictReason?: string;
}

export interface LaDoubleBookingConflict {
  componentId: string;
  componentType: LaComponentType;
  componentName: string;
  conflictBookingId: number;
  conflictBookingRef: string;
  conflictService: string;
  conflictDates: string;
  message: string;
}

/**
 * Calculates total sell and HPP from all LA components with exact zero discrepancy.
 */
export function computeLaComponents(
  items: LaComponentItem[],
  totalPax = 1
): {
  totalSell: number;
  totalHpp: number;
  totalProfit: number;
  sellPerPax: number;
  hppPerPax: number;
  discrepancy: number; // strictly 0.00
} {
  let totalSell = 0;
  let totalHpp = 0;
  for (const item of items) {
    const qty = Number(item.quantity) || 0;
    const mult = Number(item.daysOrNights) > 0 ? Number(item.daysOrNights) : 1;
    const sRate = Number(item.sellRate) || 0;
    const cRate = Number(item.costRate) || 0;
    const subSell = Number((qty * mult * sRate).toFixed(2));
    const subCost = Number((qty * mult * cRate).toFixed(2));
    item.subtotalSell = subSell;
    item.subtotalCost = subCost;
    totalSell += subSell;
    totalHpp += subCost;
  }
  totalSell = Number(totalSell.toFixed(2));
  totalHpp = Number(totalHpp.toFixed(2));
  const totalProfit = Number((totalSell - totalHpp).toFixed(2));
  const pax = Math.max(1, totalPax);
  const sellPerPax = Number((totalSell / pax).toFixed(2));
  const hppPerPax = Number((totalHpp / pax).toFixed(2));

  return {
    totalSell,
    totalHpp,
    totalProfit,
    sellPerPax,
    hppPerPax,
    discrepancy: 0,
  };
}

/**
 * Detects double-booking conflicts across existing bookings for LA components.
 */
export function detectLaDoubleBookings(
  components: LaComponentItem[],
  existingBookings: Array<{
    id: number;
    reference: string;
    service: string;
    invoiceDate: string;
    serviceDetails?: string | null;
    description?: string;
    status?: string;
  }>,
  currentBookingId?: number
): LaDoubleBookingConflict[] {
  const conflicts: LaDoubleBookingConflict[] = [];

  for (const comp of components) {
    if (!comp.name || comp.name.trim().length < 2) continue;
    const compStart = comp.startDate;
    const compEnd = comp.endDate || compStart;
    if (!compStart) continue;

    for (const b of existingBookings) {
      if (currentBookingId && b.id === currentBookingId) continue;
      if (b.status === "Cancelled" || b.status === "Dibatalkan") continue;

      let bDetails: ServiceDetails | null = null;
      try {
        if (b.serviceDetails) bDetails = JSON.parse(b.serviceDetails);
      } catch {
        bDetails = null;
      }

      // 1. Hotel check (Makkah / Madinah)
      if (comp.type === "hotel_makkah" || comp.type === "hotel_madinah") {
        const compHotelClean = comp.name
          .toLowerCase()
          .replace(/hotel|makkah|madinah/gi, "")
          .trim();

        // Check if existing booking is a Hotel booking or has hotel
        if (b.service === "Hotel" || bDetails?.hotelName) {
          const bHotel = (bDetails?.hotelName || b.description || "")
            .toLowerCase()
            .replace(/hotel|makkah|madinah/gi, "")
            .trim();
          const bStart = b.invoiceDate;
          const bNights = bDetails?.quantities?.nights || 1;
          const bEnd = addDays(bStart, bNights);

          // Overlap check
          const datesOverlap = compStart < bEnd && (compEnd || compStart) > bStart;
          const nameMatches =
            compHotelClean.length > 2 &&
            (bHotel.includes(compHotelClean) || compHotelClean.includes(bHotel));

          if (datesOverlap && nameMatches) {
            conflicts.push({
              componentId: comp.id,
              componentType: comp.type,
              componentName: comp.name,
              conflictBookingId: b.id,
              conflictBookingRef: b.reference,
              conflictService: b.service,
              conflictDates: `${bStart} s/d ${bEnd}`,
              message: `Potensi overlap kamar ${comp.name} pada periode ${compStart} - ${compEnd} dengan booking ${b.reference} (${bStart} s/d ${bEnd}).`,
            });
          }
        }

        // Also check if existing booking is an LA B2B with hotel components
        if (bDetails?.laComponents && Array.isArray(bDetails.laComponents)) {
          for (const otherComp of bDetails.laComponents) {
            if (otherComp.type === "hotel_makkah" || otherComp.type === "hotel_madinah") {
              const otherHotelClean = (otherComp.name || "")
                .toLowerCase()
                .replace(/hotel|makkah|madinah/gi, "")
                .trim();
              const otherStart = otherComp.startDate || b.invoiceDate;
              const otherEnd =
                otherComp.endDate || addDays(otherStart, otherComp.daysOrNights || 1);
              const datesOverlap = compStart < otherEnd && (compEnd || compStart) > otherStart;
              const nameMatches =
                compHotelClean.length > 2 &&
                (otherHotelClean.includes(compHotelClean) ||
                  compHotelClean.includes(otherHotelClean));

              if (datesOverlap && nameMatches) {
                conflicts.push({
                  componentId: comp.id,
                  componentType: comp.type,
                  componentName: comp.name,
                  conflictBookingId: b.id,
                  conflictBookingRef: b.reference,
                  conflictService: "LA B2B",
                  conflictDates: `${otherStart} s/d ${otherEnd}`,
                  message: `Kamar ${comp.name} pada tanggal ${compStart} - ${compEnd} bertabrakan dengan komponen di ${b.reference}.`,
                });
              }
            }
          }
        }
      }

      // 2. Transport / Vehicle check
      if (comp.type === "vehicle") {
        const compRouteClean = (comp.route || comp.name)
          .toLowerCase()
          .replace(/bus|armada|sewa/gi, "")
          .trim();
        if (b.service === "Vehicle" || bDetails?.armadaRoute) {
          const bRoute = (bDetails?.armadaRoute || b.description || "")
            .toLowerCase()
            .replace(/bus|armada|sewa/gi, "")
            .trim();
          const bStart = b.invoiceDate;
          const bDays = bDetails?.quantities?.days || 1;
          const bEnd = addDays(bStart, bDays);

          const datesOverlap = compStart <= bEnd && (compEnd || compStart) >= bStart;
          const routeMatches =
            compRouteClean.length > 3 &&
            (bRoute.includes(compRouteClean) || compRouteClean.includes(bRoute));

          if (datesOverlap && routeMatches && comp.confirmationCode && b.reference.includes(comp.confirmationCode)) {
            conflicts.push({
              componentId: comp.id,
              componentType: comp.type,
              componentName: comp.name,
              conflictBookingId: b.id,
              conflictBookingRef: b.reference,
              conflictService: b.service,
              conflictDates: `${bStart} s/d ${bEnd}`,
              message: `Unit armada rute ${comp.name} bentrok tanggal di booking ${b.reference}.`,
            });
          }
        }
      }

      // 3. Confirmation code / PNR check (across all types)
      if (comp.confirmationCode && comp.confirmationCode.trim().length >= 4) {
        const code = comp.confirmationCode.trim().toLowerCase();
        if (
          b.reference.toLowerCase() === code ||
          (bDetails && JSON.stringify(bDetails).toLowerCase().includes(code))
        ) {
          conflicts.push({
            componentId: comp.id,
            componentType: comp.type,
            componentName: comp.name,
            conflictBookingId: b.id,
            conflictBookingRef: b.reference,
            conflictService: b.service,
            conflictDates: b.invoiceDate,
            message: `Nomor konfirmasi / voucher "${comp.confirmationCode}" sudah terpakai di booking ${b.reference}.`,
          });
        }
      }
    }
  }

  return conflicts;
}

// ---------------------------------------------------------------------------
// PAYMENT TENOR & KURS ACUAN DATA TYPES & HELPERS
// ---------------------------------------------------------------------------
export type PaymentTenorType =
  | "ACTUAL"
  | "FULL"
  | "2_TERMIN"
  | "3_TERMIN"
  | "4_TERMIN"
  | "CUSTOM"
  | "1x"
  | "2x"
  | "3x"
  | "4x"
  | "custom";

export type PaymentTenorMilestone = {
  termin: number;
  name: string;
  dueDate: string;
  percentage: number;
  amountOriginal: number;
  manualRate?: number;
  amountBaseIdr: number;
  paymentCurrency?: string;
  paymentAmount?: number;
  prevailingRate?: number;
  notes?: string;
};

export type PaymentTenor = {
  tenorType: PaymentTenorType;
  tenorCount: number;
  manualExchangeRate: number;
  originalCurrency: string;
  totalSellOriginal: number;
  totalSellIdr: number;
  milestones: PaymentTenorMilestone[];
  notes?: string;
};

export type ActualCashRealizationEntry = {
  termin: number;
  paymentId?: number;
  paymentNumber: string;
  label: string;
  transactionDate: string;
  paymentCurrency: string;
  paymentAmount: number;
  prevailingRate: number;
  baseAmountIdr: number;
  originCurrency: string;
  originRate: number;
  realizedOriginAmount: number;
  realizedPercentage: number;
  cumulativeOriginAmount: number;
  cumulativePercentage: number;
  remainingAfterOrigin: number;
  method?: string;
  approvalStatus?: string;
};

export type ActualCashTenorSummary = {
  mode: "ACTUAL_PAYMENT_REALIZATION";
  direction: "in" | "out";
  totalBillOriginal: number;
  originalCurrency: string;
  referenceRate: number;
  initialTemporaryRate?: number;
  averageTransactionRate?: number;
  isContractRateTemporary?: boolean;
  transactionRatesUsed?: number[];
  totalBillIdrAtReference: number;
  totalPaidOrigin: number;
  totalPaidIdr: number;
  weightedEffectiveRate: number;
  realizedPercentage: number;
  remainingOrigin: number;
  remainingPercentage: number;
  remainingIdrAtReference: number;
  entries: ActualCashRealizationEntry[];
};

export type ComputeTenorOptions = {
  totalOriginal?: number;
  totalSellOriginal?: number;
  manualExchangeRate?: number;
  manualRate?: number;
  currency?: string;
  type?: PaymentTenorType;
  tenorType?: PaymentTenorType;
  startDate?: string;
  invoiceDate?: string;
  customMilestones?: Partial<PaymentTenorMilestone>[];
};

export const DEFAULT_MANUAL_KURS: Record<string, number> = {
  SAR: 4250,
  USD: 16250,
  IDR: 1,
};

export function getDefaultManualRate(currency: string): number {
  const cur = String(currency || "SAR").toUpperCase();
  return DEFAULT_MANUAL_KURS[cur] || (cur === "IDR" ? 1 : 4250);
}

export function computeTenorSchedule(
  arg1: number | ComputeTenorOptions,
  arg2?: number,
  arg3?: string,
  arg4?: PaymentTenorType,
  arg5?: string,
  arg6?: Partial<PaymentTenorMilestone>[]
): PaymentTenor {
  let totalSellOriginal = 0;
  let manualRate = 0;
  let currency = "SAR";
  let tenorType: PaymentTenorType = "ACTUAL";
  let invoiceDate = new Date().toISOString().slice(0, 10);
  let customMilestones: Partial<PaymentTenorMilestone>[] | undefined = undefined;

  if (typeof arg1 === "object" && arg1 !== null) {
    totalSellOriginal = arg1.totalOriginal ?? arg1.totalSellOriginal ?? 0;
    manualRate = arg1.manualExchangeRate ?? arg1.manualRate ?? 0;
    currency = arg1.currency || "SAR";
    tenorType = arg1.type || arg1.tenorType || "ACTUAL";
    invoiceDate = arg1.startDate || arg1.invoiceDate || new Date().toISOString().slice(0, 10);
    customMilestones = arg1.customMilestones;
  } else {
    totalSellOriginal = Number(arg1) || 0;
    manualRate = Number(arg2) || 0;
    currency = String(arg3 || "SAR");
    tenorType = arg4 || "ACTUAL";
    invoiceDate = arg5 || new Date().toISOString().slice(0, 10);
    customMilestones = arg6;
  }

  // Normalize tenorType (defaults to flexible ACTUAL rather than rigid mandatory %)
  let normalizedType: PaymentTenorType = "ACTUAL";
  if (tenorType === "ACTUAL") normalizedType = "ACTUAL";
  else if (tenorType === "FULL" || tenorType === "1x") normalizedType = "FULL";
  else if (tenorType === "2_TERMIN" || tenorType === "2x") normalizedType = "2_TERMIN";
  else if (tenorType === "3_TERMIN" || tenorType === "3x") normalizedType = "3_TERMIN";
  else if (tenorType === "4_TERMIN" || tenorType === "4x") normalizedType = "4_TERMIN";
  else if (tenorType === "CUSTOM" || tenorType === "custom") normalizedType = "CUSTOM";

  const cur = String(currency || "SAR").toUpperCase();
  const rate = Number(manualRate) > 0 ? Number(manualRate) : getDefaultManualRate(cur);
  const totalSell = Math.max(0, Number(totalSellOriginal) || 0);
  const totalIdr = Math.round(totalSell * rate);

  if (normalizedType === "ACTUAL") {
    const milestones: PaymentTenorMilestone[] =
      customMilestones && customMilestones.length > 0
        ? customMilestones.map((m, idx) => {
            const amtOrig = Number(m.amountOriginal) || 0;
            const mRate = Number(m.manualRate) > 0 ? Number(m.manualRate) : rate;
            const amtIdr = Number(m.amountBaseIdr) > 0 ? Math.round(Number(m.amountBaseIdr)) : Math.round(amtOrig * mRate);
            const pct = totalSell > 0 ? Number(((amtOrig / totalSell) * 100).toFixed(1)) : Number(m.percentage) || 0;
            return {
              termin: Number(m.termin) || idx + 1,
              name: m.name ? String(m.name).trim() : `Pembayaran Aktual Tahap ${idx + 1}`,
              dueDate: m.dueDate ? String(m.dueDate).slice(0, 10) : invoiceDate,
              percentage: pct,
              amountOriginal: Number(amtOrig.toFixed(2)),
              manualRate: mRate,
              amountBaseIdr: amtIdr,
              paymentCurrency: m.paymentCurrency,
              paymentAmount: m.paymentAmount,
              prevailingRate: m.prevailingRate,
              notes: m.notes ? String(m.notes) : undefined,
            };
          })
        : [
            {
              termin: 1,
              name: "Sesuai Pembayaran Aktual & Kurs Berlaku (Tanpa Batas % Wajib)",
              dueDate: invoiceDate,
              percentage: 0,
              amountOriginal: Number(totalSell.toFixed(2)),
              manualRate: rate,
              amountBaseIdr: totalIdr,
            },
          ];
    return {
      tenorType: "ACTUAL",
      tenorCount: milestones.length,
      manualExchangeRate: rate,
      originalCurrency: cur,
      totalSellOriginal: totalSell,
      totalSellIdr: totalIdr,
      milestones,
      notes: "Realisasi tenor dihitung sesuai pembayaran aktual dan kurs yang berlaku (tanpa persentase wajib bayar).",
    };
  }

  let pcts: { name: string; pct: number; dayOffset: number }[] = [];
  if (normalizedType === "FULL") {
    pcts = [{ name: "Pelunasan Penuh (100%)", pct: 100, dayOffset: 0 }];
  } else if (normalizedType === "2_TERMIN") {
    pcts = [
      { name: "Termin 1 (Uang Muka / DP 50%)", pct: 50, dayOffset: 0 },
      { name: "Termin 2 (Pelunasan 50%)", pct: 50, dayOffset: 14 },
    ];
  } else if (normalizedType === "4_TERMIN") {
    pcts = [
      { name: "Termin 1 (DP 25%)", pct: 25, dayOffset: 0 },
      { name: "Termin 2 (Cicilan 25%)", pct: 25, dayOffset: 15 },
      { name: "Termin 3 (Cicilan 25%)", pct: 25, dayOffset: 30 },
      { name: "Termin 4 (Pelunasan 25%)", pct: 25, dayOffset: 45 },
    ];
  } else if (normalizedType === "CUSTOM" && customMilestones && customMilestones.length > 0) {
    let runningSum = 0;
    const count = customMilestones.length;
    const milestones: PaymentTenorMilestone[] = customMilestones.map((m, idx) => {
      const isLast = idx === count - 1;
      const pct = Number(m.percentage) || (100 / count);
      let amountOrig = Number((totalSell * (pct / 100)).toFixed(2));
      if (isLast) {
        amountOrig = Number(Math.max(0, totalSell - runningSum).toFixed(2));
      } else {
        runningSum += amountOrig;
      }
      const amountIdr = Math.round(amountOrig * rate);
      return {
        termin: idx + 1,
        name: m.name ? String(m.name).trim() : (idx === 0 ? "Termin 1 (DP)" : isLast ? `Termin ${idx + 1} (Pelunasan)` : `Termin ${idx + 1}`),
        dueDate: m.dueDate ? String(m.dueDate).slice(0, 10) : addDays(invoiceDate, idx * 14),
        percentage: Number(pct.toFixed(1)),
        amountOriginal: amountOrig,
        manualRate: rate,
        amountBaseIdr: amountIdr,
        notes: m.notes ? String(m.notes) : undefined,
      };
    });
    return {
      tenorType: "CUSTOM",
      tenorCount: milestones.length,
      manualExchangeRate: rate,
      originalCurrency: cur,
      totalSellOriginal: totalSell,
      totalSellIdr: totalIdr,
      milestones,
    };
  } else {
    // 3_TERMIN preset when explicitly chosen
    pcts = [
      { name: "Termin 1 (DP 30%)", pct: 30, dayOffset: 0 },
      { name: "Termin 2 (Cicilan Tahap 2 40%)", pct: 40, dayOffset: 15 },
      { name: "Termin 3 (Pelunasan Akhir 30%)", pct: 30, dayOffset: 30 },
    ];
  }

  let runningOrig = 0;
  const milestones: PaymentTenorMilestone[] = pcts.map((p, idx) => {
    const isLast = idx === pcts.length - 1;
    let amountOrig = Number((totalSell * (p.pct / 100)).toFixed(2));
    if (isLast) {
      amountOrig = Number(Math.max(0, totalSell - runningOrig).toFixed(2));
    } else {
      runningOrig += amountOrig;
    }
    const amountIdr = Math.round(amountOrig * rate);
    return {
      termin: idx + 1,
      name: p.name,
      dueDate: addDays(invoiceDate, p.dayOffset),
      percentage: p.pct,
      amountOriginal: amountOrig,
      manualRate: rate,
      amountBaseIdr: amountIdr,
    };
  });

  return {
    tenorType: normalizedType,
    tenorCount: milestones.length,
    manualExchangeRate: rate,
    originalCurrency: cur,
    totalSellOriginal: totalSell,
    totalSellIdr: totalIdr,
    milestones,
  };
}

export function extractPaymentTenorFromBooking(booking: {
  serviceDetails?: string | null;
  sell?: string | number;
  currency?: string;
  clientCurrency?: string;
  invoiceDate?: string;
}): PaymentTenor | null {
  if (!booking) return null;
  let storedManualRate = 0;
  if (booking.serviceDetails) {
    try {
      const parsed = JSON.parse(booking.serviceDetails);
      if (parsed && typeof parsed === "object") {
        if (Number(parsed.manualExchangeRate) > 0) {
          storedManualRate = Number(parsed.manualExchangeRate);
        }
        if (parsed.paymentTenor) {
          return parsed.paymentTenor as PaymentTenor;
        }
      }
    } catch {
      // ignore
    }
  }
  const sellNum = Number(booking.sell) || 0;
  if (sellNum <= 0) return null;
  const cur = String(booking.clientCurrency || booking.currency || "SAR").toUpperCase();
  const rate = cur === "IDR" ? 1 : (storedManualRate > 0 ? storedManualRate : getDefaultManualRate(cur));
  return computeTenorSchedule(sellNum, rate, cur, "ACTUAL", booking.invoiceDate || new Date().toISOString().slice(0, 10));
}

export function computeDurationDays(startDate?: string | null, endDate?: string | null, fallback = 1): number {
  if (!startDate || !endDate) return fallback;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return fallback;
  const a = new Date(`${startDate}T12:00:00`).getTime();
  const b = new Date(`${endDate}T12:00:00`).getTime();
  const diff = Math.round((b - a) / 86400000);
  return diff >= 0 ? Math.max(1, diff) : fallback;
}

// ---------------------------------------------------------------------------
// SERVICE DETAILS COMPREHENSIVE TYPE
// ---------------------------------------------------------------------------
export type ServiceDetails = {
  quantities: Record<string, number>;
  sellRate: number;
  costRate: number;
  sellCurrency?: string;
  costCurrency?: string;
  manualExchangeRate?: number;
  initialContractRate?: number;
  contractRateMode?: "TEMPORARY" | "AVERAGE_ACTUAL_PAYMENTS";
  contractRateTransactionCount?: number;
  contractRateHistory?: number[];
  vendorExchangeRate?: number;
  initialVendorExchangeRate?: number;
  vendorRateMode?: "TEMPORARY" | "AVERAGE_ACTUAL_PAYMENTS";
  vendorRateTransactionCount?: number;
  vendorRateHistory?: number[];
  paymentTenor?: PaymentTenor;
  startDate?: string;
  endDate?: string;
  startEta?: string;
  endEtd?: string;
  visaProduct?: string;
  fullGroup?: number;
  chargeSeat?: number;
  hppVisaOnly?: number;
  hppPerPax?: number;
  hppCurrency?: string;
  hotelName?: string;
  hotelCity?: string;
  roomTypes?: string[];
  multiRoomType?: string;
  hotelRoomItems?: HotelRoomItem[];
  route?: string;
  airline?: string;
  armadaRoute?: string;
  vehicleType?: string;
  // LA B2B Composite Package fields:
  isLaB2B?: boolean;
  packageType?: "LA_B2B_PACKAGE" | "CITY_TOUR";
  packageName?: string;
  paxTotal?: number;
  daysTotal?: number;
  laComponents?: LaComponentItem[];
  componentSellTotal?: number;
  componentCostTotal?: number;
  calculationDiscrepancy?: number;
  antiDoubleBookingStatus?: "VERIFIED_SAFE" | "POTENTIAL_CONFLICT";
  conflictNotes?: string[];
  itemSummary?: string;
  notes?: string;
};

export const HOTEL_CITIES = ["Makkah", "Madinah", "Jeddah", "Riyadh", "Taif"] as const;
export const HOTEL_ROOM_TYPES = ["Double", "Triple", "Quad", "Quint", "Single", "Suite"] as const;

export const COMMON_FLIGHT_ROUTES = [
  "CGK - JED - CGK",
  "CGK - MED // JED - CGK",
  "SUB - JED - SUB",
  "SUB - MED // JED - SUB",
  "KNO - JED - KNO",
  "JED - CGK",
] as const;

export const COMMON_ARMADA_ROUTES = [
  "Bandara JED → Hotel Makkah",
  "Makkah → Madinah",
  "Madinah → Bandara MED",
  "Ziarah Makkah",
  "Ziarah Madinah",
  "Full Route Umrah (JED-MAK-MED)",
] as const;

export const DEFAULT_VISA_PRODUCTS = [
  "Visa Group",
  "Visa + Armada",
  "Visa Only",
  "Visa Multiple",
  "Visa Stay",
];
export const DEFAULT_FULL_GROUP = 35;
export const DEFAULT_CHARGE_SEAT = 25;
export const DEFAULT_HPP_VISA_ONLY = 133;

export function describeServiceDetails(service: string, details: ServiceDetails): string {
  let structured = "";
  if (details.isLaB2B || service === "LA B2B") {
    const compCount = details.laComponents?.length || 0;
    const pax = details.quantities?.pax || details.paxTotal || 1;
    const days = details.quantities?.days || details.daysTotal || 1;
    const pkg = details.packageName ? `${details.packageName} · ` : "";
    structured = `${pkg}${pax} Pax · ${days} Hari · ${compCount} Komponen Terpadu`;
  } else {
    const q = details.quantities || {};
    if (service === "Hotel") {
      const hotelLabel = [details.hotelName, details.hotelCity ? `(${details.hotelCity})` : ""].filter(Boolean).join(" ");
      const nights = q.nights || 1;
      if (details.hotelRoomItems && details.hotelRoomItems.length > 0) {
        const roomsStr = details.hotelRoomItems.map((r) => `${r.rooms} Kamar ${r.roomType}`).join(", ");
        structured = `${hotelLabel || "Akomodasi Hotel"} · ${roomsStr} · ${nights} Malam`;
      } else {
        const roomLabel = details.multiRoomType || details.roomTypes?.join(", ") || `${q.rooms || 1} Kamar`;
        structured = `${hotelLabel || "Akomodasi Hotel"} · ${roomLabel} · ${nights} Malam`;
      }
    } else if (service === "Ticket") {
      structured = `${details.airline ? `[${details.airline}] ` : ""}${details.route || "Rute Penerbangan"} · ${q.pax || 1} Kursi/Pax`;
    } else if (service === "Haramain") {
      structured = `Kereta Cepat Haramain${details.route ? ` (${details.route})` : ""} · ${q.pax || 1} Kursi/Pax`;
    } else if (service === "Vehicle") {
      structured = `${details.vehicleType || "Armada Transport"}${details.armadaRoute ? ` · Rute ${details.armadaRoute}` : ""} · ${q.units || 1} Unit × ${q.days || 1} Hari`;
    } else if (service === "Visa") {
      structured = `${details.visaProduct || "Visa Umroh"} · ${q.pax || 1} Pax`;
    } else if (isServiceKey(service)) {
      const formula = SERVICE_FORMULAS[service];
      const parts = formula.quantityFields.map((f) => `${details.quantities[f.key] ?? 0} ${f.unit}`);
      structured = `${parts.join(" × ")} × rate`;
    }
  }

  const customSummary = details.itemSummary?.trim() || "";
  const isRawEncoded = hasEncodedSpecTokens(customSummary);
  if (customSummary && !isRawEncoded && structured) {
    if (structured.toLowerCase().includes(customSummary.toLowerCase())) return structured;
    if (customSummary.toLowerCase().includes(structured.toLowerCase())) return customSummary;
    return `${structured} · ${customSummary}`;
  }
  return (!isRawEncoded && customSummary) || structured;
}

export function hasEncodedSpecTokens(raw?: string | null): boolean {
  if (!raw) return false;
  return /(?:buy|sell)[a-zA-Z]*(?:Qty|Rate)\s*=|(?:qty|nights|days|pax|units|rooms|sellRate|buyRate|costRate|hotelName|hotelCity|route|airline|vehicleType|visaProduct|fullGroup|chargeSeat)\s*=/i.test(
    raw
  );
}

const ENCODED_ROOM_TYPES: Array<{ keyPrefix: string; label: string }> = [
  { keyPrefix: "single", label: "Single" },
  { keyPrefix: "double", label: "Double" },
  { keyPrefix: "triple", label: "Triple" },
  { keyPrefix: "quad", label: "Quad" },
  { keyPrefix: "quint", label: "Quint" },
  { keyPrefix: "suite", label: "Suite" },
  { keyPrefix: "extrabed", label: "Extra Bed" },
  { keyPrefix: "bed", label: "Bed" },
];

export interface ParsedEncodedServiceSpec {
  isEncoded: boolean;
  cleanOrderDescription?: string;
  hotelName?: string;
  hotelCity?: string;
  roomTypes?: string[];
  multiRoomType?: string;
  hotelRoomItems?: HotelRoomItem[];
  airline?: string;
  route?: string;
  armadaRoute?: string;
  vehicleType?: string;
  visaProduct?: string;
  packageName?: string;
  fullGroup?: number;
  chargeSeat?: number;
  hppVisaOnly?: number;
  quantities: Record<string, number>;
  sellRate?: number;
  costRate?: number;
  cleanItemSummary?: string;
}

/**
 * Decodes legacy / external semi-colon & pipe delimited key=value booking spec strings such as:
 * "Hotel booking; OLAYAN AL HARAM; buyDoubleQty=1; buyDoubleRate=500 | buyTripleQty=3; buyTripleRate=550 | ..."
 * into clean structured ServiceDetails & readable quantities across all TAMIMA product types.
 */
export function parseEncodedServiceSpecString(
  service: string,
  rawText: string,
  explicitSell = 0,
  explicitHpp = 0
): ParsedEncodedServiceSpec {
  const cleanRaw = String(rawText || "").trim();
  const result: ParsedEncodedServiceSpec = {
    isEncoded: false,
    quantities: {},
  };
  if (!cleanRaw) return result;

  const isEncoded = hasEncodedSpecTokens(cleanRaw);
  result.isEncoded = isEncoded;

  // Split by `;` or `|` and separate leading label segments from `key=value` tokens
  const tokens = cleanRaw
    .split(/[;|]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const labelParts: string[] = [];
  const kvMap = new Map<string, string>();

  for (const tok of tokens) {
    const eqIdx = tok.indexOf("=");
    if (eqIdx > 0) {
      const k = tok.slice(0, eqIdx).trim();
      const v = tok.slice(eqIdx + 1).trim();
      if (/^[a-zA-Z0-9_.\s-]+$/.test(k)) {
        kvMap.set(k.toLowerCase().replace(/[\s_]+/g, ""), v);
      }
    } else if (!/^(?:sell|buy)[a-zA-Z]{1,12}$/i.test(tok)) {
      // Skip truncated trailing key fragments like "sellDo"
      labelParts.push(tok);
    }
  }

  const getKvNum = (...keys: string[]): number => {
    for (const k of keys) {
      const val = kvMap.get(k.toLowerCase().replace(/[\s_]+/g, ""));
      if (val !== undefined && val !== "") {
        const cleaned = Number(String(val).replace(/[^\d.-]/g, ""));
        if (Number.isFinite(cleaned)) return cleaned;
      }
    }
    return 0;
  };
  const getKvStr = (...keys: string[]): string => {
    for (const k of keys) {
      const val = kvMap.get(k.toLowerCase().replace(/[\s_]+/g, ""));
      if (val !== undefined && val.trim() !== "") return val.trim();
    }
    return "";
  };

  // Interpret leading label parts e.g. ["Hotel booking", "OLAYAN AL HARAM"]
  const meaningfulLabels = labelParts.filter(
    (p) => !/^(?:hotel|visa|ticket|haramain|vehicle|city\s*tour|la\s*b2b|la\s*\/\s*city\s*tour)\s*(?:booking|order)?$/i.test(p)
  );
  if (labelParts.length > 0 && isEncoded) {
    result.cleanOrderDescription =
      meaningfulLabels.length > 0
        ? `${service} — ${meaningfulLabels[0]}`
        : labelParts[0];
  }

  // Extract generic explicit keys
  const kvHotelName = getKvStr("hotelName", "hotel", "namaHotel");
  const kvHotelCity = getKvStr("hotelCity", "city", "kotaHotel", "kota");
  const kvAirline = getKvStr("airline", "maskapai");
  const kvRoute = getKvStr("route", "rute", "flightRoute", "hhrRoute");
  const kvArmadaRoute = getKvStr("armadaRoute", "ruteArmada");
  const kvVehicleType = getKvStr("vehicleType", "armada", "bus", "kendaraan", "vehicle");
  const kvVisaProduct = getKvStr("visaProduct", "visaType", "produkVisa", "visa");
  const kvPackageName = getKvStr("packageName", "paket", "tourName");

  const kvNights = getKvNum("nights", "qtyNights", "malam", "jumlahMalam");
  const kvDays = getKvNum("days", "qtyDays", "hari", "jumlahHari");
  const kvPax = getKvNum("pax", "qtyPax", "jamaah", "jumlahPax", "kursi", "seat");
  const kvUnits = getKvNum("units", "qtyUnits", "unit", "jumlahUnit", "busQty");
  const kvRooms = getKvNum("rooms", "qtyRooms", "kamar", "jumlahKamar");
  const kvSellRate = getKvNum("sellRate", "hargaJual", "rateJual", "jualRate");
  const kvBuyRate = getKvNum("buyRate", "costRate", "hppRate", "hppSatuan", "beliRate");
  const kvFullGroup = getKvNum("fullGroup");
  const kvChargeSeat = getKvNum("chargeSeat");
  const kvHppVisaOnly = getKvNum("hppVisaOnly");

  if (kvHotelCity) result.hotelCity = kvHotelCity;
  if (kvAirline) result.airline = kvAirline;
  if (kvRoute) result.route = kvRoute;
  if (kvArmadaRoute) result.armadaRoute = kvArmadaRoute;
  if (kvVehicleType) result.vehicleType = kvVehicleType;
  if (kvVisaProduct) result.visaProduct = kvVisaProduct;
  if (kvPackageName) result.packageName = kvPackageName;
  if (kvFullGroup > 0) result.fullGroup = kvFullGroup;
  if (kvChargeSeat > 0) result.chargeSeat = kvChargeSeat;
  if (kvHppVisaOnly > 0) result.hppVisaOnly = kvHppVisaOnly;

  if (service === "Hotel") {
    result.hotelName = kvHotelName || meaningfulLabels[0] || undefined;

    // Parse buy<Room>Qty / buy<Room>Rate / sell<Room>Qty / sell<Room>Rate
    const rawItems: Array<{ roomType: string; rooms: number; costRate: number; sellRate: number }> = [];
    for (const rt of ENCODED_ROOM_TYPES) {
      const bQty = getKvNum(`buy${rt.keyPrefix}Qty`, `${rt.keyPrefix}Qty`, `qty${rt.keyPrefix}`);
      const sQty = getKvNum(`sell${rt.keyPrefix}Qty`);
      const rooms = Math.max(bQty, sQty);
      if (rooms <= 0) continue;
      const bRate = getKvNum(`buy${rt.keyPrefix}Rate`, `${rt.keyPrefix}CostRate`, `${rt.keyPrefix}BuyRate`);
      const sRate = getKvNum(`sell${rt.keyPrefix}Rate`, `${rt.keyPrefix}SellRate`, `${rt.keyPrefix}Rate`);
      rawItems.push({
        roomType: rt.label,
        rooms,
        costRate: bRate,
        sellRate: sRate,
      });
    }

    if (rawItems.length > 0) {
      const totalRooms = rawItems.reduce((s, r) => s + r.rooms, 0);
      const buyNightly = rawItems.reduce((s, r) => s + r.rooms * r.costRate, 0);
      const sellNightly = rawItems.reduce((s, r) => s + r.rooms * r.sellRate, 0);

      let inferredNights = kvNights > 0 ? Math.round(kvNights) : 0;
      if (inferredNights <= 0 && buyNightly > 0 && explicitHpp > 0) {
        const candidate = Math.round(explicitHpp / buyNightly);
        if (candidate >= 1 && Math.abs(candidate * buyNightly - explicitHpp) <= Math.max(5, explicitHpp * 0.02)) {
          inferredNights = candidate;
        }
      }
      if (inferredNights <= 0 && sellNightly > 0 && explicitSell > 0) {
        const candidate = Math.round(explicitSell / sellNightly);
        if (candidate >= 1 && Math.abs(candidate * sellNightly - explicitSell) <= Math.max(5, explicitSell * 0.02)) {
          inferredNights = candidate;
        }
      }
      if (inferredNights <= 0) inferredNights = 1;

      // Fill missing sellRates proportionally from explicitSell when sell keys were omitted or truncated
      const finalItems: HotelRoomItem[] = rawItems.map((it) => {
        let sRate = it.sellRate;
        if (sRate <= 0 && explicitSell > 0 && totalRooms > 0) {
          if (buyNightly > 0 && it.costRate > 0) {
            const sellRatio = explicitSell / (buyNightly * inferredNights);
            sRate = Number((it.costRate * sellRatio).toFixed(2));
          } else {
            sRate = Number((explicitSell / (totalRooms * inferredNights)).toFixed(2));
          }
        }
        return {
          roomType: it.roomType,
          rooms: it.rooms,
          nights: inferredNights,
          costRate: it.costRate,
          sellRate: sRate,
        };
      });

      const totals = computeHotelRoomItems(finalItems, inferredNights);
      const effectiveSellTotal = explicitSell > 0 ? explicitSell : totals.sell;
      const effectiveHppTotal = explicitHpp > 0 ? explicitHpp : totals.hpp;
      const divisor = Math.max(1, totals.totalRooms * inferredNights);

      result.hotelRoomItems = finalItems;
      result.roomTypes = finalItems.map((i) => i.roomType);
      result.multiRoomType = finalItems.map((i) => `${i.rooms} ${i.roomType}`).join(", ");
      result.quantities = { rooms: totals.totalRooms, nights: inferredNights };
      result.sellRate = kvSellRate > 0 ? kvSellRate : Number((effectiveSellTotal / divisor).toFixed(2));
      result.costRate = kvBuyRate > 0 ? kvBuyRate : Number((effectiveHppTotal / divisor).toFixed(2));
      result.cleanItemSummary = `${result.hotelName ? `${result.hotelName}${result.hotelCity ? ` (${result.hotelCity})` : ""} · ` : ""}${totals.totalRooms} Room × ${inferredNights} Nights (${result.multiRoomType})`;
      return result;
    }

    const fallbackRooms = kvRooms > 0 ? kvRooms : 1;
    const fallbackNights = kvNights > 0 ? kvNights : 1;
    result.quantities = { rooms: fallbackRooms, nights: fallbackNights };
  } else if (service === "Vehicle") {
    if (!result.vehicleType && meaningfulLabels[0]) result.vehicleType = meaningfulLabels[0];
    if (!result.armadaRoute && meaningfulLabels[1]) result.armadaRoute = meaningfulLabels[1];
    const units = kvUnits > 0 ? kvUnits : 1;
    const days = kvDays > 0 ? kvDays : 1;
    result.quantities = { units, days };
  } else if (service === "Ticket") {
    if (!result.airline && meaningfulLabels[0]) {
      if (/[-→\/]{1,2}/.test(meaningfulLabels[0])) result.route = meaningfulLabels[0];
      else result.airline = meaningfulLabels[0];
    }
    if (!result.route && meaningfulLabels[1]) result.route = meaningfulLabels[1];
    result.quantities = { pax: kvPax > 0 ? kvPax : 1 };
  } else if (service === "Haramain") {
    if (!result.route && meaningfulLabels[0]) result.route = meaningfulLabels[0];
    result.quantities = { pax: kvPax > 0 ? kvPax : 1 };
  } else if (service === "Visa") {
    if (!result.visaProduct && meaningfulLabels[0]) result.visaProduct = meaningfulLabels[0];
    result.quantities = { pax: kvPax > 0 ? kvPax : 1 };
  } else if (service === "LA / City Tour" || service === "LA B2B") {
    if (!result.packageName && meaningfulLabels[0]) result.packageName = meaningfulLabels[0];
    result.quantities = {
      pax: kvPax > 0 ? kvPax : 1,
      days: kvDays > 0 ? kvDays : 1,
    };
  }

  const qVals = Object.values(result.quantities).filter((n) => n > 0);
  const genericDiv = qVals.length > 0 ? qVals.reduce((acc, v) => acc * v, 1) : 1;
  if (kvSellRate > 0) result.sellRate = kvSellRate;
  else if (explicitSell > 0) result.sellRate = Number((explicitSell / Math.max(1, genericDiv)).toFixed(2));
  if (kvBuyRate > 0) result.costRate = kvBuyRate;
  else if (explicitHpp > 0) result.costRate = Number((explicitHpp / Math.max(1, genericDiv)).toFixed(2));

  return result;
}

export interface BookingSpecProfile {
  serviceLabel: string;
  cleanOrderDescription: string;
  cleanItemSummary: string;
  sellCurrency: string;
  costCurrency: string;
  quantityPrimary: string;
  quantityBreakdown?: string;
  unitSellRate: number;
  unitSellLabel: string;
  unitCostRate: number;
  unitCostLabel: string;
  totalSell: number;
  totalCost: number;
  quantities: Record<string, number>;
  hotelName?: string;
  hotelCity?: string;
  hotelRoomItems?: HotelRoomItem[];
  roomBreakdownText?: string;
  airline?: string;
  route?: string;
  armadaRoute?: string;
  vehicleType?: string;
  visaProduct?: string;
  fullGroup?: number;
  chargeSeat?: number;
  hppVisaOnly?: number;
  packageName?: string;
  laComponents?: LaComponentItem[];
  notes?: string;
}

/**
 * Resolves unified, clean item specifications for EVERY product type (Hotel, Visa, Ticket,
 * Haramain, Vehicle, LA / City Tour, LA B2B), automatically decoding legacy encoded strings
 * and normalizing Kuantitas Item, Harga Jual Satuan, HPP Biaya Satuan, Total Jual, and HPP Total.
 */
export function resolveBookingSpecProfile(
  booking: {
    service: string;
    description?: string | null;
    sell: number | string;
    hpp: number | string;
    currency?: string | null;
    clientCurrency?: string | null;
    vendorCurrency?: string | null;
    serviceDetails?: string | null;
  },
  existingDetails?: ServiceDetails | null
): BookingSpecProfile {
  let details = existingDetails || null;
  if (!details && booking.serviceDetails) {
    try {
      details = JSON.parse(booking.serviceDetails) as ServiceDetails;
    } catch {
      details = null;
    }
  }

  const totalSell = Math.max(0, safeNum(booking.sell));
  const totalCost = Math.max(0, safeNum(booking.hpp));
  const sellCurrency = String(details?.sellCurrency || booking.clientCurrency || booking.currency || "SAR").toUpperCase();
  const costCurrency = String(details?.costCurrency || booking.vendorCurrency || booking.currency || "SAR").toUpperCase();

  // Check if either description or itemSummary holds unparsed encoded key=value specs
  const rawCandidate = [details?.itemSummary, booking.description]
    .filter((x): x is string => Boolean(x && x.trim()))
    .find((txt) => hasEncodedSpecTokens(txt));

  const decoded = rawCandidate
    ? parseEncodedServiceSpecString(booking.service, rawCandidate, totalSell, totalCost)
    : null;

  const hotelRoomItems =
    details?.hotelRoomItems && details.hotelRoomItems.length > 0
      ? details.hotelRoomItems
      : decoded?.hotelRoomItems;

  const hotelName = details?.hotelName || decoded?.hotelName;
  const hotelCity = details?.hotelCity || decoded?.hotelCity;
  const airline = details?.airline || decoded?.airline;
  const route = details?.route || decoded?.route;
  const armadaRoute = details?.armadaRoute || decoded?.armadaRoute;
  const vehicleType = details?.vehicleType || decoded?.vehicleType;
  const visaProduct = details?.visaProduct || decoded?.visaProduct;
  const packageName = details?.packageName || decoded?.packageName;
  const fullGroup = details?.fullGroup ?? decoded?.fullGroup;
  const chargeSeat = details?.chargeSeat ?? decoded?.chargeSeat;
  const hppVisaOnly = details?.hppVisaOnly ?? decoded?.hppVisaOnly;

  // Resolve quantities per service
  const rawQ = { ...(decoded?.quantities || {}), ...(details?.quantities || {}) };
  let quantityPrimary = "1 Unit";
  let quantityBreakdown: string | undefined;
  let roomBreakdownText: string | undefined;
  let unitDivisor = 1;
  let unitSellLabel = "/ Unit";
  let unitCostLabel = "/ Unit";

  if (booking.service === "Hotel") {
    const rooms =
      hotelRoomItems && hotelRoomItems.length > 0
        ? hotelRoomItems.reduce((s, r) => s + (Number(r.rooms) || 0), 0)
        : Math.max(1, Number(rawQ.rooms) || 1);
    const nights =
      Math.max(
        1,
        Number(rawQ.nights) ||
          (hotelRoomItems?.[0]?.nights ? Number(hotelRoomItems[0].nights) : 0) ||
          1
      );
    rawQ.rooms = rooms;
    rawQ.nights = nights;
    unitDivisor = rooms * nights;
    quantityPrimary = `${rooms} Room × ${nights} Nights`;

    if (hotelRoomItems && hotelRoomItems.length > 0) {
      roomBreakdownText = hotelRoomItems.map((r) => `${r.rooms} ${r.roomType}`).join(", ");
      quantityBreakdown = roomBreakdownText;
    } else if (details?.multiRoomType || (details?.roomTypes && details.roomTypes.length > 0)) {
      roomBreakdownText = details.multiRoomType || details.roomTypes?.join(", ");
      quantityBreakdown = roomBreakdownText;
    } else if (decoded?.multiRoomType) {
      roomBreakdownText = decoded.multiRoomType;
      quantityBreakdown = decoded.multiRoomType;
    }
    unitSellLabel = "/ Room / Night";
    unitCostLabel = "/ Room / Night";
  } else if (booking.service === "Visa") {
    const pax = Math.max(1, Number(rawQ.pax) || 1);
    rawQ.pax = pax;
    unitDivisor = pax;
    quantityPrimary = `${pax} Pax`;
    if (fullGroup && fullGroup > 0) {
      const emptySeats = Math.max(0, fullGroup - pax);
      quantityBreakdown = `${visaProduct || "Visa All-In"} · Full Group ${fullGroup} Pax (Kosong ${emptySeats} Seat)`;
    } else if (visaProduct) {
      quantityBreakdown = visaProduct;
    }
    unitSellLabel = "/ Pax";
    unitCostLabel = "/ Pax";
  } else if (booking.service === "Ticket") {
    const pax = Math.max(1, Number(rawQ.pax) || 1);
    rawQ.pax = pax;
    unitDivisor = pax;
    quantityPrimary = `${pax} Kursi / Pax`;
    const meta = [airline, route].filter(Boolean).join(" · ");
    if (meta) quantityBreakdown = meta;
    unitSellLabel = "/ Pax";
    unitCostLabel = "/ Pax";
  } else if (booking.service === "Haramain") {
    const pax = Math.max(1, Number(rawQ.pax) || 1);
    rawQ.pax = pax;
    unitDivisor = pax;
    quantityPrimary = `${pax} Kursi / Pax`;
    if (route) quantityBreakdown = `Rute ${route}`;
    unitSellLabel = "/ Kursi";
    unitCostLabel = "/ Kursi";
  } else if (booking.service === "Vehicle") {
    const units = Math.max(1, Number(rawQ.units ?? rawQ.qty) || 1);
    const days = Math.max(1, Number(rawQ.days) || 1);
    rawQ.units = units;
    rawQ.days = days;
    unitDivisor = units * days;
    quantityPrimary = `${units} Unit × ${days} Hari`;
    const meta = [vehicleType, armadaRoute].filter(Boolean).join(" · ");
    if (meta) quantityBreakdown = meta;
    unitSellLabel = "/ Unit / Hari";
    unitCostLabel = "/ Unit / Hari";
  } else if (booking.service === "LA / City Tour") {
    const pax = Math.max(1, Number(rawQ.pax) || 1);
    const days = Math.max(1, Number(rawQ.days) || 1);
    rawQ.pax = pax;
    rawQ.days = days;
    unitDivisor = pax * days;
    quantityPrimary = `${pax} Pax × ${days} Hari`;
    if (packageName) quantityBreakdown = packageName;
    unitSellLabel = "/ Pax / Hari";
    unitCostLabel = "/ Pax / Hari";
  } else if (booking.service === "LA B2B" || details?.isLaB2B) {
    const pax = Math.max(1, Number(rawQ.pax || details?.paxTotal) || 1);
    const days = Math.max(1, Number(rawQ.days || details?.daysTotal) || 1);
    rawQ.pax = pax;
    rawQ.days = days;
    unitDivisor = pax;
    quantityPrimary = `${pax} Pax × ${days} Hari`;
    const compCount = details?.laComponents?.length || 0;
    quantityBreakdown = [packageName || "Paket LA B2B", compCount > 0 ? `${compCount} Komponen` : ""]
      .filter(Boolean)
      .join(" · ");
    unitSellLabel = "/ Pax";
    unitCostLabel = "/ Pax";
  }

  const unitSellRate =
    totalSell > 0
      ? Number((totalSell / Math.max(1, unitDivisor)).toFixed(2))
      : safeNum(details?.sellRate || decoded?.sellRate);
  const unitCostRate =
    totalCost > 0
      ? Number((totalCost / Math.max(1, unitDivisor)).toFixed(2))
      : safeNum(details?.costRate || decoded?.costRate);

  const cleanOrderDescription =
    decoded?.isEncoded && decoded.cleanOrderDescription
      ? decoded.cleanOrderDescription
      : hasEncodedSpecTokens(booking.description)
      ? `${booking.service}${hotelName ? ` — ${hotelName}` : ""}`
      : String(booking.description || "—");

  const cleanItemSummary =
    decoded?.cleanItemSummary ||
    describeServiceDetails(booking.service, {
      ...(details || { quantities: rawQ, sellRate: unitSellRate, costRate: unitCostRate }),
      quantities: rawQ,
      hotelName,
      hotelCity,
      hotelRoomItems,
      multiRoomType: roomBreakdownText || details?.multiRoomType,
      airline,
      route,
      armadaRoute,
      vehicleType,
      visaProduct,
      packageName,
      itemSummary: details?.itemSummary && !hasEncodedSpecTokens(details.itemSummary) ? details.itemSummary : undefined,
    });

  return {
    serviceLabel: SERVICE_FORMULAS[booking.service as ServiceKey]?.label || booking.service,
    cleanOrderDescription,
    cleanItemSummary: cleanItemSummary || quantityPrimary,
    sellCurrency,
    costCurrency,
    quantityPrimary,
    quantityBreakdown,
    unitSellRate,
    unitSellLabel,
    unitCostRate,
    unitCostLabel,
    totalSell,
    totalCost,
    quantities: rawQ,
    hotelName,
    hotelCity,
    hotelRoomItems,
    roomBreakdownText,
    airline,
    route,
    armadaRoute,
    vehicleType,
    visaProduct,
    fullGroup,
    chargeSeat,
    hppVisaOnly,
    packageName,
    laComponents: details?.laComponents,
    notes: details?.notes,
  };
}

// ---------------------------------------------------------------------------
// SHARED CURRENCY, FORMATTING & PAYOUT GUARD HELPERS
// ---------------------------------------------------------------------------

export function safeNum(v: number | string | null | undefined): number {
  const n = Number(v || 0);
  return Number.isFinite(n) ? n : 0;
}

export function formatMoney(v: number | string | null | undefined, currency = "IDR"): string {
  const n = safeNum(v);
  return `${currency} ${n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export interface PayoutGuardPayment {
  direction: string;
  currency?: string | null;
  amount: number | string;
  baseAmount?: number | string | null;
  actualRate?: number | string | null;
  originCurrency?: string | null;
  originRate?: number | string | null;
  originAmount?: number | string | null;
  approvalStatus?: string | null;
}

export interface VendorPayoutGuardResult {
  allowed: boolean;
  mode: "SAME_CURRENCY" | "BASE_IDR";
  unitLabel: string;
  approvedIn: number;
  pendingIn: number;
  existingOut: number;
  projectedOut: number;
  availableBalance: number;
  reason: string | null;
}

/**
 * Validates that outbound vendor payouts never exceed approved inbound client receipts.
 * - Counts only non-pending (`approvalStatus !== "PENDING_APPROVAL"`) client Pay In rows.
 * - Compares in original currency only when sellCurrency === costCurrency === payoutCurrency
 *   AND every existing booking payment matches that same currency; otherwise normalizes to BASE_IDR.
 */
export function evaluateVendorPayoutGuard(params: {
  bookingPayments: PayoutGuardPayment[];
  sellCurrency: string;
  costCurrency: string;
  payoutAmount: number;
  payoutRate: number;
  payoutCurrency?: string;
}): VendorPayoutGuardResult {
  const sellCur = (params.sellCurrency || "SAR").toUpperCase();
  const costCur = (params.costCurrency || "SAR").toUpperCase();
  const payoutCur = (params.payoutCurrency || costCur).toUpperCase();
  const activeBookingPayments = params.bookingPayments.filter(
    (p) => !isRemittanceAdminFeePayment(p as PaymentConversionInput)
  );
  const sameCurrency =
    sellCur === costCur &&
    payoutCur === costCur &&
    activeBookingPayments.every((p) => String(p.currency || sellCur).toUpperCase() === costCur);

  const toBaseIdr = (p: PayoutGuardPayment): number => {
    const explicitBase = safeNum(p.baseAmount);
    if (explicitBase !== 0) return explicitBase;
    const rate = safeNum(p.actualRate) || (String(p.currency || "").toUpperCase() === "IDR" ? 1 : getDefaultManualRate(String(p.currency || "SAR")));
    return safeNum(p.amount) * rate;
  };

  const inRows = activeBookingPayments.filter((p) => String(p.direction || "").toLowerCase() === "in");
  const outRows = activeBookingPayments.filter((p) => String(p.direction || "").toLowerCase() === "out");

  const approvedInRows = inRows.filter((p) => (p.approvalStatus || "APPROVED") !== "PENDING_APPROVAL");
  const pendingInRows = inRows.filter((p) => p.approvalStatus === "PENDING_APPROVAL");

  const unitLabel = sameCurrency ? costCur : "IDR";
  const approvedIn = sameCurrency
    ? approvedInRows.reduce((s, p) => s + safeNum(p.amount), 0)
    : approvedInRows.reduce((s, p) => s + toBaseIdr(p), 0);
  const pendingIn = sameCurrency
    ? pendingInRows.reduce((s, p) => s + safeNum(p.amount), 0)
    : pendingInRows.reduce((s, p) => s + toBaseIdr(p), 0);
  const existingOut = sameCurrency
    ? outRows.reduce((s, p) => s + safeNum(p.amount), 0)
    : outRows.reduce((s, p) => s + toBaseIdr(p), 0);

  const payoutNormalized = sameCurrency
    ? Math.max(0, safeNum(params.payoutAmount))
    : Math.max(0, safeNum(params.payoutAmount) * (safeNum(params.payoutRate) || (payoutCur === "IDR" ? 1 : getDefaultManualRate(payoutCur))));

  const projectedOut = existingOut + payoutNormalized;
  const availableBalance = Math.max(0, approvedIn - existingOut);
  const tolerance = sameCurrency ? 0.001 : 1;

  if (approvedIn <= 0) {
    const reason =
      pendingIn > 0
        ? `Pemasukan dari client (${formatMoney(pendingIn, unitLabel)}) masih berstatus PENDING_APPROVAL dan menunggu persetujuan Finance.`
        : `Belum ada pemasukan tervalidasi dari client untuk booking ini. Pengeluaran vendor (${costCur}) harus menunggu dana masuk (${unitLabel}).`;
    return {
      allowed: false,
      mode: sameCurrency ? "SAME_CURRENCY" : "BASE_IDR",
      unitLabel,
      approvedIn,
      pendingIn,
      existingOut,
      projectedOut,
      availableBalance,
      reason,
    };
  }

  if (projectedOut > approvedIn + tolerance) {
    const scopeNote = sameCurrency
      ? `dalam mata uang asal (${costCur})`
      : `dalam ekuivalen IDR (lintas mata uang ${sellCur}/${payoutCur} → ${costCur})`;
    return {
      allowed: false,
      mode: sameCurrency ? "SAME_CURRENCY" : "BASE_IDR",
      unitLabel,
      approvedIn,
      pendingIn,
      existingOut,
      projectedOut,
      availableBalance,
      reason: `Pengeluaran vendor (${formatMoney(projectedOut, unitLabel)}) tidak boleh melebihi pemasukan client tervalidasi (${formatMoney(approvedIn, unitLabel)}) ${scopeNote}.`,
    };
  }

  return {
    allowed: true,
    mode: sameCurrency ? "SAME_CURRENCY" : "BASE_IDR",
    unitLabel,
    approvedIn,
    pendingIn,
    existingOut,
    projectedOut,
    availableBalance,
    reason: null,
  };
}

// ---------------------------------------------------------------------------
// CROSS-CURRENCY PARTIAL PAYMENT CONVERSION & PERCENTAGE PROGRESS HELPERS
// ---------------------------------------------------------------------------

export interface PaymentConversionInput {
  id?: number;
  number?: string | null;
  bookingId?: number | null;
  direction?: string | null;
  currency?: string | null;
  amount: number | string;
  actualRate?: number | string | null;
  baseAmount?: number | string | null;
  originCurrency?: string | null;
  originRate?: number | string | null;
  originAmount?: number | string | null;
  approvalStatus?: string | null;
  termin?: number | null;
  method?: string | null;
  notes?: string | null;
  isAdminFee?: boolean | null;
}

export interface BookingConversionInput {
  id?: number;
  currency?: string | null;
  clientCurrency?: string | null;
  vendorCurrency?: string | null;
  sell?: number | string | null;
  hpp?: number | string | null;
  serviceDetails?: string | null;
  invoiceDate?: string | null;
}

export interface ConvertedPaymentResult {
  paymentCurrency: string;
  paymentAmount: number;
  transactionRate: number;
  baseIdr: number;
  originCurrency: string;
  originRate: number;
  convertedAmount: number;
  isCrossCurrency: boolean;
  percentageOfTotal: number;
}

export interface BookingSideProgress<TPayment extends PaymentConversionInput = PaymentConversionInput> {
  direction: "in" | "out";
  originCurrency: string;
  originRateFallback: number;
  totalBill: number;
  paidOriginal: number;
  paidIdr: number;
  remainingOriginal: number;
  rawPercentage: number;
  percentage: number;
  status: "Paid" | "Partial" | "Unpaid";
  isPaid: boolean;
  isPartial: boolean;
  items: Array<{
    payment: TPayment;
    conversion: ConvertedPaymentResult;
  }>;
}

export function resolveBookingOriginCurrency(
  booking: BookingConversionInput | null | undefined,
  direction: "in" | "out"
): string {
  if (!booking) return "SAR";
  const raw =
    direction === "in"
      ? booking.clientCurrency || booking.currency
      : booking.vendorCurrency || booking.currency;
  return String(raw || "SAR").toUpperCase();
}

export function isRemittanceAdminFeePayment(
  payment:
    | {
        number?: string | null;
        method?: string | null;
        notes?: string | null;
        isAdminFee?: boolean | null;
      }
    | null
    | undefined
): boolean {
  if (!payment) return false;
  if (payment.isAdminFee === true) return true;
  if (String(payment.method || "").trim().toUpperCase() === "REMITTANCE_ADMIN_FEE") return true;
  if (String(payment.number || "").trim().toUpperCase().startsWith("POUT-ADM-")) return true;
  if (String(payment.notes || "").includes("[REMITTANCE_ADMIN_FEE")) return true;
  return false;
}

export interface BookingContractRateSummary {
  originCurrency: string;
  isTemporary: boolean;
  transactionCount: number;
  rates: number[];
  temporaryRate: number;
  rawAverageRate: number;
  averageRate: number;
  effectiveRate: number;
}

function readStoredTemporaryRate(
  booking: BookingConversionInput | null | undefined,
  direction: "in" | "out"
): number {
  const originCur = resolveBookingOriginCurrency(booking, direction);
  if (originCur === "IDR") return 1;
  if (booking?.serviceDetails) {
    try {
      const details = JSON.parse(booking.serviceDetails) as Record<string, unknown>;
      const sellCur = resolveBookingOriginCurrency(booking, "in");
      const costCur = resolveBookingOriginCurrency(booking, "out");
      if (direction === "in") {
        const initRate = Number(details?.initialContractRate);
        if (Number.isFinite(initRate) && initRate > 0) return initRate;
        const mRate = Number(details?.manualExchangeRate);
        if (Number.isFinite(mRate) && mRate > 0) return mRate;
        const tRate = Number((details?.paymentTenor as Record<string, unknown> | undefined)?.manualExchangeRate);
        if (Number.isFinite(tRate) && tRate > 0) return tRate;
      } else {
        const initVRate = Number(details?.initialVendorExchangeRate);
        if (Number.isFinite(initVRate) && initVRate > 0) return initVRate;
        const vRate = Number(details?.vendorExchangeRate);
        if (Number.isFinite(vRate) && vRate > 0) return vRate;
        if (sellCur === costCur) {
          const initRate = Number(details?.initialContractRate);
          if (Number.isFinite(initRate) && initRate > 0) return initRate;
          const mRate = Number(details?.manualExchangeRate);
          if (Number.isFinite(mRate) && mRate > 0) return mRate;
          const tRate = Number((details?.paymentTenor as Record<string, unknown> | undefined)?.manualExchangeRate);
          if (Number.isFinite(tRate) && tRate > 0) return tRate;
        }
      }
    } catch {
      // ignore invalid JSON
    }
  }
  return getDefaultManualRate(originCur);
}

/**
 * Computes the auto-averaged exchange rate from all active non-admin-fee payments for a booking side.
 * Temporary contract rate acts as initial fallback until >= 1 payment is recorded, then switches
 * dynamically to `Math.ceil((sum of payment origin rates / N))` (e.g. (4850+4830+4775)/3 = 4819).
 */
export function computeBookingAverageTransactionRate<TPayment extends PaymentConversionInput>(
  booking: BookingConversionInput | null | undefined,
  payments: TPayment[] = [],
  direction: "in" | "out" = "in"
): BookingContractRateSummary {
  const originCurrency = resolveBookingOriginCurrency(booking, direction);
  const temporaryRate = readStoredTemporaryRate(booking, direction);
  if (originCurrency === "IDR") {
    return {
      originCurrency,
      isTemporary: false,
      transactionCount: 0,
      rates: [],
      temporaryRate: 1,
      rawAverageRate: 1,
      averageRate: 1,
      effectiveRate: 1,
    };
  }

  const relevant = (payments || []).filter((p) => {
    if (String(p.direction || "").toLowerCase() !== direction) return false;
    if (booking?.id != null && p.bookingId !== undefined) {
      if (p.bookingId === null || Number(p.bookingId) !== Number(booking.id)) {
        return false;
      }
    }
    if (isPaymentVoidedOrReversal(p)) return false;
    if (isRemittanceAdminFeePayment(p)) return false;
    return true;
  });

  const rates: number[] = [];
  for (const p of relevant) {
    const payCur = String(p.currency || originCurrency).toUpperCase();
    let usedRate = 0;
    if (payCur === originCurrency) {
      usedRate = safeNum(p.actualRate);
    } else if (
      (!p.originCurrency || String(p.originCurrency).toUpperCase() === originCurrency) &&
      safeNum(p.originRate) > 0
    ) {
      usedRate = safeNum(p.originRate);
    } else if (safeNum(p.baseAmount) > 0 && safeNum(p.originAmount) > 0) {
      usedRate = Math.abs(safeNum(p.baseAmount)) / Math.abs(safeNum(p.originAmount));
    }
    if (Number.isFinite(usedRate) && usedRate > 0) {
      rates.push(Number(usedRate.toFixed(4)));
    }
  }

  if (rates.length === 0) {
    return {
      originCurrency,
      isTemporary: true,
      transactionCount: 0,
      rates: [],
      temporaryRate,
      rawAverageRate: temporaryRate,
      averageRate: temporaryRate,
      effectiveRate: temporaryRate,
    };
  }

  const sum = rates.reduce((acc, r) => acc + r, 0);
  const rawAvg = sum / rates.length;
  const averageRate = Math.ceil(Number(rawAvg.toFixed(4)));

  return {
    originCurrency,
    isTemporary: false,
    transactionCount: rates.length,
    rates,
    temporaryRate,
    rawAverageRate: Number(rawAvg.toFixed(2)),
    averageRate,
    effectiveRate: averageRate,
  };
}

/**
 * Updates `booking.serviceDetails` JSON so `initialContractRate` keeps the original temporary patokan
 * while `manualExchangeRate` (and `paymentTenor.manualExchangeRate`) & `vendorExchangeRate` auto-sync
 * to the average of actual recorded transaction rates.
 */
export function syncServiceDetailsWithAverageRates<TPayment extends PaymentConversionInput>(
  serviceDetailsRaw: string | null | undefined,
  booking: BookingConversionInput,
  allBookingPayments: TPayment[]
): {
  updatedDetailsJson: string;
  inRateInfo: BookingContractRateSummary;
  outRateInfo: BookingContractRateSummary;
} {
  let details: Record<string, unknown> = {};
  if (serviceDetailsRaw) {
    try {
      const parsed = JSON.parse(serviceDetailsRaw);
      if (parsed && typeof parsed === "object") details = { ...parsed };
    } catch {
      details = {};
    }
  }

  const inCur = resolveBookingOriginCurrency(booking, "in");
  const outCur = resolveBookingOriginCurrency(booking, "out");

  if (inCur !== "IDR") {
    const existingManual = Number(details.manualExchangeRate);
    const tenorManual = Number((details.paymentTenor as Record<string, unknown> | undefined)?.manualExchangeRate);
    if (!(Number(details.initialContractRate) > 0)) {
      const fallbackInit =
        Number.isFinite(existingManual) && existingManual > 0
          ? existingManual
          : Number.isFinite(tenorManual) && tenorManual > 0
          ? tenorManual
          : getDefaultManualRate(inCur);
      details.initialContractRate = fallbackInit;
    }
  }
  if (outCur !== "IDR") {
    const existingVendor = Number(details.vendorExchangeRate);
    if (!(Number(details.initialVendorExchangeRate) > 0) && Number.isFinite(existingVendor) && existingVendor > 0) {
      details.initialVendorExchangeRate = existingVendor;
    }
  }

  const hydratedBooking: BookingConversionInput = {
    ...booking,
    serviceDetails: JSON.stringify(details),
  };

  const inRateInfo = computeBookingAverageTransactionRate(hydratedBooking, allBookingPayments, "in");
  const outRateInfo = computeBookingAverageTransactionRate(hydratedBooking, allBookingPayments, "out");

  if (inCur !== "IDR") {
    const effectiveInRate = inRateInfo.transactionCount > 0 ? inRateInfo.averageRate : Number(details.initialContractRate || getDefaultManualRate(inCur));
    details.manualExchangeRate = effectiveInRate;
    details.contractRateMode = inRateInfo.transactionCount > 0 ? "AVERAGE_ACTUAL_PAYMENTS" : "TEMPORARY";
    details.contractRateTransactionCount = inRateInfo.transactionCount;
    details.contractRateHistory = inRateInfo.rates;
    if (details.paymentTenor && typeof details.paymentTenor === "object") {
      const pt = { ...(details.paymentTenor as Record<string, unknown>) };
      pt.manualExchangeRate = effectiveInRate;
      details.paymentTenor = pt;
    }
  }

  if (outCur !== "IDR") {
    if (outRateInfo.transactionCount > 0) {
      details.vendorExchangeRate = outRateInfo.averageRate;
      details.vendorRateMode = "AVERAGE_ACTUAL_PAYMENTS";
      details.vendorRateTransactionCount = outRateInfo.transactionCount;
      details.vendorRateHistory = outRateInfo.rates;
    } else if (Number(details.initialVendorExchangeRate) > 0) {
      details.vendorExchangeRate = Number(details.initialVendorExchangeRate);
      details.vendorRateMode = "TEMPORARY";
      details.vendorRateTransactionCount = 0;
      details.vendorRateHistory = [];
    } else {
      details.vendorRateMode = "TEMPORARY";
      details.vendorRateTransactionCount = 0;
      details.vendorRateHistory = [];
    }
  }

  return {
    updatedDetailsJson: JSON.stringify(details),
    inRateInfo,
    outRateInfo,
  };
}

export function resolveBookingOriginRate(
  booking: BookingConversionInput | null | undefined,
  direction: "in" | "out",
  payments?: PaymentConversionInput[]
): number {
  const originCur = resolveBookingOriginCurrency(booking, direction);
  if (originCur === "IDR") return 1;
  if (payments && payments.length > 0) {
    const avg = computeBookingAverageTransactionRate(booking, payments, direction);
    if (avg.transactionCount > 0 && avg.averageRate > 0) {
      return avg.averageRate;
    }
  }
  if (booking?.serviceDetails) {
    try {
      const details = JSON.parse(booking.serviceDetails) as Record<string, unknown>;
      const sellCur = resolveBookingOriginCurrency(booking, "in");
      const costCur = resolveBookingOriginCurrency(booking, "out");
      if (direction === "in") {
        const mRate = Number(details?.manualExchangeRate);
        if (Number.isFinite(mRate) && mRate > 0) return mRate;
        const tRate = Number((details?.paymentTenor as Record<string, unknown> | undefined)?.manualExchangeRate);
        if (Number.isFinite(tRate) && tRate > 0) return tRate;
      } else {
        const vRate = Number(details?.vendorExchangeRate);
        if (Number.isFinite(vRate) && vRate > 0) return vRate;
        if (sellCur === costCur) {
          const mRate = Number(details?.manualExchangeRate);
          if (Number.isFinite(mRate) && mRate > 0) return mRate;
          const tRate = Number((details?.paymentTenor as Record<string, unknown> | undefined)?.manualExchangeRate);
          if (Number.isFinite(tRate) && tRate > 0) return tRate;
        }
      }
    } catch {
      // ignore invalid JSON
    }
  }
  return getDefaultManualRate(originCur);
}

export function isBookingCancelled(booking: { status?: string | null } | null | undefined): boolean {
  const s = String(booking?.status || "").trim().toLowerCase();
  return s === "cancelled" || s === "canceled" || s === "dibatalkan";
}

export function isPaymentVoided(payment: { approvalStatus?: string | null } | null | undefined): boolean {
  return String(payment?.approvalStatus || "").trim().toUpperCase() === "VOIDED";
}

export function isPaymentReversal(
  payment: { approvalStatus?: string | null; amount?: number | string | null } | null | undefined
): boolean {
  if (!payment) return false;
  return (
    String(payment.approvalStatus || "").trim().toUpperCase() === "REVERSAL" ||
    safeNum(payment.amount) < 0
  );
}

export function isPaymentVoidedOrReversal(
  payment: { approvalStatus?: string | null; amount?: number | string | null } | null | undefined
): boolean {
  return isPaymentVoided(payment) || isPaymentReversal(payment);
}

export interface PaymentCorrectionMeta {
  voidedBy?: { reversalId: number; reversalNumber: string; date?: string };
  reversalOf?: { originalId: number; originalNumber: string; termin?: string };
  reallocatedTo?: { bookingId: number; bookingRef: string; newPaymentNumber?: string };
  reallocatedFrom?: { bookingId: number; bookingRef: string; originalNumber?: string };
}

export function parsePaymentCorrectionMeta(notes?: string | null): PaymentCorrectionMeta {
  const text = String(notes || "");
  const meta: PaymentCorrectionMeta = {};
  const voidMatch = text.match(/\[VOIDED_BY:#(\d+)\|([^|\]]+)(?:\|([^\]]+))?\]/);
  if (voidMatch) {
    meta.voidedBy = {
      reversalId: Number(voidMatch[1]),
      reversalNumber: voidMatch[2],
      date: voidMatch[3],
    };
  }
  const revMatch = text.match(/\[REVERSAL_OF:#(\d+)\|([^|\]]+)(?:\|([^\]]+))?\]/);
  if (revMatch) {
    meta.reversalOf = {
      originalId: Number(revMatch[1]),
      originalNumber: revMatch[2],
      termin: revMatch[3],
    };
  }
  const toMatch = text.match(/\[REALLOCATED_TO:#(\d+)\|([^|\]]+)(?:\|([^\]]+))?\]/);
  if (toMatch) {
    meta.reallocatedTo = {
      bookingId: Number(toMatch[1]),
      bookingRef: toMatch[2],
      newPaymentNumber: toMatch[3],
    };
  }
  const fromMatch = text.match(/\[REALLOCATED_FROM:#(\d+)\|([^|\]]+)(?:\|([^\]]+))?\]/);
  if (fromMatch) {
    meta.reallocatedFrom = {
      bookingId: Number(fromMatch[1]),
      bookingRef: fromMatch[2],
      originalNumber: fromMatch[3],
    };
  }
  return meta;
}

/**
 * Converts a payment record into the booking's original currency (clientCurrency or vendorCurrency)
 * using the transaction-time exchange rate ("Aktual Kurs"):
 * - Same currency -> 1:1 exact amount.
 * - Origin IDR & foreign payment -> exact baseAmount (amount * actualRate).
 * - Origin foreign & IDR/other FX payment -> baseAmount / originRate (locked at transaction time if stored).
 * - Preserves negative signs for immutable REVERSAL entries so original + reversal cancel out cleanly to 0.00.
 */
export function convertPaymentToOriginCurrency(
  payment: PaymentConversionInput,
  originCurrency: string,
  fallbackOriginRate?: number,
  totalBill?: number
): ConvertedPaymentResult {
  const payCur = String(payment.currency || originCurrency || "IDR").toUpperCase();
  const origCur = String(originCurrency || payment.originCurrency || payCur || "SAR").toUpperCase();
  const rawPayAmt = safeNum(payment.amount);
  const rawBaseAmt = safeNum(payment.baseAmount);
  const sign = rawPayAmt < 0 || rawBaseAmt < 0 ? -1 : 1;
  const absPayAmt = Math.abs(rawPayAmt);

  const txRate =
    payCur === "IDR"
      ? 1
      : safeNum(payment.actualRate) > 0
      ? safeNum(payment.actualRate)
      : getDefaultManualRate(payCur);

  const absExplicitBase = Math.abs(rawBaseAmt);
  const absBaseIdr =
    absExplicitBase > 0
      ? Math.round(absExplicitBase * 100) / 100
      : Math.round(absPayAmt * txRate * 100) / 100;

  const isCrossCurrency = payCur !== origCur;
  const storedOrigMatches =
    !payment.originCurrency || String(payment.originCurrency).toUpperCase() === origCur;

  let originRate: number;
  if (origCur === "IDR") {
    originRate = 1;
  } else if (!isCrossCurrency) {
    originRate = txRate;
  } else if (storedOrigMatches && safeNum(payment.originRate) > 0) {
    originRate = safeNum(payment.originRate);
  } else if (safeNum(fallbackOriginRate) > 0) {
    originRate = safeNum(fallbackOriginRate);
  } else {
    originRate = getDefaultManualRate(origCur);
  }

  let absConvertedAmount: number;
  if (!isCrossCurrency) {
    absConvertedAmount = Math.round(absPayAmt * 100) / 100;
  } else if (storedOrigMatches && Math.abs(safeNum(payment.originAmount)) > 0) {
    absConvertedAmount = Math.round(Math.abs(safeNum(payment.originAmount)) * 100) / 100;
  } else if (origCur === "IDR") {
    absConvertedAmount = Math.round(absBaseIdr * 100) / 100;
  } else {
    absConvertedAmount =
      originRate > 0 ? Math.round((absBaseIdr / originRate) * 100) / 100 : Math.round(absPayAmt * 100) / 100;
  }

  const payAmt = sign * absPayAmt;
  const baseIdr = sign * absBaseIdr;
  const convertedAmount = sign * absConvertedAmount;
  const bill = safeNum(totalBill);
  const percentageOfTotal =
    bill > 0 ? Math.round((convertedAmount / bill) * 1000) / 10 : 0;

  return {
    paymentCurrency: payCur,
    paymentAmount: payAmt,
    transactionRate: txRate,
    baseIdr,
    originCurrency: origCur,
    originRate,
    convertedAmount,
    isCrossCurrency,
    percentageOfTotal,
  };
}

/**
 * Computes full partial payment progress for Agent ('in') or Vendor ('out') side of a booking,
 * converting any cross-currency payments using transaction-time Aktual Kurs and returning percentage progress.
 */
export function computeBookingSideProgress<TPayment extends PaymentConversionInput>(
  booking: BookingConversionInput,
  payments: TPayment[],
  direction: "in" | "out"
): BookingSideProgress<TPayment> {
  const originCurrency = resolveBookingOriginCurrency(booking, direction);

  const relevant = (payments || []).filter((p) => {
    const dirMatch = String(p.direction || "").toLowerCase() === direction;
    if (!dirMatch) return false;
    if (isRemittanceAdminFeePayment(p)) return false;
    if (booking.id != null && p.bookingId !== undefined) {
      return p.bookingId !== null && Number(p.bookingId) === Number(booking.id);
    }
    return true;
  });

  const originRateFallback = resolveBookingOriginRate(booking, direction, relevant);
  const totalBill = isBookingCancelled(booking as { status?: string | null })
    ? 0
    : Math.max(0, safeNum(direction === "in" ? booking.sell : booking.hpp));

  const items = relevant.map((payment) => ({
    payment,
    conversion: convertPaymentToOriginCurrency(payment, originCurrency, originRateFallback, totalBill),
  }));

  const paidOriginal =
    Math.round(items.reduce((sum, x) => sum + x.conversion.convertedAmount, 0) * 100) / 100;
  const paidIdr = Math.round(items.reduce((sum, x) => sum + x.conversion.baseIdr, 0) * 100) / 100;
  const remainingOriginal = Math.max(0, Math.round((totalBill - paidOriginal) * 100) / 100);
  const rawPercentage = totalBill > 0 ? Math.round((paidOriginal / totalBill) * 1000) / 10 : 0;
  const percentage = Math.min(100, Math.max(0, rawPercentage));
  const isPaid = totalBill > 0 && paidOriginal >= totalBill - 0.01;
  const isPartial = !isPaid && paidOriginal > 0;
  const status: "Paid" | "Partial" | "Unpaid" = isPaid ? "Paid" : isPartial ? "Partial" : "Unpaid";

  return {
    direction,
    originCurrency,
    originRateFallback,
    totalBill,
    paidOriginal,
    paidIdr,
    remainingOriginal,
    rawPercentage,
    percentage,
    status,
    isPaid,
    isPartial,
    items,
  };
}

export function formatPaymentPct(pct: number): string {
  const n = Number.isFinite(pct) ? pct : 0;
  return `${Number.isInteger(n) ? n.toFixed(0) : n.toFixed(1)}%`;
}

export interface ActualPaymentTenorInput extends PaymentConversionInput {
  number?: string | null;
  transactionDate?: string | null;
  description?: string | null;
  method?: string | null;
}

/**
 * Computes Skema Tenor & Realisasi Kas strictly from actual recorded payments
 * with their prevailing exchange rates (actualRate / originRate), rather than mandatory % targets.
 */
export function computeActualCashTenorSummary<TPayment extends ActualPaymentTenorInput>(
  booking: BookingConversionInput,
  payments: TPayment[],
  direction: "in" | "out" = "in"
): ActualCashTenorSummary {
  const originCurrency = resolveBookingOriginCurrency(booking, direction);
  const totalBill = isBookingCancelled(booking as { status?: string | null })
    ? 0
    : Math.max(0, safeNum(direction === "in" ? booking.sell : booking.hpp));

  const activePayments = (payments || [])
    .filter((p) => {
      if (String(p.direction || "").toLowerCase() !== direction) return false;
      if (isRemittanceAdminFeePayment(p)) return false;
      if (booking.id != null && p.bookingId !== undefined) {
        if (p.bookingId === null || Number(p.bookingId) !== Number(booking.id)) {
          return false;
        }
      }
      return !isPaymentVoidedOrReversal(p);
    })
    .slice()
    .sort((a, b) => {
      const da = String(a.transactionDate || "");
      const db = String(b.transactionDate || "");
      if (da !== db) return da.localeCompare(db);
      const ta = Number(a.termin) || 0;
      const tb = Number(b.termin) || 0;
      if (ta !== tb) return ta - tb;
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });

  const avgRateInfo = computeBookingAverageTransactionRate(booking, activePayments, direction);
  const referenceRate = avgRateInfo.effectiveRate;

  let cumulativeOrigin = 0;
  let totalPaidIdr = 0;

  const entries: ActualCashRealizationEntry[] = activePayments.map((p, idx) => {
    const conv = convertPaymentToOriginCurrency(p, originCurrency, referenceRate, totalBill);
    cumulativeOrigin = Math.round((cumulativeOrigin + conv.convertedAmount) * 100) / 100;
    totalPaidIdr = Math.round((totalPaidIdr + conv.baseIdr) * 100) / 100;
    const remainingAfter = Math.max(0, Math.round((totalBill - cumulativeOrigin) * 100) / 100);
    const cumulativePct =
      totalBill > 0 ? Math.min(100, Math.round((cumulativeOrigin / totalBill) * 1000) / 10) : 0;

    return {
      termin: Number(p.termin) > 0 ? Number(p.termin) : idx + 1,
      paymentId: p.id,
      paymentNumber: String(p.number || `PAY-${idx + 1}`),
      label: String(p.description || "").trim() || `Pembayaran Aktual Tahap ${idx + 1}`,
      transactionDate: String(p.transactionDate || booking.invoiceDate || "").slice(0, 10),
      paymentCurrency: conv.paymentCurrency,
      paymentAmount: conv.paymentAmount,
      prevailingRate: conv.transactionRate,
      baseAmountIdr: conv.baseIdr,
      originCurrency: conv.originCurrency,
      originRate: conv.originRate,
      realizedOriginAmount: conv.convertedAmount,
      realizedPercentage: conv.percentageOfTotal,
      cumulativeOriginAmount: cumulativeOrigin,
      cumulativePercentage: cumulativePct,
      remainingAfterOrigin: remainingAfter,
      method: p.method || "Bank Transfer",
      approvalStatus: p.approvalStatus || "APPROVED",
    };
  });

  const remainingOrigin = Math.max(0, Math.round((totalBill - cumulativeOrigin) * 100) / 100);
  const realizedPercentage =
    totalBill > 0 ? Math.min(100, Math.round((cumulativeOrigin / totalBill) * 1000) / 10) : 0;
  const remainingPercentage =
    totalBill > 0 ? Math.max(0, Math.round((100 - realizedPercentage) * 10) / 10) : 0;
  const weightedEffectiveRate =
    originCurrency === "IDR"
      ? 1
      : cumulativeOrigin > 0
      ? Math.round((totalPaidIdr / cumulativeOrigin) * 100) / 100
      : referenceRate;
  const remainingIdrAtReference =
    originCurrency === "IDR"
      ? Math.round(remainingOrigin)
      : Math.round(remainingOrigin * referenceRate);

  return {
    mode: "ACTUAL_PAYMENT_REALIZATION",
    direction,
    totalBillOriginal: totalBill,
    originalCurrency: originCurrency,
    referenceRate,
    initialTemporaryRate: avgRateInfo.temporaryRate,
    averageTransactionRate: avgRateInfo.averageRate,
    isContractRateTemporary: avgRateInfo.isTemporary,
    transactionRatesUsed: avgRateInfo.rates,
    totalBillIdrAtReference:
      originCurrency === "IDR" ? Math.round(totalBill) : Math.round(totalBill * referenceRate),
    totalPaidOrigin: cumulativeOrigin,
    totalPaidIdr,
    weightedEffectiveRate,
    realizedPercentage,
    remainingOrigin,
    remainingPercentage,
    remainingIdrAtReference,
    entries,
  };
}

/**
 * Builds a PaymentTenor snapshot representing actual paid tranches + prevailing rates
 * (with optional trailing open balance if not yet settled 100%).
 */
export function buildActualPaymentTenorSnapshot<TPayment extends ActualPaymentTenorInput>(
  booking: BookingConversionInput,
  payments: TPayment[]
): PaymentTenor {
  const summary = computeActualCashTenorSummary(booking, payments, "in");
  const milestones: PaymentTenorMilestone[] = summary.entries.map((e) => ({
    termin: e.termin,
    name: `${e.label} (${e.paymentNumber})`,
    dueDate: e.transactionDate || String(booking.invoiceDate || new Date().toISOString().slice(0, 10)),
    percentage: e.realizedPercentage,
    amountOriginal: e.realizedOriginAmount,
    manualRate: e.originRate,
    amountBaseIdr: e.baseAmountIdr,
    paymentCurrency: e.paymentCurrency,
    paymentAmount: e.paymentAmount,
    prevailingRate: e.prevailingRate,
  }));

  if (summary.remainingOrigin > 0.01) {
    milestones.push({
      termin: milestones.length + 1,
      name:
        milestones.length === 0
          ? "Tagihan Terbuka (Sesuai Pembayaran Aktual & Kurs Berlaku)"
          : "Sisa Tagihan Terbuka (Fleksibel Sesuai Kurs Berlaku)",
      dueDate: String(booking.invoiceDate || new Date().toISOString().slice(0, 10)),
      percentage: summary.remainingPercentage,
      amountOriginal: summary.remainingOrigin,
      manualRate: summary.entries.length > 0 ? summary.weightedEffectiveRate : summary.referenceRate,
      amountBaseIdr: summary.remainingIdrAtReference,
    });
  }

  const effectiveRate =
    summary.entries.length > 0 && summary.originalCurrency !== "IDR"
      ? summary.weightedEffectiveRate
      : summary.referenceRate;

  return {
    tenorType: "ACTUAL",
    tenorCount: Math.max(1, summary.entries.length || milestones.length),
    manualExchangeRate: effectiveRate,
    originalCurrency: summary.originalCurrency,
    totalSellOriginal: summary.totalBillOriginal,
    totalSellIdr:
      summary.totalPaidIdr > 0 && summary.remainingOrigin <= 0.01
        ? Math.round(summary.totalPaidIdr)
        : Math.round(summary.totalPaidIdr + summary.remainingIdrAtReference),
    milestones,
    notes: "Realisasi pembayaran aktual berdasarkan nominal dibayarkan & kurs berlaku (tanpa penetapan % wajib bayar).",
  };
}


