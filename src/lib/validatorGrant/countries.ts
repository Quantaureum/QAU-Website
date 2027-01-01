import countries from "i18n-iso-countries"
import enLocale from "i18n-iso-countries/langs/en.json"
import zhLocale from "i18n-iso-countries/langs/zh.json"

countries.registerLocale(enLocale)
countries.registerLocale(zhLocale)

export interface CountryOption {
  code: string
  name: string
}

export function getCountryList(locale: string): CountryOption[] {
  const lang = locale === "zh" ? "zh" : "en"
  const names = countries.getNames(lang, { select: "official" })
  return Object.entries(names)
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function isValidCountryCode(code: string): boolean {
  return /^[A-Z]{2}$/.test(code) && countries.isValid(code)
}

export function getCountryName(code: string, locale = "en"): string {
  const lang = locale === "zh" ? "zh" : "en"
  return countries.getName(code, lang, { select: "official" }) || code
}
