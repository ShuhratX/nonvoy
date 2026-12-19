import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api } from './api'

// ---------- formatlash ----------
export const fmt = n => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
export const som = n => fmt(n) + ' so‘m'
export const r2 = x => Math.round(x * 100) / 100
export const r3 = x => Math.round(x * 1000) / 1000
export const num = v => Math.max(0, parseFloat(v) || 0)
export const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
const DAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba']
export const dfmt = d => d ? +d.slice(8, 10) + '-' + MONTHS[+d.slice(5, 7) - 1] : '—'
export const todayLabel = () => { const d = new Date(); return DAYS[d.getDay()] + ', ' + d.getDate() + '-' + MONTHS[d.getMonth()] }
export const mlabel = m => { const x = MONTHS[+m.slice(5) - 1]; return x[0].toUpperCase() + x.slice(1) + ' ' + m.slice(0, 4) }
export const shiftM = (m, k) => { const d = new Date(+m.slice(0, 4), +m.slice(5) - 1 + k, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') }
export const dayDiff = d => Math.round((new Date(new Date().toDateString()) - new Date(d + 'T00:00:00')) / 864e5)
export const agoTxt = d => { if (!d) return 'hali ishlatmagan'; const n = dayDiff(d); return n <= 0 ? 'bugun' : n === 1 ? 'kecha' : n + ' kun oldin' }
const SUB = { kg: ['g', 1000], l: ['ml', 1000], dona: ['dona', 1] }
export const subOf = unit => SUB[unit] || ['', 1]
export const gq = (q, unit) => { const [u, k] = subOf(unit); return String(r3(q * k)).replace('.', ',') + ' ' + u }
export const STAGES = [
  { key: 'qorish', name: 'Qorish', to: 'Qorishga', done: 'Qorildi' },
  { key: 'oshirish', name: 'Oshirish', to: 'Oshirishga', done: 'Oshdi' },
  { key: 'zuvala', name: 'Zuvala', to: 'Zuvalaga', done: 'Zuvala qilindi' },
  { key: 'pishirish', name: 'Pishirish', to: 'Pishirishga', done: 'Pishdi' },
  { key: 'sotuv', name: 'Sotuv', to: 'Sotuvga', done: 'Sotuvda' }
]
export const ROLE_STAGES = { xamirchi: ['qorish', 'oshirish'], zuvalachi: ['zuvala'], yopuvchi: ['pishirish'], sotuvchi: [] }
export const ROLES = [['xamirchi', 'Xamirchi'], ['zuvalachi', 'Zuvalachi'], ['yopuvchi', 'Yopuvchi'], ['sotuvchi', 'Sotuvchi']]
/** Foydalanuvchining barcha rollari (eski javoblarda faqat role bo'ladi). */
export const rolesOf = u => u?.roles?.length ? u.roles : u ? [u.role] : []
export const isSeller = u => rolesOf(u).includes('sotuvchi')
export const isMaker = u => rolesOf(u).some(r => r !== 'sotuvchi' && ROLE_STAGES[r])
export const ROLE_NAME = Object.fromEntries(ROLES)
/** Rol uchun 1 xamir haqi (eski javoblarda faqat rate bo'ladi). */
export const rateOf = (u, role) => u?.rates?.[role] ?? u?.rate ?? 0
/** "Har bir rol — alohida haq" matni: "Xamirchi 40 000 · Zuvalachi 30 000" yoki bitta rolda "40 000". */
export const ratesTxt = u => { const rs = rolesOf(u); return rs.length > 1 ? rs.map(r => ROLE_NAME[r] + ' ' + fmt(rateOf(u, r))).join(' · ') : fmt(rateOf(u, rs[0])) }
export const stagesOf = u => rolesOf(u).flatMap(r => ROLE_STAGES[r] || [])

// qidiruv: so'zlarning istalgan joyidan
const nz = t => String(t || '').toLowerCase().replace(/[‘’'ʻʼ`“”"«»]/g, '')
export function nameMatch(list, q) {
  const T = nz(q).split(/\s+/).filter(Boolean)
  if (!T.length) return null
  return list.filter(c => { const n = nz(c.name), ph = String(c.phone || '').replace(/\D/g, ''); return T.every(t => n.includes(t) || (/^\d+$/.test(t) && ph.includes(t))) })
}
export function Hl({ text, q }) {
  text = String(text || '')
  const low = text.toLowerCase(), m = new Array(text.length).fill(false)
  String(q || '').toLowerCase().split(/\s+/).filter(Boolean).forEach(t => { let i = low.indexOf(t); while (i > -1) { for (let j = i; j < i + t.length; j++) m[j] = true; i = low.indexOf(t, i + 1) } })
  const parts = []; let cur = '', on = false
  for (let i = 0; i < text.length; i++) { if (m[i] !== on) { if (cur) parts.push([on, cur]); cur = ''; on = m[i] } cur += text[i] }
  if (cur) parts.push([on, cur])
  return <>{parts.map(([o, t], i) => o ? <mark key={i}>{t}</mark> : <span key={i}>{t}</span>)}</>
}

// ---------- ikonkalar ----------
const IC = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  prod: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></>,
  cart: <><circle cx="9" cy="20" r="1.4" /><circle cx="18" cy="20" r="1.4" /><path d="M2 3h3l2.5 12h12L22 7H6" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .8 3.2 2.6 3.6 5.2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M5 12h14M13 6l6 6-6 6" />,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  store: <><path d="M4 10v10h16V10" /><path d="M3 10l2-6h14l2 6" /><path d="M9 20v-5h6v5" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  dough: <><path d="M4 15c0-4 3.6-7 8-7s8 3 8 7c0 1.7-1.3 3-3 3H7c-1.7 0-3-1.3-3-3Z" /><path d="M9 12c.6-.6 1.4-1 2.2-1" /></>,
  tag: <><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><circle cx="7.5" cy="7.5" r="1.3" /></>,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M14 6l4 4" /></>,
  wallet: <><rect x="3" y="6" width="18" height="14" rx="2.5" /><path d="M3 10.5h18M16 15h2" /><path d="M6 6l9-3 1.2 3" /></>,
  chart: <path d="M4 20V11M10 20V5M16 20v-6M2 20h20" />,
  truck: <><path d="M2 6h11v10H2zM13 10h4l4 4v2h-8z" /><circle cx="6" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></>,
  box: <><path d="M21 8l-9-5-9 5 9 5 9-5Z" /><path d="M3 8v8l9 5 9-5V8M12 13v8" /></>,
  logout: <><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" /><path d="M14 17l5-5-5-5M19 12H8" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>
}
export const Icon = ({ n, s }) => <svg className="i" viewBox="0 0 24 24" style={s ? { width: s, height: s } : undefined}>{IC[n]}</svg>

// ---------- ilova konteksti ----------
const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)

export function AppProvider({ children, value }) { return <AppCtx.Provider value={value}>{children}</AppCtx.Provider> }

export function useLoad(path, deps = []) {
  const { ver } = useApp()
  const [state, set] = useState({ data: null, err: null })
  const reload = useCallback(() => {
    if (!path) return Promise.resolve()
    return api(path).then(data => set({ data, err: null })).catch(err => set(s => ({ data: s.data, err: err.message })))
  }, [path])
  useEffect(() => { reload() }, [reload, ver, ...deps])
  return { ...state, reload }
}

export function useBusy() {
  const { toast } = useApp()
  const [busy, setBusy] = useState(false)
  const run = async fn => {
    if (busy) return
    setBusy(true)
    try { await fn() } catch (e) { toast(e.message, true) } finally { setBusy(false) }
  }
  return [busy, run]
}

// ---------- UI qismlari ----------
export const Loading = () => <div className="empty">Yuklanmoqda…</div>
export const Empty = ({ children, card }) => <div className={'empty' + (card ? ' card' : '')}>{children}</div>
export const Sec = ({ children, link, onLink, style }) => <h3 className="sec" style={style}>{children}{link && <a onClick={onLink}>{link}</a>}</h3>

export function Hero({ lbl, big, unit = 'so‘m', sub, cells, style }) {
  return <section className="hero" style={style}>
    <div className="lbl">{lbl}</div>
    <div className="big">{big} {unit && <small>{unit}</small>}</div>
    {sub && <div className="lbl">{sub}</div>}
    {cells && <div className="row3">{cells.map(([s, b], i) => <div key={i}><span>{s}</span><b>{b}</b></div>)}</div>}
  </section>
}
export const BLUE = { background: 'radial-gradient(120% 120% at 100% 0%,#6E95C9 0%,#3A66A0 45%,#203E66 100%)', boxShadow: '0 10px 26px rgba(32,62,102,.3)' }
export const GREEN = { background: 'radial-gradient(120% 120% at 100% 0%,#5FB487 0%,#2E8A57 45%,#1D5C3A 100%)', boxShadow: '0 10px 26px rgba(29,92,58,.3)' }

export function Prev({ rows, style }) {
  return <div className="prev" style={style}>{rows.filter(Boolean).map((r, i) => {
    if (!Array.isArray(r)) return <div key={i} style={{ color: r.color || 'var(--red)' }}>{r.text}</div>
    const [l, v, o = {}] = r
    return <div key={i} className={o.tot ? 'tot' + (o.c ? ' c' : '') : ''}><span>{l}</span><b style={o.color ? { color: o.color } : undefined}>{v}</b></div>
  })}</div>
}

export const Avatar = ({ name, cls = '' }) => <div className={'av ' + cls}>{(String(name || '').replace(/[“”"]/g, '').trim()[0]) || '?'}</div>
export const debtTag = d => d > 0 ? <span className="bal n">Qarz {fmt(d)}</span> : <span className="bal z">Qarz yo‘q</span>
export const supTag = d => d > 0 ? <span className="bal n">Qarzimiz {fmt(d)}</span> : <span className="bal z">Qarz yo‘q</span>
export const balTag = v => v > 0 ? <span className="bal p">Haqdor {fmt(v)}</span> : v < 0 ? <span className="bal n">Qarzdor {fmt(-v)}</span> : <span className="bal z">Hisob teng</span>
export const balTxt = v => v > 0 ? 'haqdor ' + fmt(v) : v < 0 ? 'qarzdor ' + fmt(-v) : 'teng'

export function Spark({ a, big }) {
  const mx = Math.max(1, ...a)
  return <div className={'spark' + (big ? ' big' : '')}>{a.map((v, i) => <i key={i} className={v ? '' : 'z'} style={{ height: (v ? Math.max(10, v / mx * 100) : 8) + '%' }} />)}</div>
}

export function Num({ label, value, onChange, unit, ...p }) {
  return <label className="fld"><span>{label}</span><div className="inp"><input type="number" inputMode="decimal" value={value} onChange={e => onChange(e.target.value)} {...p} />{unit && <em>{unit}</em>}</div></label>
}
export function Text({ label, value, onChange, ...p }) {
  return <label className="fld"><span>{label}</span><div className="inp"><input value={value} onChange={e => onChange(e.target.value)} {...p} /></div></label>
}
export function Seg({ value, onChange, options, id, wrap }) {
  return <div className="segc" id={id} style={wrap ? { flexWrap: 'wrap' } : undefined}>{options.map(([v, l]) =>
    <button type="button" key={v} className={value === v ? 'on' : ''} style={wrap ? { flex: '1 1 40%' } : undefined} onClick={() => onChange(v)}>{l}</button>)}</div>
}
export function Switch({ on, onChange, label, sub }) {
  return <div className="sw"><div><b>{label}</b><span>{sub}</span></div><button type="button" className={'tg' + (on ? ' on' : '')} onClick={() => onChange(!on)} aria-label={label} /></div>
}
export function Amts({ list, onPick }) {
  return <div className="amts">{list.map(([v, l]) => <button type="button" key={l} onClick={() => onPick(v)}>{l}</button>)}</div>
}
export const short = a => a >= 1e6 ? a / 1e6 + ' mln' : a / 1000 + ' ming'

/** Ism/telefon bo'yicha tanlash (mijoz, ta'minotchi). */
export function SearchPick({ items, value, onChange, placeholder, cls, tag, sub, newLabel, onNew }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const picked = items.find(x => x.id === value)
  if (picked) return <div className="cpick"><span>{picked.name}{picked.phone ? ' · ' + picked.phone : ''}</span><button type="button" onClick={() => { onChange(null); setQ('') }}>O‘zgartirish</button></div>
  const M = nameMatch(items, q)
  const list = (M ?? [...items].sort((a, b) => (b.debt || 0) - (a.debt || 0))).slice(0, 6)
  return <>
    <div className="inp"><input value={q} placeholder={placeholder} autoComplete="off" onFocus={() => setOpen(true)} onChange={e => { setQ(e.target.value); setOpen(true) }} /></div>
    {open && list.length > 0 && <div className="cres">{list.map(x => <div className="ci" key={x.id} onClick={() => { onChange(x.id); setOpen(false) }}>
      <Avatar name={x.name} cls={cls} /><div style={{ flex: 1, minWidth: 0 }}><b><Hl text={x.name} q={q} /></b><span>{sub ? sub(x) : ''}<Hl text={x.phone} q={q} /></span></div>{tag && tag(x)}</div>)}</div>}
    {onNew && <a className="lnk" onClick={() => onNew(q)}>{newLabel}</a>}
  </>
}

// ---------- pastdan chiqadigan oyna ----------
export function SheetHost({ node, close }) {
  const [open, setOpen] = useState(false)
  const last = useRef(null)
  if (node) last.current = node
  useEffect(() => {
    if (node) { const t = requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true))); return () => cancelAnimationFrame(t) }
    setOpen(false)
    const t = setTimeout(() => { last.current = null }, 300)
    return () => clearTimeout(t)
  }, [node])
  if (!node && !last.current) return null
  return <div className={'sheet-wrap' + (open && node ? ' open' : '')}>
    <div className="scrim" onClick={close} />
    <div className="sheet"><div className="grab" />{node || last.current}</div>
  </div>
}

export function Toast({ t }) {
  return <div className={'toast' + (t ? ' show' : '')} style={t?.err ? { background: 'var(--red)', color: '#fff' } : undefined}>
    {t && <Icon n={t.err ? 'next' : 'check'} s={18} />}{t?.text}
  </div>
}
