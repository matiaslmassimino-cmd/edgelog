import { useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine, CartesianGrid, Legend } from 'recharts'
import { calcBusiness, fechaToInput, inputToFecha, isRealFecha } from '../lib/metrics'
import { pct, usd, usdPlain, tone } from '../components/Pct'

const tip = { background: '#1A2235', border: '1px solid #2A3A52', borderRadius: 8, fontSize: 11, color: '#E2E8F0' }

function CostRow({ a, onSave }) {
  const [c, setC] = useState(a.costo ?? '')
  const [f, setF] = useState(fechaToInput(a.fecha_compra))
  const dirty = String(c) !== String(a.costo ?? '') || f !== fechaToInput(a.fecha_compra)
  return (
    <tr style={{ borderTop: '1px solid var(--border)' }}>
      <td style={{ padding: '7px 8px', color: 'var(--text)', fontSize: 13 }}>{a.nombre} <span style={{ color: 'var(--text3)', fontSize: 11 }}>{a.type === 'funded' ? 'fondeada' : a.fase || 'challenge'} · {usdPlain(a.capital)}</span></td>
      <td style={{ padding: '4px 8px' }}><input className="fi" type="number" min="0" value={c} onChange={e => setC(e.target.value)} style={{ width: 90, padding: '5px 8px' }} placeholder="0" /></td>
      <td style={{ padding: '4px 8px' }}><input className="fi" type="date" value={f} onChange={e => setF(e.target.value)} style={{ padding: '5px 8px' }} /></td>
      <td style={{ padding: '4px 8px', textAlign: 'right' }}>{dirty && <button className="btn btn-sm btn-main" onClick={() => onSave(a, c, f)}>Guardar</button>}</td>
    </tr>
  )
}

export default function EconomiaPage({ ctx }) {
  const { allAccounts, withdrawals, trades, addAccount, toast } = ctx
  const accounts = allAccounts.filter(a => a.type !== 'personal')
  const b = calcBusiness(trades, accounts, withdrawals)
  const [showCosts, setShowCosts] = useState(false)
  const noCosts = b.costo === 0

  const save = async (a, c, f) => {
    const fecha = f ? inputToFecha(f) : null
    if (fecha && !isRealFecha(fecha)) return toast('Fecha inválida', 'err')
    try { await addAccount({ ...a, costo: c === '' ? null : parseFloat(c), fecha_compra: fecha }); toast('✓ Guardado', 'ok') }
    catch (e) { toast('No se pudo guardar: ' + e.message, 'err') }
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Economía del negocio</div>
        <div className="page-sub">El resultado real en dólares: lo que cobraste menos lo que invertiste en cuentas. Es lo que dice si operar con firmas es rentable.</div>
      </div>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
        <div className="kpi gold"><div className="kl">Resultado neto</div><div className="kv">{noCosts ? '—' : usd(b.neto)}</div><div className="ks">{noCosts ? 'cargá los costos para calcularlo' : `cobrado − costos${b.roi !== null ? ` · ROI ${b.roi}%` : ''}`}</div></div>
        <div className="kpi"><div className="kl">Cobrado (payouts)</div><div className="kv" style={{ color: 'var(--green)' }}>{usdPlain(b.cobrado)}</div><div className="ks">tu parte, después del split</div></div>
        <div className="kpi"><div className="kl">Costos de cuentas</div><div className="kv" style={{ color: b.costo ? 'var(--red)' : 'var(--text3)' }}>{b.costo ? usdPlain(b.costo) : '—'}</div><div className="ks">{b.nCosted} de {accounts.length} cuentas con costo</div></div>
        <div className="kpi"><div className="kl">Pendiente de cobro</div><div className="kv">{usdPlain(b.pendiente)}</div><div className="ks">{noCosts ? 'ciclo actual' : `neto con pendiente ${usd(b.netoConPendiente)}`}</div></div>
        <div className="kpi"><div className="kl">Costo por fondeada</div><div className="kv">{b.costoPorFondeada ? usdPlain(b.costoPorFondeada) : '—'}</div><div className="ks">{b.nFunded} fondeadas obtenidas</div></div>
      </div>

      {noCosts && (
        <div className="card" style={{ marginBottom: 12, borderColor: 'var(--amber-border)', fontSize: 13, color: 'var(--text2)', lineHeight: 1.7 }}>
          Para ver si el negocio es rentable falta un dato: <b>cuánto pagaste por cada cuenta</b> (challenges, resets, fondeadas). Cargalo abajo en "Costos por cuenta"; con eso se calcula el neto, el ROI y cuánto te cuesta conseguir una fondeada.
        </div>
      )}

      {b.months.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="card-title">Cobrado y costos por mes</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={b.months.map(m => ({ ...m, costoNeg: -m.costo }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.04)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#4A6080' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#4A6080' }} tickLine={false} axisLine={false} tickFormatter={v => '$' + v} />
              <ReferenceLine y={0} stroke="#2A3A52" />
              <Tooltip contentStyle={tip} formatter={(v, n) => [usdPlain(Math.abs(v)), n]} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="cobrado" name="Cobrado" fill="#22C55E" radius={[4, 4, 0, 0]} />
              <Bar dataKey="costoNeg" name="Costos" fill="#EF4444" radius={[0, 0, 4, 4]} />
            </BarChart>
          </ResponsiveContainer>
          <div style={{ fontSize: 11, color: 'var(--text3)' }}>Los costos se ubican en el mes de la "fecha de compra" de cada cuenta; sin fecha, solo suman al total.</div>
        </div>
      )}

      <div className="card">
        <div className="card-title">Costos por cuenta <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setShowCosts(s => !s)}>{showCosts ? 'Ocultar' : `Editar (${b.missing.length} sin costo)`}</button></div>
        {showCosts && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr style={{ fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.08em', textAlign: 'left' }}><th style={{ padding: '6px 8px' }}>Cuenta</th><th style={{ padding: '6px 8px' }}>Costo US$</th><th style={{ padding: '6px 8px' }}>Fecha de compra</th><th /></tr></thead>
              <tbody>{[...accounts].sort((x, y) => (y.id > x.id ? 1 : -1)).map(a => <CostRow key={a.id + '-' + (a.costo ?? '') + (a.fecha_compra || '')} a={a} onSave={save} />)}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
