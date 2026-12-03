// Formato único de % y $ para toda la app (misma regla en privado y público).
export const pct = (v, d = 2) => v === null || v === undefined || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '%'
export const usd = v => v === null || v === undefined || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + '$' + Math.abs(Math.round(v)).toLocaleString('es-AR')
export const usdPlain = v => '$' + Math.round(v || 0).toLocaleString('es-AR')
export const tone = v => v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--text3)'
export const toneBg = v => v > 0 ? 'rgba(34,197,94,.14)' : v < 0 ? 'rgba(239,68,68,.14)' : 'transparent'
