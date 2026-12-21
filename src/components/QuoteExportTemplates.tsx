import { forwardRef } from "react";
import { Truck, MapPin, Phone, Coins, Calendar, CheckCircle2 } from "lucide-react";

export interface ExportPricingItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  unitRate: number;
  isDiscount?: boolean;
  description: string;
  total: number;
}

export interface QuoteExportData {
  totalKm: number;
  activeServices: string[];
  pricingItems: ExportPricingItem[];
  subtotal: number;
  gst: number;
  standardTotal: number;
  cashDiscountPercent: number;
  cashNetTotal: number;
  cashBreakdownNote: string;
  issueDate: string;
  validUntil: string;
  quoteNumber: string;
}

/**
 * Clean, customer-facing Quote Card PNG template.
 * Removes all interactive toggle buttons and export controls while preserving
 * the Nord styling, King Tilt and Tow branding, and phone number.
 */
export const QuoteCardExport = forwardRef<HTMLDivElement, { data: QuoteExportData }>(
  ({ data }, ref) => {
    return (
      <div
        ref={ref}
        style={{ width: "1060px" }}
        className="bg-[#E5E9F0] p-6 font-sans text-[#2E3440]"
      >
        <div className="w-full bg-[#ECEFF4] rounded-2xl border border-[#D8DEE9] shadow-[0_20px_50px_-15px_rgba(46,52,64,0.18)] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-10 py-7 bg-[#2E3440] text-[#ECEFF4] flex items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#88C0D0]/15 border border-[#88C0D0]/30 flex items-center justify-center shrink-0">
                <Truck size={24} className="text-[#88C0D0]" />
              </div>
              <div>
                <p className="text-[11px] font-medium tracking-[0.18em] uppercase text-[#D8DEE9]/70">
                  Official Towing Quote · {data.quoteNumber}
                </p>
                <h2 className="text-3xl font-extrabold tracking-tight leading-tight text-[#ECEFF4]">
                  King Tilt <span className="text-[#88C0D0]">and Tow</span>
                </h2>
              </div>
            </div>
            <div className="text-right">
              <div className="inline-flex items-center gap-2 text-lg font-extrabold font-mono text-[#88C0D0] tracking-wide mb-1">
                <Phone size={16} className="text-[#88C0D0]" />
                0401 888 869
              </div>
              <p className="text-xs font-semibold text-[#D8DEE9]/80 tracking-wide">
                Hino 500 FD 1124 · Unit M144
              </p>
            </div>
          </div>

          {/* Clean Summary Strip (No Interactive Toggles) */}
          <div className="px-10 py-5 bg-[#E5E9F0]/70 border-b border-[#D8DEE9] flex items-center justify-between gap-6">
            <div className="bg-white rounded-xl border border-[#D8DEE9] px-5 py-3.5 flex items-center gap-5 shrink-0">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4C566A] flex items-center gap-1 mb-0.5">
                  <MapPin size={11} className="text-[#5E81AC]" /> Total Distance
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold font-mono text-[#2E3440] tabular-nums">
                    {data.totalKm}
                  </span>
                  <span className="text-xs font-bold uppercase text-[#4C566A]">KM</span>
                </div>
              </div>
              <div className="h-9 w-px bg-[#D8DEE9]" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4C566A] flex items-center gap-1 mb-0.5">
                  <Calendar size={11} className="text-[#5E81AC]" /> Quote Date
                </p>
                <p className="text-sm font-bold font-mono text-[#2E3440]">{data.issueDate}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {data.activeServices.length > 0 ? (
                data.activeServices.map((service) => (
                  <span
                    key={service}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3B4252] text-[#ECEFF4] text-xs font-semibold tracking-wide"
                  >
                    <CheckCircle2 size={13} className="text-[#88C0D0]" />
                    {service}
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#D8DEE9] text-[#4C566A] text-xs font-semibold">
                  Standard Tilt-Tray Service
                </span>
              )}
            </div>
          </div>

          {/* Itemized Table */}
          <div className="bg-white">
            <div className="grid grid-cols-[1.8fr_0.6fr_0.85fr_0.95fr_2.45fr_0.95fr] bg-[#E5E9F0]/60 text-[11px] font-semibold text-[#4C566A] py-3.5 px-10 border-b border-[#D8DEE9] uppercase tracking-wider">
              <div>Service Item</div>
              <div className="text-center">Qty</div>
              <div className="text-center">Unit</div>
              <div className="text-right">Rate</div>
              <div className="pl-8">Description</div>
              <div className="text-right">Total</div>
            </div>
            <div className="divide-y divide-[#D8DEE9]/60">
              {data.pricingItems.map((item) => (
                <div
                  key={item.id}
                  className={`grid grid-cols-[1.8fr_0.6fr_0.85fr_0.95fr_2.45fr_0.95fr] py-4 px-10 items-center ${
                    item.isDiscount ? "bg-[#A3BE8C]/15" : "bg-white"
                  }`}
                >
                  <div
                    className={`font-semibold text-[15px] tracking-tight ${
                      item.isDiscount ? "text-[#435935]" : "text-[#2E3440]"
                    }`}
                  >
                    {item.name}
                  </div>
                  <div className="text-center font-mono text-[15px] font-semibold text-[#3B4252] tabular-nums">
                    {item.quantity}
                  </div>
                  <div className="text-center">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-mono font-medium ${
                        item.isDiscount
                          ? "bg-[#A3BE8C]/25 text-[#435935]"
                          : "bg-[#E5E9F0] text-[#4C566A]"
                      }`}
                    >
                      × {item.unit}
                    </span>
                  </div>
                  <div className="text-right font-mono text-[15px] font-semibold text-[#2E3440] tabular-nums">
                    <span className="text-xs text-[#4C566A] mr-0.5">
                      {item.isDiscount ? "-$" : "$"}
                    </span>
                    {item.unitRate.toFixed(2)}
                  </div>
                  <div className="pl-8 text-sm font-sans text-[#4C566A]">
                    {item.description}
                  </div>
                  <div
                    className={`text-right font-mono font-bold text-base tabular-nums ${
                      item.isDiscount ? "text-[#435935]" : "text-[#2E3440]"
                    }`}
                  >
                    {item.total < 0 ? "- " : ""}${Math.abs(item.total).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Full-Width 3-Column Footer (Export Button Removed) */}
          <div className="border-t border-[#D8DEE9] grid grid-cols-[1fr_1.2fr_1.8fr]">
            <div className="p-6 flex flex-col justify-center bg-[#ECEFF4] space-y-3 border-r border-[#D8DEE9]">
              <div className="flex justify-between items-baseline border-b border-[#D8DEE9] pb-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4C566A]">Subtotal</p>
                <p className="text-lg font-mono font-bold text-[#2E3440] tabular-nums">
                  ${data.subtotal.toFixed(2)}
                </p>
              </div>
              <div className="flex justify-between items-baseline">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4C566A]">GST (10%)</p>
                <p className="text-lg font-mono font-bold text-[#2E3440] tabular-nums">
                  ${data.gst.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="p-6 flex flex-col justify-center bg-[#2E3440] text-[#ECEFF4] border-r border-[#3B4252]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#88C0D0] mb-1.5">
                Total Amount (Incl. GST)
              </span>
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-mono text-[#D8DEE9]/60">$</span>
                <span className="text-4xl font-extrabold font-mono tracking-tight leading-none tabular-nums text-[#ECEFF4]">
                  {data.standardTotal.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="p-6 flex flex-col justify-center bg-gradient-to-br from-[#2B3B34] to-[#23302B] text-[#ECEFF4]">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Coins size={14} className="text-[#A3BE8C] shrink-0" />
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#A3BE8C]">
                    Cash Incentive Discount
                  </span>
                </div>
                <span className="bg-white/10 rounded-lg border border-white/15 px-2.5 py-0.5 text-xs font-mono font-bold text-[#A3BE8C]">
                  {data.cashDiscountPercent}% OFF
                </span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-xl font-mono text-[#A3BE8C]/80">$</span>
                <span className="text-5xl font-extrabold font-mono text-[#ECEFF4] tracking-tight leading-none tabular-nums">
                  {data.cashNetTotal.toFixed(2)}
                </span>
              </div>
              <p className="text-[11px] font-mono text-[#D8DEE9]/80 mt-2 leading-snug">
                {data.cashBreakdownNote}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between px-2 text-[11px] font-medium text-[#4C566A]">
          <span>King Tilt and Tow · Call 0401 888 869</span>
          <span>Valid until {data.validUntil} · All prices in AUD (Incl. GST where stated)</span>
        </div>
      </div>
    );
  }
);

QuoteCardExport.displayName = "QuoteCardExport";

/**
 * Formal A4 Quote Invoice template (794x1123px at 96dpi) for both PNG and PDF export.
 */
export const FormalInvoiceExport = forwardRef<HTMLDivElement, { data: QuoteExportData }>(
  ({ data }, ref) => {
    return (
      <div
        ref={ref}
        style={{ width: "794px", minHeight: "1123px" }}
        className="bg-white text-[#2E3440] font-sans p-12 flex flex-col justify-between"
      >
        <div>
          {/* Top Branding + QUOTE Header */}
          <div className="flex items-start justify-between gap-8 pb-8 border-b border-[#D8DEE9]">
            {/* Brand Emblem Square (inspired by reference invoice) */}
            <div className="w-44 h-44 rounded-2xl bg-[#2E3440] text-[#ECEFF4] flex flex-col items-center justify-center p-5 text-center shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-[#88C0D0]/15 border border-[#88C0D0]/30 flex items-center justify-center mb-3">
                <Truck size={30} className="text-[#88C0D0]" />
              </div>
              <p className="text-sm font-extrabold uppercase tracking-wider leading-tight text-white">
                King Tilt &amp; Tow
              </p>
              <p className="text-[11px] font-mono text-[#88C0D0] mt-1 font-semibold">
                0401 888 869
              </p>
            </div>

            {/* Right Business Info & Quote Title */}
            <div className="text-right flex flex-col items-end">
              <h1 className="text-4xl font-light tracking-[0.14em] uppercase text-[#2E3440] mb-3">
                QUOTE
              </h1>
              <p className="text-sm font-bold text-[#2E3440]">King Tilt and Tow</p>
              <p className="text-xs text-[#4C566A] mt-0.5">Brisbane, Queensland, Australia</p>
              <p className="text-xs font-mono font-semibold text-[#2E3440] mt-1">
                Ph: 0401 888 869
              </p>
              <p className="text-xs text-[#4C566A] mt-0.5">Fleet: Hino 500 FD 1124 · Unit M144</p>
            </div>
          </div>

          {/* Quote Metadata Row */}
          <div className="grid grid-cols-2 gap-8 py-7">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#4C566A] mb-1.5">
                Prepared For
              </p>
              <p className="text-sm font-bold text-[#2E3440]">Valued Customer</p>
              <p className="text-xs text-[#4C566A] mt-1">
                Tilt-Tray Towing &amp; Vehicle Transport
              </p>
              {data.activeServices.length > 0 && (
                <p className="text-xs text-[#4C566A] mt-1">
                  Included Options: {data.activeServices.join(", ")}
                </p>
              )}
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#4C566A]">Quote No.:</span>
                <span className="font-mono font-bold text-[#2E3440]">{data.quoteNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4C566A]">Issue Date:</span>
                <span className="font-mono font-bold text-[#2E3440]">{data.issueDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4C566A]">Valid Until:</span>
                <span className="font-mono font-bold text-[#2E3440]">{data.validUntil}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#E5E9F0]">
                <span className="text-[#4C566A]">Total Distance:</span>
                <span className="font-mono font-bold text-[#2E3440]">{data.totalKm} km</span>
              </div>
            </div>
          </div>

          {/* Formal Itemized Table */}
          <div className="mt-2">
            <div className="grid grid-cols-[2.6fr_0.55fr_0.85fr_0.95fr_1fr] bg-[#4C566A] text-white text-[10px] font-bold uppercase tracking-wider py-3 px-4 rounded-t-md">
              <div>Description</div>
              <div className="text-center">Qty</div>
              <div className="text-center">Unit</div>
              <div className="text-right">Unit Rate (AUD)</div>
              <div className="text-right">Amount (AUD)</div>
            </div>

            <div className="divide-y divide-[#E5E9F0] border-x border-b border-[#E5E9F0] rounded-b-md">
              {data.pricingItems.map((item) => (
                <div
                  key={item.id}
                  className={`grid grid-cols-[2.6fr_0.55fr_0.85fr_0.95fr_1fr] py-3.5 px-4 items-center text-xs ${
                    item.isDiscount ? "bg-[#A3BE8C]/10" : "bg-white"
                  }`}
                >
                  <div className="pr-3">
                    <p className={`font-bold ${item.isDiscount ? "text-[#435935]" : "text-[#2E3440]"}`}>
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[#4C566A] mt-0.5">{item.description}</p>
                  </div>
                  <div className="text-center font-mono font-semibold text-[#2E3440] tabular-nums">
                    {item.quantity}
                  </div>
                  <div className="text-center font-mono text-[11px] text-[#4C566A]">
                    {item.unit}
                  </div>
                  <div className="text-right font-mono font-semibold text-[#2E3440] tabular-nums">
                    {item.isDiscount ? "-" : ""}${item.unitRate.toFixed(2)}
                  </div>
                  <div
                    className={`text-right font-mono font-bold tabular-nums ${
                      item.isDiscount ? "text-[#435935]" : "text-[#2E3440]"
                    }`}
                  >
                    {item.total < 0 ? "- " : ""}${Math.abs(item.total).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right-Aligned Totals Block */}
          <div className="mt-6 flex justify-end">
            <div className="w-[360px] space-y-2 text-xs">
              <div className="flex justify-between py-1">
                <span className="text-[#4C566A] font-medium">Subtotal (Ex. GST):</span>
                <span className="font-mono font-bold text-[#2E3440] tabular-nums">
                  ${data.subtotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#4C566A] font-medium">GST (10%):</span>
                <span className="font-mono font-bold text-[#2E3440] tabular-nums">
                  ${data.gst.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-3 mt-2 border-t-2 border-[#2E3440]">
                <span className="text-sm font-extrabold uppercase tracking-wide text-[#2E3440]">
                  TOTAL DUE (AUD)
                </span>
                <span className="text-2xl font-extrabold font-mono text-[#2E3440] tabular-nums">
                  ${data.standardTotal.toFixed(2)}
                </span>
              </div>

              {/* Cash Incentive Option Box */}
              <div className="mt-4 rounded-xl bg-[#2B3B34] text-[#ECEFF4] p-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#A3BE8C]">
                    Cash Incentive Option ({data.cashDiscountPercent}% Off)
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-[#D8DEE9]/80">Total if paying by cash:</span>
                  <span className="text-2xl font-extrabold font-mono text-white tabular-nums">
                    ${data.cashNetTotal.toFixed(2)}
                  </span>
                </div>
                <p className="text-[10px] font-mono text-[#D8DEE9]/75 mt-1.5 leading-snug">
                  {data.cashBreakdownNote}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Signature & Footer */}
        <div className="pt-10 mt-10 border-t border-[#E5E9F0] flex items-end justify-between">
          <div className="text-[11px] text-[#4C566A] space-y-1 max-w-sm">
            <p className="font-semibold text-[#2E3440]">Terms &amp; Notes</p>
            <p>
              Quote valid for 14 days from issue date. Final price subject to site access and actual
              towing distance. For bookings or enquiries, call <strong className="text-[#2E3440]">0401 888 869</strong>.
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-semibold text-[#4C566A] mb-2">Issued by:</p>
            <p className="text-xl font-extrabold tracking-tight text-[#2E3440]">
              King Tilt <span className="text-[#5E81AC]">and Tow</span>
            </p>
            <p className="text-xs font-mono text-[#4C566A] mt-0.5">0401 888 869</p>
          </div>
        </div>
      </div>
    );
  }
);

FormalInvoiceExport.displayName = "FormalInvoiceExport";
