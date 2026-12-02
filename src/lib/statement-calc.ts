import {
  computeBookingSideProgress,
  convertPaymentToOriginCurrency,
  extractPaymentTenorFromBooking,
  getDefaultManualRate,
  isBookingCancelled,
  isRemittanceAdminFeePayment,
  resolveBookingOriginRate,
} from "@/lib/calc";

export type BookingLike = {
  id: number;
  reference: string;
  service: string;
  description: string;
  clientId: number | null;
  vendorId: number | null;
  currency: string;
  clientCurrency: string;
  vendorCurrency: string;
  sell: string;
  hpp: string;
  serviceDetails: string | null;
  invoiceDate: string;
  status: string;
};

export type PartyLike = {
  id: number;
  name: string;
  kind: string;
  code: string;
  status: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  website: string | null;
  taxNumber: string | null;
  picName: string | null;
  picRole: string | null;
  picPhone: string | null;
  picEmail: string | null;
  billingAddress: string | null;
  paymentTerms: number;
  preferredCurrency: string;
  bankName: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
};

export type PaymentLike = {
  id: number;
  number: string;
  direction: string;
  transactionDate: string;
  partyId: number;
  bookingId: number | null;
  description: string;
  currency: string;
  amount: string;
  actualRate: string;
  baseAmount: string;
  originCurrency?: string | null;
  originRate?: string | null;
  originAmount?: string | null;
  method: string;
  accountId: number;
  termin: number | null;
  approvalStatus: string;
  notes: string | null;
  attachmentName: string | null;
};

export type AccountLike = {
  id: number;
  code?: string;
  name: string;
  type?: string;
  currency?: string;
  openingBalance?: string;
  balance?: string | number;
  accountNumber?: string | null;
  bankName?: string | null;
};

export type StatementType = "Client" | "Vendor" | "Internal";

export interface StatementFilterState {
  tab: StatementType;
  partyId: string;
  serviceKey: string;
  bookingId: string;
  paymentStatus: "ALL" | "PAID" | "PARTIAL" | "UNPAID";
  datePreset: "ALL" | "TODAY" | "THIS_WEEK" | "THIS_MONTH" | "LAST_MONTH" | "CUSTOM";
  dateFrom: string;
  dateTo: string;
  transactionKind: "ALL" | "BOOKING_ONLY" | "PAYMENT_ONLY";
  showRunningBalance?: boolean;
  showTenorInfo?: boolean;
  includeCancelled?: boolean;
}

export interface StatementLedgerRow {
  id: string;
  date: string;
  type: "BOOKING" | "PAYMENT";
  direction: "in" | "out";
  bookingId: number | null;
  bookingRef: string;
  documentNumber: string;
  service: string;
  description: string;
  partyId: number | null;
  partyName: string;
  currency: string;
  debitAmount: number;
  creditAmount: number;
  runningBalance: number;
  actualRate?: number;
  baseAmountIdr?: number;
  originalPaymentAmount?: number;
  originalPaymentCurrency?: string;
  originRate?: number;
  percentageOfBill?: number;
  termin?: number | null;
  milestoneName?: string;
  manualExchangeRate?: number;
  tenorCount?: number;
  method?: string;
  accountName?: string;
}

export interface StatementSummary {
  totalDebit: number;
  totalCredit: number;
  netBalance: number;
  totalDebitIdr: number;
  totalCreditIdr: number;
  netBalanceIdr: number;
  bookingCount: number;
  paymentCount: number;
  primaryCurrency: string;
  hasMixedCurrencies?: boolean;
  currenciesPresent?: string[];
  internalTotalSell?: number;
  internalTotalHpp?: number;
  internalGrossProfit?: number;
  internalTotalSellIdr?: number;
  internalTotalHppIdr?: number;
  internalGrossProfitIdr?: number;
  internalCashIn?: number;
  internalCashOut?: number;
  internalNetCash?: number;
  internalCashInIdr?: number;
  internalCashOutIdr?: number;
  internalNetCashIdr?: number;
}

const num = (v: number | string | null | undefined) => Number(v || 0);
const sellCur = (b: BookingLike) => b.clientCurrency || b.currency || "SAR";
const costCur = (b: BookingLike) => b.vendorCurrency || b.currency || "SAR";

export function computeStatementData<
  TBooking extends BookingLike = BookingLike,
  TPayment extends PaymentLike = PaymentLike,
  TParty extends PartyLike = PartyLike,
  TAccount extends AccountLike = AccountLike,
>({
  bookings,
  payments,
  parties,
  accounts = [],
  filters,
}: {
  bookings: TBooking[];
  payments: TPayment[];
  parties: TParty[];
  accounts?: TAccount[];
  filters: StatementFilterState;
}) {
  const isClient = filters.tab === "Client";
  const isVendor = filters.tab === "Vendor";
  const isInternal = filters.tab === "Internal";

  let effectiveDateFrom = filters.dateFrom;
  let effectiveDateTo = filters.dateTo;
  if (filters.datePreset !== "ALL" && filters.datePreset !== "CUSTOM") {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const todayIso = fmt(now);
    if (filters.datePreset === "TODAY") {
      effectiveDateFrom = todayIso;
      effectiveDateTo = todayIso;
    } else if (filters.datePreset === "THIS_WEEK") {
      const day = now.getDay();
      const diffToMon = (day === 0 ? -6 : 1) - day;
      const mon = new Date(now);
      mon.setDate(now.getDate() + diffToMon);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      effectiveDateFrom = fmt(mon);
      effectiveDateTo = fmt(sun);
    } else if (filters.datePreset === "THIS_MONTH") {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      effectiveDateFrom = fmt(first);
      effectiveDateTo = fmt(last);
    } else if (filters.datePreset === "LAST_MONTH") {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      effectiveDateFrom = fmt(first);
      effectiveDateTo = fmt(last);
    }
  }

  const bookingById = new Map<number, TBooking>();
  for (const b of bookings) bookingById.set(b.id, b);
  const partyById = new Map<number, TParty>();
  for (const pt of parties) partyById.set(pt.id, pt);
  const accountById = new Map<number, TAccount>();
  for (const acc of accounts) accountById.set(acc.id, acc);

  const paidByBookingDir = new Map<string, number>();
  if (filters.paymentStatus !== "ALL") {
    for (const b of bookings) {
      const targetDir: "in" | "out" = isVendor ? "out" : "in";
      const progress = computeBookingSideProgress(b, payments, targetDir);
      paidByBookingDir.set(`${b.id}:${targetDir}`, progress.paidOriginal);
    }
  }

  const filteredBookings = bookings.filter((b) => {
    const isSingleAudit = filters.bookingId !== "all";
    if (!isSingleAudit && !filters.includeCancelled && isBookingCancelled(b)) {
      return false;
    }

    if (filters.partyId !== "all") {
      const targetPartyId = isClient ? b.clientId : isVendor ? b.vendorId : null;
      if (targetPartyId !== null && String(targetPartyId) !== String(filters.partyId)) {
        return false;
      }
      if (isInternal && String(b.clientId) !== String(filters.partyId) && String(b.vendorId) !== String(filters.partyId)) {
        return false;
      }
    }

    if (filters.bookingId !== "all" && String(b.id) !== String(filters.bookingId)) {
      return false;
    }

    if (filters.serviceKey !== "ALL" && (b.service || "").toLowerCase() !== filters.serviceKey.toLowerCase()) {
      return false;
    }

    if (filters.datePreset !== "ALL") {
      const bDate = b.invoiceDate;
      if (effectiveDateFrom && bDate < effectiveDateFrom) return false;
      if (effectiveDateTo && bDate > effectiveDateTo) return false;
    }

    if (filters.paymentStatus !== "ALL") {
      const targetDir = isVendor ? "out" : "in";
      const targetTotal = isBookingCancelled(b) ? 0 : isVendor ? num(b.hpp) : num(b.sell);
      const paidActual = paidByBookingDir.get(`${b.id}:${targetDir}`) || 0;

      if (filters.paymentStatus === "PAID" && (paidActual < targetTotal - 0.01 || targetTotal === 0)) return false;
      if (filters.paymentStatus === "PARTIAL" && (paidActual <= 0 || paidActual >= targetTotal - 0.01)) return false;
      if (filters.paymentStatus === "UNPAID" && paidActual > 0) return false;
    }

    return true;
  });

  const matchedBookingIds = new Set(filteredBookings.map((b) => b.id));

  const filteredPayments = payments.filter((p) => {
    if (isRemittanceAdminFeePayment(p)) return false;

    const isDirectMatch = p.bookingId !== null && matchedBookingIds.has(p.bookingId);
    const isGeneralMatch =
      filters.bookingId === "all" &&
      filters.serviceKey === "ALL" &&
      filters.paymentStatus === "ALL" &&
      p.bookingId === null;

    if (!isDirectMatch && !isGeneralMatch) return false;

    const dir = (p.direction || "").toLowerCase();
    if (isClient && dir !== "in") return false;
    if (isVendor && dir !== "out") return false;

    if (filters.partyId !== "all" && String(p.partyId) !== String(filters.partyId)) {
      return false;
    }

    if (filters.datePreset !== "ALL") {
      const pDate = p.transactionDate;
      if (effectiveDateFrom && pDate < effectiveDateFrom) return false;
      if (effectiveDateTo && pDate > effectiveDateTo) return false;
    }

    return true;
  });

  const entries: StatementLedgerRow[] = [];

  if (filters.transactionKind !== "PAYMENT_ONLY") {
    filteredBookings.forEach((b) => {
      const bTenor = extractPaymentTenorFromBooking(b);
      const cur = isClient ? sellCur(b) : isVendor ? costCur(b) : sellCur(b);
      const cancelled = isBookingCancelled(b);
      const debitVal = cancelled ? 0 : isClient ? num(b.sell) : isVendor ? num(b.hpp) : num(b.sell);
      const party = isClient
        ? (b.clientId != null ? partyById.get(b.clientId)?.name : undefined) || "Client"
        : (b.vendorId != null ? partyById.get(b.vendorId)?.name : undefined) || "Vendor";

      const bSidePays = payments.filter((p) => p.bookingId === b.id);
      const resolvedRate = cur === "IDR" ? 1 : resolveBookingOriginRate(b, isClient ? "in" : "out", bSidePays);

      entries.push({
        id: `bkg-${b.id}`,
        date: b.invoiceDate,
        type: "BOOKING",
        direction: isClient ? "in" : "out",
        bookingId: b.id,
        bookingRef: b.reference,
        documentNumber: `INV-${b.reference}`,
        service: b.service,
        description: `${b.description || `Reservasi Layanan ${b.service} (${b.reference})`}${cancelled ? " [CANCELLED — Tagihan Dinihilkan]" : ""}`,
        partyId: isClient ? b.clientId : b.vendorId,
        partyName: party,
        currency: cur,
        debitAmount: debitVal,
        creditAmount: 0,
        runningBalance: 0,
        manualExchangeRate: resolvedRate,
        tenorCount: bTenor?.tenorCount,
      });
    });
  }

  if (filters.transactionKind !== "BOOKING_ONLY") {
    filteredPayments.forEach((p) => {
      const b = p.bookingId !== null ? bookingById.get(p.bookingId) : undefined;
      const bTenor = b ? extractPaymentTenorFromBooking(b) : null;
      const bMilestone = bTenor?.milestones?.find((m) => String(m.termin) === String(p.termin));
      const acc = accountById.get(p.accountId);
      const party = partyById.get(p.partyId)?.name || "Pihak Transaksi";

      const isPayIn = (p.direction || "").toLowerCase() === "in";
      const targetOriginCur = b ? (isPayIn ? sellCur(b) : costCur(b)) : (p.currency || "IDR");
      const bSidePays = b ? payments.filter((x) => x.bookingId === b.id) : [];
      const fallbackRate = b ? resolveBookingOriginRate(b, isPayIn ? "in" : "out", bSidePays) : undefined;
      const totalBill = b ? num(isPayIn ? b.sell : b.hpp) : 0;
      const conversion = convertPaymentToOriginCurrency(p, targetOriginCur, fallbackRate, totalBill);
      const pCur = conversion.originCurrency;

      entries.push({
        id: `pay-${p.id}`,
        date: p.transactionDate,
        type: "PAYMENT",
        direction: isPayIn ? "in" : "out",
        bookingId: p.bookingId,
        bookingRef: b?.reference || "General",
        documentNumber: p.number,
        service: b?.service || "Pembayaran Kas",
        description: p.description || (isPayIn ? "Penerimaan Pembayaran Klien" : "Pembayaran Vendor"),
        partyId: p.partyId,
        partyName: party,
        currency: pCur,
        debitAmount: 0,
        creditAmount: conversion.convertedAmount,
        runningBalance: 0,
        actualRate: conversion.transactionRate,
        baseAmountIdr: conversion.baseIdr,
        originalPaymentAmount: conversion.paymentAmount,
        originalPaymentCurrency: conversion.paymentCurrency,
        originRate: conversion.originRate,
        percentageOfBill: conversion.percentageOfTotal,
        termin: p.termin,
        milestoneName: bMilestone?.name,
        accountName: acc?.name,
        method: p.method,
      });
    });
  }

  entries.sort((a, b) => {
    const cmp = (a.date || "").localeCompare(b.date || "");
    if (cmp !== 0) return cmp;
    if (a.type === "BOOKING" && b.type === "PAYMENT") return -1;
    if (a.type === "PAYMENT" && b.type === "BOOKING") return 1;
    return 0;
  });

  const currencySet = new Set<string>();
  entries.forEach((row) => {
    if (row.currency) currencySet.add(row.currency.toUpperCase());
  });
  const currenciesPresent = Array.from(currencySet);
  const hasMixedCurrencies = currenciesPresent.length > 1;

  const runningByCurrency = new Map<string, number>();
  let totalDebit = 0;
  let totalCredit = 0;
  let totalDebitIdr = 0;
  let totalCreditIdr = 0;

  entries.forEach((row) => {
    const rowCur = (row.currency || "IDR").toUpperCase();
    const rate = row.actualRate || row.manualExchangeRate || (rowCur === "IDR" ? 1 : getDefaultManualRate(rowCur));
    const debitIdr = row.debitAmount !== 0 ? row.debitAmount * rate : 0;
    const creditIdr = row.creditAmount !== 0 ? (row.baseAmountIdr !== undefined ? row.baseAmountIdr : row.creditAmount * rate) : 0;

    totalDebitIdr += debitIdr;
    totalCreditIdr += creditIdr;

    if (!hasMixedCurrencies) {
      totalDebit += row.debitAmount;
      totalCredit += row.creditAmount;
    }
    const nextCurBal = (runningByCurrency.get(rowCur) || 0) + row.debitAmount - row.creditAmount;
    runningByCurrency.set(rowCur, nextCurBal);
    row.runningBalance = nextCurBal;
  });

  const netBalanceIdr = totalDebitIdr - totalCreditIdr;
  if (hasMixedCurrencies) {
    totalDebit = totalDebitIdr;
    totalCredit = totalCreditIdr;
  }
  const netBalance = hasMixedCurrencies ? netBalanceIdr : totalDebit - totalCredit;

  let internalTotalSell = 0;
  let internalTotalHpp = 0;
  let internalTotalSellIdr = 0;
  let internalTotalHppIdr = 0;
  let internalCashIn = 0;
  let internalCashOut = 0;
  let internalCashInIdr = 0;
  let internalCashOutIdr = 0;

  const internalCurrencies = new Set<string>();
  filteredBookings.forEach((b) => {
    internalCurrencies.add(sellCur(b).toUpperCase());
    internalCurrencies.add(costCur(b).toUpperCase());
  });
  const internalMixed = internalCurrencies.size > 1;

  if (isInternal) {
    filteredBookings.forEach((b) => {
      if (isBookingCancelled(b)) return;
      const bPays = payments.filter((p) => p.bookingId === b.id);
      const sCur = sellCur(b).toUpperCase();
      const cCur = costCur(b).toUpperCase();
      const sRate = sCur === "IDR" ? 1 : resolveBookingOriginRate(b, "in", bPays);
      const cRate = cCur === "IDR" ? 1 : resolveBookingOriginRate(b, "out", bPays);
      internalTotalSell += num(b.sell);
      internalTotalHpp += num(b.hpp);
      internalTotalSellIdr += num(b.sell) * sRate;
      internalTotalHppIdr += num(b.hpp) * cRate;
    });

    payments
      .filter((p) => p.bookingId !== null && matchedBookingIds.has(p.bookingId) && !isRemittanceAdminFeePayment(p))
      .forEach((p) => {
        const dir = (p.direction || "").toLowerCase() === "out" ? "out" : "in";
        const b = p.bookingId !== null ? bookingById.get(p.bookingId) : undefined;
        const bPays = b ? payments.filter((x) => x.bookingId === b.id) : [];
        const origCur = b ? (dir === "in" ? sellCur(b) : costCur(b)) : (p.currency || "IDR");
        const conv = convertPaymentToOriginCurrency(
          p,
          origCur,
          b ? resolveBookingOriginRate(b, dir, bPays) : undefined
        );
        if (dir === "in") {
          internalCashIn += conv.convertedAmount;
          internalCashInIdr += conv.baseIdr;
        } else {
          internalCashOut += conv.convertedAmount;
          internalCashOutIdr += conv.baseIdr;
        }
      });
  }

  const primaryCurrency = hasMixedCurrencies
    ? "IDR"
    : filteredBookings.length > 0
    ? isClient
      ? sellCur(filteredBookings[0])
      : isVendor
      ? costCur(filteredBookings[0])
      : sellCur(filteredBookings[0])
    : currenciesPresent[0] || "IDR";

  const effectiveInternalSell = internalMixed ? internalTotalSellIdr : internalTotalSell;
  const effectiveInternalHpp = internalMixed ? internalTotalHppIdr : internalTotalHpp;
  const effectiveInternalCashIn = internalMixed ? internalCashInIdr : internalCashIn;
  const effectiveInternalCashOut = internalMixed ? internalCashOutIdr : internalCashOut;

  const summary: StatementSummary = {
    totalDebit,
    totalCredit,
    netBalance,
    totalDebitIdr,
    totalCreditIdr,
    netBalanceIdr,
    bookingCount: filteredBookings.length,
    paymentCount: filteredPayments.length,
    primaryCurrency,
    hasMixedCurrencies: hasMixedCurrencies || (isInternal && internalMixed),
    currenciesPresent,
    internalTotalSell: effectiveInternalSell,
    internalTotalHpp: effectiveInternalHpp,
    internalGrossProfit: effectiveInternalSell - effectiveInternalHpp,
    internalTotalSellIdr,
    internalTotalHppIdr,
    internalGrossProfitIdr: internalTotalSellIdr - internalTotalHppIdr,
    internalCashIn: effectiveInternalCashIn,
    internalCashOut: effectiveInternalCashOut,
    internalNetCash: effectiveInternalCashIn - effectiveInternalCashOut,
    internalCashInIdr,
    internalCashOutIdr,
    internalNetCashIdr: internalCashInIdr - internalCashOutIdr,
  };

  return {
    entries,
    summary,
    filteredBookings,
    filteredPayments,
  };
}
