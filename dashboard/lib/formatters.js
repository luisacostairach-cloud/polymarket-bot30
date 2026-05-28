export function formatCurrency(value, decimals = 2) {
  if (value == null) return '—'
  return `$${Number(value).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`
}

export function formatPnL(value) {
  if (value == null) return '—'
  const sign = value >= 0 ? '+' : ''
  return `${sign}$${Math.abs(value).toFixed(2)}`
}

export function formatUptime(seconds) {
  if (!seconds) return '0s'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

export function formatAge(ms) {
  const min = Math.floor(ms / 60000)
  if (min < 60) return `${min}m`
  return `${Math.floor(min / 60)}h ${min % 60}m`
}

export function truncate(str, chars = 8) {
  if (!str) return '—'
  if (str.length <= chars * 2 + 3) return str
  return `${str.slice(0, chars)}…${str.slice(-4)}`
}

export function clampPct(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value))
}
