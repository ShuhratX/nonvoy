import { useNavigate } from 'react-router-dom'
import { Icon, STAGES, fmt, som, dfmt, useApp, isMaker, isSeller } from './lib'

// ---------- sahifa qobig'i ----------
function tabsFor(me, company) {
  const r = me.user.role
  if (r === 'super') return []
  if (r !== 'admin' && isSeller(me.user) && isMaker(me.user))
    return [['/', 'check', 'Vazifalar'], ['/today', 'prod', 'Xamirlar'], ['/sales', 'cart', 'Sotuv'], ['/stock', 'store', 'Ombor'], ['/me', 'users', 'Hisobim']]
  if (r === 'admin') return [['/', 'home', 'Asosiy'], ['/prod', 'prod', 'Xamirlar'], ['/sales', 'cart', 'Sotuv'], ['/kassa', 'wallet', 'Kassa'],
    company.use_mediators ? ['/med', 'users', 'Vositachilar'] : ['prices', 'tag', 'Narxlar']]
  if (isSeller(me.user)) return [['/', 'store', 'Ombor'], ['/sales', 'cart', 'Sotuv'], ['/me', 'users', 'Hisobim']]
  return [['/', 'check', 'Vazifalar'], ['/today', 'prod', 'Xamirlar'], ['/me', 'users', 'Hisobim']]
}

export function Shell({ title, sub, back, logo, right, active, fab, children }) {
  const nav = useNavigate()
  const app = useApp()
  const tabs = tabsFor(app.me, app.company || {})
  return <>
    <header className="top">
      {back && <button className="back" onClick={() => nav(back)} aria-label="Orqaga"><Icon n="back" /></button>}
      {logo && <div className="logo">N</div>}
      <div><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div>
      {right}
    </header>
    <main id="view">{children}</main>
    {fab && <button className="fab" onClick={fab[1]} style={!tabs.length ? { bottom: 'calc(24px + env(safe-area-inset-bottom))' } : undefined}><Icon n="plus" />{fab[0]}</button>}
    {tabs.length > 0 && <nav className="tabbar">{tabs.map(([to, ic, t]) =>
      <button key={to} className={'tab' + (active === to ? ' on' : '') + (to === '/sales' ? ' mid' : '')}
        onClick={() => to === 'prices' ? app.openPrices() : nav(to)}>
        {to === '/sales' ? <span className="ring"><Icon n={ic} /></span> : <Icon n={ic} />}{t}
      </button>)}</nav>}
  </>
}

export const HeadBtn = ({ icon, label, onClick }) => label
  ? <button className="hbtn" onClick={onClick}><Icon n={icon} s={18} />{label}</button>
  : <button className="back gear" onClick={onClick} aria-label={icon}><Icon n={icon} /></button>

// ---------- xamir ----------
export function badge(b) {
  if (b.stage < 4) return <span className="st-badge work">{STAGES[b.stage - 1]?.done || 'Yangi'}</span>
  if (b.left > 0) return <span className="st-badge sale">Sotuvda · {b.left} dona</span>
  return <span className="st-badge end">Yakunlandi</span>
}

export function Segs({ b }) {
  return <div className="seg">{STAGES.map((s, i) => {
    if (i < 4) return <i key={i} className={i < b.stage ? 'on' : ''} />
    if (b.stage < 4) return <i key={i} />
    if (b.left === 0) return <i key={i} className="sl" />
    return <i key={i} style={{ background: `linear-gradient(90deg,var(--green) ${b.sold / b.qty * 100}%,var(--line) 0)` }} />
  })}</div>
}

export function Stepper({ b }) {
  return <div className="stepper">{STAGES.map((s, i) => {
    let c = ''
    if (i < 4) { if (i < b.stage) c = 'done'; else if (i === b.stage) c = 'cur' } else if (b.stage >= 4) c = b.left === 0 ? 'sold' : 'cur'
    return <div key={i} className={'step ' + c}><div className="d">{c === 'done' || c === 'sold' ? <Icon n="check" s={14} /> : i + 1}</div>{s.name}</div>
  })}</div>
}

export function BatchCard({ b, onOpen, onNext, onSell }) {
  return <div className="card bcard" onClick={onOpen}>
    <div className="row"><div><div className="t">Xamir №{b.label}</div><div className="small muted">{dfmt(b.day)} · {b.type_name} · {b.kg} kg un · {b.qty} non</div></div>{badge(b)}</div>
    <Segs b={b} />
    {b.total != null && <div className="row small"><span className="muted">Jami xarajat: <b style={{ color: 'var(--ink)' }}>{som(b.total)}</b></span>
      <span className="unit muted">1 non: <b style={{ color: 'var(--crust)' }}>{fmt(b.unit)}</b> → <b style={{ color: 'var(--green)' }}>{fmt(b.price)}</b></span></div>}
    {b.stage < 4 && onNext && <button className="nextbtn" onClick={e => { e.stopPropagation(); onNext() }}>{STAGES[b.stage].to} o‘tkazish <Icon n="next" s={16} /></button>}
    {b.stage >= 4 && b.left > 0 && onSell && <button className="nextbtn" style={{ borderColor: 'var(--green)', background: 'var(--green-soft)', color: 'var(--green)' }}
      onClick={e => { e.stopPropagation(); onSell() }}>Sotish <Icon n="cart" s={16} /></button>}
  </div>
}

export function StaffCard({ b, canAct, onAct, onSplit }) {
  const nx = b.stage < 4 ? STAGES[b.stage] : null
  return <div className="card">
    <div className="row"><div><div style={{ fontWeight: 800, fontSize: 15 }}>Xamir №{b.label}</div>
      <div className="small muted">{dfmt(b.day)} · {b.type_name} · {b.kg} kg un · {b.stage >= 4 ? b.qty + ' non' : '≈ ' + b.plan + ' non'}</div></div>{badge(b)}</div>
    <Segs b={b} />
    {canAct && nx && b.stage < 3 && onSplit && <a className="lnk" style={{ display: 'block', textAlign: 'center', margin: '2px 0 4px' }} onClick={onSplit}>Xamirni bo‘lish — boshqa non ham qilish</a>}
    {canAct && nx ? <button className="nextbtn" onClick={onAct}><Icon n="check" s={16} /> {nx.name} bajarildi</button>
      : nx ? <div className="small muted">Navbatdagi bosqich: <b style={{ color: 'var(--ink)' }}>{nx.name}</b></div> : null}
  </div>
}

// ---------- sotuv qatori ----------
export function SaleRow({ s, admin }) {
  return <div className="li">
    <div className={'li-ic ' + (s.mediator ? 'med' : '')}><Icon n={s.mediator ? 'link' : 'store'} /></div>
    <div className="li-main"><b>{s.qty} × {s.type_name}</b>
      <span>{s.time} · №{s.batch_label} · {s.mediator || 'To‘g‘ridan-to‘g‘ri'}{s.debt > 0 ? ' · qarzga: ' + s.customer : ''}</span></div>
    <div className="li-end"><b>{fmt(s.total)}</b>
      {admin ? <span className={s.profit >= 0 ? 'pos' : 'neg'}>{s.profit >= 0 ? '+' : ''}{fmt(s.profit)} foyda</span>
        : <span className="small muted">{s.debt > 0 ? 'qarzga' : 'naqd'}</span>}</div>
  </div>
}
