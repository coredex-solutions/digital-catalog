"use client";

// Settings → Invoices: the business details printed on every invoice (lib/orders/invoice.ts).
// Empty fields fall back to the page's name and the Contact tab's phone, email and address.

import type { ReactNode } from "react";
import { useCopy } from "../../_lib/i18n";
import { invoiceLabel, MAX_VAT_RATE, type InvoiceConfig } from "@/lib/orders/invoice";

const en = {
  heading: "Business details on invoices",
  body: "Every order gets an invoice when you mark it paid or done. You can also issue one from the order. Leave a field empty to use your page name and the Contact tab.",
  legalName: "Legal or company name",
  legalHint: "If it differs from your page name, e.g. “Sofra SARL”.",
  address: "Address",
  phone: "Phone",
  email: "Email",
  taxId: "Tax number",
  taxHint: "Your VAT or Ministry of Finance registration number, if you have one.",
  vatHeading: "VAT",
  vatOn: "My prices include VAT",
  vatRate: "VAT rate (%)",
  vatHint: "In Lebanon VAT is 11%. Invoices show how much of the total is VAT; prices don't change.",
  numbering: "Numbering",
  prefix: "Invoice prefix",
  prefixHint: (example: string) => `Letters and numbers only. Your invoices will read ${example}.`,
  footer: "Note at the bottom",
  footerHint: "Thanks, return policy, or bank details. Up to 500 characters.",
  customerLink: "Customers can open their invoice from their order page",
  customerLinkHint: "They can print it or save it as a PDF. Their invoice shows their name and area, never their phone number or street.",
};
const ar: typeof en = {
  heading: "بيانات النشاط على الفواتير",
  body: "كل طلب تصدر له فاتورة عندما تجعله مدفوعاً أو منتهياً، ويمكنك أيضاً إصدارها من الطلب. اترك أي حقل فارغاً لاستخدام اسم صفحتك وبيانات قسم التواصل.",
  legalName: "الاسم القانوني أو اسم الشركة",
  legalHint: "إن كان مختلفاً عن اسم صفحتك، مثل «سفرة ش.م.م».",
  address: "العنوان",
  phone: "الهاتف",
  email: "البريد الإلكتروني",
  taxId: "الرقم الضريبي",
  taxHint: "رقم التسجيل في الضريبة على القيمة المضافة أو في وزارة المالية، إن وُجد.",
  vatHeading: "الضريبة على القيمة المضافة",
  vatOn: "أسعاري تشمل الضريبة على القيمة المضافة",
  vatRate: "نسبة الضريبة (%)",
  vatHint: "في لبنان النسبة 11%. تُظهر الفواتير قيمة الضريبة ضمن المجموع، ولا تتغيّر الأسعار.",
  numbering: "الترقيم",
  prefix: "بادئة الفاتورة",
  prefixHint: (example) => `أحرف لاتينية وأرقام فقط. ستظهر فواتيرك هكذا: ${example}.`,
  footer: "ملاحظة أسفل الفاتورة",
  footerHint: "شكر، سياسة الإرجاع، أو بيانات الحساب المصرفي. حتى 500 حرف.",
  customerLink: "يستطيع الزبائن فتح فاتورتهم من صفحة طلبهم",
  customerLinkHint: "يمكنهم طباعتها أو حفظها كملف PDF. تُظهر فاتورتهم الاسم والمنطقة فقط، من دون رقم الهاتف أو الشارع.",
};

const inputClass =
  "w-full px-5 py-3.5 bg-ui-bg border border-ui-input rounded-control text-ui-ink font-medium focus:outline-none focus:border-ui-primary transition-all text-sm";
const labelClass = "text-xs font-semibold text-ui-muted ms-2 block";

export function InvoiceSettingsCard({
  value,
  onChange,
  disabled,
  saveButton,
}: {
  value: InvoiceConfig;
  onChange: (next: InvoiceConfig) => void;
  disabled: boolean;
  saveButton: ReactNode;
}) {
  const t = useCopy({ en, ar });
  const set = <K extends keyof InvoiceConfig>(key: K, next: InvoiceConfig[K]) => onChange({ ...value, [key]: next });
  const text = (key: "legal_name" | "phone" | "email" | "tax_id", label: string, hint?: string, extra?: Record<string, string>) => (
    <div className="space-y-2">
      <label htmlFor={`invoice-${key}`} className={labelClass}>{label}</label>
      <input
        id={`invoice-${key}`}
        type="text"
        value={value[key]}
        disabled={disabled}
        onChange={(e) => set(key, e.target.value)}
        aria-describedby={hint ? `invoice-${key}-hint` : undefined}
        className={inputClass}
        {...extra}
      />
      {hint && <p id={`invoice-${key}-hint`} className="text-xs text-ui-muted ms-2">{hint}</p>}
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="glass-card p-5 sm:p-8 lg:p-10 space-y-6">
        <div>
          <h3 className="text-sm font-semibold text-ui-heading">{t.heading}</h3>
          <p className="mt-2 text-sm text-ui-muted leading-relaxed">{t.body}</p>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          {text("legal_name", t.legalName, t.legalHint, { autoComplete: "organization" })}
          {text("tax_id", t.taxId, t.taxHint, { dir: "ltr", autoComplete: "off", spellCheck: "false" })}
          {text("phone", t.phone, undefined, { dir: "ltr", type: "tel", inputMode: "tel", autoComplete: "tel" })}
          {text("email", t.email, undefined, { dir: "ltr", type: "email", inputMode: "email", autoComplete: "email" })}
        </div>
        <div className="space-y-2">
          <label htmlFor="invoice-address" className={labelClass}>{t.address}</label>
          <textarea
            id="invoice-address"
            rows={2}
            value={value.address}
            disabled={disabled}
            onChange={(e) => set("address", e.target.value)}
            autoComplete="street-address"
            className={inputClass}
          />
        </div>
      </div>

      <div className="glass-card p-5 sm:p-8 lg:p-10 space-y-6">
        <h3 className="text-sm font-semibold text-ui-heading">{t.vatHeading}</h3>
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[rgb(var(--ui-primary))]"
            checked={value.vat_rate > 0}
            disabled={disabled}
            onChange={(e) => set("vat_rate", e.target.checked ? 11 : 0)}
          />
          {t.vatOn}
        </label>
        {value.vat_rate > 0 && (
          <div className="space-y-2 max-w-xs">
            <label htmlFor="invoice-vat" className={labelClass}>{t.vatRate}</label>
            <input
              id="invoice-vat"
              type="text"
              inputMode="decimal"
              dir="ltr"
              value={String(value.vat_rate)}
              disabled={disabled}
              onChange={(e) => {
                const rate = Number(e.target.value.replace(",", "."));
                if (Number.isFinite(rate) && rate >= 0 && rate <= MAX_VAT_RATE) set("vat_rate", rate);
              }}
              aria-describedby="invoice-vat-hint"
              className={inputClass}
            />
            <p id="invoice-vat-hint" className="text-xs text-ui-muted ms-2">{t.vatHint}</p>
          </div>
        )}
      </div>

      <div className="glass-card p-5 sm:p-8 lg:p-10 space-y-6">
        <h3 className="text-sm font-semibold text-ui-heading">{t.numbering}</h3>
        <div className="space-y-2 max-w-xs">
          <label htmlFor="invoice-prefix" className={labelClass}>{t.prefix}</label>
          <input
            id="invoice-prefix"
            type="text"
            dir="ltr"
            maxLength={8}
            autoComplete="off"
            spellCheck={false}
            value={value.prefix}
            disabled={disabled}
            onChange={(e) => set("prefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            aria-describedby="invoice-prefix-hint"
            className={`${inputClass} font-mono`}
          />
          <p id="invoice-prefix-hint" className="text-xs text-ui-muted ms-2">
            {t.prefixHint(invoiceLabel(value.prefix, 1))}
          </p>
        </div>
        <div className="space-y-2">
          <label htmlFor="invoice-footer" className={labelClass}>{t.footer}</label>
          <textarea
            id="invoice-footer"
            rows={3}
            maxLength={500}
            value={value.footer}
            disabled={disabled}
            onChange={(e) => set("footer", e.target.value)}
            aria-describedby="invoice-footer-hint"
            className={inputClass}
          />
          <p id="invoice-footer-hint" className="text-xs text-ui-muted ms-2">{t.footerHint}</p>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--ui-primary))]"
            checked={value.customer_link}
            disabled={disabled}
            onChange={(e) => set("customer_link", e.target.checked)}
          />
          <span>
            <span className="font-medium">{t.customerLink}</span>
            <span className="mt-1 block text-xs text-ui-muted">{t.customerLinkHint}</span>
          </span>
        </label>
        <div className="pt-6 border-t border-ui-line">{saveButton}</div>
      </div>
    </div>
  );
}
