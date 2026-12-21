import { useState } from 'react'
import { groupStats, calcSetups, parseFecha, riskOf, fmtR } from '../lib/metrics'
import { tone } from '../components/Pct'

// Qué condiciones rinden y cuáles no. Se mide en "R" (resultado ÷ riesgo) porque compara trades de distinto
// riesgo en la misma escala; se muestra también como "% por trade arriesgando 1%" (que es el mismo número).
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const riskBand = r => r <= 0 ? 'Sin dato' : r <= 1 ? 'Hasta 1%' : r <= 1.5 ? '1,1% – 1,5%' : r <= 2 ? '1,6% – 2%' : 'Más de 2%'

function Table({ title, rows, note }) {
  const max = Math.max(0.01, ...rows.map(r => Math.abs(r.avgR || 0)))
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="card-title">{title}</div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 520 }}>
          <thead><tr style={{ fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.08em' }}>
            <th style={{ textAlign: 'left', padding: '6px 8px' }}></th><th style={{ textAlign: 'right', padding: '6px 8px' }}>Trades</th><th style={{ textAlign: 'right', padding: '6px 8px' }}>Win rate</th>
            <th style={{ textAlign: 'left', padding: '6px 8px', width: '38%' }}>Por trade (a 1% de riesgo)</th><th style={{ textAlign: 'right', padding: '6px 8px' }}>Total</th>
          </tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.key} style={{ borderTop: '1px solid var(--border)', opacity: r.n < 8 ? 0.55 : 1 }}>
              <td style={{ padding: '8px', color: 'var(--text)' }}>{r.key}</td>
              <td style={{ padding: '8px', textAlign: 'right' }}>{r.n}</td>
              <td style={{ padding: '8px', textAlign: 'right' }}>{r.wr ?? '—'}%</td>
              <td style={{ padding: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1, height: 8, background: 'var(--bg3)', borderRadius: 4, position: 'relative' }}>
                    <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: `${Math.abs(r.avgR || 0) / max * 50}%`, transform: (r.avgR || 0) < 0 ? 'translateX(-100%)' : 'none', background: (r.avgR || 0) >= 0 ? 'var(--green)' : 'var(--red)', borderRadius: 4 }} />
                  </div>
                  <b style={{ color: tone(r.avgR), minWidth: 58, textAlign: 'right' }}>{r.avgR !== null ? ((r.avgR > 0 ? '+' : '') + r.avgR.toFixed(2) + '%') : '—'}</b>
                </div>
              </td>
              <td style={{ padding: '8px', textAlign: 'right', color: tone(r.rSum) }}>{fmtR(r.rSum, 1)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 8, lineHeight: 1.5 }}>{note || 'Filas con menos de 8 trades se muestran atenuadas: muestra chica, no sacar conclusiones.'}</div>
    </div>
  )
}

export default function OperativaPage({ ctx }) {
  const { trades, accounts } = ctx
  const [scope, setScope] = useState('all')
  const fundedIds = new Set(accounts.filter(a => a.type === 'funded').map(a => String(a.id)))
  const ts = scope === 'personal' ? (ctx.personalTrades || []) : scope === 'funded' ? trades.filter(t => fundedIds.has(String(t.cid))) : scope === 'challenge' ? trades.filter(t => !fundedIds.has(String(t.cid))) : trades
  const order = (rows, keys) => keys.map(k => rows.find(r => r.key === k)).filter(Boolean)

  // Nº de setup dentro del día (1º, 2º, 3º o más), con cada trade etiquetado por el orden de su setup.
  const nth = new Map(), cnt = {}
  calcSetups(ts).forEach(g => { cnt[g.fecha] = (cnt[g.fecha] || 0) + 1; g.trades.forEach(t => nth.set(t.id, Math.min(cnt[g.fecha], 3))) })

  const plan = order(groupStats(ts, t => t.plan || 'Sin dato'), ['100% exacto', 'Parcialmente', 'No cumplía', 'Sin dato'])
  const nthRows = order(groupStats(ts, t => ['', '1º setup del día', '2º setup del día', '3º o más'][nth.get(t.id) || 1]), ['1º setup del día', '2º setup del día', '3º o más'])
  const dir = order(groupStats(ts, t => t.direccion === 'Compra' ? 'Compra' : t.direccion === 'Venta' ? 'Venta' : 'Sin dato'), ['Compra', 'Venta', 'Sin dato'])
  const risk = order(groupStats(ts, t => riskBand(riskOf(t))), ['Hasta 1%', '1,1% – 1,5%', '1,6% – 2%', 'Más de 2%', 'Sin dato'])
  const emo = groupStats(ts, t => (t.emo && t.emo !== '—') ? t.emo : 'Sin dato').sort((a, b) => b.n - a.n)
  const entrada = groupStats(ts, t => t.entrada || 'Sin dato').sort((a, b) => b.n - a.n)
  const sob = groupStats(ts, t => (t.sob && t.sob !== '—') ? t.sob : 'Sin dato').sort((a, b) => b.n - a.n)
  const dia = order(groupStats(ts, t => { const d = parseFecha(t.fecha); return d ? DIAS[d.getDay()] : 'Sin dato' }), ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'])

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Operativa y disciplina</div>
        <div className="page-sub">Qué condiciones te hacen ganar y cuáles te hacen perder. "Por trade" = cuánto ganás o perdés en promedio por operación si arriesgás 1% de la cuenta.</div>
      </div>
      <div className="chip-group" style={{ marginBottom: 12 }}>
        {[['all', 'Prop firms'], ['funded', 'Fondeadas'], ['challenge', 'Challenges'], ['personal', 'Capital propio']].map(([v, l]) => (
          <button key={v} className={`chip ${scope === v ? 'active-blue' : ''}`} onClick={() => setScope(v)}>{l}</button>
        ))}
      </div>
      <Table title="Según el plan" rows={plan} note="Los primeros meses el plan se etiquetó a mano después del trade, así que la diferencia puede estar exagerada. Los trades nuevos usan el checklist del Diario." />
      <Table title="Según el orden del setup en el día" rows={nthRows} />
      <Table title="Según el riesgo usado" rows={risk} />
      <Table title="Según la dirección" rows={dir} />
      <Table title="Según el día de la semana" rows={dia} />
      <Table title="Según el estado emocional" rows={emo} />
      <Table title="¿Sobreoperé?" rows={sob} />
      <Table title="Según el tipo de entrada" rows={entrada} note="FVG = entrada dentro de un fair value gap · Liquidación = entrada después de que el precio liquida un máximo o mínimo. Se registra desde el 21/12/2026." />
    </div>
  )
}
