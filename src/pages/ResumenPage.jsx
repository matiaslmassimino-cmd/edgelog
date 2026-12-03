import { calcPeriodReturns, calcPeriodStats, calcPeriodNow, calcSimulatedAccount, calcFundedSummary, calcBusiness, calcEvaluationStats, calcExecutionSplit, calcSetups, calcStreaks, calcDayStatus, riskOf, isClosed } from '../lib/metrics'
import { pct, usd, usdPlain, tone } from '../components/Pct'

// Resumen ejecutivo: una lectura de 1 minuto. Todo en % (operativa como una sola cuenta) y $ (dinero real).
const serif = "'DM Serif Display', serif"

function Num({ label, value, sub, color }) {
  return (
    <div className="card" style={{ padding: '16px 18px' }}>
      <div style={{ fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '.12em', fontWeight: 600, marginBottom: 8 }}>{label}</div>
      <div style={{ fontFamily: serif, fontSize: 30, lineHeight: 1, color: color || 'var(--text)' }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 6, lineHeight: 1.45 }}>{sub}</div>}
    </div>
  )
}

function Point({ kind, title, text }) {
  const c = kind === 'good' ? 'var(--green)' : kind === 'bad' ? 'var(--red)' : 'var(--amber)'
  return (
    <div style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: c, marginTop: 7, flexShrink: 0 }} />
      <div><div style={{ fontSize: 14, color: 'var(--text)', fontWeight: 600, marginBottom: 2 }}>{title}</div><div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.6 }}>{text}</div></div>
    </div>
  )
}

const perTrade = r => (r > 0 ? '+' : '') + r.toFixed(2) + '%'

export default function ResumenPage({ ctx, go }) {
  const { trades, accounts, withdrawals } = ctx
  const funded = calcFundedSummary(trades, accounts)
  const sim = calcSimulatedAccount(trades, accounts, 'funded')
  const months = calcPeriodReturns(trades, accounts, { scope: 'funded', by: 'month' })
  const mS = calcPeriodStats(months)
  const now = calcPeriodNow(trades, accounts, 'funded')
  const biz = calcBusiness(trades, accounts, withdrawals)
  const evals = calcEvaluationStats(accounts)
  const today = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const day = calcDayStatus(trades, today)
  const streaks = calcStreaks(trades)
  const first = months[0]

  // ── Hallazgos automáticos (solo con muestra suficiente) ──
  const points = []
  const split = calcExecutionSplit(trades)
  if (split.exact.n >= 15 && split.rest.n >= 15) {
    const d = split.exact.avgR - split.rest.avgR
    if (d > 0.2) points.push({ kind: 'good', title: 'Tu ventaja está en el plan completo', text: `Con el plan 100% exacto ganás ${perTrade(split.exact.avgR)} por trade (arriesgando 1%); fuera del plan, ${perTrade(split.rest.avgR)}. ${split.rest.avgR < 0 ? 'Los trades parciales te restan: filtrarlos es la mejora más grande disponible.' : ''}` })
  }
  const sets = calcSetups(trades), cnt = {}, byN = { 1: [], 2: [], 3: [] }
  sets.forEach(g => { cnt[g.fecha] = (cnt[g.fecha] || 0) + 1; byN[Math.min(cnt[g.fecha], 3)].push(g) })
  const avgSet = arr => arr.reduce((s, g) => s + g.rAvg, 0) / arr.length
  if (byN[1].length >= 15 && byN[3].length >= 8) {
    const a1 = avgSet(byN[1]), a3 = avgSet(byN[3])
    if (a3 < a1 - 0.2) points.push({ kind: 'bad', title: 'El tercer setup del día te cuesta', text: `Tu 1º setup del día rinde ${perTrade(a1)} por trade; del 3º en adelante, ${perTrade(a3)} (${byN[3].length} casos). La regla de cortar en 2 setups está respaldada por tus datos.` })
    else if (a3 >= a1) points.push({ kind: 'good', title: 'Los setups tardíos no te perjudican', text: `El 3º setup del día rinde ${perTrade(a3)} vs ${perTrade(a1)} el primero.` })
  }
  const per = funded.perAccount.filter(x => x.n >= 5)
  if (per.length >= 2) {
    const worst = per.reduce((a, b) => b.pct < a.pct ? b : a), best = per.reduce((a, b) => b.pct > a.pct ? b : a)
    if (worst.pct < 0 && best.pct > 0) points.push({ kind: 'bad', title: `La cuenta ${worst.nombre} (${usdPlain(worst.capital)}) explica la pérdida en dólares`, text: `Rindió ${pct(worst.pct)} (${usd(worst.usd)}) mientras ${best.nombre} hizo ${pct(best.pct)}. Una cuenta grande que va mal borra lo ganado en las chicas: en las de mayor tamaño conviene el riesgo más bajo y solo setups exactos.` })
  }
  const hi = trades.filter(t => isClosed(t) && riskOf(t) > 2), lo = trades.filter(t => isClosed(t) && riskOf(t) > 0 && riskOf(t) <= 1.5)
  const avgR = arr => arr.reduce((x, t) => x + (t.r_pnl || 0) / riskOf(t), 0) / arr.length
  if (hi.length >= 15 && lo.length >= 15 && avgR(hi) < 0 && avgR(lo) > 0) points.push({ kind: 'bad', title: 'Arriesgar más de 2% te hace perder', text: `Con más de 2% de riesgo rendís ${perTrade(avgR(hi))} por trade (${hi.length} trades); hasta 1,5%, ${perTrade(avgR(lo))}. Subir el riesgo coincide con tus peores decisiones: en challenges, 2% como techo.` })
  const fundedTrades = trades.filter(t => isClosed(t) && funded.trades.includes(t))
  const highRisk = fundedTrades.filter(t => riskOf(t) > 1.5)
  if (highRisk.length) points.push({ kind: 'warn', title: `${highRisk.length} trade(s) en fondeadas con más de 1,5% de riesgo`, text: 'Tu regla para fondeadas es 1–1,5%. Revisalos en Historial (filtro "Solo fondeadas").' })
  if (mS && mS.n >= 3) points.push({ kind: mS.posPct >= 60 ? 'good' : 'warn', title: `${mS.pos} de ${mS.n} meses positivos en fondeadas`, text: `Promedio ${pct(mS.avg)} por mes (mediana ${pct(mS.med)}). Mejor mes ${mS.best.label} ${pct(mS.best.pct)}, peor ${mS.worst.label} ${pct(mS.worst.pct)}.` })
  if (streaks.type === 'Loss' && streaks.cur >= 3) points.push({ kind: 'bad', title: `Racha actual: ${streaks.cur} setups perdedores`, text: `Tu peor racha histórica es ${streaks.maxL}. Bajá el riesgo al mínimo hasta cortar la racha.` })
  if (biz.costo === 0) points.push({ kind: 'warn', title: 'Falta un dato para saber si el negocio es rentable', text: 'Cargá cuánto pagaste por cada cuenta en "Economía del negocio" y acá vas a ver el neto real (cobrado − costos).' })

  const verdict = sim ? (sim.compound > 0 ? 'positiva' : 'negativa') : null

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Resumen ejecutivo</div>
        <div className="page-sub">Cómo vas, en un minuto. % = tu operativa en fondeadas como si fuera una sola cuenta · $ = dinero real.</div>
      </div>

      {sim && (
        <div className="card" style={{ marginBottom: 12, background: 'linear-gradient(135deg,#0F1E38,#111827)', borderColor: '#1E3A5F' }}>
          <div style={{ fontSize: 16, color: 'var(--text)', lineHeight: 1.75 }}>
            Desde {first ? first.label.replace(' ', " '") : 'el inicio'}, tu operativa en fondeadas es <b style={{ color: tone(sim.compound) }}>{verdict}: {pct(sim.compound)}</b> como si fuera una sola cuenta, con una caída máxima de <b>−{sim.maxDD}%</b>.
            {mS && <> En promedio ganás <b style={{ color: tone(mS.avg) }}>{pct(mS.avg)} por mes</b>.</>}
            {' '}En dinero, cobraste <b style={{ color: 'var(--green)' }}>{usdPlain(biz.cobrado)}</b>{biz.pendiente > 0 && <> y tenés <b>{usdPlain(biz.pendiente)}</b> pendiente</>}{biz.costo > 0 && <>; descontando lo que pagaste por cuentas, el neto es <b style={{ color: tone(biz.neto) }}>{usd(biz.neto)}</b></>}.
          </div>
          <div style={{ fontSize: 13.5, color: 'var(--text2)', marginTop: 10 }}>
            Este mes: <b style={{ color: tone(now.month.pct) }}>{pct(now.month.pct)}</b> ({usd(now.month.usd)}) · Esta semana: <b style={{ color: tone(now.week.pct) }}>{pct(now.week.pct)}</b> ({usd(now.week.usd)}) · Hoy: <span style={{ color: day.level === 'stop' ? 'var(--red)' : day.level === 'warn' ? 'var(--amber)' : 'var(--green)' }}>{day.level === 'stop' ? 'cortar la sesión' : day.level === 'warn' ? 'atención' : 'operable'}</span>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10, marginBottom: 12 }}>
        <Num label="Rentabilidad operativa" value={sim ? pct(sim.compound) : '—'} sub={sim ? `${sim.setups} setups en fondeadas` : 'sin trades en fondeadas'} color={tone(sim?.compound)} />
        <Num label="Promedio mensual" value={mS ? pct(mS.avg) : '—'} sub={mS ? `${mS.pos} de ${mS.n} meses positivos` : undefined} color={tone(mS?.avg)} />
        <Num label="Cobrado" value={usdPlain(biz.cobrado)} sub={biz.costo > 0 ? `neto ${usd(biz.neto)} tras costos` : 'costos sin cargar'} color="var(--green)" />
        <Num label="Capital fondeado" value={usdPlain(funded.capital)} sub={`${funded.accounts} cuenta(s) activa(s) · ${evals.passed} fases aprobadas, ${evals.lost} perdidas`} color="var(--gold)" />
      </div>

      <div className="card">
        <div className="card-title">Lo importante</div>
        {points.length ? points.map((p, i) => <Point key={i} {...p} />) : <div style={{ fontSize: 13, color: 'var(--text3)' }}>Todavía no hay datos suficientes para sacar conclusiones.</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          <button className="btn btn-sm" onClick={() => go?.('rendimiento')}>Ver rendimiento mes a mes →</button>
          <button className="btn btn-sm" onClick={() => go?.('periodos')}>Ver qué condiciones rinden →</button>
          {ctx.profile?.public_slug && <a className="btn btn-sm" href={`#/p/${ctx.profile.public_slug}`} target="_blank" rel="noreferrer">Abrir página pública ↗</a>}
        </div>
      </div>
    </div>
  )
}
