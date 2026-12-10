import { useState } from 'react'
import { fechaToInput, inputToFecha, isRealFecha, isFutureFecha, parseFecha } from '../lib/metrics'
import { saveMove, deleteMove } from '../lib/mercados'

// Depósitos y retiros de un mercado propio (opciones, cripto). fmt: formateador de moneda.
export default function Movimientos({ userId, mercado, moves, fmt, toast, onChange }) {
  const today = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` }
  const [f, setF] = useState(null)
  const list = [...moves].sort((a, b) => (parseFecha(b.fecha) || 0) - (parseFecha(a.fecha) || 0))
  const save = async () => {
    if (!isRealFecha(f.fecha) || isFutureFecha(f.fecha)) return toast('Fecha inválida', 'err')
    if (!(+f.monto > 0)) return toast('Monto inválido', 'err')
    try { await saveMove(userId, { id: f.id || Date.now(), mercado, fecha: f.fecha, tipo: f.tipo, monto: +f.monto, nota: f.nota || null }); toast('✓ Movimiento guardado', 'ok'); setF(null); onChange() }
    catch (e) { toast(e.message, 'err') }
  }
  const del = async m => { if (!window.confirm(`¿Borrar el ${m.tipo.toLowerCase()} de ${fmt(m.monto)} del ${m.fecha}?`)) return; try { await deleteMove(m.id); onChange() } catch (e) { toast(e.message, 'err') } }
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="card-title">Depósitos y retiros
        <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setF(f ? null : { fecha: today(), tipo: 'Retiro', monto: '', nota: '' })}>{f ? 'Cancelar' : '+ Movimiento'}</button>
      </div>
      {f && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, alignItems: 'end', marginBottom: 12 }}>
          <div className="fg"><label className="fl">Fecha</label><input className="fi" type="date" value={fechaToInput(f.fecha)} onChange={e => setF(p => ({ ...p, fecha: inputToFecha(e.target.value) }))} /></div>
          <div className="fg"><label className="fl">Tipo</label><div className="chip-group">{['Depósito', 'Retiro'].map(t => <button key={t} type="button" className={`chip ${f.tipo === t ? 'active-blue' : ''}`} onClick={() => setF(p => ({ ...p, tipo: t }))}>{t}</button>)}</div></div>
          <div className="fg"><label className="fl">Monto</label><input className="fi" type="number" step="any" value={f.monto} onChange={e => setF(p => ({ ...p, monto: e.target.value }))} /></div>
          <div className="fg"><label className="fl">Nota</label><input className="fi" value={f.nota} onChange={e => setF(p => ({ ...p, nota: e.target.value }))} placeholder="opcional" /></div>
          <button className="btn btn-main" onClick={save}>Guardar</button>
        </div>
      )}
      {list.length ? list.map(m => (
        <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
          <span>{m.fecha} · <b style={{ color: m.tipo === 'Retiro' ? 'var(--red)' : 'var(--green)' }}>{m.tipo}</b>{m.nota ? <span style={{ color: 'var(--text3)' }}> · {m.nota}</span> : null}</span>
          <span><b>{m.tipo === 'Retiro' ? '−' : '+'}{fmt(m.monto)}</b> <button className="btn btn-sm" onClick={() => setF({ ...m, monto: String(m.monto), nota: m.nota || '' })}>✎</button> <button className="btn btn-sm" onClick={() => del(m)}>✕</button></span>
        </div>
      )) : <div style={{ fontSize: 12, color: 'var(--text3)' }}>Sin movimientos. Cargá acá cada vez que ingreses o saques plata, así el % no confunde un retiro con una pérdida.</div>}
    </div>
  )
}
