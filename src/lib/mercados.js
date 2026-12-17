import { supabase } from './supabase'
import { parseFecha } from './metrics'

// ── Movimientos de dinero (depósitos / retiros) de los mercados propios: opciones, cripto ──
// Sirven para que el % de rentabilidad no confunda un retiro con una pérdida ni un depósito con una ganancia.
export async function fetchMoves(userId, mercado) {
  const { data, error } = await supabase.from('mkt_moves').select('*').eq('user_id', userId).eq('mercado', mercado)
  if (error) throw error
  return data || []
}
export async function saveMove(userId, mv) {
  const { error } = await supabase.from('mkt_moves').upsert({ ...mv, user_id: userId })
  if (error) throw error
}
export async function deleteMove(id) {
  const { error } = await supabase.from('mkt_moves').delete().eq('id', id)
  if (error) throw error
}

const signed = m => (m.tipo === 'Retiro' ? -1 : 1) * (+m.monto || 0)

// rows: [{ fecha, neto }] operaciones cerradas. settings: { capital, capital_fecha } = saldo de la cuenta a esa fecha
// (ya incluye operaciones y movimientos hasta ese día). Devuelve el saldo actual y el saldo al empezar cualquier fecha.
export function capitalModel(rows, settings, moves = []) {
  const ref = +settings?.capital || 0
  if (!ref) return null
  const refD = parseFecha(settings.capital_fecha || '') || new Date()
  const dOf = x => parseFecha(x.fecha)
  const upTo = (list, f, cmp) => list.filter(x => { const d = dOf(x); return d && cmp(d) }).reduce((s, x) => s + f(x), 0)
  const net = r => r.neto, mv = m => signed(m)
  const inicial = ref - upTo(rows, net, d => d <= refD) - upTo(moves, mv, d => d <= refD)
  const all = list => list.reduce((s, x) => s + x, 0)
  const neto = all(rows.map(net)), flujo = all(moves.map(mv))
  const saldo = inicial + neto + flujo
  // Un depósito o retiro del mismo día cuenta antes de operar (se deposita para operar ese día).
  const saldoAl = date => inicial + upTo(rows, net, d => d < date) + upTo(moves, mv, d => d <= date)
  const depositos = all(moves.filter(m => m.tipo !== 'Retiro').map(m => +m.monto || 0))
  const retiros = all(moves.filter(m => m.tipo === 'Retiro').map(m => +m.monto || 0))
  // Rentabilidad total = resultado neto ÷ todo lo que aportaste (capital inicial + depósitos).
  // Es la medida más clara para una cuenta propia: los retiros no la tocan y no se "pierde el 100%"
  // por haber retirado antes las ganancias.
  const aportado = inicial + depositos
  // % de un período = resultado ÷ (saldo al empezar + depósitos hechos dentro del período).
  const depEntre = (from, to) => upTo(moves.filter(m => m.tipo !== 'Retiro'), m => +m.monto || 0, d => d > from && d <= to)
  return {
    ref, refFecha: settings.capital_fecha, inicial, saldo, saldoAl, depositos, retiros, flujo, aportado,
    retTotal: aportado > 0 ? neto / aportado * 100 : null,
    pctDe: (v, from, to) => {
      const b = from ? saldoAl(from) + depEntre(from, to || new Date(8640000000000)) : aportado
      return b > aportado * 0.01 && b > 0 ? v / b * 100 : null
    }
  }
}
