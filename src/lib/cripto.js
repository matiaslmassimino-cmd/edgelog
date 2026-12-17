import { supabase } from './supabase'
import { parseFecha } from './metrics'
import { capitalModel } from './mercados'

// ── CRIPTO (BTC y otros pares) ─────────────────────────────────────────────
// P&L = (salida − entrada) × cantidad (Long) o (entrada − salida) × cantidad (Short), menos fees.
// El apalancamiento NO cambia el P&L para una cantidad dada: cambia el margen que inmovilizás (nocional ÷ apalancamiento).
// Si cargás el stop, se calcula también el R (resultado ÷ lo que arriesgabas hasta el stop).

export async function fetchCrypto(userId) {
  const [t, s] = await Promise.all([
    supabase.from('crypto_trades').select('*').eq('user_id', userId),
    supabase.from('crypto_settings').select('*').eq('user_id', userId)
  ])
  if (t.error) throw t.error
  return { trades: t.data || [], settings: (s.data && s.data[0]) || { capital: null, capital_fecha: null, moneda: 'USDT', fee_pct: 0.1 } }
}
export async function saveCrypto(userId, row) { const { error } = await supabase.from('crypto_trades').upsert({ ...row, user_id: userId }); if (error) throw error }
export async function deleteCrypto(id) { const { error } = await supabase.from('crypto_trades').delete().eq('id', id); if (error) throw error }
export async function saveCryptoSettings(userId, s) {
  const { error } = await supabase.from('crypto_settings').upsert({ user_id: userId, capital: s.capital === '' ? null : +s.capital, capital_fecha: s.capital_fecha || null, moneda: s.moneda || 'USDT', fee_pct: +s.fee_pct || 0 })
  if (error) throw error
}

// Salidas parciales: [{ precio, cantidad }]. Si existen, el P&L se calcula salida por salida y precio_out es el promedio.
export const salidasOf = t => { const s = typeof t.salidas === 'string' ? (() => { try { return JSON.parse(t.salidas) } catch { return null } })() : t.salidas; return Array.isArray(s) ? s.filter(x => +x.precio > 0 && +x.cantidad > 0) : [] }
export const precioPromedio = sal => { const q = sal.reduce((a, x) => a + +x.cantidad, 0); return q ? sal.reduce((a, x) => a + +x.precio * +x.cantidad, 0) / q : null }
export const cIsOpen = t => t.precio_out === null || t.precio_out === undefined || t.precio_out === ''
export const feeEstimado = (t, pct) => Math.round(((+t.precio_in || 0) + (+t.precio_out || 0)) * (+t.cantidad || 0) * (pct || 0) / 100 * 100) / 100
export function cPnl(t) {
  const q = +t.cantidad || 0, pi = +t.precio_in || 0, lev = +t.apalancamiento || 1
  const nocional = q * pi, margen = nocional / lev
  const riesgo = t.stop !== null && t.stop !== undefined && t.stop !== '' ? Math.abs(pi - +t.stop) * q : null
  if (cIsOpen(t)) return { bruto: null, neto: null, nocional, margen, riesgo, r: null, retMargen: null }
  const dir = t.direccion === 'Short' ? -1 : 1
  const sal = salidasOf(t)
  const bruto = sal.length ? sal.reduce((a, x) => a + (+x.precio - pi) * +x.cantidad * dir, 0) : (+t.precio_out - pi) * q * dir
  const neto = bruto - (+t.fees || 0)
  return { bruto, neto, nocional, margen, riesgo, r: riesgo ? neto / riesgo : null, retMargen: margen > 0 ? neto / margen * 100 : null, movPct: pi ? (+t.precio_out / pi - 1) * 100 * dir : null }
}
export function cResult(t) {
  if (cIsOpen(t)) return 'Abierta'
  if (t.resultado && t.resultado !== 'Auto') return t.resultado
  const { neto, nocional } = cPnl(t)
  const tol = Math.max(0.01, nocional * 0.0005)
  return neto > tol ? 'Win' : neto < -tol ? 'Loss' : 'Breakeven'
}
export function cStats(trades) {
  const cl = trades.filter(t => !cIsOpen(t)).map(t => ({ ...t, ...cPnl(t), res: cResult(t) }))
  const w = cl.filter(t => t.res === 'Win'), l = cl.filter(t => t.res === 'Loss'), be = cl.filter(t => t.res === 'Breakeven')
  const sum = a => a.reduce((s, t) => s + t.neto, 0), gW = sum(w), gL = Math.abs(sum(l))
  const withR = cl.filter(t => t.r !== null)
  return {
    n: cl.length, w: w.length, l: l.length, be: be.length,
    wr: w.length + l.length ? Math.round(w.length / (w.length + l.length) * 100) : null,
    neto: sum(cl), fees: cl.reduce((s, t) => s + (+t.fees || 0), 0),
    avgW: w.length ? gW / w.length : null, avgL: l.length ? -gL / l.length : null, pf: gL > 0 ? gW / gL : null,
    rSum: withR.reduce((s, t) => s + t.r, 0), nR: withR.length, avgR: withR.length ? withR.reduce((s, t) => s + t.r, 0) / withR.length : null,
    rows: cl
  }
}
const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
export function cByPeriod(trades, by = 'month') {
  const m = new Map()
  trades.filter(t => !cIsOpen(t)).forEach(t => {
    const d = parseFecha(t.fecha); if (!d) return
    let k, label, start
    if (by === 'day') { k = d.getTime(); label = t.fecha.slice(0, 5); start = d }
    else if (by === 'week') { const x = new Date(d); x.setDate(d.getDate() - ((d.getDay() + 6) % 7)); x.setHours(0, 0, 0, 0); k = x.getTime(); label = `Semana ${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`; start = x }
    else { k = d.getFullYear() * 100 + d.getMonth(); label = `${MES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`; start = new Date(d.getFullYear(), d.getMonth(), 1) }
    if (!m.has(k)) m.set(k, { key: k, label, start, list: [] })
    m.get(k).list.push(t)
  })
  return [...m.values()].sort((a, b) => a.key - b.key).map(p => ({ ...p, end: (() => { const e = new Date(p.start); if (by === 'day') return e; if (by === 'week') { e.setDate(e.getDate() + 6); return e } return new Date(e.getFullYear(), e.getMonth() + 1, 0) })(), ...cStats(p.list) }))
}
const dk = f => (parseFecha(f) || new Date(0)).getTime()
export const cSort = ts => [...ts].sort((a, b) => (dk(a.fecha) - dk(b.fecha)) || String(a.hora_in || '').localeCompare(String(b.hora_in || '')) || (a.id - b.id))
export function cCurve(trades) { let c = 0; return [{ x: 'Inicio', neto: 0 }].concat(cSort(trades.filter(t => !cIsOpen(t))).map(t => { c += cPnl(t).neto; return { x: t.fecha.slice(0, 5), neto: +c.toFixed(2) } })) }
export function cMaxDD(trades) { let c = 0, p = 0, dd = 0; cSort(trades.filter(t => !cIsOpen(t))).forEach(t => { c += cPnl(t).neto; p = Math.max(p, c); dd = Math.max(dd, p - c) }); return dd }
export function cCapital(trades, settings, moves = []) {
  return capitalModel(trades.filter(t => !cIsOpen(t)).map(t => ({ fecha: t.fecha, neto: cPnl(t).neto })), settings, moves)
}
