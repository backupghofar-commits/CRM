"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  FileWarning,
  LogIn,
  ShieldCheck,
  Upload,
} from "lucide-react";
import type { User } from "firebase/auth";
import type { BookingDocumentRef } from "@/lib/firebase";
import {
  summarizeDashboardDocAlerts,
  type BookingComplianceBookingLike,
  type BookingDocAlert,
  type PostgresDocumentSummary,
} from "@/lib/doc-alerts";
import { AnimatedAlertPanel, AnimatedPopover } from "@/components/motion-primitives";

interface DashboardDocAlertsProps {
  bookings: BookingComplianceBookingLike[];
  firebaseDocs: BookingDocumentRef[];
  pgDocs: PostgresDocumentSummary[];
  firebaseUser: User | null;
  partyName: (id: number | null) => string;
  onSignInFirebase: () => Promise<void> | void;
  onOpenBookingDocs: (bookingId: number) => void;
}

export function DashboardDocAlerts({
  bookings,
  firebaseDocs,
  pgDocs,
  firebaseUser,
  partyName,
  onSignInFirebase,
  onOpenBookingDocs,
}: DashboardDocAlertsProps) {
  const [filterMode, setFilterMode] = useState<"ALL" | "CRITICAL" | "IDENTITY">("ALL");

  const summary = useMemo(
    () =>
      summarizeDashboardDocAlerts({
        bookings,
        firebaseDocs,
        pgDocs,
      }),
    [bookings, firebaseDocs, pgDocs]
  );

  const visibleAlerts = useMemo(() => {
    const list = summary.alerts.filter((a) => {
      if (filterMode === "CRITICAL") return a.severity === "CRITICAL";
      if (filterMode === "IDENTITY") {
        return (
          a.missingCategories.includes("PASSPORT") ||
          a.missingCategories.includes("VISA")
        );
      }
      return true;
    });
    return list.slice(0, 6);
  }, [summary.alerts, filterMode]);

  const isFirebaseSignedIn = Boolean(firebaseUser && firebaseUser.emailVerified);

  return (
    <section
      className="panel"
      style={{ marginBottom: "18px" }}
      aria-label="Monitoring Kelengkapan Dokumen Kritis Booking"
    >
      <div className="panel-heading" style={{ alignItems: "flex-start", gap: "12px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <FileWarning
              size={17}
              style={{ color: summary.criticalCount > 0 ? "#DC2626" : summary.warningCount > 0 ? "#D97706" : "#16A34A" }}
            />
            <h2>Peringatan Dokumen &amp; Tindak Lanjut</h2>
          </div>
          <p>
            {summary.actionRequiredCount > 0 ? (
              <>
                <span style={{ color: "#DC2626", fontWeight: 700 }}>
                  {summary.criticalCount} Kritis
                </span>
                {" · "}
                <span style={{ color: "#D97706", fontWeight: 700 }}>
                  {summary.warningCount} Perhatian
                </span>
                {" · "}
                <span style={{ color: "#16A34A", fontWeight: 600 }}>
                  {summary.completeCount} Lengkap
                </span>
              </>
            ) : (
              "Seluruh booking aktif telah memenuhi kelengkapan dokumen utama."
            )}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {!isFirebaseSignedIn && (
            <button
              type="button"
              className="btn btn-outline"
              style={{ height: "32px", fontSize: "11.5px", padding: "0 10px" }}
              onClick={() => void onSignInFirebase()}
            >
              <LogIn size={13} />
              <span>Sinkron Firebase</span>
            </button>
          )}
          <div className="segmented" role="group" aria-label="Filter peringatan dokumen">
            <button
              type="button"
              className={filterMode === "ALL" ? "selected" : ""}
              onClick={() => setFilterMode("ALL")}
            >
              Semua Perlu Aksi ({summary.actionRequiredCount})
            </button>
            <button
              type="button"
              className={filterMode === "CRITICAL" ? "selected" : ""}
              onClick={() => setFilterMode("CRITICAL")}
            >
              Kritis ({summary.criticalCount})
            </button>
            <button
              type="button"
              className={filterMode === "IDENTITY" ? "selected" : ""}
              onClick={() => setFilterMode("IDENTITY")}
            >
              Passport / Visa
            </button>
          </div>
        </div>
      </div>

      <AnimatedAlertPanel show={visibleAlerts.length > 0}>
        <div style={{ display: "grid", gap: "8px" }}>
          {visibleAlerts.map((alert) => {
            const isCrit = alert.severity === "CRITICAL";
            return (
              <div
                key={alert.bookingId}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  flexWrap: "wrap",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  border: `1px solid ${isCrit ? "#FECACA" : "#FDE68A"}`,
                  background: isCrit ? "#FEF2F2" : "#FFFBEB",
                }}
              >
                <div style={{ minWidth: "220px", flex: "1 1 320px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", fontSize: "12px" }}>
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "999px",
                        background: isCrit ? "#DC2626" : "#D97706",
                        display: "inline-block",
                      }}
                    />
                    <strong className="mono" style={{ color: "#0B1F3A" }}>
                      {alert.bookingReference}
                    </strong>
                    <span style={{ color: "#475569", fontWeight: 600 }}>
                      {alert.service} · {partyName(alert.clientId)}
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", color: isCrit ? "#991B1B" : "#92400E", fontWeight: 600, marginTop: "3px" }}>
                    {alert.headline}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenBookingDocs(alert.bookingId)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "6px 12px",
                    borderRadius: "8px",
                    border: "none",
                    background: isCrit ? "#DC2626" : "#0B1F3A",
                    color: "#FFFFFF",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <Upload size={13} />
                  <span>{alert.nextActionLabel}</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            );
          })}
        </div>
      </AnimatedAlertPanel>

      {visibleAlerts.length === 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "12px 14px",
            borderRadius: "10px",
            border: "1px solid #BBF7D0",
            background: "#F0FDF4",
            color: "#166534",
            fontSize: "12.5px",
            fontWeight: 600,
          }}
        >
          <ShieldCheck size={17} />
          <span>
            {summary.actionRequiredCount === 0
              ? "Semua booking aktif telah memenuhi persyaratan dokumen utama."
              : "Tidak ada booking pada kategori filter peringatan ini."}
          </span>
        </div>
      )}
    </section>
  );
}

export function ActionNotificationsPopover({
  alerts,
  partyName,
  onSelectBookingDocs,
}: {
  alerts: BookingDocAlert[];
  partyName: (id: number | null) => string;
  onSelectBookingDocs: (bookingId: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const urgentCount = alerts.length;
  const criticalCount = alerts.filter((a) => a.severity === "CRITICAL").length;

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifikasi tindakan (${urgentCount})`}
        title="Notifikasi tindakan dokumen & jadwal"
        style={{
          position: "relative",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: "34px",
          height: "34px",
          borderRadius: "8px",
          border: `1px solid ${criticalCount > 0 ? "#FCA5A5" : "#E2E8F0"}`,
          background: criticalCount > 0 ? "#FEF2F2" : "#FFFFFF",
          color: criticalCount > 0 ? "#B91C1C" : "#0B1F3A",
          cursor: "pointer",
        }}
      >
        <Bell size={16} />
        {urgentCount > 0 && (
          <span
            style={{
              position: "absolute",
              top: "-5px",
              right: "-5px",
              minWidth: "17px",
              height: "17px",
              padding: "0 4px",
              borderRadius: "999px",
              background: criticalCount > 0 ? "#DC2626" : "#D97706",
              color: "#FFFFFF",
              fontSize: "10px",
              fontWeight: 800,
              lineHeight: "17px",
              textAlign: "center",
            }}
          >
            {urgentCount > 99 ? "99+" : urgentCount}
          </span>
        )}
      </button>

      <AnimatedPopover open={open}>
        <div
          style={{
            position: "absolute",
            right: 0,
            top: "42px",
            width: "min(360px, 90vw)",
            borderRadius: "12px",
            border: "1px solid #E2E8F0",
            background: "#FFFFFF",
            boxShadow: "0 18px 40px -12px rgba(15, 23, 42, 0.22)",
            zIndex: 60,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "10px 14px",
              borderBottom: "1px solid #E2E8F0",
              background: "#F8FAFC",
              fontSize: "12px",
              fontWeight: 800,
              color: "#0B1F3A",
            }}
          >
            <span>Notifikasi Tindakan ({urgentCount})</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                border: "none",
                background: "transparent",
                color: "#64748B",
                fontSize: "11px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Tutup
            </button>
          </div>

          <div style={{ maxHeight: "320px", overflowY: "auto" }}>
            {alerts.length > 0 ? (
              alerts.slice(0, 8).map((item) => (
                <button
                  key={item.bookingId}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSelectBookingDocs(item.bookingId);
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                    padding: "10px 14px",
                    border: "none",
                    borderBottom: "1px solid #F1F5F9",
                    background: "#FFFFFF",
                    cursor: "pointer",
                  }}
                >
                  <AlertTriangle
                    size={15}
                    style={{
                      marginTop: "2px",
                      flexShrink: 0,
                      color: item.severity === "CRITICAL" ? "#DC2626" : "#D97706",
                    }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: "11.5px", fontWeight: 800, color: "#0B1F3A" }}>
                      <span className="mono">{item.bookingReference}</span> · {partyName(item.clientId)}
                    </div>
                    <div style={{ fontSize: "11px", color: "#475569", marginTop: "2px" }}>
                      {item.headline}
                    </div>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#0284C7", marginTop: "3px" }}>
                      {item.nextActionLabel} →
                    </div>
                  </div>
                </button>
              ))
            ) : (
              <div style={{ padding: "18px 14px", textAlign: "center", fontSize: "12px", color: "#166534" }}>
                <CheckCircle2 size={18} style={{ margin: "0 auto 6px" }} />
                Semua dokumen booking kritis lengkap.
              </div>
            )}
          </div>
        </div>
      </AnimatedPopover>
    </div>
  );
}
