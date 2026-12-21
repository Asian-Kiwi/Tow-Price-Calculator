/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, useRef } from "react";
import { 
  Truck, 
  MapPin, 
  Info,
  TrendingDown,
  Download,
  Coins
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toPng } from "html-to-image";
import download from "downloadjs";

const roundToCents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

// Initial Rates
const INITIAL_RATES = {
  BASE_HOOKUP: 180.00,
  EXTRA_KM: 4.50,
  LONG_DISTANCE_DISCOUNT: 0.50,
  AFTER_HOURS: 90.00,
  WINCH_RECOVERY: 20.00,
  TOLLS: 18.50,
  SPECIAL_EQUIPMENT: 15.00
};

export default function App() {
  const [rates, setRates] = useState(INITIAL_RATES);
  const [itemQuantities, setItemQuantities] = useState<Record<string, number>>({});
  const [itemDescriptions, setItemDescriptions] = useState<Record<string, string>>({});
  const [totalKm, setTotalKm] = useState<number>(0);
  const [isAfterHours, setIsAfterHours] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const [isSpecialEquipment, setIsSpecialEquipment] = useState(false);
  const [isTolls, setIsTolls] = useState(false);
  const [cashDiscountPercent, setCashDiscountPercent] = useState(15);
  
  const captureRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);

  const handleTotalKmChange = (value: string) => {
    const num = Math.max(0, parseFloat(value) || 0);
    setTotalKm(num);
    setItemQuantities(prev => {
      if (!("extra-km" in prev) && !("long-distance" in prev)) return prev;
      const next = { ...prev };
      delete next["extra-km"];
      delete next["long-distance"];
      return next;
    });
  };

  const handleRateChange = (key: keyof typeof INITIAL_RATES, value: string) => {
    const num = Math.max(0, parseFloat(value) || 0);
    setRates(prev => ({ ...prev, [key]: num }));
  };

  const handleQuantityChange = (id: string, value: string) => {
    const num = Math.max(0, parseFloat(value) || 0);
    setItemQuantities(prev => ({ ...prev, [id]: num }));
  };

  const handleDescriptionChange = (id: string, value: string) => {
    setItemDescriptions(prev => ({ ...prev, [id]: value }));
  };

  const handleCashDiscountChange = (value: string) => {
    const num = Math.min(100, Math.max(0, parseFloat(value) || 0));
    setCashDiscountPercent(num);
  };

  const exportScreenshot = async () => {
    if (!captureRef.current) return;
    setIsExporting(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 200));
      const dataUrl = await toPng(captureRef.current, {
        cacheBust: true,
        backgroundColor: '#E5E9F0',
        pixelRatio: 2,
        style: {
          borderRadius: '16px'
        }
      });
      download(dataUrl, `Towing-Quote-${new Date().toISOString().split('T')[0]}.png`);
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setIsExporting(false);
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
      unit: "per job",
      unitRate: rates.BASE_HOOKUP,
      description: itemDescriptions["base"] ?? "Standard loading and first 10km travel",
      total: roundToCents(baseQty * rates.BASE_HOOKUP)
    });

    // 2. Extra Distance
    const extraKmDefault = Math.max(0, totalKm - 10);
    const extraKmValue = itemQuantities["extra-km"] ?? extraKmDefault;
    if (extraKmValue > 0 || totalKm > 10) {
      items.push({
        id: "extra-km",
        rateKey: "EXTRA_KM" as const,
        name: "Extra Distance",
        quantity: extraKmValue,
        unit: "per km",
        unitRate: rates.EXTRA_KM,
        description: itemDescriptions["extra-km"] ?? "Distance exceeding 10km base allowance",
        total: roundToCents(extraKmValue * rates.EXTRA_KM)
      });
    }

    // 3. Long Distance Discount
    const discountKmDefault = Math.max(0, totalKm - 100);
    const discountKmValue = itemQuantities["long-distance"] ?? discountKmDefault;
    if (discountKmValue > 0 || totalKm > 100) {
      items.push({
        id: "long-distance",
        rateKey: "LONG_DISTANCE_DISCOUNT" as const,
        name: "Long Distance Discount",
        quantity: discountKmValue,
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
        unit: "per set",
        unitRate: rates.SPECIAL_EQUIPMENT,
        description: itemDescriptions["special-equip"] ?? "Dolly wheels for AWD/locked vehicle",
        total: roundToCents(q * rates.SPECIAL_EQUIPMENT)
      });
    }

    return items;
  }, [totalKm, isAfterHours, isRecovery, isSpecialEquipment, isTolls, rates, itemQuantities, itemDescriptions]);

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

  // Cash Calculation: discount applies to gross service only (replaces long-distance discount rather than stacking; tolls passed through at cost)
  const rawCashDiscount = roundToCents(grossServiceTotal * (cashDiscountPercent / 100));
  const cashReplacesLongDistance = longDistanceDiscountAbs > 0 && rawCashDiscount >= longDistanceDiscountAbs;
  const effectiveCashDiscount = Math.max(rawCashDiscount, longDistanceDiscountAbs);
  const cashNetTotal = Math.max(0, roundToCents(grossServiceTotal - effectiveCashDiscount + tollsTotal));

  const cashBreakdownNote = [
    longDistanceDiscountAbs > 0 && rawCashDiscount < longDistanceDiscountAbs
      ? `Long-dist. disc. (-$${longDistanceDiscountAbs.toFixed(2)}) applied`
      : cashReplacesLongDistance
        ? `${cashDiscountPercent}% off $${grossServiceTotal.toFixed(2)} (replaces long-dist. disc.)`
        : `${cashDiscountPercent}% off $${grossServiceTotal.toFixed(2)} service`,
    tollsTotal > 0 ? `+$${tollsTotal.toFixed(2)} tolls at cost` : null
  ].filter(Boolean).join(" · ");

  return (
    <div className="min-h-screen bg-nord-5 flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6">
      <div 
        ref={captureRef}
        className="w-full max-w-[1400px] min-h-[calc(100vh-5rem)] bg-nord-6 rounded-2xl border border-nord-4 shadow-[0_24px_60px_-15px_rgba(46,52,64,0.2)] flex flex-col relative overflow-hidden"
      >
        {/* Header */}
        <header className="px-8 sm:px-12 py-7 bg-nord-0 text-nord-6 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-nord-8/15 border border-nord-8/30 flex items-center justify-center shrink-0">
              <Truck size={24} className="text-nord-8" />
            </div>
            <div>
              <p className="text-xs font-medium tracking-[0.16em] uppercase text-nord-4/70">
                Operations Management · Quoting Engine
              </p>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-nord-6">
                Towing Pricing <span className="text-nord-8">Calculator</span>
              </h1>
            </div>
          </div>
          <div className="text-right hidden sm:block">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-nord-4/60 mb-1">
              Fleet Reference
            </p>
            <p className="text-base font-bold tracking-wide text-nord-6">
              Hino 500 FD 1124 · Unit 08
            </p>
          </div>
        </header>

        {/* Input Variables Section */}
        <section className="p-6 sm:px-10 sm:py-6 bg-nord-5/70 border-b border-nord-4 grid grid-cols-2 md:grid-cols-5 gap-4 shrink-0">
          <div className="bg-white rounded-xl border border-nord-4 p-5 flex flex-col justify-between shadow-xs focus-within:border-nord-10 transition-colors col-span-2 md:col-span-1">
            <label className="text-xs font-semibold uppercase tracking-wider text-nord-3 flex items-center gap-1.5 mb-2">
              <MapPin size={13} className="text-nord-10" /> Total Distance
            </label>
            <div className="flex items-baseline justify-between gap-2">
              <input
                type="number"
                min="0"
                value={totalKm || ""}
                onChange={(e) => handleTotalKmChange(e.target.value)}
                className="w-full text-5xl font-extrabold font-mono text-nord-0 bg-transparent border-none focus:ring-0 p-0 outline-none placeholder:text-nord-4"
                placeholder="0.0"
              />
              <span className="text-xs font-bold uppercase text-nord-3 shrink-0">KM</span>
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
            label="Winch Required" 
          />
          <ToggleBox 
            id="special-btn"
            active={isSpecialEquipment} 
            onToggle={() => setIsSpecialEquipment(!isSpecialEquipment)} 
            label="Special Equip." 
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
          <div className="grid grid-cols-[1.8fr_0.65fr_0.85fr_0.95fr_2.45fr_0.95fr] bg-nord-5/60 text-xs font-semibold text-nord-3 py-4 px-8 sm:px-12 border-b border-nord-4 uppercase tracking-wider">
            <div>Service Item</div>
            <div className="text-center">Qty</div>
            <div className="text-center">Unit</div>
            <div className="text-right">Rate ($)</div>
            <div className="pl-10">Customer Description</div>
            <div className="text-right">Total ($)</div>
          </div>
          
          <div className="flex-1 overflow-auto min-h-[340px] divide-y divide-nord-4/60">
            <AnimatePresence initial={false}>
              {pricingItems.length > 0 ? (
                pricingItems.map((item) => (
                  <motion.div 
                    key={item.id}
                    id={`item-${item.id}`}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className={`grid grid-cols-[1.8fr_0.65fr_0.85fr_0.95fr_2.45fr_0.95fr] py-4.5 px-8 sm:px-12 transition-colors group items-center ${
                      item.isDiscount
                        ? "bg-nord-green/15 hover:bg-nord-green/25"
                        : "bg-white hover:bg-nord-6/80"
                    }`}
                  >
                    <div className={`font-semibold text-[15px] tracking-tight ${
                      item.isDiscount ? "text-nord-green-dark" : "text-nord-0"
                    }`}>
                      {item.name}
                    </div>
                    <div className="text-center">
                      <input 
                        type="number"
                        min="0"
                        step="0.1"
                        value={item.quantity}
                        onChange={(e) => handleQuantityChange(item.id, e.target.value)}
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
          <div className="p-7 flex flex-col justify-center bg-nord-6 space-y-3.5 border-b md:border-b-0 md:border-r border-nord-4">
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
          <div className="p-7 flex flex-col justify-center bg-nord-0 text-nord-6 border-b md:border-b-0 md:border-r border-nord-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-nord-8 mb-2">
              Total Amount (Incl. GST)
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-mono text-nord-4/60">$</span>
              <span className="text-4xl lg:text-5xl font-extrabold font-mono tracking-tight leading-none tabular-nums text-nord-6">
                {standardTotal.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Section 3: Cash Incentive Discount (Hero) */}
          <div 
            id="cash-incentive-box"
            className="p-7 flex flex-col justify-center bg-gradient-to-br from-[#2B3B34] to-[#23302B] text-nord-6 border-b md:border-b-0 md:border-r border-nord-1"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <Coins size={14} className="text-nord-green shrink-0" />
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-nord-green">
                  Cash Incentive Discount
                </span>
              </div>
              <div className="flex items-baseline gap-0.5 bg-white/10 rounded-lg border border-white/15 px-3 py-0.5 shrink-0">
                <input 
                  type="number"
                  min="0"
                  max="100"
                  aria-label="Cash discount percentage"
                  value={cashDiscountPercent}
                  onChange={(e) => handleCashDiscountChange(e.target.value)}
                  className="w-8 text-sm font-mono font-bold bg-transparent focus:ring-0 p-0 outline-none text-right text-nord-green"
                />
                <span className="text-[10px] font-mono font-semibold text-nord-6/80 tracking-wider">% OFF</span>
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-mono text-nord-green/80">$</span>
              <span className="text-5xl lg:text-6xl font-extrabold font-mono text-nord-6 tracking-tight leading-none tabular-nums">
                {cashNetTotal.toFixed(2)}
              </span>
            </div>
            <p className="text-[11px] font-mono text-nord-4/80 mt-2.5 leading-snug">
              {cashBreakdownNote}
            </p>
          </div>
          
          {/* Section 4: Export Button */}
          <div className="bg-nord-1 p-5 flex items-center justify-center">
            <button 
              onClick={exportScreenshot}
              disabled={isExporting}
              className={`
                w-full h-full min-h-[88px] rounded-xl bg-nord-8 hover:bg-[#9FD0DD] text-nord-0 px-5 py-4
                transition-all cursor-pointer active:scale-[0.98] shadow-md
                flex flex-col items-center justify-center gap-1.5 group/export
                ${isExporting ? "opacity-50 cursor-not-allowed" : ""}
              `}
            >
              <div className="w-9 h-9 rounded-full bg-nord-0/12 group-hover/export:bg-nord-0/18 flex items-center justify-center transition-colors">
                {isExporting ? (
                  <div className="w-4 h-4 border-2 border-nord-0 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <Download size={18} className="text-nord-0" />
                )}
              </div>
              <span className="text-xs font-extrabold uppercase tracking-[0.18em] leading-none">
                {isExporting ? "Saving..." : "Export Quote"}
              </span>
              <span className="text-[10px] font-mono font-semibold text-nord-0/65 tracking-wider">
                SAVE AS PNG
              </span>
            </button>
          </div>
        </footer>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-nord-3/70 text-[11px] font-medium tracking-wide">
        <div className="flex items-center gap-1.5">
          <Info size={13} />
          Service Terms Applied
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
    </div>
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
        rounded-xl p-4 flex flex-col justify-between cursor-pointer transition-all border text-left group
        ${active
          ? "bg-nord-1 text-nord-6 border-nord-2 shadow-md"
          : "bg-white text-nord-0 border-nord-4 hover:border-nord-9 shadow-xs"}
      `}
    >
      <span className={`text-[11px] font-semibold uppercase tracking-wider transition-colors ${
        active ? "text-nord-8" : "text-nord-3 group-hover:text-nord-0"
      }`}>
        {label}
      </span>
      <div className="flex items-center justify-between mt-4 w-full">
        <span className={`text-base font-bold tracking-tight ${
          active ? "text-nord-6" : "text-nord-3/60 group-hover:text-nord-2"
        }`}>
          {active ? "Active" : "Off"}
        </span>
        <div className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
          active ? "bg-nord-8 justify-end" : "bg-nord-4 justify-start"
        }`}>
          <div className="w-4 h-4 rounded-full bg-white shadow-xs" />
        </div>
      </div>
    </button>
  );
}
