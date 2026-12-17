import { supabase } from './supabase'
import { parseFecha } from './metrics'
import { capitalModel } from './mercados'

// ── OPCIONES (GGAL / BYMA, operadas por InvertirOnline) ───────────────────
// Totalmente separado de las prop firms: otra moneda (ARS), otro instrumento y otra forma de medir.
// P&L bruto = (prima salida − prima entrada) × cantidad de opciones (como las muestra IOL), con signo según la operación:
//   Compra (abrís comprando, cerrás vendiendo) gana si la prima sube; Venta/lanzamiento gana si baja.
// P&L neto = bruto − costos. Lo más exacto: cargar el "monto total" de compra y de venta que muestra IOL;
// los costos de cada punta son la diferencia entre ese monto y cantidad × prima.

export async function fetchOpt(userId) {
  const [t, s] = await Promise.all([
    supabase.from('opt_trades').select('*').eq('user_id', userId),
    supabase.from('opt_settings').select('*').eq('user_id', userId)
  ])
  if (t.error) throw t.error
  return { trades: t.data || [], settings: (s.data && s.data[0]) || { capital: null, lote: 1, comision_pct: 0.242 } }
}
export async function saveOpt(userId, row) {
  const { error } = await supabase.from('opt_trades').upsert({ ...row, user_id: userId })
  if (error) throw error
}
export async function deleteOpt(id) {
  const { error } = await supabase.from('opt_trades').delete().eq('id', id)
  if (error) throw error
}
export async function saveOptSettings(userId, s) {
  const { error } = await supabase.from('opt_settings').upsert({ user_id: userId, capital: s.capital === '' ? null : s.capital, capital_fecha: s.capital_fecha || null, lote: 1, comision_pct: s.comision_pct ?? 0 })
  if (error) throw error
}

export const isOpen = t => t.prima_out === null || t.prima_out === undefined || t.prima_out === ''
export const volumen = (t, lote = 1) => ((+t.prima_in || 0) + (+t.prima_out || 0)) * (+t.lotes || 0) * lote
export const comisionEstimada = (t, lote, pct) => Math.round(volumen(t, lote) * (pct || 0) / 100 * 100) / 100
// Costos reales a partir de los montos de IOL (si se cargaron). null si no hay ninguno.
export function costosDeMontos(t) {
  const q = +t.lotes || 0, a = t.monto_in === '' || t.monto_in == null ? null : +t.monto_in, b = t.monto_out === '' || t.monto_out == null ? null : +t.monto_out
  if (a === null && b === null) return null
  const ci = a === null ? 0 : Math.abs(a - q * (+t.prima_in || 0))
  const co = b === null || t.prima_out === '' || t.prima_out == null ? 0 : Math.abs(q * (+t.prima_out || 0) - b)
  return Math.round((ci + co) * 100) / 100
}
export function calcPnl(t, lote = 1) {
  if (isOpen(t)) return { bruto: null, neto: null, costo: null, retPrima: null }
  const sign = t.operacion === 'Venta' ? -1 : 1
  const bruto = (+t.prima_out - +t.prima_in) * (+t.lotes || 0) * lote * sign
  const neto = bruto - (+t.comision || 0)
  const costo = (+t.prima_in || 0) * (+t.lotes || 0) * lote   // prima pagada (o cobrada si es lanzamiento)
  return { bruto, neto, costo, retPrima: costo > 0 ? neto / costo * 100 : null }
}
// Win / Loss / BE: el usuario puede marcarlo; si no, se deduce del neto (BE si |neto| ≤ 0,2% de la prima).
export function resultOf(t, lote = 1) {
  if (isOpen(t)) return 'Abierta'
  if (t.resultado && t.resultado !== 'Auto') return t.resultado
  const { neto, costo } = calcPnl(t, lote)
  const tol = Math.max(1, (costo || 0) * 0.002)
  return neto > tol ? 'Win' : neto < -tol ? 'Loss' : 'Breakeven'
}

const dkey = f => { const d = parseFecha(f); return d ? d.getTime() : 0 }
// Fecha en que se realizó el resultado: la de salida si la posición se cerró otro día.
export const fechaRes = t => t.fecha_out || t.fecha
export const sortOpt = ts => [...ts].sort((a, b) => (dkey(fechaRes(a)) - dkey(fechaRes(b))) || String(a.hora_in || '').localeCompare(String(b.hora_in || '')) || (a.id - b.id))

export function optStats(trades, lote = 1) {
  const cl = trades.filter(t => !isOpen(t)).map(t => ({ ...t, ...calcPnl(t, lote), res: resultOf(t, lote) }))
  const w = cl.filter(t => t.res === 'Win'), l = cl.filter(t => t.res === 'Loss'), be = cl.filter(t => t.res === 'Breakeven')
  const sum = a => a.reduce((s, t) => s + t.neto, 0)
  const gW = sum(w), gL = Math.abs(sum(l))
  const neto = sum(cl)
  return {
    n: cl.length, w: w.length, l: l.length, be: be.length,
    wr: w.length + l.length ? Math.round(w.length / (w.length + l.length) * 100) : null,
    neto, bruto: cl.reduce((s, t) => s + t.bruto, 0), comisiones: cl.reduce((s, t) => s + (+t.comision || 0), 0),
    avgW: w.length ? gW / w.length : null, avgL: l.length ? -gL / l.length : null,
    pf: gL > 0 ? gW / gL : null, avg: cl.length ? neto / cl.length : null,
    avgRet: cl.filter(t => t.retPrima !== null).length ? cl.reduce((s, t) => s + (t.retPrima || 0), 0) / cl.filter(t => t.retPrima !== null).length : null,
    best: cl.length ? cl.reduce((a, b) => b.neto > a.neto ? b : a) : null,
    worst: cl.length ? cl.reduce((a, b) => b.neto < a.neto ? b : a) : null,
    rows: cl
  }
}

const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
export function optByPeriod(trades, lote, by = 'month') {
  const m = new Map()
  trades.filter(t => !isOpen(t)).forEach(t => {
    const d = parseFecha(fechaRes(t)); if (!d) return
    let k, label
    if (by === 'day') { k = d.getTime(); label = fechaRes(t).slice(0, 5) }
    else if (by === 'week') { const x = new Date(d); x.setDate(d.getDate() - ((d.getDay() + 6) % 7)); k = x.getTime(); label = `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}` }
    else { k = d.getFullYear() * 100 + d.getMonth(); label = `${MES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` }
    const start = by === 'day' ? new Date(d) : by === 'week' ? (() => { const x = new Date(d); x.setDate(d.getDate() - ((d.getDay() + 6) % 7)); x.setHours(0, 0, 0, 0); return x })() : new Date(d.getFullYear(), d.getMonth(), 1)
    if (!m.has(k)) m.set(k, { key: k, label, start, list: [] })
    m.get(k).list.push(t)
  })
  return [...m.values()].sort((a, b) => a.key - b.key).map(p => ({ ...p, end: (() => { const e = new Date(p.start); if (by === 'day') return e; if (by === 'week') { e.setDate(e.getDate() + 6); return e } return new Date(e.getFullYear(), e.getMonth() + 1, 0) })(), ...optStats(p.list, lote) }))
}

export function optCurve(trades, lote) {
  let c = 0
  return [{ x: 'Inicio', neto: 0 }].concat(sortOpt(trades.filter(t => !isOpen(t))).map(t => { c += calcPnl(t, lote).neto; return { x: fechaRes(t).slice(0, 5), neto: Math.round(c) } }))
}

export function optMaxDD(trades, lote) {
  let c = 0, peak = 0, dd = 0
  sortOpt(trades.filter(t => !isOpen(t))).forEach(t => { c += calcPnl(t, lote).neto; peak = Math.max(peak, c); dd = Math.max(dd, peak - c) })
  return dd
}

export const horaBucket = h => {
  const m = /^(\d{1,2})/.exec(h || ''); if (!m) return 'Sin hora'
  const x = +m[1]; return x < 12 ? 'Apertura (antes 12h)' : x < 14 ? '12 a 14h' : x < 16 ? '14 a 16h' : 'Cierre (16h+)'
}
// Ticker BYMA de GGAL: GFG + C (call) / V (put) + strike + mes. Solo se deduce el tipo.
export const tipoFromEspecie = e => { const s = (e || '').toUpperCase().trim(); return /^GFGC/.test(s) ? 'Call' : /^GFGV/.test(s) ? 'Put' : null }

// ── CAPITAL DE LA CUENTA ── (modelo común en mercados.js: saldo a una fecha + depósitos/retiros)
export function optCapital(trades, settings, lote = 1, moves = []) {
  const rows = trades.filter(t => !isOpen(t)).map(t => ({ fecha: fechaRes(t), neto: calcPnl(t, lote).neto }))
  return capitalModel(rows, settings, moves)
}
