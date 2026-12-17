import { useEffect, useMemo, useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'
import { fechaToInput, inputToFecha, isRealFecha, isFutureFecha } from '../lib/metrics'
import { fetchMoves } from '../lib/mercados'
import Movimientos from '../components/Movimientos'
import { fetchCrypto, saveCrypto, deleteCrypto, saveCryptoSettings, cIsOpen, cPnl, cResult, cStats, cByPeriod, cCurve, cMaxDD, cCapital, cSort, feeEstimado, salidasOf, precioPromedio } from '../lib/cripto'

const tip = { background: '#1A2235', border: '1px solid #2A3A52', borderRadius: 8, fontSize: 11, color: '#E2E8F0' }
const tone = v => v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--text3)'
const pc = v => v === null || v === undefined || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '%'
const todayStr = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` }
const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const EMPTY = () => ({ fecha: todayStr(), hora_in: nowHM(), hora_out: '', par: 'BTC/USDT', exchange: '', mercado: 'Spot', direccion: 'Long', apalancamiento: '1', margen: 'Aislado', cantidad: '', precio_in: '', precio_out: '', stop: '', fees: '', salidas: [], resultado: 'Auto', plan: '', setup: '', emo: '', nota: '' })
const resColor = r => r === 'Win' ? 'var(--green)' : r === 'Loss' ? 'var(--red)' : r === 'Breakeven' ? 'var(--amber)' : 'var(--accent2)'

function Chips({ opts, value, onChange }) { return <div className="chip-group">{opts.map(o => <button type="button" key={o} className={`chip ${value === o ? 'active-blue' : ''}`} onClick={() => onChange(o)}>{o}</button>)}</div> }
function F({ label, children, span }) { return <div className="fg" style={span ? { gridColumn: '1 / -1' } : undefined}><label className="fl">{label}</label>{children}</div> }

export default function CriptoPage({ ctx }) {
  const { userId, toast } = ctx
  const [data, setData] = useState(null), [moves, setMoves] = useState([]), [err, setErr] = useState('')
  const [f, setF] = useState(null), [by, setBy] = useState('month'), [showCfg, setShowCfg] = useState(false), [cfg, setCfg] = useState(null), [page, setPage] = useState(1)
  const load = () => { fetchMoves(userId, 'cripto').then(setMoves).catch(() => setMoves([])); return fetchCrypto(userId).then(d => { setData(d); setCfg({ capital: d.settings.capital ?? '', capital_fecha: d.settings.capital_fecha || todayStr(), moneda: d.settings.moneda || 'USDT', fee_pct: d.settings.fee_pct ?? 0.1 }) }).catch(e => setErr(e.message)) }
  useEffect(() => { load() }, [userId])
  const trades = data?.trades || []
  const st = useMemo(() => cStats(trades), [trades])
  const periods = useMemo(() => cByPeriod(trades, by), [trades, by])
  const curve = useMemo(() => cCurve(trades), [trades])
  const dd = useMemo(() => cMaxDD(trades), [trades])
  if (err) return <div className="card" style={{ color: 'var(--red)' }}>No se pudo cargar cripto: {err}. Si dice que la tabla no existe, avisame.</div>
  if (!data) return <div style={{ color: 'var(--text3)' }}>Cargando…</div>

  const cur = data.settings.moneda || 'USDT'
  const money = (v, sign = true) => v === null || v === undefined || isNaN(v) ? '—' : (sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : (v < 0 ? '−' : '')) + Math.abs(v).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + cur
  const cap = cCapital(trades, data.settings, moves)
  const now = new Date(), dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0)
  const monday = new Date(dayStart); monday.setDate(dayStart.getDate() - ((dayStart.getDay() + 6) % 7))
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const pd = s => { const [d, m, y] = s.split('/').map(Number); return new Date(y, m - 1, d) }
  const closed = trades.filter(t => !cIsOpen(t)), open = trades.filter(cIsOpen)
  const sumFrom = d0 => closed.filter(t => pd(t.fecha) >= d0).reduce((s, t) => s + cPnl(t).neto, 0)
  const hoy = sumFrom(dayStart), sem = sumFrom(monday), mes = sumFrom(monthStart)
  const pctAt = (v, d, to) => cap ? pc(cap.pctDe(v, d, to)) : null

  const withSal = x => { const sal = (x.salidas || []).filter(r => +r.precio > 0 && +r.cantidad > 0); return sal.length ? { ...x, salidas: sal, precio_out: String(precioPromedio(sal)) } : x }
  const feeOf = x => x.fees !== '' && x.fees != null ? +x.fees : feeEstimado(x, data.settings.fee_pct)
  const prev = f ? cPnl(withSal({ ...f, fees: feeOf(withSal(f)) })) : null
  // Riesgo de la operación sobre el saldo actual: hasta el stop; con margen aislado, nunca más que el margen.
  const riskInfo = (() => {
    if (!f || !cap || !(cap.saldo > 0) || !prev || !(prev.nocional > 0)) return null
    const aislado = f.mercado === 'Futuros' && (f.margen || 'Aislado') === 'Aislado'
    let usd = prev.riesgo, byMargin = false, noStop = false
    if (usd === null) { if (!aislado) return null; usd = prev.margen; noStop = true; byMargin = true }
    if (aislado && prev.margen < usd) { usd = prev.margen; byMargin = true }
    const pct = usd / cap.saldo * 100
    return { usd, pct, byMargin, noStop, level: pct > 20 ? 'stop' : pct > 10 ? 'warn' : 'ok' }
  })()
  const set = (k, v) => setF(p => ({ ...p, [k]: v, ...(k === 'mercado' && v === 'Spot' ? { apalancamiento: '1', direccion: 'Long' } : {}) }))
  const submit = async () => {
    const g = withSal(f)
    const salQ = (g.salidas || []).reduce((a, r) => a + +r.cantidad, 0)
    if (salQ && Math.abs(salQ - +f.cantidad) > 1e-9) return toast(`Las salidas suman ${salQ} y la posición es ${f.cantidad}`, 'err')
    if (!isRealFecha(f.fecha) || isFutureFecha(f.fecha)) return toast('Fecha inválida o futura', 'err')
    if (!(+f.cantidad > 0)) return toast('Cantidad inválida', 'err')
    if (!(+f.precio_in > 0)) return toast('Falta el precio de entrada', 'err')
    const row = {
      id: f.id || Date.now(), fecha: f.fecha, hora_in: f.hora_in || null, hora_out: f.hora_out || null,
      par: (f.par || 'BTC/USDT').toUpperCase().trim(), exchange: f.exchange || null, mercado: f.mercado, direccion: f.direccion,
      apalancamiento: +f.apalancamiento || 1, margen: f.mercado === 'Futuros' ? (f.margen || 'Aislado') : null, cantidad: +f.cantidad, precio_in: +f.precio_in,
      precio_out: g.precio_out === '' ? null : +g.precio_out, salidas: (g.salidas || []).length ? g.salidas.map(r => ({ precio: +r.precio, cantidad: +r.cantidad })) : null, stop: f.stop === '' ? null : +f.stop,
      fees: g.precio_out === '' ? (f.fees === '' ? 0 : +f.fees) : feeOf(g),
      resultado: f.resultado, plan: f.plan || null, setup: f.setup || null, emo: f.emo || null, nota: f.nota || null
    }
    row.pnl = cIsOpen(row) ? null : +cPnl(row).neto.toFixed(2)
    try { await saveCrypto(userId, row); toast(cIsOpen(row) ? '✓ Posición abierta guardada' : `✓ ${cResult(row)}: ${money(row.pnl)}`, 'ok'); setF(null); load() }
    catch (e) { toast('No se pudo guardar: ' + e.message, 'err') }
  }
  const edit = t => setF({ ...Object.fromEntries(Object.entries({ ...EMPTY(), ...t }).map(([k, v]) => [k, v === null || v === undefined ? '' : String(v)])), salidas: salidasOf(t).map(x => ({ precio: String(x.precio), cantidad: String(x.cantidad) })) })
  const del = async t => { if (!window.confirm(`¿Borrar la operación del ${t.fecha} (${t.par})? No se puede deshacer.`)) return; try { await deleteCrypto(t.id); load() } catch (e) { toast(e.message, 'err') } }
  const saveCfg = async () => { try { await saveCryptoSettings(userId, cfg); toast('✓ Ajustes guardados', 'ok'); setShowCfg(false); load() } catch (e) { toast(e.message, 'err') } }
  const list = cSort(trades).reverse(), per = 25, pages = Math.max(1, Math.ceil(list.length / per)), vis = list.slice((page - 1) * per, page * per)
  const group = fn => closed.reduce((g, t) => { const k = fn(t); (g[k] = g[k] || []).push(t); return g }, {})
  const Breakdown = ({ title, groups }) => {
    const rows = Object.entries(groups).map(([k, l]) => ({ k, ...cStats(l) })).filter(r => r.n).sort((a, b) => b.n - a.n)
    if (!rows.length) return null
    return <div className="card"><div className="card-title">{title}</div>{rows.map(r => (
      <div key={r.k} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid var(--border)', fontSize: 13, opacity: r.n < 5 ? .6 : 1 }}>
        <span>{r.k} <span style={{ color: 'var(--text3)', fontSize: 11.5 }}>· {r.n} ops · {r.wr !== null ? r.wr + '% WR' : 'sin W/L'}</span></span><b style={{ color: tone(r.neto) }}>{money(r.neto)}</b></div>))}</div>
  }

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
        <div><div className="page-title">Cripto <em>BTC</em></div>
          <div className="page-sub">Tus operaciones en cripto, separadas del resto. Resultado neto de fees, en {cur}.</div></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={() => setShowCfg(s => !s)}>⚙ Ajustes</button>
          <button className="btn btn-main" onClick={() => setF(f ? null : EMPTY())}>{f ? 'Cancelar' : '+ Nueva operación'}</button>
        </div>
      </div>

      {showCfg && cfg && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="card-title">Ajustes de cripto</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
            <F label={`Saldo de la cuenta (${cfg.moneda})`}><input className="fi" type="number" step="any" value={cfg.capital} onChange={e => setCfg(c => ({ ...c, capital: e.target.value }))} placeholder="Para ver el %" /></F>
            <F label="Saldo al día"><input className="fi" type="date" value={fechaToInput(cfg.capital_fecha)} onChange={e => setCfg(c => ({ ...c, capital_fecha: inputToFecha(e.target.value) }))} /></F>
            <F label="Moneda de la cuenta"><Chips opts={['USDT', 'USD', 'ARS']} value={cfg.moneda} onChange={v => setCfg(c => ({ ...c, moneda: v }))} /></F>
            <F label="Fee estimado por punta (%)"><input className="fi" type="number" step="0.01" value={cfg.fee_pct} onChange={e => setCfg(c => ({ ...c, fee_pct: e.target.value }))} /></F>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text3)', margin: '6px 0 10px', lineHeight: 1.6 }}>El saldo se carga como lo ves en el exchange en esa fecha (ya incluye lo operado hasta ese día). El fee estimado solo se usa si no cargás el fee real de la operación.</div>
          <button className="btn btn-main btn-sm" onClick={saveCfg}>Guardar</button>
        </div>
      )}

      {f && (
        <div className="card" style={{ marginBottom: 12, borderColor: '#1E3A5F' }}>
          <div className="card-title">{f.id ? 'Editar operación' : 'Nueva operación'}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12 }}>
            <F label="Fecha"><input className="fi" type="date" value={fechaToInput(f.fecha)} onChange={e => set('fecha', inputToFecha(e.target.value))} /></F>
            <F label="Hora entrada"><input className="fi" type="time" value={f.hora_in} onChange={e => set('hora_in', e.target.value)} /></F>
            <F label="Hora salida"><input className="fi" type="time" value={f.hora_out} onChange={e => set('hora_out', e.target.value)} /></F>
            <F label="Par"><input className="fi" value={f.par} onChange={e => set('par', e.target.value)} placeholder="BTC/USDT" /></F>
            <F label="Exchange"><input className="fi" value={f.exchange} onChange={e => set('exchange', e.target.value)} placeholder="Ej. Binance" /></F>
            <F label="Mercado"><Chips opts={['Spot', 'Futuros']} value={f.mercado} onChange={v => set('mercado', v)} /></F>
            {f.mercado === 'Futuros' && <F label="Margen"><Chips opts={['Aislado', 'Cruzado']} value={f.margen || 'Aislado'} onChange={v => set('margen', v)} /></F>}
            <F label="Dirección"><Chips opts={f.mercado === 'Spot' ? ['Long'] : ['Long', 'Short']} value={f.direccion} onChange={v => set('direccion', v)} /></F>
            {f.mercado === 'Futuros' && <F label="Apalancamiento (x)"><input className="fi" type="number" min="1" value={f.apalancamiento} onChange={e => set('apalancamiento', e.target.value)} /></F>}
            <F label="Cantidad (BTC)"><input className="fi" type="number" step="any" value={f.cantidad} onChange={e => set('cantidad', e.target.value)} placeholder="Ej. 0.015" /></F>
            <F label="Precio entrada"><input className="fi" type="number" step="any" value={f.precio_in} onChange={e => set('precio_in', e.target.value)} /></F>
            <F label={f.salidas?.length ? 'Precio salida (promedio de parciales)' : 'Precio salida (vacío = abierta)'}><input className="fi" type="number" step="any" value={f.salidas?.length ? (precioPromedio(f.salidas.filter(r => +r.precio > 0 && +r.cantidad > 0)) ?? '') : f.precio_out} disabled={!!f.salidas?.length} onChange={e => set('precio_out', e.target.value)} /></F>
            <F label="Salidas parciales" span>
              {(f.salidas || []).map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 12, color: 'var(--text3)', minWidth: 60 }}>Salida {i + 1}</span>
                  <input className="fi" type="number" step="any" value={r.precio} placeholder="precio" onChange={e => setF(p => ({ ...p, salidas: p.salidas.map((x, j) => j === i ? { ...x, precio: e.target.value } : x) }))} style={{ width: 130 }} />
                  <input className="fi" type="number" step="any" value={r.cantidad} placeholder="cantidad BTC" onChange={e => setF(p => ({ ...p, salidas: p.salidas.map((x, j) => j === i ? { ...x, cantidad: e.target.value } : x) }))} style={{ width: 130 }} />
                  <button type="button" className="btn btn-sm" onClick={() => setF(p => ({ ...p, salidas: p.salidas.filter((_, j) => j !== i) }))}>✕</button>
                </div>
              ))}
              <button type="button" className="btn btn-sm" onClick={() => setF(p => ({ ...p, salidas: [...(p.salidas || []), { precio: '', cantidad: '' }] }))}>+ Agregar salida parcial</button>
              <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 6 }}>Si cerraste en partes (ej. una parte en el TP parcial y el resto en BE), cargá cada salida con su cantidad. Deben sumar la cantidad total.</div>
            </F>
            <F label="Stop loss"><input className="fi" type="number" step="any" value={f.stop} onChange={e => set('stop', e.target.value)} placeholder="opcional, para calcular R" /></F>
            <F label={`Fees totales (${cur})`}><input className="fi" type="number" step="any" value={f.fees} onChange={e => set('fees', e.target.value)} placeholder={`estimado ${money(feeEstimado(f, data.settings.fee_pct), false)}`} /></F>
            <F label="Resultado" span><Chips opts={['Auto', 'Win', 'Loss', 'Breakeven']} value={f.resultado} onChange={v => set('resultado', v)} /></F>
            <F label="¿Cumplía el plan?" span><Chips opts={['100% exacto', 'Parcialmente', 'No cumplía']} value={f.plan} onChange={v => set('plan', v)} /></F>
            <F label="Estado emocional" span><Chips opts={['Calmo', 'Ansioso', 'FOMO', 'Revenge']} value={f.emo} onChange={v => set('emo', v)} /></F>
            <F label="Setup"><input className="fi" value={f.setup} onChange={e => set('setup', e.target.value)} /></F>
            <F label="Nota" span><input className="fi" value={f.nota} onChange={e => set('nota', e.target.value)} /></F>
          </div>
          {riskInfo && (
            <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, fontSize: 12.5, lineHeight: 1.6, background: riskInfo.level === 'stop' ? 'var(--red-bg)' : riskInfo.level === 'warn' ? 'var(--amber-bg)' : 'var(--green-bg)', color: riskInfo.level === 'stop' ? 'var(--red)' : riskInfo.level === 'warn' ? 'var(--amber)' : 'var(--green)' }}>
              Arriesgás <b>{money(riskInfo.usd, false)}</b> = <b>{riskInfo.pct.toFixed(1)}%</b> de la cuenta{riskInfo.byMargin ? ' (margen aislado: lo máximo que podés perder es el margen)' : ''}.
              {riskInfo.level === 'stop' ? ' Superás tu tope de 20% por operación.' : riskInfo.level === 'warn' ? ` Por encima de tu objetivo de 5–10%: aguantás unas ${Math.floor(100 / riskInfo.pct)} pérdidas seguidas.` : ` Dentro de tu objetivo: aguantás unas ${Math.floor(100 / riskInfo.pct)} pérdidas seguidas.`}
              {riskInfo.noStop ? ' Sin stop cargado: el riesgo es todo el margen.' : ''}
              {f.mercado === 'Futuros' && (f.margen || 'Aislado') === 'Cruzado' ? ' Con margen cruzado una liquidación puede llevarse toda la cuenta.' : ''}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 13, color: 'var(--text2)' }}>
              {prev && prev.neto !== null
                ? <>Neto: <b style={{ color: tone(prev.neto) }}>{money(prev.neto)}</b> · precio {pc(prev.movPct)}{prev.r !== null ? ` · ${prev.r > 0 ? '+' : ''}${prev.r.toFixed(2)}R` : ''}{f.mercado === 'Futuros' ? ` · ${pc(prev.retMargen)} sobre el margen` : ''}</>
                : <>Posición: <b>{money(prev?.nocional || 0, false)}</b>{f.mercado === 'Futuros' ? ` · margen ${money(prev?.margen || 0, false)}` : ''}{prev?.riesgo ? ` · riesgo al stop ${money(prev.riesgo, false)}` : ''}</>}
            </div>
            <button className="btn btn-main" onClick={submit}>Guardar</button>
          </div>
        </div>
      )}

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
        <div className="kpi dark"><div className="kl">Capital operando</div><div className="kv" style={{ fontSize: 22 }}>{cap ? money(cap.saldo, false) : '—'}</div><div className="ks">{cap ? `saldo estimado${cap.flujo ? ` · movimientos ${money(cap.flujo)}` : ''}` : 'cargá el saldo en ⚙ Ajustes'}</div></div>
        <div className="kpi gold"><div className="kl">Resultado neto</div><div className="kv" style={{ fontSize: 22 }}>{money(st.neto)}</div><div className="ks">{cap ? `${pc(cap.retTotal)} sobre lo aportado` : `${st.n} operaciones`}</div></div>
        <div className="kpi"><div className="kl">Hoy</div><div className="kv" style={{ fontSize: 22, color: tone(hoy) }}>{money(hoy)}</div><div className="ks">{pctAt(hoy, dayStart) || ' '}</div></div>
        <div className="kpi"><div className="kl">Esta semana</div><div className="kv" style={{ fontSize: 22, color: tone(sem) }}>{money(sem)}</div><div className="ks">{pctAt(sem, monday) || ' '}</div></div>
        <div className="kpi"><div className="kl">Este mes</div><div className="kv" style={{ fontSize: 22, color: tone(mes) }}>{money(mes)}</div><div className="ks">{pctAt(mes, monthStart) || ' '}</div></div>
      </div>
      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
        <div className="kpi"><div className="kl">Win rate</div><div className="kv">{st.wr !== null ? st.wr + '%' : '—'}</div><div className="ks">{st.w} W · {st.l} L · {st.be} BE</div></div>
        <div className="kpi"><div className="kl">Profit factor</div><div className="kv">{st.pf ? st.pf.toFixed(2) : '—'}</div><div className="ks">ganado por cada 1 perdido</div></div>
        <div className="kpi"><div className="kl">Expectativa en R</div><div className="kv">{st.avgR !== null ? (st.avgR > 0 ? '+' : '') + st.avgR.toFixed(2) + 'R' : '—'}</div><div className="ks">{st.nR ? `${st.nR} ops con stop cargado` : 'cargá el stop para medir R'}</div></div>
        <div className="kpi"><div className="kl">Caída máxima</div><div className="kv" style={{ fontSize: 22, color: dd ? 'var(--amber)' : 'var(--text3)' }}>{money(-dd, false)}</div><div className="ks">fees pagados {money(st.fees, false)}</div></div>
      </div>

      {(showCfg || moves.length > 0) && <Movimientos userId={userId} mercado="cripto" moves={moves} fmt={v => money(v, false)} toast={toast} onChange={load} />}

      {open.length > 0 && (
        <div className="card" style={{ marginBottom: 12, borderColor: '#1E3A5F' }}>
          <div className="card-title">Posiciones abiertas ({open.length})</div>
          {open.map(t => { const p = cPnl(t); return (
            <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
              <span>{t.fecha} {t.hora_in || ''} · <b>{t.par}</b> · {t.mercado} {t.direccion}{+t.apalancamiento > 1 ? ` x${t.apalancamiento}` : ''} · {(+t.cantidad).toLocaleString('es-AR', { maximumFractionDigits: 8 })} a {(+t.precio_in).toLocaleString('es-AR')}{p.riesgo ? ` · riesgo ${money(p.riesgo, false)}` : ''}</span>
              <button className="btn btn-sm" onClick={() => edit(t)}>Cerrar / editar</button>
            </div>) })}
        </div>
      )}

      {st.n > 0 ? (
        <>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card-title">Resultado acumulado ({cur})</div>
            <ResponsiveContainer width="100%" height={210}>
              <AreaChart data={curve}>
                <defs><linearGradient id="gcr" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#F59E0B" stopOpacity={.3} /><stop offset="95%" stopColor="#F59E0B" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.04)" />
                <XAxis dataKey="x" tick={{ fontSize: 9, fill: '#4A6080' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 9, fill: '#4A6080' }} tickLine={false} axisLine={false} />
                <ReferenceLine y={0} stroke="#2A3A52" />
                <Tooltip contentStyle={tip} formatter={v => [money(v), 'Acumulado']} />
                <Area type="monotone" dataKey="neto" stroke="#F59E0B" strokeWidth={2.2} fill="url(#gcr)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card-title">Por período<span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>{[['day', 'Días'], ['week', 'Semanas'], ['month', 'Meses']].map(([v, l]) => <button key={v} className={`chip ${by === v ? 'active-blue' : ''}`} onClick={() => setBy(v)}>{l}</button>)}</span></div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 460 }}>
                <thead><tr style={{ fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.08em' }}>{['Período', 'Neto', cap ? '% capital' : null, 'Ops', 'W / L / BE', 'Win rate'].filter(Boolean).map((h, i) => <th key={h} style={{ padding: '6px 8px', textAlign: i ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
                <tbody>{[...periods].reverse().map(p => (
                  <tr key={p.key} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ padding: 8 }}>{p.label}</td>
                    <td style={{ padding: 8, textAlign: 'right', color: tone(p.neto), fontWeight: 600 }}>{money(p.neto)}</td>
                    {cap ? <td style={{ padding: 8, textAlign: 'right', color: tone(p.neto) }}>{pctAt(p.neto, p.start, p.end)}</td> : null}
                    <td style={{ padding: 8, textAlign: 'right' }}>{p.n}</td>
                    <td style={{ padding: 8, textAlign: 'right', color: 'var(--text2)' }}>{p.w} / {p.l} / {p.be}</td>
                    <td style={{ padding: 8, textAlign: 'right' }}>{p.wr !== null ? p.wr + '%' : '—'}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12, marginBottom: 12 }}>
            <Breakdown title="Long vs Short" groups={group(t => t.direccion || '—')} />
            <Breakdown title="Spot vs Futuros" groups={group(t => t.mercado || '—')} />
            <Breakdown title="Par" groups={group(t => t.par || '—')} />
            <Breakdown title="Según el plan" groups={group(t => t.plan || 'Sin dato')} />
            <Breakdown title="Estado emocional" groups={group(t => t.emo || 'Sin dato')} />
            <Breakdown title="Setup" groups={group(t => t.setup || 'Sin dato')} />
          </div>
        </>
      ) : !f && (
        <div className="card" style={{ marginBottom: 12, fontSize: 13, color: 'var(--text2)', lineHeight: 1.7 }}>
          Todavía no hay operaciones. Tocá <b>+ Nueva operación</b>: par, cantidad, precio de entrada y de salida. Si cargás el stop, además ves cuántas R ganaste o perdiste.
        </div>
      )}

      {list.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="card-title" style={{ padding: '16px 20px 0' }}>Registro de operaciones</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 780 }}>
              <thead><tr style={{ fontSize: 9.5, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.08em', background: 'var(--bg3)' }}>
                {['Fecha', 'Horario', 'Par', 'Tipo', 'Cantidad', 'Entrada → salida', 'Neto', 'R', 'Resultado', ''].map((h, i) => <th key={i} style={{ padding: '8px 10px', textAlign: i >= 4 && i <= 7 ? 'right' : 'left' }}>{h}</th>)}
              </tr></thead>
              <tbody>{vis.map(t => { const p = cPnl(t), r = cResult(t); return (
                <tr key={t.id} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>{t.fecha}</td>
                  <td style={{ padding: '8px 10px', color: 'var(--text3)', whiteSpace: 'nowrap' }}>{t.hora_in || '—'}{t.hora_out ? ` – ${t.hora_out}` : ''}</td>
                  <td style={{ padding: '8px 10px' }}>{t.par}</td>
                  <td style={{ padding: '8px 10px' }}>{t.mercado} {t.direccion}{+t.apalancamiento > 1 ? ` x${t.apalancamiento}` : ''}{t.margen ? <span style={{ color: 'var(--text3)', fontSize: 11 }}> · {t.margen.toLowerCase()}</span> : null}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right' }}>{(+t.cantidad).toLocaleString('es-AR', { maximumFractionDigits: 8 })}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>{(+t.precio_in).toLocaleString('es-AR')} → {cIsOpen(t) ? '…' : salidasOf(t).length ? salidasOf(t).map(x => (+x.precio).toLocaleString('es-AR')).join(' / ') : (+t.precio_out).toLocaleString('es-AR')}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right', color: tone(p.neto), fontWeight: 600 }}>{money(p.neto)}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right', color: tone(p.r) }}>{p.r !== null ? (p.r > 0 ? '+' : '') + p.r.toFixed(2) + 'R' : '—'}</td>
                  <td style={{ padding: '8px 10px', color: resColor(r), fontWeight: 600 }}>{r}</td>
                  <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', textAlign: 'right' }}><button className="btn btn-sm" onClick={() => edit(t)}>✎</button> <button className="btn btn-sm" onClick={() => del(t)}>✕</button></td>
                </tr>) })}</tbody>
            </table>
          </div>
          {pages > 1 && <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', fontSize: 12, color: 'var(--text3)', borderTop: '1px solid var(--border)' }}>
            <button className="btn btn-sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>‹ Anterior</button><span>Página {page} de {pages}</span><button className="btn btn-sm" disabled={page === pages} onClick={() => setPage(p => p + 1)}>Siguiente ›</button></div>}
        </div>
      )}
    </div>
  )
}
