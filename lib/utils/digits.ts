/**
 * Arabic-Indic (٠-٩) and Persian (۰-۹) digits, and the Arabic decimal and thousands marks, as
 * Western ones. Many Arabic phone keyboards type these, so every number a person types (prices,
 * phone numbers) goes through here before it is checked.
 */
export const toWesternDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
