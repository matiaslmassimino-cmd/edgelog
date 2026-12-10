import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import useData from '../hooks/useData'
import useToast from '../hooks/useToast'
import Dashboard from './Dashboard'
import DiarioPage from './DiarioPage'
import CuentasPage from './CuentasPage'
import CalcPage from './CalcPage'
import HistorialPage from './HistorialPage'
import OperativaPage from './OperativaPage'
import FondeadasPage from './FondeadasPage'
import ResumenPage from './ResumenPage'
import ReglasPage from './ReglasPage'
import AjustesPage from './AjustesPage'
import RendimientoPage from './RendimientoPage'
import EconomiaPage from './EconomiaPage'
import OpcionesPage from './OpcionesPage'
import CriptoPage from './CriptoPage'
import CapitalPropioPage from './CapitalPropioPage'

const NAV = [
  { group: null, items: [
    { id: 'resumen', icon: '▣', label: 'Resumen ejecutivo' },
    { id: 'dashboard', icon: '◈', label: 'Inicio' },
    { id: 'diario', icon: '✦', label: 'Diario de hoy' },
  ]},
  { group: 'Resultados', items: [
    { id: 'rendimiento', icon: '◉', label: 'Rendimiento' },
    { id: 'economia', icon: '$', label: 'Economía del negocio' },
    { id: 'propio', icon: '◎', label: 'Capital propio' },
  ]},
  { group: 'Análisis', items: [
    { id: 'periodos', icon: '◫', label: 'Operativa y disciplina' },
    { id: 'historial', icon: '▸', label: 'Historial' },
  ]},
  { group: 'Otros mercados', items: [
    { id: 'opciones', icon: '◆', label: 'Opciones GGAL' },
    { id: 'cripto', icon: '₿', label: 'Cripto BTC' },
  ]},
  { group: 'Gestión', items: [
    { id: 'cuentas', icon: '⚡', label: 'Mis cuentas' },
    { id: 'fondeadas', icon: '↧', label: 'Retiros y fondeo' },
    { id: 'calc', icon: '◇', label: 'Calculadora' },
  ]},
  { group: 'Personal', items: [
    { id: 'reglas', icon: '§', label: 'Mis reglas' },
    { id: 'ajustes', icon: '⊙', label: 'Ajustes' },
  ]},
]

function Clock() {
  const [time, setTime] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  const hh = String(time.getHours()).padStart(2, '0')
  const mm = String(time.getMinutes()).padStart(2, '0')
  const ss = String(time.getSeconds()).padStart(2, '0')
  const dateStr = time.toLocaleDateString('es-AR', { weekday: 'short', day: '2-digit', month: 'short' }).toUpperCase()
  return (
    <div>
      <div className="sb-clock">{hh}:{mm}:{ss}</div>
      <div className="sb-date-mini">{dateStr}</div>
    </div>
  )
}

export default function AppShell({ session }) {
  const [active, setActive] = useState('resumen')
  const data = useData(session.user.id)
  const { toast, ToastContainer } = useToast()

  async function handleLogout() {
    await supabase.auth.signOut()
  }

  const ctx = { ...data, toast, userId: session.user.id }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sb-brand">
          <div className="sb-logo">Edge<em>Log</em></div>
        </div>
        <div className="sb-tagline">PROP FIRM JOURNAL</div>
        <nav className="sb-nav">
          {NAV.map((section, si) => (
            <div key={si}>
              {section.group && <span className="sb-group-label">{section.group}</span>}
              {section.items.map(item => (
                <button
                  key={item.id}
                  className={`sb-btn ${active === item.id ? 'active' : ''}`}
                  onClick={() => setActive(item.id)}
                >
                  <span className="sb-icon">{item.icon}</span>
                  {item.label}
                </button>
              ))}
              {si < NAV.length - 1 && <div className="sb-div" />}
            </div>
          ))}
        </nav>
        <div className="sb-bottom">
          <div className="sb-user">{data.profile?.name || 'Trader'}</div>
          <Clock />
          <button className="sb-logout" onClick={handleLogout}>Cerrar sesión</button>
        </div>
      </aside>

      <main className="main-content">
        {active === 'dashboard'   && <Dashboard ctx={ctx} go={setActive} />}
        {active === 'diario'      && <DiarioPage ctx={ctx} />}
        {active === 'cuentas'     && <CuentasPage ctx={ctx} />}
        {active === 'fondeadas'   && <FondeadasPage ctx={ctx} />}
        {active === 'calc'        && <CalcPage ctx={ctx} />}
        {active === 'historial'   && <HistorialPage ctx={ctx} />}
        {active === 'periodos'    && <OperativaPage ctx={ctx} />}
        {active === 'rendimiento' && <RendimientoPage ctx={ctx} />}
        {active === 'economia' && <EconomiaPage ctx={ctx} />}
        {active === 'opciones' && <OpcionesPage ctx={ctx} />}
        {active === 'cripto' && <CriptoPage ctx={ctx} />}
        {active === 'propio' && <CapitalPropioPage ctx={ctx} />}
        {active === 'resumen'     && <ResumenPage ctx={ctx} go={setActive} />}
        {active === 'reglas'      && <ReglasPage ctx={ctx} />}
        {active === 'ajustes'     && <AjustesPage ctx={ctx} />}
      </main>

      <ToastContainer />
    </div>
  )
}
