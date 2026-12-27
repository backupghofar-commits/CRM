"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BedDouble,
  Building2,
  BusFront,
  CalendarClock,
  ClipboardList,
  Download,
  FileBarChart2,
  Hotel,
  LogIn,
  LogOut,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  TrainFront,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { apiFetch } from "@/lib/api-auth";
import {
  ROOM_TYPE_DEFAULT_CAPACITY,
  UMRAH_COST_CATEGORIES,
  UMRAH_ROOM_TYPES,
  buildGroupManifestRows,
  buildTodayOpsSummary,
  csvCell,
  manifestRowsToCsv,
  type UmrahBus,
  type UmrahBusAssignment,
  type UmrahCostCategory,
  type UmrahFlight,
  type UmrahGroup,
  type UmrahHhrPassengerRef,
  type UmrahHotel,
  type UmrahHotelStay,
  type UmrahOperationalCost,
  type UmrahPassenger,
  type UmrahRoom,
  type UmrahRoomAssignment,
  type UmrahRoomType,
  type UmrahShirka,
} from "@/lib/umrah-ops";
import type { JamaahManifestEntry } from "@/lib/firebase";
import { EmptyState, ErrorState, PageLoadingState } from "@/components/ui-states";

interface UmrahOverviewPayload {
  shirkas: UmrahShirka[];
  groups: UmrahGroup[];
  passengers: UmrahPassenger[];
  hotels: UmrahHotel[];
  stays: UmrahHotelStay[];
  rooms: UmrahRoom[];
  roomAssignments: UmrahRoomAssignment[];
  flights: UmrahFlight[];
  buses: UmrahBus[];
  busAssignments: UmrahBusAssignment[];
  costs: UmrahOperationalCost[];
  bookingsRef: Array<{
    id: number;
    reference: string;
    service: string;
    description: string;
    clientId: number | null;
    vendorId: number | null;
    clientCurrency: string;
    vendorCurrency: string;
    sell: string;
    hpp: string;
    status: string;
    invoiceDate: string;
  }>;
  partiesRef: Array<{ id: number; name: string; code: string; kind: string }>;
  hhrBookingsRef: Array<{
    id: number;
    bookingCode: string;
    route: string | null;
    departureDate: string | null;
    totalSeats: number;
    status: string;
  }>;
  hhrPassengersRef: UmrahHhrPassengerRef[];
}

export interface UmrahOpsHubProps {
  jamaahManifests?: JamaahManifestEntry[];
  currentUserRole?: string;
  onNavigate: (path: string) => void;
  onOpenBooking?: (bookingId: number) => void;
  onToast: (message: string) => void;
}

type UmrahTab =
  | "today"
  | "groups"
  | "people"
  | "manifest"
  | "airport"
  | "hotel-desk"
  | "hotels"
  | "rooms"
  | "buses"
  | "shirkas"
  | "reports";

const TAB_ITEMS: Array<{ id: UmrahTab; label: string; icon: React.FC<{ size?: number }> }> = [
  { id: "today", label: "Today", icon: CalendarClock },
  { id: "groups", label: "Groups", icon: Users },
  { id: "people", label: "People", icon: ShieldCheck },
  { id: "manifest", label: "Manifest", icon: ClipboardList },
  { id: "airport", label: "Airport", icon: PlaneLanding },
  { id: "hotel-desk", label: "Hotel Desk", icon: Hotel },
  { id: "hotels", label: "Hotels", icon: Building2 },
  { id: "rooms", label: "Room Planner", icon: BedDouble },
  { id: "buses", label: "Buses", icon: BusFront },
  { id: "shirkas", label: "Shirkas", icon: Building2 },
  { id: "reports", label: "Reports", icon: FileBarChart2 },
];

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function fmtIdr(val: number): string {
  return `IDR ${Math.round(val).toLocaleString("id-ID")}`;
}

function statusPill(status: string): string {
  const s = String(status || "").toUpperCase();
  if (["CONFIRMED", "CHECKED_IN", "LANDED", "ACTIVE", "PAID", "COMPLETED", "RETURNED"].includes(s)) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (["IN_SAUDI", "BOARDING", "DEPARTED", "ASSIGNED", "COMMITTED"].includes(s)) {
    return "bg-blue-50 text-blue-700 border-blue-200";
  }
  if (["DELAYED", "PLANNED", "REGISTERED", "AVAILABLE"].includes(s)) {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  if (["CANCELLED", "OUT_OF_SERVICE", "INACTIVE"].includes(s)) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-slate-100 text-slate-600 border-slate-200";
}

export function UmrahOpsHub({
  jamaahManifests = [],
  currentUserRole,
  onNavigate,
  onOpenBooking,
  onToast,
}: UmrahOpsHubProps) {
  const canWrite = currentUserRole !== "viewer";
  const canDelete = currentUserRole === "admin" || currentUserRole === "finance";
  const [tab, setTab] = useState<UmrahTab>("today");
  const [data, setData] = useState<UmrahOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [todayDate, setTodayDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  // Quick creation form states
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [groupForm, setGroupForm] = useState({
    groupCode: "UMR-",
    name: "",
    bookingId: "",
    clientPartyId: "",
    shirkaId: "",
    hhrBookingId: "",
    departureDate: new Date().toISOString().slice(0, 10),
    returnDate: new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10),
    paxTarget: "35",
    leaderName: "",
    leaderPhone: "",
  });
  const [paxForm, setPaxForm] = useState({
    groupId: "",
    fullName: "",
    passportNumber: "",
    passportExpiry: "",
    visaNumber: "",
    gender: "M",
    nationality: "Indonesia",
    phone: "",
    roomPreference: "Quad",
    specialNeeds: "",
  });
  const [flightForm, setFlightForm] = useState({
    groupId: "",
    direction: "ARRIVAL",
    flightNumber: "",
    airline: "Saudia",
    originAirport: "CGK",
    destinationAirport: "JED",
    scheduledAt: `${new Date().toISOString().slice(0, 10)}T14:00`,
    terminal: "Hajj Terminal",
    gate: "",
    paxCount: "35",
    meetingPoint: "Gate A Arrival",
    handlerName: "",
    handlerPhone: "",
  });
  const [stayForm, setStayForm] = useState({
    groupId: "",
    hotelId: "",
    bookingId: "",
    checkInDate: new Date().toISOString().slice(0, 10),
    checkOutDate: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
    confirmationNumber: "",
    notes: "",
  });
  const [hotelForm, setHotelForm] = useState({
    name: "",
    city: "Makkah",
    stars: "5",
    distance: "",
    area: "",
    vendorPartyId: "",
  });
  const [roomForm, setRoomForm] = useState({
    hotelId: "",
    roomNumber: "",
    roomType: "Quad" as UmrahRoomType,
    capacity: "4",
    floor: "",
    genderPolicy: "ANY",
  });
  const [assignRoomForm, setAssignRoomForm] = useState({
    stayId: "",
    roomId: "",
    passengerId: "",
    checkInDate: "",
    checkOutDate: "",
  });
  const [busForm, setBusForm] = useState({
    code: "BUS-",
    plateNumber: "",
    operatorName: "",
    capacity: "45",
    driverName: "",
    driverPhone: "",
    busType: "Coach",
    vendorPartyId: "",
  });
  const [assignBusForm, setAssignBusForm] = useState({
    busId: "",
    groupId: "",
    passengerId: "",
    routeLabel: "JED Airport → Makkah Hotel",
    departureAt: `${new Date().toISOString().slice(0, 10)}T16:00`,
    seatNumber: "",
    paxCount: "1",
  });
  const [shirkaForm, setShirkaForm] = useState({
    code: "SHK-",
    name: "",
    vendorPartyId: "",
    licenseNumber: "",
    contactName: "",
    contactPhone: "",
    city: "Makkah",
  });
  const [costForm, setCostForm] = useState({
    groupId: "",
    bookingId: "",
    vendorPartyId: "",
    category: "HOTEL" as UmrahCostCategory,
    description: "",
    currency: "SAR",
    amount: "",
    fxRateToIdr: "4300",
    costDate: new Date().toISOString().slice(0, 10),
    paymentStatus: "PLANNED",
    reference: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch("/api/umrah/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to load Umrah Operations data.");
      setData(json as UmrahOverviewPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load Umrah Operations data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const mutate = useCallback(
    async (key: string, url: string, method: string, body: unknown, okMsg: string) => {
      setBusyKey(key);
      try {
        const res = await apiFetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Operation failed.");
        onToast(okMsg);
        await loadData();
        return json;
      } catch (err) {
        onToast(err instanceof Error ? err.message : "Operation failed.");
        return null;
      } finally {
        setBusyKey(null);
      }
    },
    [loadData, onToast]
  );

  const summary = useMemo(() => {
    if (!data) return null;
    return buildTodayOpsSummary({
      todayDate,
      groups: data.groups,
      passengers: data.passengers,
      stays: data.stays,
      rooms: data.rooms,
      roomAssignments: data.roomAssignments,
      flights: data.flights,
      buses: data.buses,
      busAssignments: data.busAssignments,
      costs: data.costs,
    });
  }, [data, todayDate]);

  const manifestRows = useMemo(() => {
    if (!data) return [];
    const gId = selectedGroupFilter === "ALL" ? "ALL" : Number(selectedGroupFilter);
    return buildGroupManifestRows({
      groupId: gId,
      groups: data.groups,
      passengers: data.passengers,
      hotels: data.hotels,
      rooms: data.rooms,
      roomAssignments: data.roomAssignments,
      buses: data.buses,
      busAssignments: data.busAssignments,
      flights: data.flights,
      hhrPassengers: data.hhrPassengersRef,
    });
  }, [data, selectedGroupFilter]);

  const groupMap = useMemo(() => new Map((data?.groups || []).map((g) => [g.id, g])), [data?.groups]);
  const hotelMap = useMemo(() => new Map((data?.hotels || []).map((h) => [h.id, h])), [data?.hotels]);
  const roomMap = useMemo(() => new Map((data?.rooms || []).map((r) => [r.id, r])), [data?.rooms]);
  const paxMap = useMemo(() => new Map((data?.passengers || []).map((p) => [p.id, p])), [data?.passengers]);
  const busMap = useMemo(() => new Map((data?.buses || []).map((b) => [b.id, b])), [data?.buses]);
  const bookingMap = useMemo(() => new Map((data?.bookingsRef || []).map((b) => [b.id, b])), [data?.bookingsRef]);
  const partyMap = useMemo(() => new Map((data?.partiesRef || []).map((p) => [p.id, p])), [data?.partiesRef]);

  const filteredPassengers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.passengers || []).filter((p) => {
      if (selectedGroupFilter !== "ALL" && String(p.groupId || "") !== selectedGroupFilter) return false;
      if (q) {
        const hay = [p.fullName, p.passportNumber, p.visaNumber, p.phone, p.nationality]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.passengers, selectedGroupFilter, search]);

  const selectedStayForRoom = useMemo(
    () => (data?.stays || []).find((s) => String(s.id) === assignRoomForm.stayId) || null,
    [data?.stays, assignRoomForm.stayId]
  );

  const roomsForSelectedStay = useMemo(() => {
    if (!selectedStayForRoom) return data?.rooms || [];
    return (data?.rooms || []).filter((r) => r.hotelId === selectedStayForRoom.hotelId);
  }, [data?.rooms, selectedStayForRoom]);

  const exportCostReport = () => {
    if (!data) return;
    const headers = ["Group", "Category", "Description", "Date", "Status", "Currency", "Amount", "FX Rate", "Base IDR", "Vendor", "Booking Ref"];
    const lines = [
      headers.map(csvCell).join(","),
      ...data.costs.map((c) => [
        groupMap.get(c.groupId)?.groupCode || c.groupId,
        c.category,
        c.description,
        c.costDate,
        c.paymentStatus,
        c.currency,
        c.amount,
        c.fxRateToIdr,
        c.baseAmountIdr,
        c.vendorPartyId ? partyMap.get(c.vendorPartyId)?.name || "" : "",
        c.bookingId ? bookingMap.get(c.bookingId)?.reference || "" : "",
      ].map(csvCell).join(",")),
    ];
    downloadCsv(`tamima-umrah-costs-${todayDate}.csv`, lines.join("\n"));
  };

  if (loading && !data) {
    return <PageLoadingState label="Loading Umrah Operations..." />;
  }

  if (error && !data) {
    return (
      <ErrorState
        title="Umrah Operations unavailable"
        detail={error}
        onRetry={() => void loadData()}
        retryLabel="Retry"
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-[11px] font-bold tracking-[0.14em] text-[#FF5A00] uppercase">
            Umrah / Integrated Operations
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0A1628] dark:text-slate-100">
            Umrah Operations Console
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Groups, Jamaah manifest, airport handling, multi-hotel stays, room planner, buses, shirkas, and costs — integrated with bookings &amp; HHR.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("/ticket/hhr")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-[#0F1E36] dark:text-slate-200"
          >
            <TrainFront size={14} /> HHR OCR &amp; QR
          </button>
          <button
            type="button"
            onClick={() => onNavigate("/visa")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-[#0F1E36] dark:text-slate-200"
          >
            Visa Processing
          </button>
          <button
            type="button"
            onClick={() => onNavigate("/travel-docs?tab=visas")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-[#0F1E36] dark:text-slate-200"
          >
            Visa Apps &amp; Docs
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1628] px-3 py-2 text-xs font-semibold text-white hover:bg-[#13294b]"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <span className="flex items-center gap-2"><AlertCircle size={15} /> {error}</span>
          <button type="button" onClick={() => void loadData()} className="font-semibold underline">Retry</button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
        <div className="flex min-w-max items-center gap-1">
          {TAB_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                tab === id
                  ? "bg-[#0A1628] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* ================= TAB: TODAY / DASHBOARD ================= */}
      {tab === "today" && summary && data && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <div className="text-xs font-semibold text-slate-600">
              Operational Snapshot Date:
            </div>
            <input
              type="date"
              value={todayDate}
              onChange={(e) => setTodayDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0A1628]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">Active Groups</div>
              <div className="mt-1.5 text-2xl font-extrabold text-[#0A1628] tabular-nums">{summary.activeGroups}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">Total Jamaah</div>
              <div className="mt-1.5 text-2xl font-extrabold text-[#0A1628] tabular-nums">{summary.totalPassengers}</div>
              {summary.unassignedPassengers > 0 && (
                <div className="text-[10px] font-semibold text-amber-700">{summary.unassignedPassengers} unassigned</div>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">Arrivals / Dep Today</div>
              <div className="mt-1.5 text-2xl font-extrabold text-[#0A1628] tabular-nums">
                {summary.arrivalsToday.length} / {summary.departuresToday.length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">Check-In / Out Today</div>
              <div className="mt-1.5 text-2xl font-extrabold text-[#0A1628] tabular-nums">
                {summary.checkInsToday.length} / {summary.checkOutsToday.length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">Room Beds Occupied</div>
              <div className="mt-1.5 text-2xl font-extrabold text-[#0A1628] tabular-nums">
                {summary.occupiedBedsToday}/{summary.totalRoomCapacity}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">Bus Seats Used</div>
              <div className="mt-1.5 text-2xl font-extrabold text-[#0A1628] tabular-nums">
                {summary.busSeatsUsedToday}/{summary.totalBusCapacity}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-[#0A1628]">
                <PlaneLanding size={16} className="text-[#FF5A00]" /> Flights on {todayDate}
              </h2>
              <div className="mt-3 space-y-2 text-xs">
                {[...summary.arrivalsToday, ...summary.departuresToday].map((f) => (
                  <div key={f.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                    <div>
                      <span className="font-bold text-[#0A1628]">{f.flightNumber}</span> · {f.direction} ·{" "}
                      {f.originAirport} → {f.destinationAirport}
                      <div className="text-[11px] text-slate-500">
                        Group {groupMap.get(f.groupId)?.groupCode || f.groupId} · {f.paxCount} pax · {f.terminal || "—"}
                      </div>
                    </div>
                    <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${statusPill(f.status)}`}>
                      {f.status}
                    </span>
                  </div>
                ))}
                {summary.arrivalsToday.length + summary.departuresToday.length === 0 && (
                  <p className="py-4 text-center text-slate-400">No flights scheduled for {todayDate}.</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-[#0A1628]">
                <AlertCircle size={16} className="text-amber-600" /> Operational Readiness Alerts
              </h2>
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <span>Jamaah missing passport number</span>
                  <strong className={summary.missingPassportCount > 0 ? "text-rose-600" : "text-emerald-700"}>
                    {summary.missingPassportCount}
                  </strong>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <span>Unassigned Jamaah (no group)</span>
                  <strong className={summary.unassignedPassengers > 0 ? "text-amber-700" : "text-emerald-700"}>
                    {summary.unassignedPassengers}
                  </strong>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <span>HHR passengers ready to sync</span>
                  <strong className="text-[#0A1628]">{data.hhrPassengersRef.length}</strong>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <span>Tracked Operational Costs</span>
                  <strong className="text-[#0A1628] tabular-nums">{fmtIdr(summary.totalCostIdr)}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB: GROUPS ================= */}
      {tab === "groups" && data && (
        <div className="space-y-4">
          {canWrite && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (groupForm.groupCode.trim() === "" || groupForm.groupCode.trim().toUpperCase() === "UMR-") {
                onToast("Please enter a complete group code (e.g. UMR-26A).");
                return;
              }
              if (groupForm.returnDate < groupForm.departureDate) {
                onToast("Return date cannot be earlier than departure date.");
                return;
              }
              const ok = await mutate("add-group", "/api/umrah/groups", "POST", groupForm, "Umrah group created.");
              if (ok) setGroupForm((f) => ({ ...f, groupCode: "UMR-", name: "", leaderName: "", leaderPhone: "" }));
            }}
            className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <h2 className="sm:col-span-4 text-sm font-bold text-[#0A1628]">Create Umrah Group</h2>
            <input required placeholder="Code (e.g. UMR-26A)" value={groupForm.groupCode} onChange={(e) => setGroupForm({ ...groupForm, groupCode: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input required placeholder="Group Name" value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2" />
            <input type="number" min="1" placeholder="Target Pax" value={groupForm.paxTarget} onChange={(e) => setGroupForm({ ...groupForm, paxTarget: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input type="date" required value={groupForm.departureDate} onChange={(e) => setGroupForm({ ...groupForm, departureDate: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input type="date" required value={groupForm.returnDate} onChange={(e) => setGroupForm({ ...groupForm, returnDate: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <select value={groupForm.bookingId} onChange={(e) => setGroupForm({ ...groupForm, bookingId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="">Link Booking (optional)</option>
              {data.bookingsRef.map((b) => <option key={b.id} value={b.id}>{b.reference} · {b.service}</option>)}
            </select>
            <select value={groupForm.shirkaId} onChange={(e) => setGroupForm({ ...groupForm, shirkaId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="">Link Shirka (optional)</option>
              {data.shirkas.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
            </select>
            <select value={groupForm.hhrBookingId} onChange={(e) => setGroupForm({ ...groupForm, hhrBookingId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="">Link HHR Rail Booking</option>
              {data.hhrBookingsRef.map((h) => <option key={h.id} value={h.id}>{h.bookingCode} ({h.totalSeats} seats)</option>)}
            </select>
            <input placeholder="Tour Leader Name" value={groupForm.leaderName} onChange={(e) => setGroupForm({ ...groupForm, leaderName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input placeholder="Leader Phone" value={groupForm.leaderPhone} onChange={(e) => setGroupForm({ ...groupForm, leaderPhone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <button type="submit" disabled={busyKey === "add-group"} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF5A00] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e05000] disabled:opacity-60">
              <Plus size={14} /> Add Group
            </button>
          </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Group</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Linked Records</th>
                  <th className="px-4 py-3 text-right">Pax Assigned</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.groups.map((g) => {
                  const paxCount = data.passengers.filter((p) => p.groupId === g.id && p.status !== "CANCELLED").length;
                  return (
                    <tr key={g.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0A1628]">{g.groupCode} · {g.name}</div>
                        <div className="text-[11px] text-slate-500">Leader: {g.leaderName || "—"} {g.leaderPhone ? `(${g.leaderPhone})` : ""}</div>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">{g.departureDate} → {g.returnDate}</td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        {g.bookingId ? (
                          onOpenBooking ? (
                            <button type="button" onClick={() => onOpenBooking(g.bookingId!)} className="font-semibold text-[#002B8F] hover:underline">
                              Booking {bookingMap.get(g.bookingId)?.reference || g.bookingId}
                            </button>
                          ) : (
                            `Booking ${bookingMap.get(g.bookingId)?.reference || g.bookingId}`
                          )
                        ) : "No booking"}
                        {g.hhrBookingId ? ` · HHR #${g.hhrBookingId}` : ""}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0A1628]">{paxCount} / {g.paxTarget}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${statusPill(g.status)}`}>{g.status}</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => { setSelectedGroupFilter(String(g.id)); setTab("manifest"); }} className="rounded border border-slate-300 px-2 py-1 text-[10.5px] font-semibold text-[#0A1628] hover:border-[#FF5A00]">
                            Manifest
                          </button>
                          <button type="button" onClick={() => { setSelectedGroupFilter(String(g.id)); setTab("people"); }} className="rounded border border-slate-300 px-2 py-1 text-[10.5px] font-semibold text-[#0A1628] hover:border-[#FF5A00]">
                            Jamaah
                          </button>
                          {canDelete && (
                            <button type="button" onClick={() => void mutate(`del-g-${g.id}`, `/api/umrah/groups/${g.id}`, "DELETE", undefined, "Group deleted.")} className="rounded border border-slate-200 p-1 text-rose-600 hover:bg-rose-50" aria-label="Delete group">
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {data.groups.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6">
                      <EmptyState
                        title="No Umrah groups created yet"
                        detail="Groups organize departures, link bookings and shirkas, and drive rooming, buses, and manifests. Optionally add a booking or shirka first."
                        action={
                          <div className="flex flex-wrap justify-center gap-2">
                            <button type="button" onClick={() => setTab("shirkas")} className="btn btn-outline">Add Shirka</button>
                            <button type="button" onClick={() => onNavigate("/bookings")} className="btn btn-outline">Open Bookings</button>
                          </div>
                        }
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB: PEOPLE / JAMAAH ================= */}
      {tab === "people" && data && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, passport, visa..." className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs" />
              </div>
              <select value={selectedGroupFilter} onChange={(e) => setSelectedGroupFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                <option value="ALL">All Groups</option>
                {data.groups.map((g) => <option key={g.id} value={g.id}>{g.groupCode} · {g.name}</option>)}
              </select>
            </div>
            {canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyKey === "sync-hhr"}
                onClick={() => void mutate("sync-hhr", "/api/umrah/passengers/import-sources", "POST", { source: "hhr", groupId: selectedGroupFilter !== "ALL" ? Number(selectedGroupFilter) : null }, "Synced passengers from HHR module.")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0A1628] hover:bg-slate-50"
              >
                <TrainFront size={13} /> Import from HHR ({data.hhrPassengersRef.length})
              </button>
              <button
                type="button"
                disabled={busyKey === "sync-fs" || jamaahManifests.length === 0}
                onClick={() => void mutate("sync-fs", "/api/umrah/passengers/import-sources", "POST", { source: "manifest", groupId: selectedGroupFilter !== "ALL" ? Number(selectedGroupFilter) : null, entries: jamaahManifests }, "Synced Jamaah manifest entries.")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0A1628] hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw size={13} /> Import Manifest ({jamaahManifests.length})
              </button>
            </div>
            )}
          </div>

          {canWrite && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await mutate("add-pax", "/api/umrah/passengers", "POST", paxForm, "Passenger registered.");
              if (ok) setPaxForm((f) => ({ ...f, fullName: "", passportNumber: "", visaNumber: "", phone: "" }));
            }}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-5"
          >
            <input required placeholder="Full Name (per passport)" value={paxForm.fullName} onChange={(e) => setPaxForm({ ...paxForm, fullName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2" />
            <input placeholder="Passport Number" value={paxForm.passportNumber} onChange={(e) => setPaxForm({ ...paxForm, passportNumber: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <select value={paxForm.groupId} onChange={(e) => setPaxForm({ ...paxForm, groupId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="">Unassigned Group</option>
              {data.groups.map((g) => <option key={g.id} value={g.id}>{g.groupCode}</option>)}
            </select>
            <select value={paxForm.gender} onChange={(e) => setPaxForm({ ...paxForm, gender: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="M">Male (M)</option>
              <option value="F">Female (F)</option>
            </select>
            <input placeholder="Visa No" value={paxForm.visaNumber} onChange={(e) => setPaxForm({ ...paxForm, visaNumber: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input type="date" title="Passport Expiry" value={paxForm.passportExpiry} onChange={(e) => setPaxForm({ ...paxForm, passportExpiry: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input placeholder="Phone" value={paxForm.phone} onChange={(e) => setPaxForm({ ...paxForm, phone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <select value={paxForm.roomPreference} onChange={(e) => setPaxForm({ ...paxForm, roomPreference: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              {UMRAH_ROOM_TYPES.map((rt) => <option key={rt} value={rt}>{rt}</option>)}
            </select>
            <button type="submit" disabled={busyKey === "add-pax"} className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#FF5A00] px-3 py-2 text-xs font-semibold text-white hover:bg-[#e05000]">
              <Plus size={14} /> Add Jamaah
            </button>
          </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Jamaah</th>
                  <th className="px-4 py-3">Passport / Visa</th>
                  <th className="px-4 py-3">Group Assignment</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPassengers.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-[#0A1628]">{p.fullName}</div>
                      <div className="text-[11px] text-slate-500">{p.gender || "—"} · {p.nationality || "—"} · {p.phone || "No phone"}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">
                      <div>{p.passportNumber || <span className="font-sans font-semibold text-rose-600">MISSING</span>}</div>
                      <div className="text-slate-400">Visa: {p.visaNumber || "—"}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        disabled={!canWrite}
                        value={p.groupId ?? ""}
                        onChange={(e) => void mutate(`grp-${p.id}`, `/api/umrah/passengers/${p.id}`, "PATCH", { groupId: e.target.value ? Number(e.target.value) : null }, "Group assignment updated.")}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] disabled:opacity-60"
                      >
                        <option value="">Unassigned</option>
                        {data.groups.map((g) => <option key={g.id} value={g.id}>{g.groupCode} · {g.name}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-slate-500">
                      {p.hhrPassengerId ? `HHR #${p.hhrPassengerId}` : p.firestoreManifestId ? "Manifest Sync" : "Manual"}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${statusPill(p.status)}`}>{p.status}</span>
                    </td>
                  </tr>
                ))}
                {filteredPassengers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6">
                      <EmptyState
                        title={search.trim() || selectedGroupFilter !== "ALL" ? "No Jamaah match the active filter" : "No Jamaah registered yet"}
                        detail={search.trim() || selectedGroupFilter !== "ALL" ? "Try clearing your search term or switching back to All Groups." : "Register passengers manually or import existing records from HHR Rail or Document Vault manifests."}
                        action={
                          search.trim() || selectedGroupFilter !== "ALL" ? (
                            <button type="button" onClick={() => { setSearch(""); setSelectedGroupFilter("ALL"); }} className="btn btn-outline">Reset Filters</button>
                          ) : canWrite && data.hhrPassengersRef.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => void mutate("sync-hhr", "/api/umrah/passengers/import-sources", "POST", { source: "hhr", groupId: null }, "Synced passengers from HHR module.")}
                              className="btn btn-primary"
                            >
                              Import {data.hhrPassengersRef.length} from HHR
                            </button>
                          ) : (
                            <button type="button" onClick={() => onNavigate("/ticket/hhr")} className="btn btn-outline">Open HHR Import</button>
                          )
                        }
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB: PASSENGER MANIFEST ================= */}
      {tab === "manifest" && data && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
            <select value={selectedGroupFilter} onChange={(e) => setSelectedGroupFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold">
              <option value="ALL">All Groups ({manifestRows.length} pax)</option>
              {data.groups.map((g) => <option key={g.id} value={g.id}>{g.groupCode} · {g.name}</option>)}
            </select>
            <button
              type="button"
              onClick={() => downloadCsv(`tamima-manifest-${selectedGroupFilter}-${todayDate}.csv`, manifestRowsToCsv(manifestRows))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1628] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#13294b]"
            >
              <Download size={13} /> Export Manifest CSV
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[960px] text-left text-[11.5px]">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Group</th>
                  <th className="px-3 py-2.5">Full Name</th>
                  <th className="px-3 py-2.5">Passport / Visa</th>
                  <th className="px-3 py-2.5">Hotel &amp; Room</th>
                  <th className="px-3 py-2.5">Bus &amp; Seat</th>
                  <th className="px-3 py-2.5">Flights</th>
                  <th className="px-3 py-2.5">HHR Rail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {manifestRows.map((r) => (
                  <tr key={r.passengerId} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-semibold text-[#0A1628]">{r.groupCode}</td>
                    <td className="px-3 py-2 font-medium text-slate-800">{r.fullName} <span className="text-slate-400">({r.gender})</span></td>
                    <td className="px-3 py-2 font-mono">{r.passportNumber} · {r.visaNumber}</td>
                    <td className="px-3 py-2 text-slate-600">{r.roomLabels}</td>
                    <td className="px-3 py-2 text-slate-600">{r.busLabels}</td>
                    <td className="px-3 py-2 text-slate-600">{r.flightLabels}</td>
                    <td className="px-3 py-2 text-slate-600">{r.hhrInfo}</td>
                  </tr>
                ))}
                {manifestRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6">
                      <EmptyState
                        title="No passengers in this manifest view"
                        detail="The consolidated manifest combines each Jamaah with their group, hotel room, bus seat, flights, and HHR ticket. Add Jamaah in People or switch group filter."
                        action={
                          <div className="flex flex-wrap justify-center gap-2">
                            {selectedGroupFilter !== "ALL" && (
                              <button type="button" onClick={() => setSelectedGroupFilter("ALL")} className="btn btn-outline">Show All Groups</button>
                            )}
                            <button type="button" onClick={() => setTab("people")} className="btn btn-primary">Open People / Jamaah</button>
                          </div>
                        }
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB: AIRPORT HANDLING ================= */}
      {tab === "airport" && data && (
        <div className="space-y-4">
          {canWrite && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await mutate("add-flight", "/api/umrah/flights", "POST", flightForm, "Flight handling record saved.");
            }}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <h2 className="sm:col-span-4 text-sm font-bold text-[#0A1628]">Add Flight Arrival / Departure Handling</h2>
            <select required value={flightForm.groupId} onChange={(e) => setFlightForm({ ...flightForm, groupId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="">Select Group *</option>
              {data.groups.map((g) => <option key={g.id} value={g.id}>{g.groupCode} · {g.name}</option>)}
            </select>
            <select value={flightForm.direction} onChange={(e) => setFlightForm({ ...flightForm, direction: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="ARRIVAL">ARRIVAL</option>
              <option value="DEPARTURE">DEPARTURE</option>
            </select>
            <input required placeholder="Flight No (e.g. SV817)" value={flightForm.flightNumber} onChange={(e) => setFlightForm({ ...flightForm, flightNumber: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input placeholder="Airline" value={flightForm.airline} onChange={(e) => setFlightForm({ ...flightForm, airline: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input required placeholder="Origin (CGK)" value={flightForm.originAirport} onChange={(e) => setFlightForm({ ...flightForm, originAirport: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input required placeholder="Destination (JED)" value={flightForm.destinationAirport} onChange={(e) => setFlightForm({ ...flightForm, destinationAirport: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input type="datetime-local" required value={flightForm.scheduledAt} onChange={(e) => setFlightForm({ ...flightForm, scheduledAt: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input type="number" min="1" placeholder="Pax" value={flightForm.paxCount} onChange={(e) => setFlightForm({ ...flightForm, paxCount: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input placeholder="Terminal / Gate" value={flightForm.terminal} onChange={(e) => setFlightForm({ ...flightForm, terminal: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input placeholder="Handler Name" value={flightForm.handlerName} onChange={(e) => setFlightForm({ ...flightForm, handlerName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input placeholder="Handler Phone" value={flightForm.handlerPhone} onChange={(e) => setFlightForm({ ...flightForm, handlerPhone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <button type="submit" disabled={busyKey === "add-flight"} className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#FF5A00] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e05000]">
              <Plus size={14} /> Schedule Flight
            </button>
          </form>
          )}

          <div className="space-y-2">
            {data.flights.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${f.direction === "ARRIVAL" ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>
                    {f.direction === "ARRIVAL" ? <PlaneLanding size={17} /> : <PlaneTakeoff size={17} />}
                  </div>
                  <div>
                    <div className="font-bold text-[#0A1628]">{f.flightNumber} · {f.airline} ({f.originAirport} → {f.destinationAirport})</div>
                    <div className="text-[11px] text-slate-500">
                      Group {groupMap.get(f.groupId)?.groupCode || f.groupId} · {f.scheduledAt.slice(0, 16).replace("T", " ")} · {f.paxCount} pax · {f.terminal || "—"} · Handler: {f.handlerName || "—"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={f.status}
                    disabled={!canWrite}
                    onChange={(e) => void mutate(`flt-${f.id}`, `/api/umrah/flights/${f.id}`, "PATCH", { status: e.target.value }, "Flight status updated.")}
                    className={`rounded border px-2 py-1 text-[11px] font-semibold disabled:opacity-60 ${statusPill(f.status)}`}
                  >
                    {["SCHEDULED", "DELAYED", "LANDED", "BOARDING", "DEPARTED", "COMPLETED", "CANCELLED"].map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
            {data.flights.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <EmptyState
                  title="No flight handling records yet"
                  detail="Schedule arrival and departure handling with airport terminal, gate, pax count, and ground handler details. Prerequisite: create at least one Umrah Group first."
                  action={
                    data.groups.length === 0 ? (
                      <button type="button" onClick={() => setTab("groups")} className="btn btn-primary">
                        Open Groups Tab
                      </button>
                    ) : undefined
                  }
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB: HOTEL DESK (MULTI-HOTEL STAYS + CHECK-IN/OUT) ================= */}
      {tab === "hotel-desk" && data && (
        <div className="space-y-4">
          {canWrite && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (stayForm.checkOutDate <= stayForm.checkInDate) {
                setError("Check-out date must be after check-in date.");
                return;
              }
              await mutate("add-stay", "/api/umrah/stays", "POST", stayForm, "Hotel stay added.");
            }}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6"
          >
            <h2 className="sm:col-span-6 text-sm font-bold text-[#0A1628]">Add Hotel Stay (Multi-Hotel Support per Group)</h2>
            <select required value={stayForm.groupId} onChange={(e) => setStayForm({ ...stayForm, groupId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="">Group *</option>
              {data.groups.map((g) => <option key={g.id} value={g.id}>{g.groupCode}</option>)}
            </select>
            <select required value={stayForm.hotelId} onChange={(e) => setStayForm({ ...stayForm, hotelId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:col-span-2">
              <option value="">Hotel *</option>
              {data.hotels.map((h) => <option key={h.id} value={h.id}>{h.city} · {h.name}</option>)}
            </select>
            <input type="date" required value={stayForm.checkInDate} onChange={(e) => setStayForm({ ...stayForm, checkInDate: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
            <input type="date" required value={stayForm.checkOutDate} onChange={(e) => setStayForm({ ...stayForm, checkOutDate: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
            <button type="submit" disabled={busyKey === "add-stay"} className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#FF5A00] px-3 py-2 text-xs font-semibold text-white">
              <Plus size={14} /> Add Stay
            </button>
          </form>
          )}

          <div className="space-y-2">
            {data.stays.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
                <div>
                  <div className="font-bold text-[#0A1628]">
                    {hotelMap.get(s.hotelId)?.name || `Hotel #${s.hotelId}`} <span className="text-slate-400">({s.city})</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Group {groupMap.get(s.groupId)?.groupCode || s.groupId} · {s.checkInDate} → {s.checkOutDate}
                    {s.confirmationNumber ? ` · HCN: ${s.confirmationNumber}` : ""}
                    {s.actualCheckInAt ? ` · In: ${s.actualCheckInAt.slice(0, 16).replace("T", " ")}` : ""}
                    {s.actualCheckOutAt ? ` · Out: ${s.actualCheckOutAt.slice(0, 16).replace("T", " ")}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${statusPill(s.status)}`}>{s.status}</span>
                  {canWrite && s.status !== "CHECKED_IN" && s.status !== "CHECKED_OUT" && (
                    <button type="button" onClick={() => void mutate(`ci-${s.id}`, `/api/umrah/stays/${s.id}/check-in`, "POST", {}, "Checked in.")} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                      <LogIn size={12} /> Check In
                    </button>
                  )}
                  {canWrite && s.status === "CHECKED_IN" && (
                    <button type="button" onClick={() => void mutate(`co-${s.id}`, `/api/umrah/stays/${s.id}/check-out`, "POST", {}, "Checked out.")} className="inline-flex items-center gap-1 rounded bg-[#0A1628] px-2.5 py-1 text-[11px] font-semibold text-white">
                      <LogOut size={12} /> Check Out
                    </button>
                  )}
                </div>
              </div>
            ))}
            {data.stays.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <EmptyState
                  title="No hotel stays scheduled yet"
                  detail={`Assign Makkah, Madinah, or Jeddah stays per group to track check-in/out and room allocations (${data.hotels.length} hotels available in catalog). Prerequisite: create an Umrah Group first.`}
                  action={
                    data.groups.length === 0 ? (
                      <button type="button" onClick={() => setTab("groups")} className="btn btn-primary">
                        Open Groups Tab
                      </button>
                    ) : (
                      <button type="button" onClick={() => setTab("hotels")} className="btn btn-outline">
                        Browse Hotel Catalog
                      </button>
                    )
                  }
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB: HOTELS CATALOG ================= */}
      {tab === "hotels" && data && (
        <div className="space-y-4">
          {canWrite && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await mutate("add-hotel", "/api/umrah/hotels", "POST", hotelForm, "Hotel added.");
              if (ok) setHotelForm({ name: "", city: "Makkah", stars: "5", distance: "", area: "", vendorPartyId: "" });
            }}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6"
          >
            <input required placeholder="Hotel Name" value={hotelForm.name} onChange={(e) => setHotelForm({ ...hotelForm, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2" />
            <select value={hotelForm.city} onChange={(e) => setHotelForm({ ...hotelForm, city: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="Makkah">Makkah</option>
              <option value="Madinah">Madinah</option>
              <option value="Jeddah">Jeddah</option>
              <option value="Taif">Taif</option>
            </select>
            <input type="number" min="1" max="7" placeholder="Stars" value={hotelForm.stars} onChange={(e) => setHotelForm({ ...hotelForm, stars: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
            <input placeholder="Distance to Haram" value={hotelForm.distance} onChange={(e) => setHotelForm({ ...hotelForm, distance: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <button type="submit" disabled={busyKey === "add-hotel"} className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#FF5A00] px-3 py-2 text-xs font-semibold text-white">
              <Plus size={14} /> Add Hotel
            </button>
          </form>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.hotels.map((h) => {
              const roomCount = data.rooms.filter((r) => r.hotelId === h.id).length;
              return (
                <div key={h.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-[#FF5A00]">{h.city}</span>
                      {h.stars && <span className="ml-1.5 text-[11px] font-semibold text-amber-600">{h.stars}★</span>}
                      <h3 className="mt-1 font-bold text-[#0A1628]">{h.name}</h3>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500">{roomCount} rooms</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-500">{[h.distance, h.area].filter(Boolean).join(" · ") || "Standard property"}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB: ROOM PLANNER ================= */}
      {tab === "rooms" && data && (
        <div className="space-y-4">
          {canWrite && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await mutate("add-room", "/api/umrah/rooms", "POST", roomForm, "Room added to hotel.");
                if (ok) setRoomForm((f) => ({ ...f, roomNumber: "" }));
              }}
              className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3"
            >
              <h2 className="col-span-2 text-sm font-bold text-[#0A1628] sm:col-span-3">Add Room Inventory</h2>
              <select required value={roomForm.hotelId} onChange={(e) => setRoomForm({ ...roomForm, hotelId: e.target.value })} className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:col-span-3">
                <option value="">Select Hotel *</option>
                {data.hotels.map((h) => <option key={h.id} value={h.id}>{h.city} · {h.name}</option>)}
              </select>
              <input required placeholder="Room No (e.g. 501)" value={roomForm.roomNumber} onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              <select
                value={roomForm.roomType}
                onChange={(e) => {
                  const rt = e.target.value as UmrahRoomType;
                  setRoomForm({ ...roomForm, roomType: rt, capacity: String(ROOM_TYPE_DEFAULT_CAPACITY[rt] || 4) });
                }}
                className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"
              >
                {UMRAH_ROOM_TYPES.map((rt) => <option key={rt} value={rt}>{rt}</option>)}
              </select>
              <input type="number" min="1" max="20" value={roomForm.capacity} onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              <button type="submit" disabled={busyKey === "add-room"} className="col-span-2 rounded-lg bg-[#0A1628] px-3 py-2 text-xs font-semibold text-white sm:col-span-3">
                + Add Room
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (assignRoomForm.checkInDate && assignRoomForm.checkOutDate && assignRoomForm.checkOutDate <= assignRoomForm.checkInDate) {
                  setError("Room check-out date must be after check-in date.");
                  return;
                }
                await mutate("assign-room", "/api/umrah/room-assignments", "POST", assignRoomForm, "Passenger assigned to room.");
              }}
              className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4"
            >
              <h2 className="col-span-2 text-sm font-bold text-[#0A1628]">Assign Passenger (Overlap &amp; Capacity Protected)</h2>
              <select
                required
                value={assignRoomForm.stayId}
                onChange={(e) => {
                  const st = data.stays.find((s) => String(s.id) === e.target.value);
                  setAssignRoomForm({
                    stayId: e.target.value,
                    roomId: "",
                    passengerId: assignRoomForm.passengerId,
                    checkInDate: st?.checkInDate || "",
                    checkOutDate: st?.checkOutDate || "",
                  });
                }}
                className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Select Hotel Stay *</option>
                {data.stays.map((s) => (
                  <option key={s.id} value={s.id}>
                    {groupMap.get(s.groupId)?.groupCode || s.groupId} · {hotelMap.get(s.hotelId)?.name || s.hotelId} ({s.checkInDate}→{s.checkOutDate})
                  </option>
                ))}
              </select>
              <select required value={assignRoomForm.roomId} onChange={(e) => setAssignRoomForm({ ...assignRoomForm, roomId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                <option value="">Room *</option>
                {roomsForSelectedStay.map((r) => <option key={r.id} value={r.id}>#{r.roomNumber} · {r.roomType} (cap {r.capacity})</option>)}
              </select>
              <select required value={assignRoomForm.passengerId} onChange={(e) => setAssignRoomForm({ ...assignRoomForm, passengerId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                <option value="">Passenger *</option>
                {data.passengers.map((p) => <option key={p.id} value={p.id}>{p.fullName} ({groupMap.get(p.groupId || 0)?.groupCode || "No grp"})</option>)}
              </select>
              <input type="date" value={assignRoomForm.checkInDate} onChange={(e) => setAssignRoomForm({ ...assignRoomForm, checkInDate: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              <input type="date" value={assignRoomForm.checkOutDate} onChange={(e) => setAssignRoomForm({ ...assignRoomForm, checkOutDate: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
              <button type="submit" disabled={busyKey === "assign-room"} className="col-span-2 rounded-lg bg-[#FF5A00] px-3 py-2 text-xs font-semibold text-white hover:bg-[#e05000]">
                Assign to Room
              </button>
            </form>
          </div>
          )}

          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-bold text-[#0A1628]">Active Room Assignments ({data.roomAssignments.length})</h3>
            {data.roomAssignments.map((a) => {
              const room = roomMap.get(a.roomId);
              const hotel = room ? hotelMap.get(room.hotelId) : undefined;
              const pax = paxMap.get(a.passengerId);
              return (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                  <div>
                    <strong className="text-[#0A1628]">{pax?.fullName || `Pax #${a.passengerId}`}</strong> →{" "}
                    {hotel?.name || "Hotel"} <strong>#{room?.roomNumber || a.roomId}</strong> ({room?.roomType || ""}) ·{" "}
                    <span className="tabular-nums text-slate-500">{a.checkInDate} → {a.checkOutDate}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusPill(a.status)}`}>{a.status}</span>
                    {canWrite && a.status === "ASSIGNED" && (
                      <button type="button" onClick={() => void mutate(`rci-${a.id}`, `/api/umrah/room-assignments/${a.id}/check-in`, "POST", {}, "Passenger checked in.")} className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">In</button>
                    )}
                    {canWrite && a.status === "CHECKED_IN" && (
                      <button type="button" onClick={() => void mutate(`rco-${a.id}`, `/api/umrah/room-assignments/${a.id}/check-out`, "POST", {}, "Passenger checked out.")} className="rounded bg-[#0A1628] px-2 py-0.5 text-[10px] font-semibold text-white">Out</button>
                    )}
                    {canWrite && (
                      <button type="button" onClick={() => void mutate(`rdel-${a.id}`, `/api/umrah/room-assignments/${a.id}`, "DELETE", undefined, "Assignment removed.")} className="rounded border border-slate-200 p-1 text-rose-600" aria-label="Remove assignment"><Trash2 size={12} /></button>
                    )}
                  </div>
                </div>
              );
            })}
            {data.roomAssignments.length === 0 && (
              <EmptyState
                title="No room assignments yet"
                detail="Room assignments prevent overlapping dates and enforce room capacity (e.g. Quad = 4 pax). Prerequisites: add rooms to a hotel, schedule a Hotel Stay, and register Jamaah passengers."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {data.stays.length === 0 && (
                      <button type="button" onClick={() => setTab("hotel-desk")} className="btn btn-primary">Schedule Hotel Stay</button>
                    )}
                    {data.passengers.length === 0 && (
                      <button type="button" onClick={() => setTab("people")} className="btn btn-outline">Add / Import Jamaah</button>
                    )}
                  </div>
                }
              />
            )}
          </div>
        </div>
      )}

      {/* ================= TAB: BUSES (CAPACITY GUARD) ================= */}
      {tab === "buses" && data && (
        <div className="space-y-4">
          {canWrite && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await mutate("add-bus", "/api/umrah/buses", "POST", busForm, "Bus added.");
                if (ok) setBusForm((f) => ({ ...f, code: "BUS-", plateNumber: "", driverName: "", driverPhone: "" }));
              }}
              className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4"
            >
              <h2 className="col-span-2 text-sm font-bold text-[#0A1628]">Register Bus</h2>
              <input required placeholder="Code (BUS-01)" value={busForm.code} onChange={(e) => setBusForm({ ...busForm, code: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input required placeholder="Plate Number" value={busForm.plateNumber} onChange={(e) => setBusForm({ ...busForm, plateNumber: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input required placeholder="Operator Name" value={busForm.operatorName} onChange={(e) => setBusForm({ ...busForm, operatorName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input type="number" min="1" max="120" required placeholder="Capacity" value={busForm.capacity} onChange={(e) => setBusForm({ ...busForm, capacity: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input placeholder="Driver Name" value={busForm.driverName} onChange={(e) => setBusForm({ ...busForm, driverName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input placeholder="Driver Phone" value={busForm.driverPhone} onChange={(e) => setBusForm({ ...busForm, driverPhone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <button type="submit" disabled={busyKey === "add-bus"} className="col-span-2 rounded-lg bg-[#0A1628] px-3 py-2 text-xs font-semibold text-white">
                + Add Bus
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await mutate("assign-bus", "/api/umrah/bus-assignments", "POST", assignBusForm, "Bus seat assigned.");
              }}
              className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4"
            >
              <h2 className="col-span-2 text-sm font-bold text-[#0A1628]">Assign Seat / Block (Hard Capacity Cap)</h2>
              <select required value={assignBusForm.busId} onChange={(e) => setAssignBusForm({ ...assignBusForm, busId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                <option value="">Bus *</option>
                {data.buses.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.plateNumber} (cap {b.capacity})</option>)}
              </select>
              <select required value={assignBusForm.groupId} onChange={(e) => setAssignBusForm({ ...assignBusForm, groupId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                <option value="">Group *</option>
                {data.groups.map((g) => <option key={g.id} value={g.id}>{g.groupCode}</option>)}
              </select>
              <select value={assignBusForm.passengerId} onChange={(e) => setAssignBusForm({ ...assignBusForm, passengerId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                <option value="">Group Block (no single pax)</option>
                {data.passengers.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
              </select>
              <input placeholder="Seat No (e.g. 12A)" value={assignBusForm.seatNumber} onChange={(e) => setAssignBusForm({ ...assignBusForm, seatNumber: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input required placeholder="Route" value={assignBusForm.routeLabel} onChange={(e) => setAssignBusForm({ ...assignBusForm, routeLabel: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input type="datetime-local" required value={assignBusForm.departureAt} onChange={(e) => setAssignBusForm({ ...assignBusForm, departureAt: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              {!assignBusForm.passengerId && (
                <input type="number" min="1" placeholder="Pax Count" value={assignBusForm.paxCount} onChange={(e) => setAssignBusForm({ ...assignBusForm, paxCount: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              )}
              <button type="submit" disabled={busyKey === "assign-bus"} className={`${assignBusForm.passengerId ? "col-span-2" : ""} rounded-lg bg-[#FF5A00] px-3 py-2 text-xs font-semibold text-white`}>
                Assign to Bus
              </button>
            </form>
          </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.buses.map((b) => {
              const assigns = data.busAssignments.filter((a) => a.busId === b.id && a.status !== "CANCELLED");
              const used = assigns.reduce((s, a) => s + Math.max(1, Number(a.paxCount) || 1), 0);
              const pct = Math.min(100, Math.round((used / Math.max(1, b.capacity)) * 100));
              return (
                <div key={b.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-bold text-[#0A1628]">{b.code} · {b.operatorName} ({b.plateNumber})</div>
                      <div className="text-[11px] text-slate-500">Driver: {b.driverName || "—"} {b.driverPhone ? `(${b.driverPhone})` : ""}</div>
                    </div>
                    <span className="font-bold tabular-nums text-[#0A1628]">{used}/{b.capacity} seats</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${pct >= 95 ? "bg-rose-500" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {data.buses.length === 0 && (
              <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-4">
                <EmptyState
                  title="No buses registered yet"
                  detail="Register buses with operator, plate number, driver contact, and hard seat capacity before assigning group blocks or individual Jamaah seats."
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB: SHIRKAS ================= */}
      {tab === "shirkas" && data && (
        <div className="space-y-4">
          {canWrite && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await mutate("add-shirka", "/api/umrah/shirkas", "POST", shirkaForm, "Shirka registered.");
              if (ok) setShirkaForm({ code: "SHK-", name: "", vendorPartyId: "", licenseNumber: "", contactName: "", contactPhone: "", city: "Makkah" });
            }}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <input required placeholder="Code (SHK-01)" value={shirkaForm.code} onChange={(e) => setShirkaForm({ ...shirkaForm, code: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input required placeholder="Shirka Name" value={shirkaForm.name} onChange={(e) => setShirkaForm({ ...shirkaForm, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2" />
            <input placeholder="Saudi License No" value={shirkaForm.licenseNumber} onChange={(e) => setShirkaForm({ ...shirkaForm, licenseNumber: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <select value={shirkaForm.vendorPartyId} onChange={(e) => setShirkaForm({ ...shirkaForm, vendorPartyId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="">Link Vendor Party</option>
              {data.partiesRef.filter((p) => p.kind === "vendor").map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
            </select>
            <input placeholder="Contact Person" value={shirkaForm.contactName} onChange={(e) => setShirkaForm({ ...shirkaForm, contactName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input placeholder="Contact Phone" value={shirkaForm.contactPhone} onChange={(e) => setShirkaForm({ ...shirkaForm, contactPhone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <button type="submit" disabled={busyKey === "add-shirka"} className="rounded-lg bg-[#FF5A00] px-4 py-2 text-xs font-semibold text-white">+ Add Shirka</button>
          </form>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.shirkas.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-[#0A1628]">{s.code} · {s.name}</div>
                    <div className="text-[11px] text-slate-500">License: {s.licenseNumber || "—"} · {s.city || "Saudi Arabia"}</div>
                    <div className="text-[11px] text-slate-500">PIC: {s.contactName || "—"} {s.contactPhone ? `· ${s.contactPhone}` : ""}</div>
                  </div>
                  <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${statusPill(s.status)}`}>{s.status}</span>
                </div>
              </div>
            ))}
            {data.shirkas.length === 0 && (
              <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-4">
                <EmptyState
                  title="No Shirkas registered yet"
                  detail="Shirkas link Saudi visa/Umrah ground providers to groups, Ziarat packages, and visa applications. Optional prerequisite: link an existing vendor record from Partners."
                  action={
                    <button type="button" onClick={() => onNavigate("/partners")} className="btn btn-outline">
                      View Vendor Partners
                    </button>
                  }
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB: OPERATIONAL REPORTS & COSTS ================= */}
      {tab === "reports" && data && summary && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#0A1628]">
              <Wallet size={15} className="text-[#FF5A00]" /> Operational &amp; Vendor Cost Reports
            </h2>
            <button type="button" onClick={exportCostReport} disabled={data.costs.length === 0} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-[#0A1628] disabled:opacity-50">
              <Download size={12} /> Export CSV
            </button>
          </div>
          {canWrite && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await mutate("add-cost", "/api/umrah/costs", "POST", costForm, "Operational cost recorded.");
              if (ok) setCostForm((f) => ({ ...f, description: "", amount: "", reference: "" }));
            }}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-5"
          >
            <div className="flex items-center justify-between sm:col-span-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Record New Operational / Vendor Cost</h3>
            </div>
            <select required value={costForm.groupId} onChange={(e) => setCostForm({ ...costForm, groupId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="">Group *</option>
              {data.groups.map((g) => <option key={g.id} value={g.id}>{g.groupCode}</option>)}
            </select>
            <select value={costForm.category} onChange={(e) => setCostForm({ ...costForm, category: e.target.value as UmrahCostCategory })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              {UMRAH_COST_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input required placeholder="Description" value={costForm.description} onChange={(e) => setCostForm({ ...costForm, description: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2" />
            <input type="date" required value={costForm.costDate} onChange={(e) => setCostForm({ ...costForm, costDate: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
            <select value={costForm.currency} onChange={(e) => setCostForm({ ...costForm, currency: e.target.value, fxRateToIdr: e.target.value === "IDR" ? "1" : e.target.value === "USD" ? "16000" : "4300" })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="SAR">SAR</option>
              <option value="USD">USD</option>
              <option value="IDR">IDR</option>
            </select>
            <input required type="number" min="0" step="0.01" placeholder="Amount" value={costForm.amount} onChange={(e) => setCostForm({ ...costForm, amount: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input required type="number" min="0.0001" step="0.0001" disabled={costForm.currency === "IDR"} placeholder="FX to IDR" value={costForm.currency === "IDR" ? "1" : costForm.fxRateToIdr} onChange={(e) => setCostForm({ ...costForm, fxRateToIdr: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100" />
            <select value={costForm.vendorPartyId} onChange={(e) => setCostForm({ ...costForm, vendorPartyId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              <option value="">Vendor (optional)</option>
              {data.partiesRef.filter((p) => p.kind === "vendor").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button type="submit" disabled={busyKey === "add-cost"} className="rounded-lg bg-[#FF5A00] px-3 py-2 text-xs font-semibold text-white">
              + Record Cost
            </button>
          </form>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">Total Tracked Cost (IDR Base)</div>
              <div className="mt-1 text-xl font-extrabold text-[#0A1628] tabular-nums">{fmtIdr(summary.totalCostIdr)}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">By Original Currency</div>
              <div className="mt-1 space-y-0.5 text-xs font-bold tabular-nums text-[#0A1628]">
                {summary.costsByCurrency.map((r) => <div key={r.currency}>{r.currency} {r.total.toLocaleString("en-US")}</div>)}
                {summary.costsByCurrency.length === 0 && <span className="font-normal text-slate-400">None yet</span>}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">Top Cost Categories</div>
              <div className="mt-1 space-y-0.5 text-xs text-slate-700">
                {summary.costsByCategory.slice(0, 4).map((c) => <div key={c.category} className="flex justify-between"><span>{c.category}</span><strong className="tabular-nums">{fmtIdr(c.totalIdr)}</strong></div>)}
                {summary.costsByCategory.length === 0 && <span className="text-slate-400">None yet</span>}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date / Group</th>
                  <th className="px-4 py-3">Category &amp; Description</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">IDR Base</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.costs.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5"><strong>{groupMap.get(c.groupId)?.groupCode || c.groupId}</strong><div className="text-[11px] text-slate-400">{c.costDate}</div></td>
                    <td className="px-4 py-2.5"><span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">{c.category}</span> <span className="ml-1 text-slate-800">{c.description}</span></td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{c.currency} {Number(c.amount).toLocaleString("en-US")}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#0A1628]">{fmtIdr(Number(c.baseAmountIdr))}</td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusPill(c.paymentStatus)}`}>{c.paymentStatus}</span>
                      {canDelete && (
                        <button type="button" onClick={() => void mutate(`del-c-${c.id}`, `/api/umrah/costs/${c.id}`, "DELETE", undefined, "Cost removed.")} className="ml-2 text-rose-500" aria-label="Delete cost"><Trash2 size={12} /></button>
                      )}
                    </td>
                  </tr>
                ))}
                {data.costs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6">
                      <EmptyState
                        title="No operational costs recorded yet"
                        detail="Track vendor and ground operational costs in SAR, USD, or IDR alongside their exact IDR base rate per group. Prerequisite: create an Umrah Group first."
                        action={
                          data.groups.length === 0 ? (
                            <button type="button" onClick={() => setTab("groups")} className="btn btn-primary">
                              Open Groups Tab
                            </button>
                          ) : undefined
                        }
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
