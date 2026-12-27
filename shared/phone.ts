import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
  type PhoneNumber,
} from "libphonenumber-js/max";

export type { CountryCode };
export const phoneCountries = getCountries();
export const callingCode = (country: CountryCode) => getCountryCallingCode(country);

export function validMobile(parsed: PhoneNumber | undefined): parsed is PhoneNumber {
  if (!parsed?.isValid()) return false;
  const type = parsed.getType();
  return type === undefined || type === "MOBILE" || type === "FIXED_LINE_OR_MOBILE";
}

// Validate against the selected country's numbering plan, including shared calling codes.
export function nationalPhone(value: string, country: CountryCode): string | undefined {
  const input = value.trim();
  if (!input || !/^[\d\s().+-]+$/.test(input)) return undefined;
  const parsed = parsePhoneNumberFromString(input, country);
  if (!validMobile(parsed) || parsed.country !== country) return undefined;
  return parsed.number;
}

// Keep existing Indian accounts keyed by their original 10-digit number.
export function customerPhoneKey(e164: string): string {
  return /^\+91\d{10}$/.test(e164) ? e164.slice(3) : e164;
}

export function displayCustomerPhone(phone: string): string {
  return /^\d{10}$/.test(phone) ? "+91 " + phone : phone;
}
