export { cn } from "cn"

const mnt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })

/** Whole tugrik: 522000 -> "₮522,000" */
export const formatPrice = (amount: number) => `${amount < 0 ? "-" : ""}₮${mnt.format(Math.abs(Math.round(amount)))}`

// Built from numeric parts on purpose: ICU's "mn" data differs between Node and browsers (hydration mismatches).
const fmt = new Intl.DateTimeFormat("en-GB", {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ulaanbaatar",
})
const partsOf = (d: string | Date) => Object.fromEntries(fmt.formatToParts(new Date(d)).map((x) => [x.type, x.value]))

/** "2026-12-06" or an ISO timestamp -> "2026.12.06" (Ulaanbaatar time), the usual Mongolian short form. */
export const formatDate = (d: string | Date) => {
  const p = partsOf(d)
  return `${p.year}.${p.month}.${p.day}`
}
/** -> "12.06" (charts) */
export const formatShortDate = (d: string | Date) => {
  const p = partsOf(d)
  return `${p.month}.${p.day}`
}
/** -> "14:05" (Ulaanbaatar time) */
export const formatTime = (d: string | Date) => {
  const p = partsOf(d)
  return `${p.hour}:${p.minute}`
}
