"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  Clock,
  Plane,
  Hotel,
  BusFront,
  Users,
  Copy,
  Check,
  Share2,
  Printer,
  Download,
  Sparkles,
  MessageSquareText,
  Plus,
  Trash2,
  RotateCcw,
  FileText,
  CheckCircle2,
  ExternalLink,
  Info,
  Compass,
  Landmark,
  Layers,
  ArrowRight,
} from "lucide-react";
import { TableExportButton } from "@/components/table-export-button";
import { HotelAutocomplete } from "@/components/hotel-autocomplete";
import type { HotelMasterItem } from "@/lib/hotel-master";
import { openExternalUrlAndroidSafe } from "@/lib/android-app";

export type FlightLeg = {
  id: string;
  type: "departure" | "return" | "transit";
  title: string;
  carrier: string;
  flightNumber: string;
  route: string;
  from?: string; // Rute Start (Bandara / Kota Asal)
  to?: string;   // Rute End (Bandara / Kota Tujuan)
  date: string;
  etd: string;
  eta: string;
  notes?: string;
};

export type HotelItem = {
  id: string;
  city: string;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  durationNights: number;
  roomInfo?: string;
};

export type TransportRouteItem = {
  id: string;
  date: string;
  time: string;
  from: string; // Rute Start (Titik Awal)
  to: string;   // Rute End (Titik Tujuan)
  routeTitle: string;
  vehicleType?: string;
  notes?: string;
};

export type WorshipMilestone = {
  id: string;
  title: string;
  date: string;
  time: string;
  location?: string;
  notes: string;
};

export type GroupGeneralInfo = {
  agencyOrPackageName: string;
  programDuration: string;
  startDate: string;
  endDate: string;
  adultPax: number;
  childPax: number;
  infantPax: number;
  totalPax: number;
  tourLeaderName?: string;
  tourLeaderPhone?: string;
  muthawwifName?: string;
  emergencyContact?: string;
  notes?: string;
};

export type UmrahPackageData = {
  general: GroupGeneralInfo;
  flights: FlightLeg[];
  hotels: HotelItem[];
  transports: TransportRouteItem[];
  worships: WorshipMilestone[];
};

export const DEFAULT_ALFATH_PACKAGE_DATA: UmrahPackageData = {
  general: {
    agencyOrPackageName: "PAKET INFO ALFATH PUTRA UTAMA",
    programDuration: "UMROH 13 DAY",
    startDate: "2026-08-19",
    endDate: "2026-08-30",
    adultPax: 25,
    childPax: 0,
    infantPax: 0,
    totalPax: 25,
    tourLeaderName: "Ustadz Pembimbing",
    tourLeaderPhone: "+62 812-3456-7890",
    muthawwifName: "Syeikh Muthawwif Tamima",
    emergencyContact: "Emergency Call +966 55 123 4567",
    notes: "Program Umroh Reguler 13 Hari - Maskapai Saudia Airlines Direct",
  },
  flights: [
    {
      id: "fl-1",
      type: "departure",
      title: "Rute Berangkat (SUB - JED)",
      carrier: "Saudia",
      flightNumber: "SV 381",
      route: "SUB - JED",
      from: "SUB (Surabaya)",
      to: "JED (Jeddah)",
      date: "2026-08-19",
      etd: "11.35",
      eta: "19.00",
      notes: "Sesuai kode bandara SUB - JED (Surabaya - Jeddah International)",
    },
    {
      id: "fl-2",
      type: "return",
      title: "Rute Pulang (JED - SUB)",
      carrier: "Saudia",
      flightNumber: "SV 382",
      route: "JED - SUB",
      from: "JED (Jeddah)",
      to: "SUB (Surabaya)",
      date: "2026-08-30",
      etd: "21.30",
      eta: "12.30",
      notes: "Tiba di Bandara Juanda SUB pada 31 Agustus 2026 pukul 12.30 WIB (+1 hari)",
    },
  ],
  hotels: [
    {
      id: "ht-1",
      city: "Madinah (MED)",
      hotelName: "JOWARRAD ARRASYAID",
      checkIn: "2026-08-19",
      checkOut: "2026-08-25",
      durationNights: 6,
      roomInfo: "Fullboard Hotel Madinah · Jarak dekat ke pelataran Masjid Nabawi",
    },
    {
      id: "ht-2",
      city: "Makkah (MAK)",
      hotelName: "VILLA HILTON",
      checkIn: "2026-08-25",
      checkOut: "2026-08-30",
      durationNights: 5,
      roomInfo: "Fullboard Hotel Makkah · Pelataran Masjidil Haram",
    },
  ],
  transports: [
    {
      id: "tr-1",
      date: "2026-08-19",
      time: "19.00",
      from: "JED AIRPORT",
      to: "MADINAH HOTEL",
      routeTitle: "JED AIRPORT ke MADINAH HOTEL",
      vehicleType: "Bus AC Pariwisata",
      notes: "Penjemputan bandara dan transfer langsung ke hotel Madinah",
    },
    {
      id: "tr-2",
      date: "2026-08-22",
      time: "15.00",
      from: "MADINAH HOTEL",
      to: "ZIARAH MADINAH",
      routeTitle: "MADINAH HOTEL ke ZIARAH MADINAH",
      vehicleType: "Bus AC Pariwisata",
      notes: "Ziarah Masjid Quba, Jabal Uhud, dan Kebun Kurma",
    },
    {
      id: "tr-3",
      date: "2026-08-25",
      time: "14.00",
      from: "MADINAH HOTEL",
      to: "MAKKAH HOTEL",
      routeTitle: "MADINAH HOTEL ke MAKKAH HOTEL",
      vehicleType: "Bus AC Pariwisata",
      notes: "Singgah di Masjid Bir Ali untuk Miqat dan Niat Ihram Umroh Pertama",
    },
    {
      id: "tr-4",
      date: "2026-08-27",
      time: "07.00",
      from: "MAKKAH HOTEL",
      to: "ZIARAH MEKKAH",
      routeTitle: "MAKKAH HOTEL ke ZIARAH MEKKAH",
      vehicleType: "Bus AC Pariwisata",
      notes: "Ziarah Jabal Tsur, Arafah, Muzdalifah, Mina, dan Miqat Ji'ranah",
    },
    {
      id: "tr-5",
      date: "2026-08-30",
      time: "14.00",
      from: "MAKKAH HOTEL",
      to: "JEDDAH AIRPORT",
      routeTitle: "MAKKAH HOTEL ke JEDDAH AIRPORT",
      vehicleType: "Bus AC Pariwisata",
      notes: "Setelah Tawaf Wada', transfer menuju Terminal Haji Bandara Jeddah",
    },
  ],
  worships: [
    {
      id: "ws-1",
      title: "Umroh Pertama",
      date: "2026-08-25",
      time: "22.00",
      location: "Masjidil Haram (Miqat Bir Ali)",
      notes: "Pelaksanaan rukun Umroh: Thawaf 7 putaran, Sa'i Shafa-Marwah, dan Tahallul",
    },
    {
      id: "ws-2",
      title: "Umroh Kedua",
      date: "2026-08-27",
      time: "16.00",
      location: "Masjidil Haram (Miqat Ji'ranah)",
      notes: "Umroh sunnah ba'da Ashar setelah ziarah Kota Makkah",
    },
    {
      id: "ws-3",
      title: "Tawaf Wada'",
      date: "2026-08-30",
      time: "13.00",
      location: "Masjidil Haram",
      notes: "Tawaf perpisahan sebelum meninggalkan Kota Suci Makkah",
    },
    {
      id: "ws-4",
      title: "Ziarah Raudhah",
      date: "Menyesuaikan",
      time: "Menyesuaikan",
      location: "Masjid Nabawi",
      notes: "Menyesuaikan dengan jadwal Tasreh resmi dari Muasasah / Aplikasi Nusuk",
    },
  ],
};

export type DayItineraryItem = {
  day: number;
  dateStr: string;
  dayName: string;
  city: string;
  title: string;
  activities: string[];
  meals: string;
  highlights?: string;
};

export function generate13DaysItinerary(): DayItineraryItem[] {
  return [
    {
      day: 1,
      dateStr: "19 Agustus 2026",
      dayName: "Rabu",
      city: "Surabaya ➔ Jeddah ➔ Madinah",
      title: "Keberangkatan Menuju Tanah Suci & Tiba di Madinah",
      activities: [
        "Pukul 07.30: Berkumpul di Bandara Internasional Juanda Surabaya (SUB) Terminal 2",
        "Proses briefing, pembagian paspor, visa umroh, boarding pass, dan bagasi",
        "Pukul 11.35: Penerbangan Saudia Airlines (SUB - JED) menuju Jeddah",
        "Pukul 19.00: Mendarat di Bandara King Abdulaziz Jeddah (JED). Melalui proses imigrasi dan pengambilan bagasi",
        "Bertemu dengan Muthawwif Tamima di bandara, kemudian menaiki Bus AC menuju Kota Madinah Al-Munawwarah (estimasi 5-6 jam)",
        "Tiba di Madinah, proses check-in Hotel Jowarrad Arrasyaid, istirahat malam",
      ],
      meals: "Meals on Board & Snack Malam",
      highlights: "Penerbangan Saudia 11.35 WIB ➔ 19.00 KSA · Transfer Bus ke Madinah",
    },
    {
      day: 2,
      dateStr: "20 Agustus 2026",
      dayName: "Kamis",
      city: "Madinah",
      title: "Ibadah di Masjid Nabawi & Ziarah Raudhah",
      activities: [
        "Shalat Subuh berjamaah di Masjid Nabawi",
        "Sarapan pagi di hotel Jowarrad Arrasyaid",
        "Ziarah ke Makam Rasulullah SAW, Sayyidina Abu Bakar Ash-Siddiq, Sayyidina Umar bin Khattab, dan Pemakaman Baqi",
        "Pelaksanaan Ziarah Raudhah (Jadwal menyesuaikan izin Tasreh resmi Muasasah/Aplikasi Nusuk)",
        "Memperbanyak ibadah sunnah, dzikir, dan membaca Al-Quran di Masjid Nabawi",
      ],
      meals: "Sarapan, Makan Siang, Makan Malam di Hotel Madinah",
      highlights: "Ziarah Raudhah & Makam Rasulullah SAW di Masjid Nabawi",
    },
    {
      day: 3,
      dateStr: "21 Agustus 2026",
      dayName: "Jumat",
      city: "Madinah",
      title: "Shalat Jumat Berjamaah di Masjid Nabawi",
      activities: [
        "Qiyamul Lail dan Shalat Subuh di Masjid Nabawi",
        "Persiapan Shalat Jumat lebih awal di Masjid Nabawi (mandi sunnah Jumat, wewangian)",
        "Mendengarkan Khutbah Jumat dan Shalat Jumat berjamaah di Masjid Nabawi",
        "Sore hari: Ta'lim pemantapan fiqih umroh dan tata cara ihram oleh Pembimbing Ibadah",
        "Ibadah mandiri dan shalawat berjamaah ba'da Maghrib",
      ],
      meals: "Sarapan, Makan Siang, Makan Malam di Hotel Madinah",
      highlights: "Fadhilah Shalat Jumat di Masjid Nabawi (1.000 kali lipat pahala)",
    },
    {
      day: 4,
      dateStr: "22 Agustus 2026",
      dayName: "Sabtu",
      city: "Madinah",
      title: "Ziarah Kota Madinah (Masjid Quba, Uhud, Kebun Kurma)",
      activities: [
        "Pagi hari: Shalat dan dzikir di Masjid Nabawi",
        "Pukul 15.00: Jamaah berkumpul di lobi hotel untuk City Tour Ziarah Kota Madinah",
        "Mengunjungi Masjid Quba: Shalat sunnah 2 rakaat (pahalanya senilai satu kali ibadah Umroh)",
        "Mengunjungi Jabal Uhud dan Makam Syuhada Uhud (mendoakan Sayyidina Hamzah r.a. dan 70 sahabat)",
        "Singgah di Kebun Kurma Madinah untuk mencicipi dan membeli oleh-oleh kurma ajwa asli",
        "Kembali ke Hotel Jowarrad Arrasyaid menjelang Maghrib, shalat berjamaah di Nabawi",
      ],
      meals: "Sarapan, Makan Siang, Makan Malam di Hotel Madinah",
      highlights: "Bus AC Tour 15.00: Masjid Quba, Jabal Uhud, Kebun Kurma",
    },
    {
      day: 5,
      dateStr: "23 Agustus 2026",
      dayName: "Minggu",
      city: "Madinah",
      title: "Memperbanyak Ibadah di Masjid Nabawi & Tausiyah",
      activities: [
        "Ibadah shalat fardhu lima waktu berjamaah di Masjid Nabawi",
        "Kajian sirah nabawiyah dan hikmah perjalanan umroh di hotel",
        "Waktu luang untuk tadarus Al-Quran, iktikaf, dan ziarah mandiri",
        "Pemeriksaan kesehatan jamaah oleh tim pendamping",
      ],
      meals: "Sarapan, Makan Siang, Makan Malam di Hotel Madinah",
      highlights: "Iktikaf & Tadarus Al-Quran di pelataran Masjid Nabawi",
    },
    {
      day: 6,
      dateStr: "24 Agustus 2026",
      dayName: "Senin",
      city: "Madinah",
      title: "Ibadah Terakhir di Madinah & Persiapan Ihram",
      activities: [
        "Qiyamul Lail dan Shalat Subuh di Masjid Nabawi",
        "Pengarahan teknis manasik keberangkatan ke Makkah esok hari",
        "Persiapan koper besar untuk dimuat ke bagasi bus",
        "Melakukan Ziarah Wada' di makam Rasulullah SAW sebelum meninggalkan Madinah",
      ],
      meals: "Sarapan, Makan Siang, Makan Malam di Hotel Madinah",
      highlights: "Ziarah Wada' Rasulullah SAW & Persiapan Ihram",
    },
    {
      day: 7,
      dateStr: "25 Agustus 2026",
      dayName: "Selasa",
      city: "Madinah ➔ Makkah",
      title: "Check-out Madinah, Miqat Bir Ali & Pelaksanaan Umroh Pertama",
      activities: [
        "Pukul 11.00: Mandi sunnah ihram, mengenakan pakaian ihram dari hotel Madinah",
        "Pukul 14.00: Check-out Hotel Jowarrad Arrasyaid Madinah, naik bus menuju Masjid Bir Ali (Zulhulaifah)",
        "Shalat sunnah ihram di Masjid Bir Ali dan mengucapkan niat Ihram Umroh bersama pembimbing",
        "Perjalanan darat menuju Kota Suci Makkah Mukarramah sambil memperbanyak Talbiyah",
        "Tiba di Makkah, check-in Hotel Villa Hilton Makkah, istirahat sejenak dan makan malam",
        "Pukul 22.00: Berkumpul di lobi hotel, bersama-sama menuju Masjidil Haram untuk melaksanakan Umroh Pertama (Thawaf 7 putaran, Sa'i Shafa-Marwah, dan Tahallul)",
        "Tahallul selesai, jamaah kembali ke Hotel Villa Hilton untuk istirahat",
      ],
      meals: "Sarapan, Makan Siang di Madinah / Box, Makan Malam di Villa Hilton Makkah",
      highlights: "Check-out 14.00 ➔ Miqat Bir Ali ➔ Hotel Villa Hilton ➔ Umroh Pertama Pkl 22.00",
    },
    {
      day: 8,
      dateStr: "26 Agustus 2026",
      dayName: "Rabu",
      city: "Makkah",
      title: "Istirahat Pemulihan & Shalat di Masjidil Haram",
      activities: [
        "Istirahat pagi setelah pelaksanaan Umroh Pertama semalam",
        "Shalat Dzuhur, Ashar, Maghrib, dan Isya berjamaah di Masjidil Haram",
        "Memperbanyak doa di tempat mustajab (Multazam, Hijr Ismail, Rukun Yamani, Maqam Ibrahim)",
        "Minum air zam-zam sepuasnya dengan doa yang diajarkan Rasulullah SAW",
      ],
      meals: "Sarapan, Makan Siang, Makan Malam di Villa Hilton Makkah",
      highlights: "Memperbanyak doa & ibadah di depan Ka'bah Baitullah (100.000 kali lipat)",
    },
    {
      day: 9,
      dateStr: "27 Agustus 2026",
      dayName: "Kamis",
      city: "Makkah",
      title: "Ziarah Kota Makkah & Pelaksanaan Umroh Kedua (Ji'ranah)",
      activities: [
        "Pukul 07.00: Berkumpul di lobi hotel untuk Ziarah Kota Makkah",
        "Mengunjungi Jabal Tsur (tempat persembunyian Rasulullah SAW dan Abu Bakar saat hijrah)",
        "Melintasi dan melihat Padang Arafah, Jabal Rahmah, Muzdalifah, dan Jamarat Mina",
        "Melihat Jabal Nur (Gua Hira tempat turunnya wahyu pertama)",
        "Menuju Masjid Ji'ranah untuk mengambil Miqat Umroh Kedua bagi jamaah yang hendak berumroh lagi",
        "Kembali ke Hotel Villa Hilton, makan siang dan istirahat",
        "Pukul 16.00: Bersama-sama menuju Masjidil Haram untuk pelaksanaan Umroh Kedua",
      ],
      meals: "Sarapan, Makan Siang, Makan Malam di Villa Hilton Makkah",
      highlights: "Ziarah Makkah Pkl 07.00 ➔ Miqat Ji'ranah ➔ Umroh Kedua Pkl 16.00",
    },
    {
      day: 10,
      dateStr: "28 Agustus 2026",
      dayName: "Jumat",
      city: "Makkah",
      title: "Shalat Jumat Berjamaah di Masjidil Haram",
      activities: [
        "Qiyamul lail dan shalat Subuh di Masjidil Haram",
        "Masuk ke Masjidil Haram lebih pagi (sekitar pukul 09.30) untuk mendapatkan saf shalat Jumat terbaik",
        "Mendengarkan Khutbah Jumat dan Shalat Jumat berjamaah di pelataran Ka'bah",
        "Ba'da Ashar: Thawaf sunnah dan iktikaf hingga waktu Isya",
      ],
      meals: "Sarapan, Makan Siang, Makan Malam di Villa Hilton Makkah",
      highlights: "Fadhilah Shalat Jumat di Masjidil Haram Makkah",
    },
    {
      day: 11,
      dateStr: "29 Agustus 2026",
      dayName: "Sabtu",
      city: "Makkah",
      title: "Thawaf Sunnah & Persiapan Kepulangan",
      activities: [
        "Ibadah mandiri, thawaf sunnah, dan memperbanyak sedekah di Masjidil Haram",
        "Pengumpulan koper besar di lorong kamar hotel untuk ditimbang dan diangkut ke bus",
        "Pemberian informasi teknis kepulangan dan air zam-zam oleh Tour Leader Tamima",
        "Malam hari: Ta'lim perpisahan dan muhasabah diri",
      ],
      meals: "Sarapan, Makan Siang, Makan Malam di Villa Hilton Makkah",
      highlights: "Thawaf Sunnah & Penimbangan Bagasi Kepulangan",
    },
    {
      day: 12,
      dateStr: "30 Agustus 2026",
      dayName: "Minggu",
      city: "Makkah ➔ Jeddah ➔ Penerbangan",
      title: "Tawaf Wada', Check-out Makkah & Penerbangan JED - SUB",
      activities: [
        "Pukul 13.00: Bersama-sama melaksanakan Tawaf Wada' (thawaf perpisahan) tanpa Sa'i dan Tahallul",
        "Pukul 14.00: Check-out Hotel Villa Hilton Makkah, menaiki bus menuju Bandara King Abdulaziz Jeddah",
        "Pukul 16.30: Tiba di Bandara Jeddah (JED) Terminal Haji / Internasional",
        "Proses check-in tiket, bagasi, dan imigrasi kepulangan",
        "Pukul 21.30: Penerbangan Saudia Airlines (JED - SUB) bertolak menuju Surabaya",
      ],
      meals: "Sarapan, Makan Siang di Makkah, Meals on Board",
      highlights: "Tawaf Wada' Pkl 13.00 ➔ Transfer Bandara 14.00 ➔ Take-off Saudia 21.30 KSA",
    },
    {
      day: 13,
      dateStr: "31 Agustus 2026",
      dayName: "Senin",
      city: "Surabaya",
      title: "Tiba di Tanah Air (Surabaya Juanda) dengan Mabrur",
      activities: [
        "Pukul 12.30 WIB: Pesawat mendarat di Bandara Internasional Juanda Surabaya (SUB)",
        "Proses imigrasi kepulangan, pengambilan bagasi, dan pembagian air Zam-zam",
        "Doa penutup safar bersama Tour Leader dan Pembimbing Ibadah",
        "Rangkaian Program Umroh 13 Hari Bersama ALFATH PUTRA UTAMA telah selesai dengan lancar dan mabrur",
      ],
      meals: "Meals on Board & Sarapan di Pesawat",
      highlights: "Mendarat di Juanda Surabaya Pkl 12.30 WIB · Program Selesai",
    },
  ];
}

export function generateWhatsAppMessage(pkg: UmrahPackageData, itinerary: DayItineraryItem[]): string {
  const g = pkg.general;
  const f1 = pkg.flights[0];
  const f2 = pkg.flights[1];
  const hMed = pkg.hotels.find((h) => h.city.toLowerCase().includes("madinah")) || pkg.hotels[0];
  const hMak = pkg.hotels.find((h) => h.city.toLowerCase().includes("makkah")) || pkg.hotels[1];

  let text = `*BISMILLAHIRRAHMANIRRAHIM*\n`;
  text += `*PAKET INFORMASI & RENCANA PERJALANAN UMROH*\n`;
  text += `*${g.agencyOrPackageName.toUpperCase()}*\n`;
  text += `════════════════════════════════════\n\n`;

  text += `📋 *INFORMASI UMUM GRUP:*\n`;
  text += `• Durasi Program : *${g.programDuration}*\n`;
  text += `• Periode Tour   : *${g.startDate} s/d ${g.endDate}*\n`;
  text += `• Total Peserta  : *${g.totalPax} Pax* (Dewasa: ${g.adultPax}, Anak: ${g.childPax}, Bayi: ${g.infantPax})\n`;
  if (g.tourLeaderName) text += `• Tour Leader    : ${g.tourLeaderName} (${g.tourLeaderPhone || "TBA"})\n`;
  if (g.muthawwifName) text += `• Muthawwif      : ${g.muthawwifName}\n`;
  text += `\n`;

  text += `✈️ *JADWAL PENERBANGAN (FLIGHT SCHEDULE):*\n`;
  if (f1) {
    const f1Start = f1.from || (f1.route.includes("-") ? f1.route.split("-")[0].trim() : "SUB (Surabaya)");
    const f1End = f1.to || (f1.route.includes("-") ? f1.route.split("-")[1].trim() : "JED (Jeddah)");
    text += `1. *Rute Berangkat:*\n`;
    text += `   • Rute Start : *${f1Start}*\n`;
    text += `   • Rute End   : *${f1End}*\n`;
    text += `   • Maskapai   : *${f1.carrier}* ${f1.flightNumber ? `(${f1.flightNumber})` : ""}\n`;
    text += `   • Tanggal    : ${f1.date}\n`;
    text += `   • Jam Terbang: *ETD ${f1.etd}* ➔ *ETA ${f1.eta}*\n`;
    if (f1.notes) text += `   • Keterangan : ${f1.notes}\n`;
  }
  if (f2) {
    const f2Start = f2.from || (f2.route.includes("-") ? f2.route.split("-")[0].trim() : "JED (Jeddah)");
    const f2End = f2.to || (f2.route.includes("-") ? f2.route.split("-")[1].trim() : "SUB (Surabaya)");
    text += `2. *Rute Pulang:*\n`;
    text += `   • Rute Start : *${f2Start}*\n`;
    text += `   • Rute End   : *${f2End}*\n`;
    text += `   • Maskapai   : *${f2.carrier}* ${f2.flightNumber ? `(${f2.flightNumber})` : ""}\n`;
    text += `   • Tanggal    : ${f2.date}\n`;
    text += `   • Jam Terbang: *ETD ${f2.etd}* ➔ *ETA ${f2.eta}*\n`;
    if (f2.notes) text += `   • Keterangan : ${f2.notes}\n`;
  }
  text += `\n`;

  text += `🏨 *AKOMODASI & HOTEL:*\n`;
  if (hMed) {
    text += `1. *Madinah (${hMed.durationNights} Malam):*\n`;
    text += `   • Hotel     : *${hMed.hotelName}*\n`;
    text += `   • Check In  : ${hMed.checkIn}\n`;
    text += `   • Check Out : ${hMed.checkOut}\n`;
    if (hMed.roomInfo) text += `   • Fasilitas : ${hMed.roomInfo}\n`;
  }
  if (hMak) {
    text += `2. *Makkah (${hMak.durationNights} Malam):*\n`;
    text += `   • Hotel     : *${hMak.hotelName}*\n`;
    text += `   • Check In  : ${hMak.checkIn}\n`;
    text += `   • Check Out : ${hMak.checkOut}\n`;
    if (hMak.roomInfo) text += `   • Fasilitas : ${hMak.roomInfo}\n`;
  }
  text += `\n`;

  text += `🕋 *JADWAL IBADAH UTAMA:*\n`;
  pkg.worships.forEach((w) => {
    text += `• *${w.title}:* ${w.date} (Jam ${w.time}) ${w.location ? `- ${w.location}` : ""}\n`;
    if (w.notes) text += `  _${w.notes}_\n`;
  });
  text += `\n`;

  text += `🚌 *RUTE TRANSPORTASI & CITY TOUR:*\n`;
  pkg.transports.forEach((t, i) => {
    text += `${i + 1}. *${t.date} (Jam ${t.time}):*\n`;
    text += `   • Rute Start : *${t.from}*\n`;
    text += `   • Rute End   : *${t.to}*\n`;
    if (t.vehicleType || t.notes) text += `   • Keterangan : ${[t.vehicleType, t.notes].filter(Boolean).join(" · ")}\n`;
  });
  text += `\n`;

  text += `🗓️ *SUSUNAN ITINERARY PER HARI (DAY-BY-DAY):*\n`;
  itinerary.forEach((it) => {
    text += `*Hari ke-${it.day} (${it.dayName}, ${it.dateStr})* - ${it.city}\n`;
    text += `📌 _${it.title}_\n`;
    it.activities.forEach((act) => {
      text += `  - ${act}\n`;
    });
    text += `\n`;
  });

  text += `════════════════════════════════════\n`;
  text += `_Semoga Allah Subhanahu Wa Ta'ala memudahkan perjalanan ibadah kita, memberikan kesehatan, dan menerima amal ibadah Umroh kita menjadi Umroh yang Mabrur. Aamiin._\n\n`;
  text += `*TAMIMA BUSINESS OPERATIONS & SETTLEMENT*\n`;
  if (g.emergencyContact) text += `Kontak Darurat: ${g.emergencyContact}\n`;

  return text;
}

interface VisaPackageInfoModuleProps {
  initialData?: UmrahPackageData;
  hotelMaster?: HotelMasterItem[];
  onSaveData?: (data: UmrahPackageData) => void;
  onClose?: () => void;
}

export function VisaPackageInfoModule({
  initialData,
  hotelMaster,
  onSaveData,
}: VisaPackageInfoModuleProps) {
  const [data, setData] = useState<UmrahPackageData>(() => initialData || DEFAULT_ALFATH_PACKAGE_DATA);
  const [activeTab, setActiveTab] = useState<"brochure" | "whatsapp" | "form">("brochure");
  const [copied, setCopied] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const itinerary = useMemo(() => generate13DaysItinerary(), []);
  const whatsappText = useMemo(() => generateWhatsAppMessage(data, itinerary), [data, itinerary]);

  // Update helper
  const updateGeneral = <K extends keyof GroupGeneralInfo>(field: K, val: GroupGeneralInfo[K]) => {
    setData((prev) => {
      const nextGen = { ...prev.general, [field]: val };
      if (field === "adultPax" || field === "childPax" || field === "infantPax") {
        nextGen.totalPax =
          Number(nextGen.adultPax || 0) +
          Number(nextGen.childPax || 0) +
          Number(nextGen.infantPax || 0);
      }
      return { ...prev, general: nextGen };
    });
  };

  const updateFlight = (index: number, patch: Partial<FlightLeg>) => {
    setData((prev) => {
      const next = [...prev.flights];
      const cur = next[index];
      const updated = { ...cur, ...patch };
      if ((patch.from !== undefined || patch.to !== undefined) && patch.route === undefined) {
        const f = updated.from || "";
        const t = updated.to || "";
        updated.route = f && t ? `${f} - ${t}` : f || t || updated.route;
      }
      next[index] = updated;
      return { ...prev, flights: next };
    });
  };

  const updateHotel = (index: number, patch: Partial<HotelItem>) => {
    setData((prev) => {
      const next = [...prev.hotels];
      next[index] = { ...next[index], ...patch };
      return { ...prev, hotels: next };
    });
  };

  const updateTransport = (index: number, patch: Partial<TransportRouteItem>) => {
    setData((prev) => {
      const next = [...prev.transports];
      const cur = next[index];
      const updated = { ...cur, ...patch };
      if ((patch.from !== undefined || patch.to !== undefined) && patch.routeTitle === undefined) {
        const f = updated.from || "";
        const t = updated.to || "";
        updated.routeTitle = f && t ? `${f} ke ${t}` : f || t || updated.routeTitle;
      }
      next[index] = updated;
      return { ...prev, transports: next };
    });
  };

  const addTransport = () => {
    setData((prev) => ({
      ...prev,
      transports: [
        ...prev.transports,
        {
          id: `tr-${Date.now()}`,
          date: data.general.startDate,
          time: "10.00",
          from: "LOKASI ASAL (START)",
          to: "LOKASI TUJUAN (END)",
          routeTitle: "LOKASI ASAL ke LOKASI TUJUAN",
          vehicleType: "Bus AC Pariwisata",
        },
      ],
    }));
  };

  const removeTransport = (index: number) => {
    setData((prev) => ({
      ...prev,
      transports: prev.transports.filter((_, i) => i !== index),
    }));
  };

  const updateWorship = (index: number, patch: Partial<WorshipMilestone>) => {
    setData((prev) => {
      const next = [...prev.worships];
      next[index] = { ...next[index], ...patch };
      return { ...prev, worships: next };
    });
  };

  const addWorship = () => {
    setData((prev) => ({
      ...prev,
      worships: [
        ...prev.worships,
        {
          id: `ws-${Date.now()}`,
          title: "Agenda Ibadah Tambahan",
          date: data.general.startDate,
          time: "09.00",
          location: "Masjidil Haram",
          notes: "Ibadah sunnah bersama pembimbing",
        },
      ],
    }));
  };

  const removeWorship = (index: number) => {
    setData((prev) => ({
      ...prev,
      worships: prev.worships.filter((_, i) => i !== index),
    }));
  };

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
      const ta = document.createElement("textarea");
      ta.value = whatsappText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const openWhatsApp = () => {
    const enc = encodeURIComponent(whatsappText);
    openExternalUrlAndroidSafe(`https://api.whatsapp.com/send?text=${enc}`);
  };

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = `Brosur-Paket-Umroh-${data.general.agencyOrPackageName.replace(/\s+/g, "_")}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 1000);
  };

  const handleSave = () => {
    if (onSaveData) onSaveData(data);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const resetToAlfathDefault = () => {
    setData(JSON.parse(JSON.stringify(DEFAULT_ALFATH_PACKAGE_DATA)));
  };

  return (
    <div className="panel" style={{ marginBottom: "24px", overflow: "hidden", border: "1px solid #bfdbfe", background: "#ffffff" }}>
      {/* Header bar */}
      <div style={{ background: "linear-gradient(135deg, #0f284e 0%, #1e3a8a 100%)", color: "#ffffff", padding: "16px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.15)", padding: "2px 8px", borderRadius: "4px", fontSize: "10.5px", fontWeight: 700, letterSpacing: "0.5px" }}>
              <Sparkles size={12} className="text-amber-300" />
              <span>MODUL VISA · PAKET INFO &amp; ITINERARY UMROH</span>
            </div>
            <h2 style={{ fontSize: "18px", fontWeight: 800, margin: "6px 0 2px", color: "#ffffff" }}>
              {data.general.agencyOrPackageName}
            </h2>
            <p style={{ fontSize: "12px", color: "#cbd5e1", margin: 0 }}>
              {data.general.programDuration} · {data.general.startDate} s/d {data.general.endDate} · {data.general.totalPax} Pax Jamaah
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={resetToAlfathDefault}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                background: "rgba(255,255,255,0.12)",
                color: "#ffffff",
                border: "1px solid rgba(255,255,255,0.25)",
                padding: "6px 12px",
                fontSize: "11px",
                fontWeight: 600,
                borderRadius: "6px",
                cursor: "pointer",
              }}
              title="Muat ulang spesifikasi lengkap paket Alfath Putra Utama"
            >
              <RotateCcw size={13} />
              <span>Reset / Muat Preset Alfath</span>
            </button>

            <button
              type="button"
              onClick={copyToClipboard}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                background: copied ? "#22c55e" : "#ffffff",
                color: copied ? "#ffffff" : "#0f284e",
                border: "none",
                padding: "6px 13px",
                fontSize: "11px",
                fontWeight: 700,
                borderRadius: "6px",
                cursor: "pointer",
                boxShadow: "0 1px 3px rgba(0,0,0,0.15)",
              }}
              title="Salin ringkasan siap kirim ke WhatsApp"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? "Tersalin ke Clipboard!" : "Salin Format WA"}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                background: "#f8fafc",
                color: "#0f284e",
                border: "none",
                padding: "6px 12px",
                fontSize: "11px",
                fontWeight: 700,
                borderRadius: "6px",
                cursor: "pointer",
              }}
              title="Print brosur atau simpan sebagai PDF"
            >
              <Printer size={14} />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "16px", borderTop: "1px solid rgba(255,255,255,0.15)", paddingTop: "12px" }}>
          <button
            type="button"
            onClick={() => setActiveTab("brochure")}
            style={{
              padding: "7px 16px",
              fontSize: "11.5px",
              fontWeight: activeTab === "brochure" ? 800 : 500,
              background: activeTab === "brochure" ? "#ffffff" : "transparent",
              color: activeTab === "brochure" ? "#0f284e" : "#e2e8f0",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <FileText size={14} />
            <span>Brosur Ringkas &amp; Itinerary (Visual)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("whatsapp")}
            style={{
              padding: "7px 16px",
              fontSize: "11.5px",
              fontWeight: activeTab === "whatsapp" ? 800 : 500,
              background: activeTab === "whatsapp" ? "#22c55e" : "transparent",
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <MessageSquareText size={14} />
            <span>Format Pesan WhatsApp Jamaah</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("form")}
            style={{
              padding: "7px 16px",
              fontSize: "11.5px",
              fontWeight: activeTab === "form" ? 800 : 500,
              background: activeTab === "form" ? "#ffffff" : "transparent",
              color: activeTab === "form" ? "#0f284e" : "#e2e8f0",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <Compass size={14} />
            <span>Form Isian Paket Info (Editor)</span>
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div style={{ background: "#ecfdf5", borderBottom: "1px solid #a7f3d0", padding: "8px 20px", display: "flex", alignItems: "center", gap: "8px", fontSize: "11.5px", color: "#065f46", fontWeight: 600 }}>
          <CheckCircle2 size={16} />
          <span>Paket Info &amp; Rencana Perjalanan Umroh berhasil disimpan!</span>
        </div>
      )}

      {/* TAB 1: VISUAL BROCHURE & DAY-BY-DAY ITINERARY */}
      {activeTab === "brochure" && (
        <div style={{ padding: "24px" }} id="printable-brochure">
          {/* Top Banner Card */}
          <div style={{ border: "2px solid #1e3a8a", borderRadius: "10px", padding: "20px 24px", background: "linear-gradient(to right, #f8fafc, #ffffff)", marginBottom: "22px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
              <div>
                <span style={{ fontSize: "10px", fontWeight: 800, color: "#1e3a8a", letterSpacing: "1px", textTransform: "uppercase" }}>
                  RESMI · ITINERARY &amp; INFORMASI PERJALANAN
                </span>
                <h1 style={{ fontSize: "22px", fontWeight: 900, color: "#0f172a", margin: "4px 0" }}>
                  {data.general.agencyOrPackageName}
                </h1>
                <p style={{ fontSize: "13px", fontWeight: 600, color: "#475569", margin: 0 }}>
                  Program: {data.general.programDuration} · Periode: {data.general.startDate} s/d {data.general.endDate}
                </p>
              </div>

              <div style={{ textAlign: "right" }}>
                <span style={{ display: "inline-block", background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", padding: "4px 12px", borderRadius: "20px", fontSize: "11px", fontWeight: 800 }}>
                  Total {data.general.totalPax} Pax Dewasa
                </span>
                <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>
                  Tour Leader: {data.general.tourLeaderName || "Pembimbing"}
                </div>
              </div>
            </div>

            {/* 4 Pillars Summary Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginTop: "18px" }}>
              {/* Flight card */}
              <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px 14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#0284c7", fontWeight: 700, fontSize: "11px", marginBottom: "6px" }}>
                  <Plane size={14} />
                  <span>PENERBANGAN (SAUDIA)</span>
                </div>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#1e293b" }}>
                  SUB ➔ JED (11.35 - 19.00)
                </div>
                <div style={{ fontSize: "11.5px", color: "#475569" }}>
                  JED ➔ SUB (21.30 - 12.30+1)
                </div>
                <small style={{ fontSize: "10px", color: "#64748b", display: "block", marginTop: "4px" }}>
                  Saudia Airlines Direct Juanda - King Abdulaziz
                </small>
              </div>

              {/* Madinah Hotel */}
              <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px 14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#16a34a", fontWeight: 700, fontSize: "11px", marginBottom: "6px" }}>
                  <Hotel size={14} />
                  <span>HOTEL MADINAH (6 MLMS)</span>
                </div>
                <div style={{ fontSize: "12.5px", fontWeight: 800, color: "#1e293b" }}>
                  {data.hotels[0]?.hotelName || "JOWARRAD ARRASYAID"}
                </div>
                <div style={{ fontSize: "11px", color: "#475569" }}>
                  Check In: 19 Agt · Check Out: 25 Agt
                </div>
                <small style={{ fontSize: "10px", color: "#64748b", display: "block", marginTop: "4px" }}>
                  Dekat pelataran Masjid Nabawi
                </small>
              </div>

              {/* Makkah Hotel */}
              <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px 14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#d97706", fontWeight: 700, fontSize: "11px", marginBottom: "6px" }}>
                  <Hotel size={14} />
                  <span>HOTEL MAKKAH (5 MLMS)</span>
                </div>
                <div style={{ fontSize: "12.5px", fontWeight: 800, color: "#1e293b" }}>
                  {data.hotels[1]?.hotelName || "VILLA HILTON"}
                </div>
                <div style={{ fontSize: "11px", color: "#475569" }}>
                  Check In: 25 Agt · Check Out: 30 Agt
                </div>
                <small style={{ fontSize: "10px", color: "#64748b", display: "block", marginTop: "4px" }}>
                  Pelataran Masjidil Haram
                </small>
              </div>

              {/* Worship milestone */}
              <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px 14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#7c3aed", fontWeight: 700, fontSize: "11px", marginBottom: "6px" }}>
                  <Landmark size={14} />
                  <span>IBADAH UTAMA</span>
                </div>
                <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e293b" }}>
                  • Umroh 1: 25 Agt (22.00) Bir Ali
                </div>
                <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e293b" }}>
                  • Umroh 2: 27 Agt (16.00) Ji&apos;ranah
                </div>
                <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e293b" }}>
                  • Tawaf Wada&apos;: 30 Agt (13.00)
                </div>
              </div>
            </div>
          </div>

          {/* Section: Operational Transport & Ibadah Timeline with Separate Start/End Columns */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "18px", marginBottom: "26px" }}>
            {/* Flight table with separate Start and End columns */}
            <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "16px", background: "#ffffff" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                <h3 style={{ fontSize: "13px", fontWeight: 700, color: "#1e293b", margin: 0, display: "flex", alignItems: "center", gap: "6px" }}>
                  <Plane size={16} className="text-sky-600" />
                  <span>Jadwal Penerbangan Tiket (Kolom Rute Start &amp; End Terpisah)</span>
                </h3>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "10.5px", fontWeight: 700, color: "#0369a1", background: "#e0f2fe", border: "1px solid #bae6fd", padding: "2px 8px", borderRadius: "4px" }}>
                    Saudia Airlines Direct
                  </span>
                  <TableExportButton
                    size="xs"
                    disabled={!data.flights.length}
                    getData={() => ({
                      filename: `tamima-paket-penerbangan-${new Date().toISOString().slice(0, 10)}`,
                      sheetName: "Jadwal Penerbangan",
                      title: "Jadwal Penerbangan Paket Info",
                      headers: ["Tipe", "Maskapai", "No. Penerbangan", "Rute Start", "Rute End", "Tanggal", "ETD", "ETA", "Keterangan"],
                      rows: data.flights.map((f) => [
                        f.type === "departure" ? "BERANGKAT" : "KEPULANGAN",
                        f.carrier,
                        f.flightNumber,
                        f.from || (f.route.includes("-") ? f.route.split("-")[0].trim() : "SUB"),
                        f.to || (f.route.includes("-") ? f.route.split("-")[1].trim() : "JED"),
                        f.date,
                        f.etd,
                        f.eta,
                        f.notes || "-",
                      ]),
                    })}
                  />
                </div>
              </div>

              <div style={{ overflowX: "visible" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", textAlign: "left" }}>
                      <th style={{ padding: "8px 6px", color: "#475569", fontWeight: 700 }}>Rute Penerbangan</th>
                      <th style={{ padding: "8px 6px", color: "#475569", fontWeight: 700 }}>Maskapai</th>
                      <th style={{ padding: "8px 6px", color: "#1e40af", fontWeight: 800, background: "#eff6ff" }}>Rute Start (Origin)</th>
                      <th style={{ padding: "8px 4px", textAlign: "center", color: "#94a3b8", width: "20px" }}></th>
                      <th style={{ padding: "8px 6px", color: "#065f46", fontWeight: 800, background: "#f0fdf4" }}>Rute End (Destination)</th>
                      <th style={{ padding: "8px 6px", color: "#475569", fontWeight: 700 }}>Tanggal &amp; Waktu (ETD ➔ ETA)</th>
                      <th style={{ padding: "8px 6px", color: "#475569", fontWeight: 700 }}>Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.flights.map((f, idx) => {
                      const fStart = f.from || (f.route.includes("-") ? f.route.split("-")[0].trim() : "SUB (Surabaya)");
                      const fEnd = f.to || (f.route.includes("-") ? f.route.split("-")[1].trim() : "JED (Jeddah)");
                      return (
                        <tr key={f.id} style={{ borderBottom: "1px solid #f1f5f9", background: idx % 2 === 0 ? "#ffffff" : "#fbfcfe" }}>
                          <td style={{ padding: "8px 10px" }}>
                            <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: f.type === "departure" ? "#eff6ff" : "#fef3c7", color: f.type === "departure" ? "#1e40af" : "#92400e" }}>
                              {f.type === "departure" ? "BERANGKAT" : "KEPULANGAN"}
                            </span>
                          </td>
                          <td style={{ padding: "8px 10px" }}>
                            <strong style={{ color: "#1e293b", display: "block" }}>{f.carrier}</strong>
                            <small style={{ color: "#64748b" }}>{f.flightNumber}</small>
                          </td>
                          <td style={{ padding: "8px 10px", background: idx % 2 === 0 ? "#f8fbff" : "#f0f7ff" }}>
                            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                              <span style={{ fontSize: "9px", fontWeight: 800, color: "#1e40af", background: "#dbeafe", padding: "1px 5px", borderRadius: "3px" }}>START</span>
                              <strong style={{ color: "#1e3a8a" }}>{fStart}</strong>
                            </div>
                          </td>
                          <td style={{ padding: "8px 4px", textAlign: "center", color: "#94a3b8" }}>
                            <ArrowRight size={14} style={{ display: "inline" }} />
                          </td>
                          <td style={{ padding: "8px 10px", background: idx % 2 === 0 ? "#f8fdf9" : "#effbf2" }}>
                            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                              <span style={{ fontSize: "9px", fontWeight: 800, color: "#065f46", background: "#dcfce7", padding: "1px 5px", borderRadius: "3px" }}>END</span>
                              <strong style={{ color: "#065f46" }}>{fEnd}</strong>
                            </div>
                          </td>
                          <td style={{ padding: "8px 10px" }}>
                            <div style={{ fontWeight: 600, color: "#1e293b" }}>{f.date}</div>
                            <span style={{ fontSize: "10.5px", color: "#0284c7", fontWeight: 700 }}>
                              ETD {f.etd} ➔ ETA {f.eta}
                            </span>
                          </td>
                          <td style={{ padding: "8px 10px", color: "#64748b", fontSize: "10.5px" }}>
                            {f.notes || "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: "18px" }}>
              {/* Transport routes with separate Start and End columns */}
              <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "16px", background: "#ffffff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                  <h3 style={{ fontSize: "13px", fontWeight: 700, color: "#1e293b", margin: 0, display: "flex", alignItems: "center", gap: "6px" }}>
                    <BusFront size={16} className="text-purple-600" />
                    <span>Rute Transportasi &amp; City Tour (Kolom Start / End Terpisah)</span>
                  </h3>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "10px", fontWeight: 700, color: "#7c3aed", background: "#f5f3ff", border: "1px solid #ddd6fe", padding: "2px 8px", borderRadius: "4px" }}>
                      {data.transports.length} Rute
                    </span>
                    <TableExportButton
                      size="xs"
                      disabled={!data.transports.length}
                      getData={() => ({
                        filename: `tamima-paket-transportasi-${new Date().toISOString().slice(0, 10)}`,
                        sheetName: "Rute Transportasi",
                        title: "Rute Transportasi & City Tour Paket Info",
                        headers: ["Tanggal", "Jam", "Rute Start", "Rute End", "Keterangan", "Armada"],
                        rows: data.transports.map((t) => [
                          t.date,
                          t.time,
                          t.from,
                          t.to,
                          t.notes || "-",
                          t.vehicleType || "-",
                        ]),
                      })}
                    />
                  </div>
                </div>

                <div style={{ overflowX: "visible" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", textAlign: "left" }}>
                        <th style={{ padding: "8px 6px", color: "#475569", fontWeight: 700 }}>Tanggal &amp; Jam</th>
                        <th style={{ padding: "8px 6px", color: "#1e40af", fontWeight: 800, background: "#eff6ff" }}>Rute Start (Titik Awal)</th>
                        <th style={{ padding: "8px 4px", textAlign: "center", color: "#94a3b8", width: "20px" }}></th>
                        <th style={{ padding: "8px 6px", color: "#065f46", fontWeight: 800, background: "#f0fdf4" }}>Rute End (Titik Tujuan)</th>
                        <th style={{ padding: "8px 6px", color: "#475569", fontWeight: 700 }}>Keterangan / Armada</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.transports.map((t, idx) => (
                        <tr key={t.id} style={{ borderBottom: "1px solid #f1f5f9", background: idx % 2 === 0 ? "#ffffff" : "#fbfcfe" }}>
                          <td style={{ padding: "8px 6px" }}>
                            <strong style={{ color: "#1e293b", display: "block" }}>{t.date}</strong>
                            <span style={{ fontSize: "10px", color: "#64748b", fontWeight: 600 }}>Pkl {t.time}</span>
                          </td>
                          <td style={{ padding: "8px 10px", background: idx % 2 === 0 ? "#f8fbff" : "#f0f7ff" }}>
                            <div style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                              <span style={{ fontSize: "8.5px", fontWeight: 800, color: "#1e40af", background: "#dbeafe", padding: "1px 4px", borderRadius: "3px" }}>START</span>
                              <strong style={{ color: "#1e3a8a" }}>{t.from}</strong>
                            </div>
                          </td>
                          <td style={{ padding: "8px 2px", textAlign: "center", color: "#94a3b8" }}>
                            <ArrowRight size={13} style={{ display: "inline" }} />
                          </td>
                          <td style={{ padding: "8px 10px", background: idx % 2 === 0 ? "#f8fdf9" : "#effbf2" }}>
                            <div style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                              <span style={{ fontSize: "8.5px", fontWeight: 800, color: "#065f46", background: "#dcfce7", padding: "1px 4px", borderRadius: "3px" }}>END</span>
                              <strong style={{ color: "#065f46" }}>{t.to}</strong>
                            </div>
                          </td>
                          <td style={{ padding: "8px 10px", color: "#475569" }}>
                            <div>{t.notes || t.vehicleType || "-"}</div>
                            {t.vehicleType && <small style={{ color: "#94a3b8", fontSize: "10px", display: "block" }}>Armada: {t.vehicleType}</small>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Worship Milestones */}
              <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "16px", background: "#ffffff" }}>
                <h3 style={{ fontSize: "13px", fontWeight: 700, color: "#1e293b", margin: "0 0 12px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Landmark size={16} className="text-emerald-600" />
                  <span>Jadwal Ibadah Utama &amp; Raudhah</span>
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {data.worships.map((w) => (
                    <div key={w.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: "10px", padding: "8px 10px", background: "#f0fdf4", borderRadius: "6px", borderLeft: "3px solid #10b981" }}>
                      <div style={{ minWidth: "90px" }}>
                        <strong style={{ fontSize: "11px", color: "#065f46", display: "block" }}>{w.date}</strong>
                        <span style={{ fontSize: "10px", color: "#047857", fontWeight: 600 }}>
                          {w.time === "Menyesuaikan" ? "Menyesuaikan" : `Pkl ${w.time}`}
                        </span>
                      </div>
                      <div>
                        <strong style={{ fontSize: "11.5px", color: "#065f46", display: "block" }}>
                          {w.title} {w.location ? `(${w.location})` : ""}
                        </strong>
                        <small style={{ fontSize: "10.5px", color: "#047857" }}>{w.notes}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Section: Susunan Itinerary Day-by-Day */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "#0f172a", margin: 0 }}>
                  Susunan Rencana Perjalanan Harian (Day-by-Day Itinerary)
                </h2>
                <p style={{ fontSize: "12px", color: "#64748b", margin: "2px 0 0" }}>
                  Jadwal terstruktur 13 hari perjalanan dari Surabaya hingga kepulangan kembali ke Tanah Air.
                </p>
              </div>
              <span style={{ fontSize: "11px", fontWeight: 700, background: "#f1f5f9", padding: "4px 10px", borderRadius: "6px", color: "#334155" }}>
                Total 13 Hari Program
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {itinerary.map((item) => (
                <div
                  key={item.day}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    background: item.day === 1 || item.day === 7 || item.day === 9 || item.day === 12 ? "#fbfcfe" : "#ffffff",
                    padding: "14px 18px",
                    position: "relative",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px", marginBottom: "8px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <span
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "50%",
                          background: item.day === 7 || item.day === 9 ? "#10b981" : "#1e3a8a",
                          color: "#ffffff",
                          display: "grid",
                          placeItems: "center",
                          fontSize: "12px",
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        H{item.day}
                      </span>
                      <div>
                        <strong style={{ fontSize: "13px", color: "#0f172a", display: "block" }}>
                          {item.dayName}, {item.dateStr} · {item.title}
                        </strong>
                        <small style={{ fontSize: "10.5px", color: "#64748b" }}>
                          Lokasi: <strong>{item.city}</strong> · Konsumsi: {item.meals}
                        </small>
                      </div>
                    </div>

                    {item.highlights && (
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: 700,
                          background: item.day === 7 || item.day === 9 ? "#ecfdf5" : "#eff6ff",
                          color: item.day === 7 || item.day === 9 ? "#065f46" : "#1e40af",
                          padding: "2px 8px",
                          borderRadius: "4px",
                          border: item.day === 7 || item.day === 9 ? "1px solid #a7f3d0" : "1px solid #bfdbfe",
                        }}
                      >
                        {item.highlights}
                      </span>
                    )}
                  </div>

                  <ul style={{ margin: "6px 0 0", paddingLeft: "42px", display: "flex", flexDirection: "column", gap: "4px" }}>
                    {item.activities.map((act, aIdx) => (
                      <li key={aIdx} style={{ fontSize: "11.5px", color: "#334155", lineHeight: 1.45 }}>
                        {act}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WHATSAPP SHARING FORMAT */}
      {activeTab === "whatsapp" && (
        <div style={{ padding: "20px 24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a", margin: 0, display: "flex", alignItems: "center", gap: "6px" }}>
                <MessageSquareText size={16} className="text-emerald-600" />
                <span>Format Teks Siap Kirim ke Grup WhatsApp Jamaah</span>
              </h3>
              <p style={{ fontSize: "11.5px", color: "#64748b", margin: "2px 0 0" }}>
                Format rapi dengan tanda tebal (*), poin ringkas, dan jadwal per hari yang mudah dibaca di smartphone.
              </p>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={openWhatsApp}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Share2 size={15} />
                <span>Buka di WhatsApp Web/App</span>
              </button>
            </div>
          </div>

          <div
            style={{
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
              borderRadius: "8px",
              padding: "16px",
              fontFamily: "ui-monospace, monospace, Arial",
              fontSize: "12px",
              lineHeight: 1.55,
              whiteSpace: "pre-wrap",
              color: "#1e293b",
              maxHeight: "560px",
              overflowY: "auto",
            }}
          >
            {whatsappText}
          </div>
        </div>
      )}

      {/* TAB 3: FORM ISIAN EDITOR */}
      {activeTab === "form" && (
        <div style={{ padding: "20px 24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a", margin: 0 }}>
                Editor Form Data Grup &amp; Paket Info
              </h3>
              <p style={{ fontSize: "11.5px", color: "#64748b", margin: "2px 0 0" }}>
                Ubah informasi umum, jadwal tiket, hotel, transportasi, atau ibadah sesuai pesanan khusus agen.
              </p>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <button type="button" className="btn btn-primary" onClick={handleSave}>
                <Check size={14} /> Simpan Perubahan Paket
              </button>
            </div>
          </div>

          {/* SECTION 1: INFORMASI UMUM */}
          <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "16px", marginBottom: "16px", background: "#f8fafc" }}>
            <h4 style={{ fontSize: "12px", fontWeight: 800, color: "#1e3a8a", margin: "0 0 12px", letterSpacing: "0.5px" }}>
              [1] INFORMASI UMUM GRUP
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
              <div>
                <label style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "4px" }}>
                  Nama Agen / Nama Paket
                </label>
                <input
                  type="text"
                  value={data.general.agencyOrPackageName}
                  onChange={(e) => updateGeneral("agencyOrPackageName", e.target.value)}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "5px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                />
              </div>

              <div>
                <label style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "4px" }}>
                  Durasi Program
                </label>
                <input
                  type="text"
                  value={data.general.programDuration}
                  onChange={(e) => updateGeneral("programDuration", e.target.value)}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "5px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                />
              </div>

              <div>
                <label style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "4px" }}>
                  Tanggal Mulai (Start)
                </label>
                <input
                  type="date"
                  value={data.general.startDate}
                  onChange={(e) => updateGeneral("startDate", e.target.value)}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "5px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                />
              </div>

              <div>
                <label style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "4px" }}>
                  Tanggal Selesai (End)
                </label>
                <input
                  type="date"
                  value={data.general.endDate}
                  onChange={(e) => updateGeneral("endDate", e.target.value)}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "5px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                />
              </div>

              <div>
                <label style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "4px" }}>
                  Pax Dewasa (Adult)
                </label>
                <input
                  type="number"
                  min="1"
                  value={data.general.adultPax}
                  onChange={(e) => updateGeneral("adultPax", Number(e.target.value) || 0)}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "5px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                />
              </div>

              <div>
                <label style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "4px" }}>
                  Total Peserta (No Of Pax)
                </label>
                <input
                  type="text"
                  readOnly
                  value={`${data.general.totalPax} Pax (Auto)`}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "5px", border: "1px solid #cbd5e1", background: "#e2e8f0", fontSize: "12px", fontWeight: 700 }}
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: JADWAL PENERBANGAN (KOLOM START & END TERPISAH) */}
          <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "16px", marginBottom: "16px", background: "#ffffff" }}>
            <h4 style={{ fontSize: "12px", fontWeight: 800, color: "#1e3a8a", margin: "0 0 12px", letterSpacing: "0.5px" }}>
              [2] JADWAL PENERBANGAN (FLIGHT SCHEDULE - KOLOM START &amp; END TERPISAH)
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "14px" }}>
              {data.flights.map((fl, idx) => (
                <div key={fl.id} style={{ border: "1px solid #cbd5e1", borderRadius: "6px", padding: "12px", background: "#f8fafc" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <strong style={{ fontSize: "12px", color: "#1e293b" }}>
                      {fl.title}
                    </strong>
                    <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: fl.type === "departure" ? "#eff6ff" : "#fef3c7", color: fl.type === "departure" ? "#1e40af" : "#92400e" }}>
                      {fl.type === "departure" ? "Berangkat" : "Pulang"}
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                    <div>
                      <label style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Maskapai</label>
                      <input
                        type="text"
                        value={fl.carrier}
                        onChange={(e) => updateFlight(idx, { carrier: e.target.value })}
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", color: "#64748b", display: "block" }}>No. Flight</label>
                      <input
                        type="text"
                        value={fl.flightNumber}
                        onChange={(e) => updateFlight(idx, { flightNumber: e.target.value })}
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", color: "#1e40af", fontWeight: 700, display: "block" }}>Rute Start (Origin Asal)</label>
                      <input
                        type="text"
                        placeholder="SUB (Surabaya)"
                        value={fl.from || (fl.route.includes("-") ? fl.route.split("-")[0].trim() : "")}
                        onChange={(e) => {
                          const fVal = e.target.value;
                          const tVal = fl.to || (fl.route.includes("-") ? fl.route.split("-")[1]?.trim() : "");
                          updateFlight(idx, { from: fVal, route: `${fVal} - ${tVal}` });
                        }}
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #93c5fd", background: "#eff6ff", fontSize: "11px", fontWeight: 600, color: "#1e3a8a" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", color: "#065f46", fontWeight: 700, display: "block" }}>Rute End (Destination Tujuan)</label>
                      <input
                        type="text"
                        placeholder="JED (Jeddah)"
                        value={fl.to || (fl.route.includes("-") ? fl.route.split("-")[1]?.trim() : "")}
                        onChange={(e) => {
                          const tVal = e.target.value;
                          const fVal = fl.from || (fl.route.includes("-") ? fl.route.split("-")[0]?.trim() : "");
                          updateFlight(idx, { to: tVal, route: `${fVal} - ${tVal}` });
                        }}
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #a7f3d0", background: "#f0fdf4", fontSize: "11px", fontWeight: 600, color: "#065f46" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Tanggal</label>
                      <input
                        type="date"
                        value={fl.date}
                        onChange={(e) => updateFlight(idx, { date: e.target.value })}
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                      />
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                      <div>
                        <label style={{ fontSize: "10px", color: "#64748b", display: "block" }}>ETD</label>
                        <input
                          type="text"
                          value={fl.etd}
                          onChange={(e) => updateFlight(idx, { etd: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: "10px", color: "#64748b", display: "block" }}>ETA</label>
                        <input
                          type="text"
                          value={fl.eta}
                          onChange={(e) => updateFlight(idx, { eta: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 3: AKOMODASI & HOTEL */}
          <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "16px", marginBottom: "16px", background: "#ffffff" }}>
            <h4 style={{ fontSize: "12px", fontWeight: 800, color: "#1e3a8a", margin: "0 0 12px", letterSpacing: "0.5px" }}>
              [3] AKOMODASI &amp; HOTEL
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "14px" }}>
              {data.hotels.map((ht, idx) => (
                <div key={ht.id} style={{ border: "1px solid #cbd5e1", borderRadius: "6px", padding: "12px", background: "#f8fafc" }}>
                  <strong style={{ fontSize: "12px", color: "#1e293b", display: "block", marginBottom: "8px" }}>
                    Hotel {ht.city}
                  </strong>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                    <div style={{ gridColumn: "span 2" }}>
                      <label style={{ fontSize: "10px", color: "#64748b", display: "block", marginBottom: "3px" }}>
                        Nama Hotel ({ht.city})
                      </label>
                      <HotelAutocomplete
                        value={ht.hotelName}
                        cityHint={ht.city}
                        hotels={hotelMaster}
                        ariaLabel={`Nama Hotel ${ht.city}`}
                        placeholder={`Ketik atau pilih hotel ${ht.city}...`}
                        onChange={(val) => updateHotel(idx, { hotelName: val })}
                        style={{ padding: "5px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px", fontWeight: 700 }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Check In</label>
                      <input
                        type="date"
                        value={ht.checkIn}
                        onChange={(e) => updateHotel(idx, { checkIn: e.target.value })}
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Check Out</label>
                      <input
                        type="date"
                        value={ht.checkOut}
                        onChange={(e) => updateHotel(idx, { checkOut: e.target.value })}
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                      />
                    </div>
                    <div style={{ gridColumn: "span 2" }}>
                      <label style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Durasi Malam</label>
                      <input
                        type="number"
                        min="1"
                        value={ht.durationNights}
                        onChange={(e) => updateHotel(idx, { durationNights: Number(e.target.value) || 1 })}
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 4: RUTE TRANSPORTASI & CITY TOUR (KOLOM START & END TERPISAH) */}
          <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "16px", marginBottom: "16px", background: "#f8fafc" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
              <div>
                <h4 style={{ fontSize: "12px", fontWeight: 800, color: "#1e3a8a", margin: 0, letterSpacing: "0.5px" }}>
                  [4] RUTE TRANSPORTASI &amp; CITY TOUR (KOLOM START &amp; END TERPISAH)
                </h4>
                <p style={{ fontSize: "11px", color: "#64748b", margin: "2px 0 0" }}>
                  Setiap rute perjalanan memiliki kolom Titik Awal (Start) dan Titik Tujuan (End) tersendiri.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline"
                onClick={addTransport}
                style={{ height: "26px", fontSize: "10.5px", padding: "0 8px", display: "inline-flex", alignItems: "center", gap: "4px" }}
              >
                <Plus size={13} /> Tambah Rute
              </button>
            </div>

            {/* Table Header */}
            <div className="pkg-transport-grid-head">
              <span>Tanggal</span>
              <span>Waktu</span>
              <span style={{ color: "#1e40af" }}>Rute Start (Titik Awal)</span>
              <span style={{ color: "#065f46" }}>Rute End (Titik Tujuan)</span>
              <span>Catatan / Keterangan</span>
              <span style={{ textAlign: "center" }}>Aksi</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {data.transports.map((tr, idx) => (
                <div key={tr.id} className="pkg-transport-grid-row">
                  <input
                    type="date"
                    value={tr.date}
                    onChange={(e) => updateTransport(idx, { date: e.target.value })}
                    style={{ padding: "4px 6px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                    title="Tanggal Rute"
                  />
                  <input
                    type="text"
                    placeholder="19.00"
                    value={tr.time}
                    onChange={(e) => updateTransport(idx, { time: e.target.value })}
                    style={{ padding: "4px 6px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "11px" }}
                    title="Jam / Waktu"
                  />
                  <input
                    type="text"
                    placeholder="Start (Titik Awal)"
                    value={tr.from}
                    onChange={(e) => updateTransport(idx, { from: e.target.value })}
                    style={{ padding: "4px 8px", borderRadius: "4px", border: "1px solid #93c5fd", background: "#eff6ff", fontSize: "11px", fontWeight: 600, color: "#1e3a8a" }}
                    title="Rute Start (Titik Awal)"
                  />
                  <input
                    type="text"
                    placeholder="End (Titik Tujuan)"
                    value={tr.to}
                    onChange={(e) => updateTransport(idx, { to: e.target.value })}
                    style={{ padding: "4px 8px", borderRadius: "4px", border: "1px solid #a7f3d0", background: "#f0fdf4", fontSize: "11px", fontWeight: 600, color: "#065f46" }}
                    title="Rute End (Titik Tujuan)"
                  />
                  <input
                    type="text"
                    placeholder="Catatan / Info Armada..."
                    value={tr.notes || ""}
                    onChange={(e) => updateTransport(idx, { notes: e.target.value })}
                    style={{ padding: "4px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "10.5px" }}
                    title="Catatan"
                  />
                  <button
                    type="button"
                    onClick={() => removeTransport(idx)}
                    disabled={data.transports.length <= 1}
                    style={{ border: "none", background: "none", color: data.transports.length <= 1 ? "#cbd5e1" : "#ef4444", cursor: data.transports.length <= 1 ? "not-allowed" : "pointer", padding: "4px", display: "grid", placeItems: "center" }}
                    title="Hapus baris"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            {/* Quick preset chips */}
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginTop: "10px", fontSize: "10.5px", color: "#64748b" }}>
              <span style={{ fontWeight: 700 }}>Preset Cepat Titik Rute:</span>
              {["JED AIRPORT", "MADINAH HOTEL", "MAKKAH HOTEL", "ZIARAH MADINAH", "ZIARAH MEKKAH", "JEDDAH AIRPORT"].map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    const lastIdx = data.transports.length - 1;
                    if (!data.transports[lastIdx].from) {
                      updateTransport(lastIdx, { from: loc });
                    } else if (!data.transports[lastIdx].to) {
                      updateTransport(lastIdx, { to: loc });
                    }
                  }}
                  style={{
                    fontSize: "10px",
                    fontWeight: 600,
                    padding: "2px 7px",
                    borderRadius: "4px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#334155",
                    cursor: "pointer",
                  }}
                >
                  + {loc}
                </button>
              ))}
            </div>
          </div>

          {/* SECTION 5: JADWAL IBADAH UTAMA */}
          <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "16px", background: "#ffffff" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
              <h4 style={{ fontSize: "12px", fontWeight: 800, color: "#1e3a8a", margin: 0, letterSpacing: "0.5px" }}>
                [5] JADWAL IBADAH UTAMA
              </h4>
              <button
                type="button"
                className="btn btn-outline"
                onClick={addWorship}
                style={{ height: "26px", fontSize: "10.5px", padding: "0 8px" }}
              >
                <Plus size={13} /> Tambah Jadwal Ibadah
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {data.worships.map((ws, idx) => (
                <div key={ws.id} className="pkg-worship-grid-row">
                  <input
                    type="text"
                    value={ws.title}
                    onChange={(e) => updateWorship(idx, { title: e.target.value })}
                    style={{ padding: "4px 8px", borderRadius: "4px", border: "1px solid #a7f3d0", fontSize: "11px", fontWeight: 700 }}
                  />
                  <input
                    type="text"
                    value={ws.date}
                    onChange={(e) => updateWorship(idx, { date: e.target.value })}
                    style={{ padding: "4px 6px", borderRadius: "4px", border: "1px solid #a7f3d0", fontSize: "11px" }}
                  />
                  <input
                    type="text"
                    value={ws.time}
                    onChange={(e) => updateWorship(idx, { time: e.target.value })}
                    style={{ padding: "4px 6px", borderRadius: "4px", border: "1px solid #a7f3d0", fontSize: "11px" }}
                  />
                  <input
                    type="text"
                    placeholder="Lokasi / Catatan"
                    value={ws.notes}
                    onChange={(e) => updateWorship(idx, { notes: e.target.value })}
                    style={{ padding: "4px 8px", borderRadius: "4px", border: "1px solid #a7f3d0", fontSize: "11px" }}
                  />
                  <button
                    type="button"
                    onClick={() => removeWorship(idx)}
                    disabled={data.worships.length <= 1}
                    style={{ border: "none", background: "none", color: "#94a3b8", cursor: "pointer", padding: "4px" }}
                    title="Hapus baris"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
