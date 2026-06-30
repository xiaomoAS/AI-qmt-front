export const fmtCNY = (v: number | null | undefined, decimals = 2): string => {
  if (v == null) return '--'
  if (Math.abs(v) >= 1e8) return `¥${(v / 1e8).toFixed(2)}亿`
  if (Math.abs(v) >= 1e4) return `¥${(v / 1e4).toFixed(2)}万`
  return `¥${v.toFixed(decimals)}`
}

export const fmtPct = (v: number | null | undefined): string => {
  if (v == null) return '--'
  return `${(v * 100).toFixed(2)}%`
}

export const fmtNum = (v: number | null | undefined, decimals = 2): string => {
  if (v == null) return '--'
  return v.toFixed(decimals)
}

export const pnlColor = (v: number | null | undefined): string => {
  if (v == null) return ''
  return v > 0 ? '#4caf50' : v < 0 ? '#f44336' : '#e0e0e0'
}

export const fmtTime = (iso: string | null | undefined): string => {
  if (!iso) return '--'
  return iso.replace('T', ' ').slice(0, 19)
}

export const fmtDate = (iso: string | null | undefined): string => {
  if (!iso) return '--'
  return iso.slice(0, 10)
}