import { useEffect, useMemo, useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'
import { fechaToInput, inputToFecha, isRealFecha, isFutureFecha } from '../lib/metrics'
import Movimientos from '../components/Movimientos'
import { fetchMoves } from '../lib/mercados'
import { fechaRes, optCapital, costosDeMontos, fetchOpt, saveOpt, deleteOpt, saveOptSettings, calcPnl, resultOf, isOpen, optStats, optByPeriod, optCurve, optMaxDD, horaBucket, tipoFromEspecie, comisionEstimada, sortOpt } from '../lib/opciones'

const ars = (v, sign = true) => v === null || v === undefined || isNaN(v) ? '—' : (sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : (v < 0 ? '−' : '')) + '$' + Math.abs(Math.round(v)).toLocaleString('es-AR')
const pc = v => v === null || v === undefined || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '%'
const tone = v => v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--text3)'
const tip = { background: '#1A2235', border: '1px solid #2A3A52', borderRadius: 8, fontSize: 11, color: '#E2E8F0' }
const todayStr = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` }
const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const EMPTY = () => ({ fecha: todayStr(), hora_in: nowHM(), hora_out: '', especie: '', tipo: 'Call', operacion: 'Compra', strike: '', vencimiento: '', lotes: '', prima_in: '', prima_out: '', monto_in: '', monto_out: '', comision: '', subyacente_in: '', resultado: 'Auto', plan: '', setup: '', emo: '', nota: '' })
const costoAuto = f => costosDeMontos(f)
const costoEf = (f, lote, pct) => f.comision !== '' && f.comision != null ? +f.comision : costoAuto(f) !== null ? costoAuto(f) : comisionEstimada(f, lote, pct)
const resColor = r => r === 'Win' ? 'var(--green)' : r === 'Loss' ? 'var(--red)' : r === 'Breakeven' ? 'var(--amber)' : 'var(--accent2)'

function Chips({ opts, value, onChange }) {
  return <div className="chip-group">{opts.map(o => <button type="button" key={o} className={`chip ${value === o ? 'active-blue' : ''}`} onClick={() => onChange(o)}>{o}</button>)}</div>
}
function F({ label, children, span }) { return <div className="fg" style={span ? { gridColumn: '1 / -1' } : undefined}><label className="fl">{label}</label>{children}</div> }

function Breakdown({ title, groups, lote }) {
  const rows = Object.entries(groups).map(([k, list]) => ({ k, ...optStats(list, lote) })).filter(r => r.n > 0).sort((a, b) => b.n - a.n)
  if (!rows.length) return null
  return (
    <div className="card">
      <div className="card-title">{title}</div>
      {rows.map(r => (
        <div key={r.k} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--border)', fontSize: 13, opacity: r.n < 5 ? .6 : 1 }}>
          <span style={{ color: 'var(--text)' }}>{r.k} <span style={{ color: 'var(--text3)', fontSize: 11.5 }}>· {r.n} ops · {r.wr !== null ? r.wr + '% WR' : 'sin W/L'}</span></span>
          <b style={{ color: tone(r.neto) }}>{ars(r.neto)}</b>
        </div>
      ))}
    </div>
  )
}

export default function OpcionesPage({ ctx }) {
  const { userId, toast } = ctx
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [f, setF] = useState(null)          // formulario abierto (nuevo o edición)
  const [by, setBy] = useState('month')
  const [showCfg, setShowCfg] = useState(false)
  const [cfg, setCfg] = useState(null)
  const [page, setPage] = useState(1)

  const [moves, setMoves] = useState([])
  const load = () => { fetchMoves(userId, 'opciones').then(setMoves).catch(() => setMoves([])); return fetchOpt(userId).then(d => { setData(d); setCfg({ capital: d.settings.capital ?? '', capital_fecha: d.settings.capital_fecha || todayStr(), comision_pct: d.settings.comision_pct ?? 0.242 }) }).catch(e => setErr(e.message)) }
  useEffect(() => { load() }, [userId])

  const lote = 1   // la cantidad se carga en opciones (como en IOL), no en lotes
  const trades = data?.trades || []
  const st = useMemo(() => optStats(trades, lote), [trades, lote])
  const periods = useMemo(() => optByPeriod(trades, lote, by), [trades, lote, by])
  const curve = useMemo(() => optCurve(trades, lote), [trades, lote])
  const dd = useMemo(() => optMaxDD(trades, lote), [trades, lote])
  if (err) return <div className="card" style={{ color: 'var(--red)' }}>No se pudieron cargar las opciones: {err}</div>
  if (!data) return <div style={{ color: 'var(--text3)' }}>Cargando…</div>

  const cap = optCapital(trades, data.settings, lote, moves)
  const capital = cap ? cap.inicial : 0
  const open = trades.filter(isOpen)
  const now = new Date(), t0 = todayStr()
  const monday = new Date(now); monday.setHours(0, 0, 0, 0); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  const pd = s => { const [d, m, y] = s.split('/').map(Number); return new Date(y, m - 1, d) }
  const closed = trades.filter(t => !isOpen(t))
  const sumN = list => list.reduce((s, t) => s + calcPnl(t, lote).neto, 0)
  const hoy = sumN(closed.filter(t => fechaRes(t) === t0))
  const sem = sumN(closed.filter(t => pd(fechaRes(t)) >= monday))
  const mes = sumN(closed.filter(t => { const d = pd(fechaRes(t)); return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() }))
  const pctCap = (v, date, to) => cap ? pc(cap.pctDe(v, date, to)) : null
  const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  const prev = f ? calcPnl({ ...f, comision: costoEf(f, lote, data.settings.comision_pct) }, lote) : null
  const set = (k, v) => setF(p => { const n = { ...p, [k]: v }; if (k === 'especie') { const t = tipoFromEspecie(v); if (t) n.tipo = t } return n })

  const submit = async () => {
    if (!isRealFecha(f.fecha) || isFutureFecha(f.fecha)) return toast('Fecha inválida o futura', 'err')
    if (!(+f.prima_in > 0)) return toast('Falta la prima de entrada', 'err')
    if (!(+f.lotes > 0)) return toast('Cantidad de opciones inválida', 'err')
    if (f.prima_out !== '' && !(+f.prima_out >= 0)) return toast('Prima de salida inválida', 'err')
    const row = {
      id: f.id || Date.now(), fecha: f.fecha, hora_in: f.hora_in || null, hora_out: f.hora_out || null, fecha_out: f.fecha_out && f.fecha_out !== f.fecha ? f.fecha_out : null,
      especie: f.especie.toUpperCase().trim() || null, tipo: f.tipo, operacion: f.operacion,
      strike: f.strike === '' ? null : +f.strike, vencimiento: f.vencimiento || null, lotes: +f.lotes,
      prima_in: +f.prima_in, prima_out: f.prima_out === '' ? null : +f.prima_out,
      comision: costoEf(f, lote, data.settings.comision_pct), monto_in: f.monto_in === '' ? null : +f.monto_in, monto_out: f.monto_out === '' ? null : +f.monto_out,
      subyacente_in: f.subyacente_in === '' ? null : +f.subyacente_in,
      resultado: f.resultado, plan: f.plan || null, setup: f.setup || null, emo: f.emo || null, nota: f.nota || null
    }
    const r = resultOf(row, lote); row.pnl = isOpen(row) ? null : Math.round(calcPnl(row, lote).neto * 100) / 100
    try { await saveOpt(userId, row); toast(isOpen(row) ? '✓ Posición abierta guardada' : `✓ ${r}: ${ars(row.pnl)}`, 'ok'); setF(null); load() }
    catch (e) { toast('No se pudo guardar: ' + e.message, 'err') }
  }
  const edit = t => setF(Object.fromEntries(Object.entries({ ...EMPTY(), ...t }).map(([k, v]) => [k, v === null || v === undefined ? '' : String(v)])) )
  const del = async t => { if (!window.confirm(`¿Borrar la operación del ${t.fecha} (${t.especie || t.tipo})? No se puede deshacer.`)) return; try { await deleteOpt(t.id); toast('Operación borrada', 'ok'); load() } catch (e) { toast(e.message, 'err') } }
  const saveCfg = async () => { try { await saveOptSettings(userId, { capital: cfg.capital === '' ? '' : +cfg.capital, capital_fecha: cfg.capital_fecha || todayStr(), comision_pct: +cfg.comision_pct || 0 }); toast('✓ Ajustes guardados', 'ok'); setShowCfg(false); load() } catch (e) { toast(e.message, 'err') } }

  const list = sortOpt(trades).reverse()
  const per = 25, pages = Math.max(1, Math.ceil(list.length / per)), vis = list.slice((page - 1) * per, page * per)
  const group = fn => closed.reduce((g, t) => { const k = fn(t); (g[k] = g[k] || []).push(t); return g }, {})

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <div className="page-title">Opciones <em>GGAL</em></div>
          <div className="page-sub">Trading intradía de opciones en InvertirOnline. Separado de las prop firms: todo en pesos, neto de comisiones.</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={() => setShowCfg(s => !s)}>⚙ Ajustes</button>
          <button className="btn btn-main" onClick={() => setF(f ? null : EMPTY())}>{f ? 'Cancelar' : '+ Nueva operación'}</button>
        </div>
      </div>

      {showCfg && cfg && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="card-title">Ajustes de opciones</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
            <F label="Saldo de la cuenta (ARS)"><input className="fi" type="number" step="any" value={cfg.capital} onChange={e => setCfg(c => ({ ...c, capital: e.target.value }))} placeholder="Para ver el % de rentabilidad" /></F>
            <F label="Saldo al día"><input className="fi" type="date" value={fechaToInput(cfg.capital_fecha)} onChange={e => setCfg(c => ({ ...c, capital_fecha: inputToFecha(e.target.value) }))} /></F>
            <F label="Costo estimado por punta (%), si no cargás montos"><input className="fi" type="number" step="0.01" value={cfg.comision_pct} onChange={e => setCfg(c => ({ ...c, comision_pct: e.target.value }))} /></F>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text3)', margin: '6px 0 10px', lineHeight: 1.6 }}>Lo más exacto es cargar en cada operación el "monto total" de compra y de venta que muestra IOL: los costos salen solos. El % estimado solo se usa si no cargás montos ni costos.</div>
          <button className="btn btn-main btn-sm" onClick={saveCfg}>Guardar</button>
        </div>
      )}

      {f && (
        <div className="card" style={{ marginBottom: 12, borderColor: '#1E3A5F' }}>
          <div className="card-title">{f.id ? 'Editar operación' : 'Nueva operación'}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12 }}>
            <F label="Fecha"><input className="fi" type="date" value={fechaToInput(f.fecha)} onChange={e => set('fecha', inputToFecha(e.target.value))} /></F>
            <F label="Hora entrada"><input className="fi" type="time" value={f.hora_in} onChange={e => set('hora_in', e.target.value)} /></F>
            <F label="Fecha salida (si cerró otro día)"><input className="fi" type="date" value={fechaToInput(f.fecha_out || '')} onChange={e => set('fecha_out', e.target.value ? inputToFecha(e.target.value) : '')} /></F>
            <F label="Hora salida"><input className="fi" type="time" value={f.hora_out} onChange={e => set('hora_out', e.target.value)} /></F>
            <F label="Especie (ticker)"><input className="fi" value={f.especie} onChange={e => set('especie', e.target.value)} placeholder="Ej. GFGC7523DI" /></F>
            <F label="Tipo"><Chips opts={['Call', 'Put']} value={f.tipo} onChange={v => set('tipo', v)} /></F>
            <F label="Operación"><Chips opts={['Compra', 'Venta']} value={f.operacion} onChange={v => set('operacion', v)} /></F>
            <F label="Strike"><input className="fi" type="number" step="any" value={f.strike} onChange={e => set('strike', e.target.value)} /></F>
            <F label="Vencimiento"><input className="fi" value={f.vencimiento} onChange={e => set('vencimiento', e.target.value)} placeholder="Ej. Dic 26" /></F>
            <F label="Cantidad (opciones)"><input className="fi" type="number" min="1" value={f.lotes} onChange={e => set('lotes', e.target.value)} placeholder="Ej. 58000" /></F>
            <F label="Prima entrada (ARS)"><input className="fi" type="number" step="any" value={f.prima_in} onChange={e => set('prima_in', e.target.value)} /></F>
            <F label="Prima salida (vacío = abierta)"><input className="fi" type="number" step="any" value={f.prima_out} onChange={e => set('prima_out', e.target.value)} /></F>
            <F label="Neto del boleto de compra (IOL)"><input className="fi" type="number" step="any" value={f.monto_in} onChange={e => set('monto_in', e.target.value)} placeholder="el &quot;Neto $&quot; del boleto" /></F>
            <F label="Neto del boleto de venta (IOL)"><input className="fi" type="number" step="any" value={f.monto_out} onChange={e => set('monto_out', e.target.value)} placeholder="opcional" /></F>
            <F label="Costos totales (ARS)"><input className="fi" type="number" step="any" value={f.comision} onChange={e => set('comision', e.target.value)} placeholder={costoAuto(f) !== null ? `de los montos: ${ars(costoAuto(f), false)}` : `estimado ${ars(comisionEstimada(f, lote, data.settings.comision_pct), false)}`} /></F>
            <F label="GGAL al entrar"><input className="fi" type="number" step="any" value={f.subyacente_in} onChange={e => set('subyacente_in', e.target.value)} placeholder="opcional" /></F>
            <F label="Resultado" span><Chips opts={['Auto', 'Win', 'Loss', 'Breakeven']} value={f.resultado} onChange={v => set('resultado', v)} /></F>
            <F label="¿Cumplía el plan?" span><Chips opts={['100% exacto', 'Parcialmente', 'No cumplía']} value={f.plan} onChange={v => set('plan', v)} /></F>
            <F label="Estado emocional" span><Chips opts={['Calmo', 'Ansioso', 'FOMO', 'Revenge']} value={f.emo} onChange={v => set('emo', v)} /></F>
            <F label="Setup"><input className="fi" value={f.setup} onChange={e => set('setup', e.target.value)} placeholder="Ej. ruptura, rebote en soporte…" /></F>
            <F label="Nota" span><input className="fi" value={f.nota} onChange={e => set('nota', e.target.value)} placeholder="Qué viste, qué aprendiste" /></F>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 13, color: 'var(--text2)' }}>
              {prev && prev.neto !== null
                ? <>Resultado neto: <b style={{ color: tone(prev.neto) }}>{ars(prev.neto)}</b> · bruto {ars(prev.bruto)} · {pc(prev.retPrima)} sobre la prima · {resultOf({ ...f, comision: costoEf(f, lote, data.settings.comision_pct) }, lote)}</>
                : <>Monto de la prima: <b>{ars((+f.prima_in || 0) * (+f.lotes || 0), false)}</b> · posición abierta</>}
            </div>
            <button className="btn btn-main" onClick={submit}>Guardar</button>
          </div>
        </div>
      )}

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
        <div className="kpi dark"><div className="kl">Capital operando</div><div className="kv">{cap ? ars(cap.saldo, false) : '—'}</div><div className="ks">{cap ? `saldo estimado${cap.flujo ? ` · movimientos ${ars(cap.flujo)}` : ''}` : 'cargá el saldo en ⚙ Ajustes'}</div></div>
        <div className="kpi gold"><div className="kl">Resultado neto</div><div className="kv">{ars(st.neto)}</div><div className="ks">{cap ? `${pc(cap.retTotal)} sobre lo aportado (capital + depósitos)` : 'cargá el saldo para ver el %'}</div></div>
        <div className="kpi"><div className="kl">Hoy</div><div className="kv" style={{ color: tone(hoy) }}>{ars(hoy)}</div><div className="ks">{pctCap(hoy, dayStart) || ' '}</div></div>
        <div className="kpi"><div className="kl">Esta semana</div><div className="kv" style={{ color: tone(sem) }}>{ars(sem)}</div><div className="ks">{pctCap(sem, monday) || ' '}</div></div>
        <div className="kpi"><div className="kl">Este mes</div><div className="kv" style={{ color: tone(mes) }}>{ars(mes)}</div><div className="ks">{pctCap(mes, monthStart) || ' '}</div></div>
      </div>
      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
        <div className="kpi"><div className="kl">Win rate</div><div className="kv">{st.wr !== null ? st.wr + '%' : '—'}</div><div className="ks">{st.w} W · {st.l} L · {st.be} BE</div></div>
        <div className="kpi"><div className="kl">Profit factor</div><div className="kv">{st.pf ? st.pf.toFixed(2) : '—'}</div><div className="ks">$ ganado por cada $ perdido</div></div>
        <div className="kpi"><div className="kl">Ganancia / pérdida media</div><div className="kv" style={{ fontSize: 20 }}><span style={{ color: 'var(--green)' }}>{ars(st.avgW)}</span> / <span style={{ color: 'var(--red)' }}>{ars(st.avgL)}</span></div><div className="ks">{st.avgW && st.avgL ? `ratio ${(st.avgW / Math.abs(st.avgL)).toFixed(2)}` : ' '}</div></div>
        <div className="kpi"><div className="kl">Caída máxima</div><div className="kv" style={{ color: dd ? 'var(--amber)' : 'var(--text3)' }}>{ars(-dd, false)}</div><div className="ks">comisiones pagadas {ars(st.comisiones, false)}</div></div>
      </div>

      {(showCfg || moves.length > 0) && <Movimientos userId={userId} mercado="opciones" moves={moves} fmt={v => ars(v, false)} toast={toast} onChange={load} />}

      {open.length > 0 && (
        <div className="card" style={{ marginBottom: 12, borderColor: '#1E3A5F' }}>
          <div className="card-title">Posiciones abiertas ({open.length})</div>
          {open.map(t => (
            <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
              <span>{t.fecha} {t.hora_in || ''} · <b>{t.especie || t.tipo}</b> · {t.operacion} {(+t.lotes).toLocaleString('es-AR')} opciones a {(+t.prima_in).toLocaleString('es-AR')}</span>
              <button className="btn btn-sm" onClick={() => edit(t)}>Cerrar / editar</button>
            </div>
          ))}
        </div>
      )}

      {st.n > 0 ? (
        <>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card-title">Resultado acumulado (ARS)</div>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={curve}>
                <defs><linearGradient id="gopt" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#3B82F6" stopOpacity={.3} /><stop offset="95%" stopColor="#3B82F6" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.04)" />
                <XAxis dataKey="x" tick={{ fontSize: 9, fill: '#4A6080' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 9, fill: '#4A6080' }} tickLine={false} axisLine={false} tickFormatter={v => '$' + (Math.abs(v) >= 1000 ? Math.round(v / 1000) + 'k' : v)} />
                <ReferenceLine y={0} stroke="#2A3A52" />
                <Tooltip contentStyle={tip} formatter={v => [ars(v), 'Acumulado']} />
                <Area type="monotone" dataKey="neto" stroke="#3B82F6" strokeWidth={2.2} fill="url(#gopt)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card-title">Por período
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>{[['day', 'Días'], ['week', 'Semanas'], ['month', 'Meses']].map(([v, l]) => <button key={v} className={`chip ${by === v ? 'active-blue' : ''}`} onClick={() => setBy(v)}>{l}</button>)}</span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 480 }}>
                <thead><tr style={{ fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.08em' }}>{['Período', 'Neto', cap ? '% capital' : null, 'Ops', 'W / L / BE', 'Win rate'].filter(Boolean).map((h, i) => <th key={h} style={{ padding: '6px 8px', textAlign: i ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
                <tbody>{[...periods].reverse().map(p => (
                  <tr key={p.key} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ padding: '8px', color: 'var(--text)' }}>{by === 'week' ? 'Semana ' : ''}{p.label}</td>
                    <td style={{ padding: '8px', textAlign: 'right', color: tone(p.neto), fontWeight: 600 }}>{ars(p.neto)}</td>
                    {cap ? <td style={{ padding: '8px', textAlign: 'right', color: tone(p.neto) }}>{pctCap(p.neto, p.start, p.end)}</td> : null}
                    <td style={{ padding: '8px', textAlign: 'right' }}>{p.n}</td>
                    <td style={{ padding: '8px', textAlign: 'right', color: 'var(--text2)' }}>{p.w} / {p.l} / {p.be}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>{p.wr ?? '—'}%</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12, marginBottom: 12 }}>
            <Breakdown title="Call vs Put" groups={group(t => t.tipo || '—')} lote={lote} />
            <Breakdown title="Compra vs venta (lanzamiento)" groups={group(t => t.operacion || '—')} lote={lote} />
            <Breakdown title="Franja horaria de entrada" groups={group(t => horaBucket(t.hora_in))} lote={lote} />
            <Breakdown title="Según el plan" groups={group(t => t.plan || 'Sin dato')} lote={lote} />
            <Breakdown title="Estado emocional" groups={group(t => t.emo || 'Sin dato')} lote={lote} />
            <Breakdown title="Setup" groups={group(t => t.setup || 'Sin dato')} lote={lote} />
          </div>
        </>
      ) : !f && (
        <div className="card" style={{ marginBottom: 12, fontSize: 13, color: 'var(--text2)', lineHeight: 1.7 }}>
          Todavía no hay operaciones. Tocá <b>+ Nueva operación</b> y cargá la especie, la cantidad de opciones y las primas de entrada y salida: el resultado neto se calcula solo. Si la dejás sin prima de salida queda como posición abierta.
        </div>
      )}

      {list.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="card-title" style={{ padding: '16px 20px 0' }}>Registro de operaciones</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 760 }}>
              <thead><tr style={{ fontSize: 9.5, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.08em', background: 'var(--bg3)' }}>
                {['Fecha', 'Horario', 'Especie', 'Op.', 'Cantidad', 'Prima in → out', 'Neto', '% prima', 'Resultado', ''].map((h, i) => <th key={i} style={{ padding: '8px 10px', textAlign: i >= 4 && i <= 7 ? 'right' : 'left' }}>{h}</th>)}
              </tr></thead>
              <tbody>{vis.map(t => {
                const p = calcPnl(t, lote), r = resultOf(t, lote)
                return (
                  <tr key={t.id} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>{t.fecha}{t.fecha_out ? <div style={{ fontSize: 10.5, color: 'var(--text3)' }}>cierre {t.fecha_out}</div> : null}</td>
                    <td style={{ padding: '8px 10px', color: 'var(--text3)', whiteSpace: 'nowrap' }}>{t.hora_in || '—'}{t.hora_out ? ` – ${t.hora_out}` : ''}</td>
                    <td style={{ padding: '8px 10px', color: 'var(--text)' }}>{t.especie || '—'} <span style={{ color: 'var(--text3)' }}>{t.tipo}</span></td>
                    <td style={{ padding: '8px 10px' }}>{t.operacion}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>{(+t.lotes).toLocaleString('es-AR')}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>{(+t.prima_in).toLocaleString('es-AR')} → {isOpen(t) ? '…' : (+t.prima_out).toLocaleString('es-AR')}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: tone(p.neto), fontWeight: 600 }}>{ars(p.neto)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: tone(p.retPrima) }}>{pc(p.retPrima)}</td>
                    <td style={{ padding: '8px 10px', color: resColor(r), fontWeight: 600 }}>{r}</td>
                    <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <button className="btn btn-sm" onClick={() => edit(t)} title="Editar">✎</button>{' '}
                      <button className="btn btn-sm" onClick={() => del(t)} title="Borrar">✕</button>
                    </td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
          {pages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 16px', fontSize: 12, color: 'var(--text3)', borderTop: '1px solid var(--border)' }}>
              <button className="btn btn-sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>‹ Anterior</button>
              <span>Página {page} de {pages}</span>
              <button className="btn btn-sm" disabled={page === pages} onClick={() => setPage(p => p + 1)}>Siguiente ›</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
