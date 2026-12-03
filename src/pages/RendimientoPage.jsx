import { useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { calcSimulatedAccount, calcPeriodReturns, calcPeriodStats, calcFundedGrowth, scopeAccounts, isClosed, fmtR } from '../lib/metrics'
import { pct, usd, usdPlain, tone, toneBg } from '../components/Pct'

const tip = { background: '#1A2235', border: '1px solid #2A3A52', borderRadius: 8, fontSize: 11, color: '#E2E8F0' }
const TH = { padding: '8px 10px', fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.08em', fontWeight: 600, textAlign: 'right' }
const TD = { padding: '9px 10px', textAlign: 'right', fontSize: 13 }

function Cell({ v, sub }) {
  return <td style={{ ...TD, color: tone(v), background: toneBg(v) }}><b>{pct(v)}</b>{sub !== undefined && <div style={{ fontSize: 10.5, fontWeight: 400, opacity: .85 }}>{usd(sub)}</div>}</td>
}

export default function RendimientoPage({ ctx }) {
  const { trades, accounts } = ctx
  const [scope, setScope] = useState('funded')
  const [open, setOpen] = useState({})
  const months = calcPeriodReturns(trades, accounts, { scope, by: 'month' })
  const weeks = calcPeriodReturns(trades, accounts, { scope, by: 'week' })
  const mStats = calcPeriodStats(months), wStats = calcPeriodStats(weeks)
  const growth = scope === 'funded' ? calcFundedGrowth(trades, accounts) : null
  const accs = scopeAccounts(accounts, scope)
  const sim = calcSimulatedAccount(trades, accounts, scope)
  const totalUsd = months.reduce((s, m) => s + m.usd, 0)
  // semanas que pertenecen a un mes: las que empiezan dentro del mes
  const inMonth = m => weeks.filter(w => w.key >= m.key && w.key <= m.key + 30 && new Date(w.key * 86400000).getUTCMonth() === new Date(m.key * 86400000).getUTCMonth())
  let cum = 0
  const curve = weeks.map(w => { cum += w.usd; return { label: w.label, usd: cum } })
  const perAcc = accs.map(a => {
    const ts = trades.filter(t => isClosed(t) && String(t.cid) === String(a.id))
    const p = ts.reduce((s, t) => s + (t.r_pnl || 0), 0)
    return { a, n: ts.length, pct: p, usd: p / 100 * (a.capital || 0) }
  }).filter(x => x.n > 0).sort((x, y) => y.usd - x.usd)

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Rendimiento</div>
        <div className="page-sub">Cuánto rindió el capital, mes a mes y semana a semana. Cada trade se mide sobre el tamaño de su cuenta, sin interés compuesto.</div>
      </div>
      <div className="chip-group" style={{ marginBottom: 12 }}>
        {[['funded', 'Fondeadas'], ['challenge', 'Challenges'], ['all', 'Todas']].map(([v, l]) => (
          <button key={v} className={`chip ${scope === v ? 'active-blue' : ''}`} onClick={() => setScope(v)}>{l}</button>
        ))}
      </div>
      {scope !== 'funded' && <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 12, lineHeight: 1.6 }}>Los challenges son cuentas de evaluación: su $ es simulado y se arriesga más. Para decidir sobre tu operativa real mirá <b>Fondeadas</b>; el resultado económico real está en <b>Economía del negocio</b>.</div>}

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
        <div className="kpi gold"><div className="kl">Acumulado</div><div className="kv">{usd(totalUsd)}</div>
          <div className="ks">{growth ? `${pct(growth.retAvg)} sobre capital promedio ${usdPlain(growth.avgCap)}` : `${months.length} meses`}</div></div>
        <div className="kpi"><div className="kl">Promedio mensual</div><div className="kv" style={{ color: tone(mStats?.avg) }}>{pct(mStats?.avg)}</div><div className="ks">mediana {pct(mStats?.med)} · {mStats ? `${mStats.pos}/${mStats.n} meses positivos` : '—'}</div></div>
        <div className="kpi"><div className="kl">Promedio semanal</div><div className="kv" style={{ color: tone(wStats?.avg) }}>{pct(wStats?.avg)}</div><div className="ks">mediana {pct(wStats?.med)} · {wStats ? `${wStats.pos}/${wStats.n} semanas positivas` : '—'}</div></div>
        <div className="kpi"><div className="kl">Rango mensual</div><div className="kv" style={{ fontSize: 20 }}>{mStats ? `${pct(mStats.worst.pct, 1)} a ${pct(mStats.best.pct, 1)}` : '—'}</div><div className="ks">peor y mejor mes cerrado</div></div>
      </div>

      {sim && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="card-title">Cuenta simulada · como si operaras un solo capital</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 14, marginBottom: 12 }}>
            <div><div className="kl" style={{ fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.1em' }}>Rentabilidad (compuesta)</div><div style={{ fontFamily: "'DM Serif Display',serif", fontSize: 28, color: tone(sim.compound) }}>{pct(sim.compound)}</div></div>
            <div><div className="kl" style={{ fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.1em' }}>Sumando % (sin componer)</div><div style={{ fontFamily: "'DM Serif Display',serif", fontSize: 28, color: tone(sim.simple) }}>{pct(sim.simple)}</div></div>
            <div><div className="kl" style={{ fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.1em' }}>Caída máxima</div><div style={{ fontFamily: "'DM Serif Display',serif", fontSize: 28, color: 'var(--amber)' }}>−{sim.maxDD}%</div></div>
            <div><div className="kl" style={{ fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.1em' }}>Por setup</div><div style={{ fontFamily: "'DM Serif Display',serif", fontSize: 28 }}>{pct(sim.avgSetup)}</div><div style={{ fontSize: 11, color: 'var(--text3)' }}>{sim.setups} setups · {sim.wr}% ganadores</div></div>
          </div>
          <ResponsiveContainer width="100%" height={170}>
            <AreaChart data={sim.points}>
              <defs><linearGradient id="gsim" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#22C55E" stopOpacity={.28} /><stop offset="95%" stopColor="#22C55E" stopOpacity={0} /></linearGradient></defs>
              <XAxis dataKey="fecha" tick={{ fontSize: 9, fill: '#4A6080' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 9, fill: '#4A6080' }} tickLine={false} axisLine={false} tickFormatter={v => v + '%'} />
              <Tooltip contentStyle={tip} formatter={v => [pct(v), 'Cuenta simulada']} />
              <Area type="monotone" dataKey="pct" stroke="#22C55E" strokeWidth={2} fill="url(#gsim)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {sim.months.map(m => <span key={m.key} style={{ fontSize: 11.5, padding: '4px 9px', borderRadius: 6, background: toneBg(m.pct), color: tone(m.pct) }}>{m.label} <b>{pct(m.pct)}</b></span>)}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 10, lineHeight: 1.6 }}>Cada setup cuenta una sola vez (si lo tomaste en varias cuentas, se promedia) y suma o resta su % de un saldo único. Así se lee igual que una cuenta propia: es el rendimiento de tu forma de operar, independiente del tamaño de cada cuenta.</div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 12, padding: 0, overflow: 'hidden' }}>
        <div className="card-title" style={{ padding: '16px 20px 0' }}>Calendario de rendimiento · tocá un mes para ver sus semanas</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
            <thead><tr><th style={{ ...TH, textAlign: 'left' }}>Período</th><th style={TH}>Resultado</th><th style={TH}>Capital operando</th><th style={TH}>Ops</th><th style={TH}>W / L / BE</th><th style={TH}>En R</th></tr></thead>
            <tbody>
              {[...months].reverse().map(m => (
                <>
                  <tr key={m.key} style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => setOpen(o => ({ ...o, [m.key]: !o[m.key] }))}>
                    <td style={{ ...TD, textAlign: 'left', color: 'var(--text)', fontWeight: 600 }}>{open[m.key] ? '▾' : '▸'} {m.label}{m.current && <span style={{ fontSize: 10, color: 'var(--accent2)', marginLeft: 6 }}>en curso</span>}</td>
                    <Cell v={m.pct} sub={m.usd} />
                    <td style={TD}>{usdPlain(m.base)}</td><td style={TD}>{m.n}</td>
                    <td style={{ ...TD, color: 'var(--text2)' }}>{m.w} / {m.l} / {m.be}</td>
                    <td style={{ ...TD, color: 'var(--text3)' }}>{fmtR(m.r, 1)}</td>
                  </tr>
                  {open[m.key] && inMonth(m).filter(w => w.n > 0).reverse().map(w => (
                    <tr key={m.key + '-' + w.key} style={{ background: 'rgba(255,255,255,.02)' }}>
                      <td style={{ ...TD, textAlign: 'left', color: 'var(--text2)', paddingLeft: 30, fontSize: 12 }}>Semana {w.from.slice(0, 5)} – {w.to.slice(0, 5)}</td>
                      <Cell v={w.pct} sub={w.usd} />
                      <td style={TD}>{usdPlain(w.base)}</td><td style={TD}>{w.n}</td>
                      <td style={{ ...TD, color: 'var(--text2)' }}>{w.w} / {w.l} / {w.be}</td>
                      <td style={{ ...TD, color: 'var(--text3)' }}>{fmtR(w.r, 1)}</td>
                    </tr>
                  ))}
                </>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-title">Resultado acumulado en $</div>
        <ResponsiveContainer width="100%" height={210}>
          <AreaChart data={curve}>
            <defs><linearGradient id="gcum" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#3B82F6" stopOpacity={.3} /><stop offset="95%" stopColor="#3B82F6" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.04)" />
            <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#4A6080' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 9, fill: '#4A6080' }} tickLine={false} axisLine={false} tickFormatter={v => '$' + v} />
            <Tooltip contentStyle={tip} formatter={v => [usd(v), 'Acumulado']} />
            <Area type="monotone" dataKey="usd" stroke="#3B82F6" strokeWidth={2.2} fill="url(#gcum)" dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {perAcc.length > 0 && (
        <div className="card">
          <div className="card-title">Por cuenta (acumulado)</div>
          {perAcc.map(x => (
            <div key={x.a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
              <span style={{ color: 'var(--text)' }}>{x.a.nombre} <span style={{ color: 'var(--text3)', fontSize: 11.5 }}>· {usdPlain(x.a.capital)} · {x.n} ops · {x.a.status === 'perdida' ? 'perdida' : x.a.status === 'completed' ? 'completada' : 'activa'}</span></span>
              <span><b style={{ color: tone(x.pct) }}>{pct(x.pct)}</b> <span style={{ color: tone(x.usd), marginLeft: 10 }}>{usd(x.usd)}</span></span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
