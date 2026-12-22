/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, useRef } from "react";
import { 
  Truck, 
  MapPin, 
  Phone,
  TrendingDown,
  Download,
  FileText,
  Image as ImageIcon,
  Share2,
  X,
  Coins,
  Calculator,
  Map as MapIcon
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toPng } from "html-to-image";
import download from "downloadjs";
import { jsPDF } from "jspdf";
import {
  QuoteCardExport,
  FormalInvoiceExport,
  type QuoteExportData,
} from "./components/QuoteExportTemplates";
import {
  DistanceMapTab,
  DEFAULT_BASE_STORAGE_KEY,
  type MapPoint,
  type RouteResult,
} from "./components/DistanceMapTab";

const roundToCents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const FREE_DEADHEAD_KM = 15;

// Initial Rates
const INITIAL_RATES = {
  BASE_HOOKUP: 195.00,
  EXTRA_KM: 5.00,
  DEADHEAD_KM: 2.50,
  LONG_DISTANCE_DISCOUNT: 0.50,
  AFTER_HOURS: 90.00,
  WINCH_RECOVERY: 20.00,
  TOLLS: 18.50,
  SPECIAL_EQUIPMENT: 15.00
};

type ExportMode = "quote-png" | "invoice-png" | "invoice-pdf";
type ActiveTab = "calculator" | "map";

function loadSavedBase(): MapPoint | null {
  try {
    const raw = localStorage.getItem(DEFAULT_BASE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.lat === "number" && typeof parsed?.lon === "number" && typeof parsed?.label === "string") {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("map");
  const [mapBase, setMapBase] = useState<MapPoint | null>(() => loadSavedBase());
  const [mapPickup, setMapPickup] = useState<MapPoint | null>(null);
  const [mapDropoff, setMapDropoff] = useState<MapPoint | null>(null);
  const [mapRoute, setMapRoute] = useState<RouteResult | null>(null);

  const [rates, setRates] = useState(INITIAL_RATES);
  const [itemQuantities, setItemQuantities] = useState<Record<string, number>>({});
  const [itemDescriptions, setItemDescriptions] = useState<Record<string, string>>({});
  const [totalKm, setTotalKm] = useState<number>(0);
  const [deadheadKm, setDeadheadKm] = useState<number>(0);
  const [isAfterHours, setIsAfterHours] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const [isSpecialEquipment, setIsSpecialEquipment] = useState(false);
  const [isTolls, setIsTolls] = useState(false);
  const [cashDiscountPercent, setCashDiscountPercent] = useState(15);
  
  const quoteCardRef = useRef<HTMLDivElement>(null);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const [exportingMode, setExportingMode] = useState<ExportMode | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedModal, setExportedModal] = useState<{
    dataUrl: string;
    file: File;
    filename: string;
    title: string;
  } | null>(null);

  const limitToOneDecimal = (value: number) => Math.trunc(value * 10 + 1e-9) / 10;

  const handleTotalKmChange = (value: string) => {
    const num = limitToOneDecimal(Math.max(0, parseFloat(value) || 0));
    setTotalKm(num);
    setItemQuantities(prev => {
      if (!("extra-km" in prev) && !("long-distance" in prev)) return prev;
      const next = { ...prev };
      delete next["extra-km"];
      delete next["long-distance"];
      return next;
    });
  };

  const handleDeadheadKmChange = (value: string) => {
    const num = limitToOneDecimal(Math.max(0, parseFloat(value) || 0));
    setDeadheadKm(num);
    setItemQuantities(prev => {
      if (!("deadhead" in prev)) return prev;
      const next = { ...prev };
      delete next["deadhead"];
      return next;
    });
  };

  const handleRateChange = (key: keyof typeof INITIAL_RATES, value: string) => {
    const num = Math.max(0, parseFloat(value) || 0);
    setRates(prev => ({ ...prev, [key]: num }));
  };

  const handleQuantityChange = (id: string, value: string, allowDecimals: boolean) => {
    const raw = Math.max(0, parseFloat(value) || 0);
    const num = allowDecimals ? limitToOneDecimal(raw) : Math.floor(raw);
    setItemQuantities(prev => ({ ...prev, [id]: num }));
  };

  const handleDescriptionChange = (id: string, value: string) => {
    setItemDescriptions(prev => ({ ...prev, [id]: value }));
  };

  const handleCashDiscountChange = (value: string) => {
    const num = Math.min(100, Math.max(0, parseFloat(value) || 0));
    setCashDiscountPercent(num);
  };

  const getDateStamp = () => new Date().toISOString().split('T')[0];

  const dataUrlToFile = (dataUrl: string, filename: string, mimeType = "image/png"): File => {
    const parts = dataUrl.split(",");
    const byteString = atob(parts[1] || "");
    const bytes = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
      bytes[i] = byteString.charCodeAt(i);
    }
    return new File([bytes], filename, { type: mimeType });
  };

  const triggerNativeShare = (file: File, title: string): Promise<boolean> => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title }).then(() => true);
      }
    }
    return Promise.resolve(false);
  };

  const captureElementToPng = async (el: HTMLElement, backgroundColor: string) => {
    const width = el.scrollWidth || el.offsetWidth;
    const height = el.scrollHeight || el.offsetHeight;
    const pixelRatio = 2;
    const baseOptions = {
      cacheBust: true,
      backgroundColor,
      pixelRatio,
      width,
      height,
      canvasWidth: Math.round(width * pixelRatio),
      canvasHeight: Math.round(height * pixelRatio),
      style: {
        margin: '0',
        width: `${width}px`,
        height: `${height}px`,
        maxHeight: 'none',
        overflow: 'visible',
        transform: 'none',
      },
    };
    try {
      return await toPng(el, baseOptions);
    } catch {
      // Fallback for iOS Safari cross-origin stylesheet font security errors
      return await toPng(el, { ...baseOptions, skipFonts: true });
    }
  };

  const waitForNextPaint = () =>
    new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

  const handleExport = async (mode: ExportMode) => {
    setExportingMode(mode);
    setExportError(null);
    const dateStamp = getDateStamp();
    const isMobile =
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    try {
      await waitForNextPaint();
      const targetEl = mode === "quote-png" ? quoteCardRef.current : invoiceRef.current;
      if (!targetEl) {
        throw new Error("Export template did not mount.");
      }

      const bg = mode === "quote-png" ? "#E5E9F0" : "#FFFFFF";
      const dataUrl = await captureElementToPng(targetEl, bg);

      if (mode === "invoice-pdf") {
        const filename = `King-Tilt-and-Tow-Quote-Invoice-${dateStamp}.pdf`;
        const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const imgAspect = targetEl.scrollHeight / targetEl.scrollWidth;
        const renderHeight = Math.min(pageHeight, pageWidth * imgAspect);
        const renderWidth = renderHeight / imgAspect;
        const xOffset = (pageWidth - renderWidth) / 2;
        pdf.addImage(dataUrl, "PNG", xOffset, 0, renderWidth, renderHeight, undefined, "FAST");

        if (isMobile) {
          const pdfFile = new File([pdf.output("blob")], filename, { type: "application/pdf" });
          try {
            const shared = await triggerNativeShare(pdfFile, "King Tilt and Tow Quote Invoice");
            if (shared) return;
          } catch (err) {
            if (err instanceof Error && err.name === "AbortError") return;
          }
        }
        pdf.save(filename);
        return;
      }

      const filename =
        mode === "quote-png"
          ? `King-Tilt-and-Tow-Quote-${dateStamp}.png`
          : `King-Tilt-and-Tow-Invoice-${dateStamp}.png`;
      const title =
        mode === "quote-png" ? "King Tilt and Tow Quote" : "King Tilt and Tow Quote Invoice";

      if (isMobile) {
        const file = dataUrlToFile(dataUrl, filename, "image/png");
        try {
          const shared = await triggerNativeShare(file, title);
          if (shared) return;
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") return;
        }
        // Always open Save-to-Photos modal on mobile if immediate share didn't open
        // (tapping "Save to Photos / Share" inside the modal has a fresh synchronous gesture)
        setExportedModal({ dataUrl, file, filename, title });
        return;
      }

      download(dataUrl, filename);
    } catch (err) {
      console.error("Export failed:", err);
      setExportError("Could not generate image. Please try again.");
    } finally {
      setExportingMode(null);
    }
  };

  const pricingItems = useMemo(() => {
    const items = [];

    // 1. Base Hook-up
    const baseQty = itemQuantities["base"] ?? 1;
    items.push({
      id: "base",
      rateKey: "BASE_HOOKUP" as const,
      name: "Base Hook-up Fee",
      quantity: baseQty,
      allowDecimals: false,
      unit: "per job",
      unitRate: rates.BASE_HOOKUP,
      description: itemDescriptions["base"] ?? "Standard loading and first 10km travel",
      total: roundToCents(baseQty * rates.BASE_HOOKUP)
    });

    // 2. Extra Distance
    const extraKmDefault = roundToCents(Math.max(0, totalKm - 10));
    const extraKmValue = itemQuantities["extra-km"] ?? extraKmDefault;
    if (extraKmValue > 0 || totalKm > 10) {
      items.push({
        id: "extra-km",
        rateKey: "EXTRA_KM" as const,
        name: "Extra Distance",
        quantity: extraKmValue,
        allowDecimals: true,
        unit: "per km",
        unitRate: rates.EXTRA_KM,
        description: itemDescriptions["extra-km"] ?? "Distance exceeding 10km base allowance",
        total: roundToCents(extraKmValue * rates.EXTRA_KM)
      });
    }

    // 2b. Travel to Pickup (Deadhead) — first 15km free
    const deadheadDefault = roundToCents(Math.max(0, deadheadKm - FREE_DEADHEAD_KM));
    const deadheadValue = itemQuantities["deadhead"] ?? deadheadDefault;
    if (deadheadValue > 0 || deadheadKm > FREE_DEADHEAD_KM) {
      items.push({
        id: "deadhead",
        rateKey: "DEADHEAD_KM" as const,
        name: "Travel to Pickup",
        quantity: deadheadValue,
        allowDecimals: true,
        unit: "per km",
        unitRate: rates.DEADHEAD_KM,
        description: itemDescriptions["deadhead"] ?? `Travel to pickup exceeding ${FREE_DEADHEAD_KM}km free radius`,
        total: roundToCents(deadheadValue * rates.DEADHEAD_KM)
      });
    }

    // 3. Long Distance Discount
    const discountKmDefault = roundToCents(Math.max(0, totalKm - 100));
    const discountKmValue = itemQuantities["long-distance"] ?? discountKmDefault;
    if (discountKmValue > 0 || totalKm > 100) {
      items.push({
        id: "long-distance",
        rateKey: "LONG_DISTANCE_DISCOUNT" as const,
        name: "Long Distance Discount",
        quantity: discountKmValue,
        allowDecimals: true,
        unit: "per km",
        unitRate: rates.LONG_DISTANCE_DISCOUNT,
        isDiscount: true,
        description: itemDescriptions["long-distance"] ?? "Applied to trips exceeding 100km",
        total: -roundToCents(discountKmValue * Math.abs(rates.LONG_DISTANCE_DISCOUNT))
      });
    }

    // 4. After Hours
    if (isAfterHours) {
      const q = itemQuantities["after-hours"] ?? 1;
      items.push({
        id: "after-hours",
        rateKey: "AFTER_HOURS" as const,
        name: "After-Hours Support",
        quantity: q,
        allowDecimals: false,
        unit: "flat fee",
        unitRate: rates.AFTER_HOURS,
        description: itemDescriptions["after-hours"] ?? "Service outside 8AM-5PM or weekends",
        total: roundToCents(q * rates.AFTER_HOURS)
      });
    }

    // 5. Winch / Recovery
    if (isRecovery) {
      const q = itemQuantities["recovery"] ?? 1;
      items.push({
        id: "recovery",
        rateKey: "WINCH_RECOVERY" as const,
        name: "Winch / Recovery",
        quantity: q,
        allowDecimals: false,
        unit: "per pull",
        unitRate: rates.WINCH_RECOVERY,
        description: itemDescriptions["recovery"] ?? "Winch pull onto tray (non-running vehicle)",
        total: roundToCents(q * rates.WINCH_RECOVERY)
      });
    }

    // 6. Tolls
    if (isTolls) {
      const q = itemQuantities["tolls"] ?? 1;
      items.push({
        id: "tolls",
        rateKey: "TOLLS" as const,
        name: "Tolls & Levies",
        quantity: q,
        allowDecimals: false,
        unit: "per trip",
        unitRate: rates.TOLLS,
        description: itemDescriptions["tolls"] ?? "Gateway / Logan Motorway tolls (at cost)",
        total: roundToCents(q * rates.TOLLS)
      });
    }

    // 7. Special Equipment
    if (isSpecialEquipment) {
      const q = itemQuantities["special-equip"] ?? 1;
      items.push({
        id: "special-equip",
        rateKey: "SPECIAL_EQUIPMENT" as const,
        name: "Specialized Equipment",
        quantity: q,
        allowDecimals: false,
        unit: "per set",
        unitRate: rates.SPECIAL_EQUIPMENT,
        description: itemDescriptions["special-equip"] ?? "Dolly wheels for AWD/locked vehicle",
        total: roundToCents(q * rates.SPECIAL_EQUIPMENT)
      });
    }

    return items;
  }, [totalKm, deadheadKm, isAfterHours, isRecovery, isSpecialEquipment, isTolls, rates, itemQuantities, itemDescriptions]);

  const tollsTotal = roundToCents(
    pricingItems.filter(item => item.id === "tolls").reduce((acc, item) => acc + item.total, 0)
  );
  const longDistanceDiscountAbs = roundToCents(
    Math.abs(pricingItems.filter(item => item.id === "long-distance").reduce((acc, item) => acc + item.total, 0))
  );
  const grossServiceTotal = roundToCents(
    pricingItems
      .filter(item => item.id !== "tolls" && item.id !== "long-distance")
      .reduce((acc, item) => acc + item.total, 0)
  );

  // Standard Calculation (Includes GST)
  const subtotal = Math.max(0, roundToCents(grossServiceTotal - longDistanceDiscountAbs + tollsTotal));
  const gst = roundToCents(subtotal * 0.10);
  const standardTotal = roundToCents(subtotal + gst);

  // Cash Calculation (Includes GST): discount applies to gross service only (replaces long-distance discount rather than stacking; tolls passed through at cost)
  const rawCashDiscount = roundToCents(grossServiceTotal * (cashDiscountPercent / 100));
  const cashReplacesLongDistance = longDistanceDiscountAbs > 0 && rawCashDiscount >= longDistanceDiscountAbs;
  const effectiveCashDiscount = Math.max(rawCashDiscount, longDistanceDiscountAbs);
  const cashSubtotal = Math.max(0, roundToCents(grossServiceTotal - effectiveCashDiscount + tollsTotal));
  const cashGst = roundToCents(cashSubtotal * 0.10);
  const cashNetTotal = roundToCents(cashSubtotal + cashGst);

  const cashBreakdownNote = [
    longDistanceDiscountAbs > 0 && rawCashDiscount < longDistanceDiscountAbs
      ? `Long-dist. disc. (-$${longDistanceDiscountAbs.toFixed(2)}) applied`
      : cashReplacesLongDistance
        ? `${cashDiscountPercent}% off $${grossServiceTotal.toFixed(2)} (replaces long-dist. disc.)`
        : `${cashDiscountPercent}% off $${grossServiceTotal.toFixed(2)} service`,
    tollsTotal > 0 ? `+$${tollsTotal.toFixed(2)} tolls at cost` : null,
    `incl. $${cashGst.toFixed(2)} GST`
  ].filter(Boolean).join(" · ");

  const today = new Date();
  const validDate = new Date(today);
  validDate.setDate(today.getDate() + 14);
  const formatAuDate = (d: Date) =>
    d.toLocaleDateString("en-AU", { day: "2-digit", month: "2-digit", year: "numeric" });
  const quoteNumber = `KTT-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}${String(today.getDate()).padStart(2, "0")}`;

  const activeServices = [
    isAfterHours ? "After Hours" : null,
    isRecovery ? "Winch Required" : null,
    isSpecialEquipment ? "Special Equipment" : null,
    isTolls ? "Tolls Included" : null,
  ].filter(Boolean) as string[];

  const exportData: QuoteExportData = {
    totalKm,
    activeServices,
    pricingItems,
    subtotal,
    gst,
    standardTotal,
    cashDiscountPercent,
    cashNetTotal,
    cashBreakdownNote,
    issueDate: formatAuDate(today),
    validUntil: formatAuDate(validDate),
    quoteNumber,
  };

  return (
    <>
    <div className="relative z-10 min-h-screen bg-nord-5 flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6">
      <div 
        className="w-full max-w-[1400px] md:min-h-[calc(100vh-5rem)] bg-nord-6 rounded-2xl border border-nord-4 shadow-[0_24px_60px_-15px_rgba(46,52,64,0.2)] flex flex-col relative overflow-hidden"
      >
        {/* Header */}
        <header className="px-5 py-5 sm:px-8 md:px-12 md:py-7 bg-nord-0 text-nord-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-6 shrink-0">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-nord-8/15 border border-nord-8/30 flex items-center justify-center shrink-0">
              <Truck size={22} className="text-nord-8 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] sm:text-xs font-medium tracking-[0.14em] uppercase text-nord-4/70 truncate">
                King Tilt and Tow · Quoting Engine
              </p>
              <h1 className="text-xl sm:text-3xl md:text-4xl font-extrabold tracking-tight leading-tight text-nord-6">
                King Tilt and Tow <span className="text-nord-8">Pricing Calculator</span>
              </h1>
            </div>
          </div>
          <div className="flex items-center justify-between sm:flex-col sm:items-end border-t border-nord-1 pt-2.5 sm:border-t-0 sm:pt-0 gap-1">
            <a
              href="tel:0401888869"
              className="inline-flex items-center gap-1.5 text-sm sm:text-lg font-extrabold font-mono text-nord-8 hover:text-[#A8D6E2] transition-colors tracking-wide"
            >
              <Phone size={15} className="shrink-0" />
              0401 888 869
            </a>
            <p className="text-xs sm:text-sm font-semibold tracking-wide text-nord-4/80">
              Hino 500 FD 1124 · Unit M144
            </p>
          </div>
        </header>

        {/* Tab Navigation */}
        <nav className="px-4 sm:px-8 md:px-12 bg-nord-1 border-t border-nord-2/60 flex items-center gap-1.5 sm:gap-2 shrink-0" aria-label="Calculator sections">
          <button
            type="button"
            id="tab-map"
            onClick={() => setActiveTab("map")}
            className={`relative px-4 sm:px-5 py-3 text-xs sm:text-sm font-bold tracking-wide inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === "map"
                ? "text-nord-8"
                : "text-nord-4/70 hover:text-nord-6"
            }`}
          >
            <MapIcon size={15} />
            <span>Distance Map</span>
            {mapRoute && (
              <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-full bg-nord-8/20 text-nord-8 border border-nord-8/30">
                {mapRoute.distanceKm.toFixed(1)} km
              </span>
            )}
            {activeTab === "map" && (
              <span className="absolute bottom-0 left-2 right-2 h-[3px] rounded-t-full bg-nord-8" />
            )}
          </button>
          <button
            type="button"
            id="tab-calculator"
            onClick={() => setActiveTab("calculator")}
            className={`relative px-4 sm:px-5 py-3 text-xs sm:text-sm font-bold tracking-wide inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === "calculator"
                ? "text-nord-8"
                : "text-nord-4/70 hover:text-nord-6"
            }`}
          >
            <Calculator size={15} />
            <span>Pricing Calculator</span>
            {activeTab === "calculator" && (
              <span className="absolute bottom-0 left-2 right-2 h-[3px] rounded-t-full bg-nord-8" />
            )}
          </button>
        </nav>

        {activeTab === "calculator" ? (
        <>
        {/* Input Variables Section */}
        <section className="p-4 sm:p-6 md:px-10 md:py-6 bg-nord-5/70 border-b border-nord-4 grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4 shrink-0">
          <div className="bg-white rounded-xl border border-nord-4 p-4 md:p-5 flex flex-col justify-between shadow-xs focus-within:border-nord-10 transition-colors col-span-2 md:col-span-1">
            <div className="flex items-center justify-between gap-2 mb-1.5 md:mb-2">
              <label className="text-[11px] md:text-xs font-semibold uppercase tracking-wider text-nord-3 flex items-center gap-1.5">
                <MapPin size={13} className="text-nord-10" /> Total Distance
              </label>
              <button
                type="button"
                onClick={() => setActiveTab("map")}
                className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-nord-10 hover:text-nord-0 bg-nord-6 hover:bg-nord-4/80 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
                title="Calculate driving distance on map"
              >
                <MapIcon size={11} />
                Map
              </button>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <input
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                value={totalKm || ""}
                onChange={(e) => handleTotalKmChange(e.target.value)}
                className="w-full text-4xl md:text-5xl font-extrabold font-mono text-nord-0 bg-transparent border-none focus:ring-0 p-0 outline-none placeholder:text-nord-4"
                placeholder="0.0"
              />
              <span className="text-xs font-bold uppercase text-nord-3 shrink-0">KM</span>
            </div>
            <div className="mt-2.5 pt-2 border-t border-nord-5 flex items-center justify-between gap-1.5 min-w-0">
              <label
                htmlFor="deadhead-km-input"
                className="text-[10px] font-semibold uppercase tracking-wider text-nord-3 truncate"
                title={`Travel distance to reach pickup (first ${FREE_DEADHEAD_KM}km free)`}
              >
                To Pickup
              </label>
              <div className="flex items-center gap-1 shrink-0">
                <input
                  id="deadhead-km-input"
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={deadheadKm || ""}
                  onChange={(e) => handleDeadheadKmChange(e.target.value)}
                  className="w-14 text-right text-xs font-bold font-mono text-[#B8684F] bg-nord-6/80 hover:bg-nord-5 focus:bg-white rounded px-1.5 py-0.5 border border-nord-4 focus:border-[#D08770] outline-none placeholder:text-nord-3/40"
                  placeholder="0.0"
                />
                <span className="text-[10px] font-bold uppercase text-nord-3/70">KM</span>
              </div>
            </div>
          </div>

          <ToggleBox 
            id="after-hours-btn"
            active={isAfterHours} 
            onToggle={() => setIsAfterHours(!isAfterHours)} 
            label="After Hours?" 
          />
          <ToggleBox 
            id="recovery-btn"
            active={isRecovery} 
            onToggle={() => setIsRecovery(!isRecovery)} 
            label="Winch Required?" 
          />
          <ToggleBox 
            id="special-btn"
            active={isSpecialEquipment} 
            onToggle={() => setIsSpecialEquipment(!isSpecialEquipment)} 
            label="Special Equipment?" 
          />
          <ToggleBox 
            id="tolls-btn"
            active={isTolls} 
            onToggle={() => setIsTolls(!isTolls)} 
            label="Tolls Incurred?" 
          />
        </section>

        {/* Dynamic Pricing Table */}
        <main className="flex-1 flex flex-col bg-white">
          {/* Desktop Table Header */}
          <div className="hidden md:grid md:grid-cols-[1.8fr_0.65fr_0.85fr_0.95fr_2.45fr_0.95fr] bg-nord-5/60 text-xs font-semibold text-nord-3 py-4 px-8 lg:px-12 border-b border-nord-4 uppercase tracking-wider">
            <div>Service Item</div>
            <div className="text-center">Qty</div>
            <div className="text-center">Unit</div>
            <div className="text-right">Rate</div>
            <div className="pl-10">Customer Description</div>
            <div className="text-right">Total</div>
          </div>

          {/* Mobile Table Header */}
          <div className="flex md:hidden items-center justify-between bg-nord-5/60 text-[11px] font-semibold text-nord-3 py-3 px-5 border-b border-nord-4 uppercase tracking-wider">
            <span>Quote Breakdown</span>
            <span>Total</span>
          </div>
          
          <div className="flex-1 overflow-visible md:min-h-[340px] divide-y divide-nord-4/60">
            <AnimatePresence initial={false}>
              {pricingItems.length > 0 ? (
                pricingItems.map((item) => (
                  <motion.div 
                    key={item.id}
                    id={`item-${item.id}`}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className={`transition-colors group ${
                      item.isDiscount
                        ? "bg-nord-green/15 hover:bg-nord-green/25"
                        : "bg-white hover:bg-nord-6/80"
                    }`}
                  >
                    {/* Desktop 6-Column Row */}
                    <div className="hidden md:grid md:grid-cols-[1.8fr_0.65fr_0.85fr_0.95fr_2.45fr_0.95fr] py-4.5 px-8 lg:px-12 items-center">
                      <div className={`font-semibold text-[15px] tracking-tight ${
                        item.isDiscount ? "text-nord-green-dark" : "text-nord-0"
                      }`}>
                        {item.name}
                      </div>
                      <div className="text-center">
                        <input 
                          type="number"
                          min="0"
                          step={item.allowDecimals ? "0.1" : "1"}
                          inputMode={item.allowDecimals ? "decimal" : "numeric"}
                          value={item.quantity}
                          onChange={(e) => handleQuantityChange(item.id, e.target.value, item.allowDecimals)}
                          className="w-16 text-center font-mono text-[15px] font-semibold text-nord-1 bg-transparent rounded-md border border-transparent hover:border-nord-4 focus:border-nord-10 focus:bg-white py-1 transition-all outline-none"
                        />
                      </div>
                      <div className="text-center">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-mono font-medium ${
                          item.isDiscount
                            ? "bg-nord-green/25 text-nord-green-dark"
                            : "bg-nord-5 text-nord-3"
                        }`}>
                          × {item.unit}
                        </span>
                      </div>
                      <div className="text-right">
                        <div className="flex items-center justify-end">
                          <span className="text-xs font-mono text-nord-3 mr-1">{item.isDiscount ? "-$" : "$"}</span>
                          <input 
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unitRate}
                            onChange={(e) => handleRateChange(item.rateKey, e.target.value)}
                            className="w-20 text-right font-mono text-[15px] font-semibold text-nord-0 bg-transparent rounded-md border border-transparent hover:border-nord-4 focus:border-nord-10 focus:bg-white py-1 px-1 transition-all outline-none"
                          />
                        </div>
                      </div>
                      <div className="pl-10">
                        <input 
                          type="text"
                          value={item.description}
                          onChange={(e) => handleDescriptionChange(item.id, e.target.value)}
                          className="w-full text-sm font-sans text-nord-3 group-hover:text-nord-1 focus:text-nord-0 bg-transparent border-b border-transparent hover:border-nord-4 focus:border-nord-10 py-0.5 transition-all outline-none"
                          placeholder="Add description..."
                        />
                      </div>
                      <div className={`text-right font-mono font-bold text-lg tabular-nums ${
                        item.isDiscount ? "text-nord-green-dark" : "text-nord-0"
                      }`}>
                        {item.total < 0 ? "- " : ""}${Math.abs(item.total).toFixed(2)}
                      </div>
                    </div>

                    {/* Mobile Portrait Structured Card Row */}
                    <div className="flex flex-col gap-2.5 md:hidden px-5 py-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className={`font-semibold text-[15px] tracking-tight ${
                          item.isDiscount ? "text-nord-green-dark" : "text-nord-0"
                        }`}>
                          {item.name}
                        </span>
                        <span className={`font-mono font-bold text-base tabular-nums shrink-0 ${
                          item.isDiscount ? "text-nord-green-dark" : "text-nord-0"
                        }`}>
                          {item.total < 0 ? "- " : ""}${Math.abs(item.total).toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center flex-wrap gap-2 text-xs">
                        <div className="inline-flex items-center gap-1.5 bg-nord-6 border border-nord-4 rounded-lg px-2 py-1">
                          <span className="text-[10px] font-semibold uppercase text-nord-3">Qty</span>
                          <input
                            type="number"
                            min="0"
                            step={item.allowDecimals ? "0.1" : "1"}
                            inputMode={item.allowDecimals ? "decimal" : "numeric"}
                            aria-label={`${item.name} quantity`}
                            value={item.quantity}
                            onChange={(e) => handleQuantityChange(item.id, e.target.value, item.allowDecimals)}
                            className="w-12 text-center font-mono text-xs font-bold text-nord-0 bg-transparent outline-none"
                          />
                        </div>

                        <span className={`inline-flex items-center px-2 py-1 rounded-lg text-[11px] font-mono font-medium ${
                          item.isDiscount
                            ? "bg-nord-green/25 text-nord-green-dark"
                            : "bg-nord-5 text-nord-3"
                        }`}>
                          × {item.unit}
                        </span>

                        <div className="inline-flex items-center gap-1 bg-nord-6 border border-nord-4 rounded-lg px-2 py-1 ml-auto">
                          <span className="text-[11px] font-mono text-nord-3">{item.isDiscount ? "-$" : "$"}</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            aria-label={`${item.name} rate`}
                            value={item.unitRate}
                            onChange={(e) => handleRateChange(item.rateKey, e.target.value)}
                            className="w-16 text-right font-mono text-xs font-bold text-nord-0 bg-transparent outline-none"
                          />
                        </div>
                      </div>

                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => handleDescriptionChange(item.id, e.target.value)}
                        className="w-full text-xs font-sans text-nord-3 focus:text-nord-0 bg-transparent border-b border-transparent focus:border-nord-10 py-0.5 outline-none"
                        placeholder="Add description..."
                      />
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="h-full flex items-center justify-center p-16 text-center flex-col text-nord-4 select-none">
                  <Truck size={64} className="mb-4" />
                  <p className="text-xs font-semibold uppercase tracking-[0.25em]">Awaiting job parameters</p>
                </div>
              )}
            </AnimatePresence>
          </div>
        </main>

        {/* Summary Footer */}
        <footer className="border-t border-nord-4 grid grid-cols-1 md:grid-cols-[0.95fr_1.15fr_1.65fr_0.85fr] shrink-0">
          {/* Section 1: Subtotal/GST */}
          <div className="p-5 sm:p-7 flex flex-col justify-center bg-nord-6 space-y-3 border-b md:border-b-0 md:border-r border-nord-4">
            <div className="flex justify-between items-baseline border-b border-nord-4 pb-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-nord-3">Subtotal</p>
              <p className="text-lg font-mono font-bold text-nord-0 tabular-nums">${subtotal.toFixed(2)}</p>
            </div>
            <div className="flex justify-between items-baseline">
              <p className="text-xs font-semibold uppercase tracking-wider text-nord-3">GST (10%)</p>
              <p className="text-lg font-mono font-bold text-nord-0 tabular-nums">${gst.toFixed(2)}</p>
            </div>
          </div>

          {/* Section 2: Total Amount with GST */}
          <div className="p-5 sm:p-7 flex flex-col justify-center bg-nord-0 text-nord-6 border-b md:border-b-0 md:border-r border-nord-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-nord-8 mb-1.5 sm:mb-2">
              Total Amount (Incl. GST)
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-base sm:text-lg font-mono text-nord-4/60">$</span>
              <span className="text-3xl sm:text-4xl lg:text-5xl font-extrabold font-mono tracking-tight leading-none tabular-nums text-nord-6">
                {standardTotal.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Section 3: Cash Incentive Discount (Hero) */}
          <div 
            id="cash-incentive-box"
            className="p-5 sm:p-7 flex flex-col justify-center bg-gradient-to-br from-[#2B3B34] to-[#23302B] text-nord-6 border-b md:border-b-0 md:border-r border-nord-1"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <Coins size={14} className="text-nord-green shrink-0" />
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-nord-green">
                  Cash Incentive Discount
                </span>
              </div>
              <div className="flex items-baseline gap-0.5 bg-white/10 rounded-lg border border-white/15 px-2.5 sm:px-3 py-0.5 shrink-0">
                <input 
                  type="number"
                  min="0"
                  max="100"
                  inputMode="decimal"
                  aria-label="Cash discount percentage"
                  value={cashDiscountPercent}
                  onChange={(e) => handleCashDiscountChange(e.target.value)}
                  className="w-8 text-sm font-mono font-bold bg-transparent focus:ring-0 p-0 outline-none text-right text-nord-green"
                />
                <span className="text-[10px] font-mono font-semibold text-nord-6/80 tracking-wider">% OFF</span>
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg sm:text-xl font-mono text-nord-green/80">$</span>
              <span className="text-4xl sm:text-5xl lg:text-6xl font-extrabold font-mono text-nord-6 tracking-tight leading-none tabular-nums">
                {cashNetTotal.toFixed(2)}
              </span>
            </div>
            <p className="text-[11px] font-mono text-nord-4/80 mt-2.5 leading-snug">
              {cashBreakdownNote}
            </p>
          </div>
          
          {/* Section 4: Export Actions */}
          <div className="bg-nord-1 p-4 sm:p-5 flex flex-col justify-center gap-2.5">
            <button 
              type="button"
              onClick={() => handleExport("quote-png")}
              disabled={exportingMode !== null}
              className={`
                w-full rounded-xl bg-nord-8 hover:bg-[#9FD0DD] text-nord-0 px-4 py-3
                transition-all cursor-pointer active:scale-[0.98] shadow-md
                flex items-center justify-center gap-2.5 group/export
                ${exportingMode !== null ? "opacity-50 cursor-not-allowed" : ""}
              `}
            >
              <div className="w-8 h-8 rounded-full bg-nord-0/12 group-hover/export:bg-nord-0/18 flex items-center justify-center transition-colors shrink-0">
                {exportingMode === "quote-png" ? (
                  <div className="w-3.5 h-3.5 border-2 border-nord-0 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <Download size={16} className="text-nord-0" />
                )}
              </div>
              <div className="flex flex-col items-start gap-0.5">
                <span className="text-xs font-extrabold uppercase tracking-[0.14em] leading-none">
                  {exportingMode === "quote-png" ? "Saving..." : "Export Quote"}
                </span>
                <span className="text-[10px] font-mono font-semibold text-nord-0/65 tracking-wider">
                  CLEAN PNG CARD
                </span>
              </div>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleExport("invoice-png")}
                disabled={exportingMode !== null}
                className={`
                  rounded-lg bg-nord-2 hover:bg-nord-3 text-nord-6 py-2 px-2.5 text-[10px] font-bold uppercase tracking-wider
                  transition-all cursor-pointer active:scale-[0.98] flex items-center justify-center gap-1.5 border border-nord-3/40
                  ${exportingMode !== null ? "opacity-50 cursor-not-allowed" : ""}
                `}
              >
                <ImageIcon size={12} className="text-nord-8 shrink-0" />
                {exportingMode === "invoice-png" ? "..." : "Invoice PNG"}
              </button>
              <button
                type="button"
                onClick={() => handleExport("invoice-pdf")}
                disabled={exportingMode !== null}
                className={`
                  rounded-lg bg-nord-2 hover:bg-nord-3 text-nord-6 py-2 px-2.5 text-[10px] font-bold uppercase tracking-wider
                  transition-all cursor-pointer active:scale-[0.98] flex items-center justify-center gap-1.5 border border-nord-3/40
                  ${exportingMode !== null ? "opacity-50 cursor-not-allowed" : ""}
                `}
              >
                <FileText size={12} className="text-nord-green shrink-0" />
                {exportingMode === "invoice-pdf" ? "..." : "Invoice PDF"}
              </button>
            </div>
            {exportError && (
              <p className="text-[11px] text-amber-300 font-medium text-center mt-1">
                {exportError}
              </p>
            )}
          </div>
        </footer>
        </>
        ) : (
          <DistanceMapTab
            base={mapBase}
            pickup={mapPickup}
            dropoff={mapDropoff}
            route={mapRoute}
            onBaseChange={setMapBase}
            onPickupChange={setMapPickup}
            onDropoffChange={setMapDropoff}
            onRouteChange={setMapRoute}
            onApplyDistance={(towKm, travelKm) => {
              handleTotalKmChange(String(towKm));
              handleDeadheadKmChange(String(travelKm));
              setActiveTab("calculator");
            }}
            currentCalculatorKm={totalKm}
            freeDeadheadKm={FREE_DEADHEAD_KM}
          />
        )}
      </div>

      <div className="mt-5 sm:mt-6 flex flex-wrap items-center justify-center gap-4 sm:gap-10 text-nord-3/70 text-[11px] font-medium tracking-wide px-2">
        <div className="flex items-center gap-1.5">
          <Phone size={13} />
          King Tilt and Tow · 0401 888 869
        </div>
        <div className="flex items-center gap-1.5">
          <TrendingDown size={13} />
          Long-Distance Rates (&gt;100km)
        </div>
        <div className="flex items-center gap-1.5">
          <Coins size={13} />
          GST Compliant Quoting
        </div>
      </div>

      {/* iOS / Mobile Save-to-Photos Modal */}
      {exportedModal && (
        <div
          className="fixed inset-0 z-50 bg-nord-0/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setExportedModal(null)}
        >
          <div
            className="w-full max-w-lg bg-nord-6 rounded-2xl border border-nord-4 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-nord-0 text-nord-6 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold tracking-wide uppercase">{exportedModal.title}</h2>
                <p className="text-[11px] text-nord-4/75">
                  Tap Save to Photos below, or press &amp; hold the image → Save to Photos
                </p>
              </div>
              <button
                type="button"
                aria-label="Close export preview"
                onClick={() => setExportedModal(null)}
                className="w-8 h-8 rounded-lg bg-nord-1 hover:bg-nord-2 flex items-center justify-center text-nord-6 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 overflow-auto bg-nord-5 flex justify-center">
              <img
                src={exportedModal.dataUrl}
                alt={exportedModal.title}
                className="w-full h-auto rounded-xl border border-nord-4 shadow-sm select-auto"
              />
            </div>

            <div className="p-4 bg-white border-t border-nord-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  // Called synchronously with pre-built File so iOS Safari accepts the user gesture
                  triggerNativeShare(exportedModal.file, exportedModal.title).catch(() => {});
                }}
                className="rounded-xl bg-nord-8 hover:bg-[#9FD0DD] text-nord-0 py-3 px-4 text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 size={15} />
                Save to Photos
              </button>
              <button
                type="button"
                onClick={() => download(exportedModal.dataUrl, exportedModal.filename)}
                className="rounded-xl bg-nord-0 hover:bg-nord-1 text-nord-6 py-3 px-4 text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download size={15} />
                Download File
              </button>
            </div>
          </div>
        </div>
      )}
    </div>

    {/* Mounted only during active export inside a 0x0 clipped container so mobile overscroll never reveals it */}
    {exportingMode !== null && (
      <div
        className="fixed top-0 left-0 w-0 h-0 overflow-hidden pointer-events-none select-none -z-10"
        aria-hidden="true"
      >
        {exportingMode === "quote-png" ? (
          <QuoteCardExport ref={quoteCardRef} data={exportData} />
        ) : (
          <FormalInvoiceExport ref={invoiceRef} data={exportData} />
        )}
      </div>
    )}
    </>
  );
}

function ToggleBox({ 
  id,
  active, 
  onToggle, 
  label,
}: { 
  id: string,
  active: boolean, 
  onToggle: () => void, 
  label: string,
}) {
  return (
    <button
      type="button"
      id={id}
      aria-pressed={active}
      onClick={onToggle}
      className={`
        rounded-xl p-3.5 sm:p-4 flex flex-col justify-between cursor-pointer transition-all border text-left group
        ${active
          ? "bg-nord-1 text-nord-6 border-nord-2 shadow-md"
          : "bg-white text-nord-0 border-nord-4 hover:border-nord-9 shadow-xs"}
      `}
    >
      <span className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider transition-colors ${
        active ? "text-nord-8" : "text-nord-3 group-hover:text-nord-0"
      }`}>
        {label}
      </span>
      <div className="flex items-center justify-between mt-3 sm:mt-4 w-full">
        <span className={`text-sm sm:text-base font-bold tracking-tight ${
          active ? "text-nord-6" : "text-nord-3/60 group-hover:text-nord-2"
        }`}>
          {active ? "Active" : "Off"}
        </span>
        <div className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
          active ? "bg-nord-8 justify-end" : "bg-nord-4 justify-start"
        }`}>
          <div className="w-4 h-4 rounded-full bg-white shadow-xs" />
        </div>
      </div>
    </button>
  );
}
