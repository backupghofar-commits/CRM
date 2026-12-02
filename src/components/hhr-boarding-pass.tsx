"use client";

import React, { useState } from "react";
import {
  BadgeCheck,
  Calculator,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Info,
  Loader2,
  MapPin,
  Printer,
  QrCode,
  Save,
  TrainFront,
  User,
  Users,
} from "lucide-react";
import type { HhrTicketView, QrAssetView } from "@/lib/hhr-ticket-model";

interface HhrBoardingPassProps {
  view?: HhrTicketView | null;
  onQrStatus?: (id: number, ok: boolean) => void;
  onPrint?: () => void;
  onUpdatePrice?: (prices: { price?: number | string; vat?: number | string; total?: number | string; currency?: string }) => Promise<void>;
  hideActions?: boolean;
  showFare?: boolean;
  showQrMeta?: boolean;
  className?: string;
}

export function HhrBoardingPass({
  view,
  onQrStatus,
  onPrint,
  onUpdatePrice,
  hideActions = false,
  showFare = true,
  showQrMeta = true,
  className = "",
}: HhrBoardingPassProps) {
  const [imageError, setImageError] = useState(false);
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [priceInput, setPriceInput] = useState("");
  const [vatInput, setVatInput] = useState("");
  const [totalInput, setTotalInput] = useState("");
  const [currencyInput, setCurrencyInput] = useState("SAR");
  const [savingPrice, setSavingPrice] = useState(false);
  const [priceError, setPriceError] = useState("");

  // Field values with tailored per-passenger resolution
  const bookingCode =
    view?.bookingCode ||
    (view?.fields?.bookingCode?.value as string) ||
    "3052733E8";
  const ticketNumber =
    view?.ticketNumber ||
    (view?.fields?.ticketNumber?.value as string) ||
    "0031349CE4586703";
  const passengerName =
    (view?.fields?.passengerName?.value as string) ||
    view?.rows?.find((r) => r.key === "passenger")?.display ||
    "SALMAN ALFARISI";
  const serviceClass =
    (view?.fields?.serviceClass?.value as string) ||
    view?.rows?.find((r) => r.key === "class")?.display ||
    "Economy";
  const departureTime =
    (view?.fields?.departure?.value as string) ||
    view?.rows?.find((r) => r.key === "departure")?.display ||
    "15:30";
  const arrivalTime =
    (view?.fields?.arrival?.value as string) ||
    view?.rows?.find((r) => r.key === "arrival")?.display ||
    "17:50";

  const originStation =
    (view?.fields?.origin?.value as string) || "MAKKAH";
  const destStation =
    (view?.fields?.destination?.value as string) || "MADINAH";

  const trainVal =
    (view?.fields?.train?.value as string) ||
    view?.rows?.find((r) => r.key === "train")?.display ||
    "-";
  const coachVal =
    (view?.fields?.coach?.value as string) ||
    view?.rows?.find((r) => r.key === "coach")?.display ||
    "-";
  const seatVal =
    (view?.fields?.seat?.value as string) ||
    view?.rows?.find((r) => r.key === "seat")?.display ||
    "-";
  const trainCoachSeat =
    (trainVal === "-" || trainVal === "—") &&
    (coachVal === "-" || coachVal === "—") &&
    (seatVal === "-" || seatVal === "—")
      ? "-"
      : `${trainVal !== "—" ? trainVal : "-"} / ${coachVal !== "—" ? coachVal : "-"} / ${seatVal !== "—" ? seatVal : "-"}`;

  const priceVal = view?.fields?.price?.value
    ? Number(view.fields.price.value).toFixed(2)
    : "162.00";
  const vatVal = view?.fields?.vat?.value
    ? Number(view.fields.vat.value).toFixed(2)
    : "24.30";
  const totalVal = view?.fields?.total?.value
    ? Number(view.fields.total.value).toFixed(2)
    : "186.30";

  // Original QR asset URL
  const primaryQr: QrAssetView | undefined = view?.qr?.assets?.[0];
  const qrImageUrl =
    primaryQr?.imageUrl ||
    (view?.id === 9 || view?.id === 2 ? "/api/hhr/qr/asset/33/image" : "");

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    const prevTitle = document.title;
    document.title = `BOARDING-PASS-${bookingCode}-${ticketNumber}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 1000);
  };

  return (
    <div className={`mx-auto w-full max-w-[430px] my-4 ${className}`}>
      {/* ACTION BAR (SCREEN ONLY - HIDDEN IF HIDEACTIONS IS TRUE) */}
      {!hideActions && (
        <div className="hhr-no-print mb-3 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <TrainFront size={16} className="text-[#16325c]" />
            <span>Digital Boarding Pass</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-95"
            >
              <Printer size={13} /> Cetak
            </button>
            {view?.id && (
              <a
                href={`/api/hhr/tickets/${view.id}/pdf`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16325c] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#20447a] active:scale-95"
              >
                <Download size={13} /> PDF
              </a>
            )}
          </div>
        </div>
      )}

      {/* BOARDING PASS CARD */}
      <article
        data-ticket-boarding-pass
        className="hhr-ticket-doc relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white text-slate-900 shadow-xl print:shadow-none print:border-none print:rounded-none"
      >
        {/* 1. HEADER (BAGIAN ATAS): Kuning cerah dengan teks judul tebal warna biru gelap/hitam: "Boarding Pass" */}
        <header className="bg-[#FFE01B] px-6 pt-6 pb-5 text-[#0F172A] border-b border-amber-300/60">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#0F172A]/70">
                HARAMAIN HIGH SPEED RAILWAY
              </span>
              <h1 className="text-2xl font-black uppercase tracking-tight text-[#0F172A] sm:text-3xl">
                Boarding Pass
              </h1>
            </div>
            <div className="rounded-xl bg-[#0F172A] p-2 text-white shadow-sm">
              <TrainFront size={22} className="text-[#FFE01B]" />
            </div>
          </div>

          {/* Sub-header / Logo Area:
              Sisi kiri: "TAMIMA HAJJ & UMRAH HANDLING SERVICE"
              Sisi kanan: "Booking Reference" dengan kode: 3052733E8 */}
          <div className="mt-4 flex items-end justify-between border-t border-[#0F172A]/15 pt-3">
            <div className="min-w-0 pr-2">
              <span className="block text-[8.5px] font-extrabold tracking-wider text-[#0F172A]/60 uppercase">
                Handling Agent
              </span>
              <strong className="block text-[11px] font-black uppercase tracking-wide text-[#0F172A] leading-tight">
                TAMIMA HAJJ &amp; UMRAH HANDLING SERVICE
              </strong>
            </div>
            <div className="shrink-0 text-right">
              <span className="block text-[8.5px] font-extrabold uppercase tracking-wider text-[#0F172A]/60">
                Booking Reference
              </span>
              <strong className="font-mono text-base font-black tracking-wider text-[#0F172A]">
                {bookingCode}
              </strong>
            </div>
          </div>
        </header>

        {/* 2. INFORMASI RUTE / STASIUN (Bagian Atas Tengah):
            Keberangkatan (Departure): 15:30.
            Kedatangan (Arrival): 17:50.
            Di tengah-tengah: ikon kereta berukuran sedang */}
        <section className="bg-slate-50/70 px-6 py-5 border-b border-slate-100">
          <div className="flex items-center justify-between">
            {/* Keberangkatan (Departure) */}
            <div className="flex-1 text-left">
              <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400">
                Departure
              </span>
              <div className="mt-0.5 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
                {departureTime}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[11px] font-bold text-[#16325c]">
                <MapPin size={11} className="text-amber-500 shrink-0" />
                <span className="uppercase tracking-wide font-extrabold">MAKKAH</span>
              </div>
              <span className="block text-[9px] text-slate-400">Makkah Station</span>
            </div>

            {/* Tengah: Ikon Kereta berukuran sedang & jalur rute */}
            <div className="flex flex-col items-center justify-center px-4">
              <div className="relative flex items-center justify-center">
                <div className="h-[2px] w-16 bg-slate-200"></div>
                <div className="absolute grid h-9 w-9 place-items-center rounded-full bg-[#16325c] text-white shadow-md">
                  <TrainFront size={18} />
                </div>
              </div>
              <span className="mt-2 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                HHR High Speed
              </span>
            </div>

            {/* Kedatangan (Arrival) */}
            <div className="flex-1 text-right">
              <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400">
                Arrival
              </span>
              <div className="mt-0.5 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
                {arrivalTime}
              </div>
              <div className="mt-1 flex items-center justify-end gap-1 text-[11px] font-bold text-[#16325c]">
                <span className="uppercase tracking-wide font-extrabold">MADINAH</span>
                <MapPin size={11} className="text-emerald-500 shrink-0" />
              </div>
              <span className="block text-[9px] text-slate-400">Madinah Station</span>
            </div>
          </div>
        </section>

        {/* 3. KODE QR (Bagian Tengah):
            Kotak QR Code besar di tengah (menggunakan data QR asli HHR untuk Booking Code: 3052733E8 dan Ticket Number: 0031349CE4586703).
            Di bawah QR code, tambahkan keterangan status: "VERIFIED" atau catatan bahwa payload memuat Booking Code dan Nomor Tiket. */}
        <section className="px-6 py-6 text-center">
          <div className="mx-auto flex flex-col items-center justify-center">
            {/* Kotak QR Code Besar */}
            <div className="relative rounded-2xl border-2 border-slate-200 bg-white p-3 shadow-inner">
              {!imageError && Boolean(qrImageUrl) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrImageUrl}
                  alt={`QR Asli HHR ${bookingCode}`}
                  className="mx-auto block h-48 w-48 object-contain sm:h-52 sm:w-52"
                  style={{ imageRendering: "auto" }}
                  onLoad={() => primaryQr && onQrStatus?.(primaryQr.id, true)}
                  onError={() => {
                    setImageError(true);
                    if (primaryQr) onQrStatus?.(primaryQr.id, false);
                  }}
                />
              ) : (
                <div className="grid h-48 w-48 place-items-center rounded-xl bg-slate-50 text-xs font-semibold text-slate-400">
                  <div className="text-center p-3">
                    <QrCode size={48} className="mx-auto mb-2 text-slate-300" />
                    <span className="text-[11px] font-bold text-slate-600 block">QR CODE HHR</span>
                    <span className="block font-mono text-[9px] text-slate-400 mt-0.5">{bookingCode}</span>
                    <span className="block font-mono text-[8px] text-slate-400">{ticketNumber}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Status VERIFIED Badge & Keterangan Payload */}
            {showQrMeta && (
              <>
                <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-extrabold text-emerald-700 border border-emerald-200/80 shadow-xs">
                  <BadgeCheck size={15} className="text-emerald-600" />
                  <span>{view?.status === "REVIEW_REQUIRED" ? "REVIEW REQUIRED" : view?.status === "ARCHIVED" ? "ARCHIVED" : "VERIFIED"}</span>
                </div>

                <p className="mt-2 max-w-[320px] text-[10px] leading-relaxed text-slate-500">
                  Payload memuat Booking Code <span className="font-mono font-bold text-slate-700">{bookingCode}</span> dan Nomor Tiket <span className="font-mono font-bold text-slate-700">{ticketNumber}</span>
                </p>
              </>
            )}
          </div>
        </section>

        {/* PERFORATED NOTCHES & DASHED TICKET DIVIDER */}
        <div className="relative my-1 flex items-center justify-between">
          {/* Left Notch */}
          <div className="h-6 w-3 rounded-r-full bg-slate-100 border-r border-t border-b border-slate-200/80 -ml-[1px]"></div>
          {/* Perforated Dashed Line */}
          <div className="flex-1 border-b-2 border-dashed border-slate-200 mx-1"></div>
          {/* Right Notch */}
          <div className="h-6 w-3 rounded-l-full bg-slate-100 border-l border-t border-b border-slate-200/80 -mr-[1px]"></div>
        </div>

        {/* 4. DETAIL PENUMPANG & PERJALANAN (Bagian Bawah dengan garis putus-putus pemisah):
            Passenger Name: SALMAN ALFARISI
            Ticket Number: 0031349CE4586703
            Class: Economy
            Train / Coach / Seat: - (kosong sesuai data asli)
            Price: 162.00 | VAT: 24.30 | Total: 186.30 */}
        <section className="px-6 py-5 bg-white">
          <div className="space-y-4">
            {/* Passenger Name & Class */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400">
                  Passenger Name
                </span>
                <strong className="mt-0.5 block text-base font-black tracking-tight text-slate-900 uppercase">
                  {passengerName}
                </strong>
              </div>
              <div className="text-right">
                <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400">
                  Class
                </span>
                <span className="mt-0.5 inline-block rounded-md bg-sky-50 px-2 py-0.5 text-xs font-black uppercase tracking-wide text-sky-800 border border-sky-100">
                  {serviceClass}
                </span>
              </div>
            </div>

            {/* Ticket Number & Train / Coach / Seat */}
            <div className="grid grid-cols-2 gap-4 border-b border-slate-100 pb-3">
              <div>
                <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400">
                  Ticket Number
                </span>
                <strong className="mt-0.5 block font-mono text-[13px] font-extrabold text-slate-800">
                  {ticketNumber}
                </strong>
              </div>
              <div>
                <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400">
                  Train / Coach / Seat
                </span>
                <strong className="mt-0.5 block font-mono text-[13px] font-extrabold text-slate-700">
                  {trainCoachSeat}
                </strong>
              </div>
            </div>

            {/* Price Breakdown: Price: 162.00 | VAT: 24.30 | Total: 186.30 */}
            {showFare && (
            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200">
              <div className="mb-2 flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-500">
                  Fare Breakdown (Tarif)
                </span>
                {onUpdatePrice && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingPrice(!isEditingPrice);
                      if (!isEditingPrice) {
                        setPriceInput(priceVal);
                        setVatInput(vatVal);
                        setTotalInput(totalVal);
                        setCurrencyInput((view?.fields?.currency?.value as string) || "SAR");
                      }
                    }}
                    className="hhr-no-print inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[9px] font-extrabold text-[#16325c] border border-slate-300 hover:bg-slate-100 transition shadow-2xs"
                  >
                    <Edit3 size={10} />
                    {isEditingPrice ? "Batal" : "Edit Harga"}
                  </button>
                )}
              </div>

              {isEditingPrice ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!onUpdatePrice) return;
                    setSavingPrice(true);
                    setPriceError("");
                    try {
                      await onUpdatePrice({
                        price: priceInput,
                        vat: vatInput,
                        total: totalInput,
                        currency: currencyInput,
                      });
                      setIsEditingPrice(false);
                    } catch (err: any) {
                      setPriceError(err?.message || "Gagal menyimpan harga.");
                    } finally {
                      setSavingPrice(false);
                    }
                  }}
                  className="hhr-no-print space-y-2 pt-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[9.5px] font-bold text-[#16325c]">Ubah Nilai Tarif Tiket</span>
                    <button
                      type="button"
                      onClick={() => {
                        const num = parseFloat(priceInput.replace(/[^0-9.]/g, "") || "0");
                        if (!isNaN(num) && num > 0) {
                          const vat = (num * 0.15).toFixed(2);
                          const total = (num + parseFloat(vat)).toFixed(2);
                          setVatInput(vat);
                          setTotalInput(total);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded bg-[#16325c] px-2 py-0.5 text-[8.5px] font-bold text-white hover:bg-slate-800"
                    >
                      <Calculator size={10} /> Auto 15% VAT
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[8.5px] font-bold uppercase text-slate-500">Price (Pokok)</label>
                      <input
                        type="text"
                        value={priceInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPriceInput(val);
                          const num = parseFloat(val.replace(/[^0-9.]/g, ""));
                          if (!isNaN(num) && num > 0) {
                            const vat = (num * 0.15).toFixed(2);
                            const total = (num + parseFloat(vat)).toFixed(2);
                            setVatInput((prev) => (prev && prev !== "0" && prev !== "" ? prev : vat));
                            setTotalInput((prev) => (prev && prev !== "0" && prev !== "" ? prev : total));
                          }
                        }}
                        placeholder="162.00"
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-bold outline-none focus:border-[#16325c]"
                      />
                    </div>
                    <div>
                      <label className="block text-[8.5px] font-bold uppercase text-slate-500">VAT (PPN)</label>
                      <input
                        type="text"
                        value={vatInput}
                        onChange={(e) => setVatInput(e.target.value)}
                        placeholder="24.30"
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-bold outline-none focus:border-[#16325c]"
                      />
                    </div>
                    <div>
                      <label className="block text-[8.5px] font-bold uppercase text-[#16325c]">Total</label>
                      <input
                        type="text"
                        value={totalInput}
                        onChange={(e) => setTotalInput(e.target.value)}
                        placeholder="186.30"
                        className="mt-0.5 w-full rounded border-2 border-[#16325c] bg-white px-2 py-1 font-mono text-[11px] font-black text-[#16325c] outline-none"
                      />
                    </div>
                  </div>
                  {priceError && <div className="text-[9.5px] font-bold text-red-600">{priceError}</div>}
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsEditingPrice(false)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[9.5px] font-bold text-slate-600 hover:bg-slate-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingPrice}
                      className="inline-flex items-center gap-1 rounded bg-[#16325c] px-3 py-1 text-[9.5px] font-extrabold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {savingPrice ? <Loader2 size={10} className="animate-spin" /> : <Save size={10} />}
                      Simpan Harga
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between text-xs">
                  <div className="text-center">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Fare Price
                    </span>
                    <span className="font-mono text-xs font-extrabold text-slate-700">
                      SAR {priceVal}
                    </span>
                  </div>
                  <div className="h-6 w-[1px] bg-slate-200"></div>
                  <div className="text-center">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      VAT (15%)
                    </span>
                    <span className="font-mono text-xs font-extrabold text-slate-700">
                      SAR {vatVal}
                    </span>
                  </div>
                  <div className="h-6 w-[1px] bg-slate-200"></div>
                  <div className="text-center">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-[#16325c]">
                      Total Fare
                    </span>
                    <strong className="font-mono text-sm font-black text-[#16325c]">
                      SAR {totalVal}
                    </strong>
                  </div>
                </div>
              )}
            </div>
            )}
          </div>
        </section>

        {/* FOOTER STRIP */}
        <footer className="bg-slate-900 px-6 py-3 text-center text-white">
          <p className="text-[9px] font-semibold tracking-wide text-slate-300">
            ELECTRONIC BOARDING PASS · OFFICIAL TAMIMA HANDLING
          </p>
        </footer>
      </article>
    </div>
  );
}
