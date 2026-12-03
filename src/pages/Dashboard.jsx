import { useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine, CartesianGrid } from 'recharts'
import { calcPeriodNow, calcPeriodReturns, calcPeriodStats, calcDayStatus, calcFundedLedger, isClosed, fmtR } from '../lib/metrics'
import { pct, usd, usdPlain, tone } from '../components/Pct'

const tip = { background: '#1A2235', border: '1px solid #2A3A52', borderRadius: 8, fontSize: 11, color: '#E2E8F0' }

function Big({ label, p, sub }) {
  return (
    <div className="kpi">
      <div className="kl">{label}</div>
      <div className="kv" style={{ color: tone(p.pct) }}>{pct(p.pct)}</div>
      <div className="ks" style={{ color: tone(p.usd), fontWeight: 600 }}>{usd(p.usd)}</div>
      <div className="ks">{sub}</div>
    </div>
  )
}

export default function Dashboard({ ctx, go }) {
  const { trades, accounts, withdrawals } = ctx
  const [scope, setScope] = useState('funded')
  const [by, setBy] = useState('week')
  const now = calcPeriodNow(trades, accounts, scope)
  const series = calcPeriodReturns(trades, accounts, { scope, by })
  const shown = series.slice(by === 'week' ? -12 : -8)
  const stats = calcPeriodStats(series)
  const today = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const day = calcDayStatus(trades, today)
  const ledger = calcFundedLedger(trades, accounts, withdrawals)
  const dateStr = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^\w/, c => c.toUpperCase())
  const levelColor = { ok: 'var(--green)', warn: 'var(--amber)', stop: 'var(--red)' }[day.level] || 'var(--text3)'
  const fundedRows = ledger.rows.filter(r => !['completed', 'closed', 'perdida'].includes(r.a.status))
  const base = now.month.base || now.week.base

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Inicio</div>
        <div className="page-sub">{dateStr}</div>
      </div>

      <div className="chip-group" style={{ marginBottom: 12 }}>
        {[['funded', 'Fondeadas'], ['challenge', 'Challenges'], ['all', 'Todas']].map(([v, l]) => (
          <button key={v} className={`chip ${scope === v ? 'active-blue' : ''}`} onClick={() => setScope(v)}>{l}</button>
        ))}
        <span style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--text3)', alignSelf: 'center' }}>% sobre el capital que estaba operando en cada período{base ? ` (hoy ${usdPlain(base)})` : ''}</span>
      </div>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))' }}>
        <Big label="Hoy" p={now.day} sub={`${now.day.n} operaciones`} />
        <Big label="Esta semana" p={now.week} sub={`${now.week.n} operaciones · ${now.week.from?.slice(0, 5) || ''}–${now.week.to?.slice(0, 5) || ''}`} />
        <Big label="Este mes" p={now.month} sub={`${now.month.n} operaciones`} />
        <div className="kpi dark">
          <div className="kl">Estado de la sesión</div>
          <div className="kv" style={{ fontSize: 20, color: levelColor }}>{day.level === 'stop' ? 'Cortar' : day.level === 'warn' ? 'Atención' : 'Operable'}</div>
          <div className="ks" style={{ color: 'rgba(226,232,240,.7)', lineHeight: 1.45 }}>{day.msg}</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-title">
          Rendimiento por {by === 'week' ? 'semana' : 'mes'}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button className={`chip ${by === 'week' ? 'active-blue' : ''}`} onClick={() => setBy('week')}>Semanal</button>
            <button className={`chip ${by === 'month' ? 'active-blue' : ''}`} onClick={() => setBy('month')}>Mensual</button>
          </span>
        </div>
        {shown.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={shown} margin={{ top: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.04)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#4A6080' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#4A6080' }} tickLine={false} axisLine={false} tickFormatter={v => v + '%'} />
              <ReferenceLine y={0} stroke="#2A3A52" />
              <Tooltip contentStyle={tip} cursor={{ fill: 'rgba(255,255,255,.03)' }} formatter={(v, n, p) => [`${pct(v)} · ${usd(p.payload.usd)} · ${p.payload.n} op.`, `${p.payload.from.slice(0, 5)} – ${p.payload.to.slice(0, 5)}`]} labelFormatter={() => ''} />
              <Bar dataKey="pct" radius={[4, 4, 0, 0]}>{shown.map((p, i) => <Cell key={i} fill={p.pct >= 0 ? '#22C55E' : '#EF4444'} fillOpacity={p.current ? 0.55 : 1} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : <div style={{ color: 'var(--text3)', fontSize: 13 }}>Todavía no hay operaciones en este grupo de cuentas.</div>}
        {stats && (
          <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', fontSize: 12, color: 'var(--text2)', marginTop: 8 }}>
            <span>Promedio {by === 'week' ? 'semanal' : 'mensual'}: <b style={{ color: tone(stats.avg) }}>{pct(stats.avg)}</b></span>
            <span>Mediana: <b style={{ color: tone(stats.med) }}>{pct(stats.med)}</b></span>
            <span>Mejor: <b style={{ color: 'var(--green)' }}>{pct(stats.best.pct)}</b></span>
            <span>Peor: <b style={{ color: 'var(--red)' }}>{pct(stats.worst.pct)}</b></span>
            <span>Positivos: <b>{stats.pos}/{stats.n}</b> ({stats.posPct}%)</span>
          </div>
        )}
        <div style={{ marginTop: 10 }}><button className="btn btn-sm" onClick={() => go?.('rendimiento')}>Ver calendario completo →</button></div>
      </div>

      {fundedRows.length > 0 && (
        <div className="card">
          <div className="card-title">Cuentas fondeadas</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr style={{ color: 'var(--text3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '.08em' }}>
                {['Cuenta', 'Capital', 'Ciclo actual', 'Ciclo $', 'Pendiente de cobro', 'Cobrado'].map((h, i) => <th key={h} style={{ textAlign: i ? 'right' : 'left', padding: '6px 8px', fontWeight: 600 }}>{h}</th>)}
              </tr></thead>
              <tbody>
                {fundedRows.map(r => (
                  <tr key={r.a.id} style={{ borderTop: '1px solid var(--border)', textAlign: 'right' }}>
                    <td style={{ textAlign: 'left', padding: '9px 8px', color: 'var(--text)' }}>{r.a.nombre}</td>
                    <td style={{ padding: '0 8px' }}>{usdPlain(r.cap)}</td>
                    <td style={{ padding: '0 8px', color: tone(r.cicloPct), fontWeight: 600 }}>{pct(r.cicloPct)}</td>
                    <td style={{ padding: '0 8px', color: tone(r.ciclo) }}>{usd(r.ciclo)}</td>
                    <td style={{ padding: '0 8px' }}>{usdPlain(r.pendiente)}</td>
                    <td style={{ padding: '0 8px' }}>{usdPlain(r.cobrado)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 8, lineHeight: 1.5 }}>El ciclo se reinicia con cada retiro: la firma deja la cuenta en su capital inicial. Pendiente = ciclo positivo × tu porcentaje del split.</div>
        </div>
      )}
    </div>
  )
}
