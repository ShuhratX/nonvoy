import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, setToken } from '../api'
import { Shell, StaffCard, HeadBtn } from '../components'
import { Avatar, Empty, Hero, Hl, Icon, Loading, Sec, GREEN, debtTag, fmt, som, dfmt, nameMatch, useApp, useLoad } from '../lib'
import { SellSheet, CustomerSheet, NewCustomerSheet } from '../sheets/sales'
import { PhoneInput, phoneOk } from '../phone'

// ---------- kirish ----------
const DEMO = [['Asosiy admin', 'Barcha korxonalar nazorati', '+998 90 999 99 99', '0000'], ['Shuhrat', 'Bifoza non — admin', '+998 90 000 00 01', '1111'],
  ['Botir Qodirov', 'Xamirchi', '+998 90 111 11 11', '1111'], ['Sardor Aliyev', 'Zuvalachi', '+998 90 222 22 22', '1111'],
  ['Jahongir Tursunov', 'Yopuvchi', '+998 90 333 33 33', '1111'], ['Malika Usmonova', 'Sotuvchi', '+998 90 444 44 44', '1111']]

export function Login({ onLogin, demo }) {
  const [phone, setPhone] = useState(''), [pin, setPin] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const go = async (ph = phone, pn = pin) => {
    if (busy) return
    setErr('')
    if (!ph.trim() || !pn) return setErr('Telefon raqam va PIN kodni kiriting')
    if (!phoneOk(ph)) return setErr('Telefon raqamni to‘liq kiriting')
    setBusy(true)
    try { const r = await api('/auth/login', { method: 'POST', body: { phone: ph, pin: pn } }); setToken(r.token); onLogin(r) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return <main id="view"><div className="login"><div className="logo2">N</div><h1>Nonvoy</h1><div className="small muted" style={{ fontWeight: 600 }}>Ishlab chiqarish va savdo hisobi</div>
    <div className="card" style={{ marginTop: 18, textAlign: 'left' }}>
      <div className="fld" style={{ marginTop: 0 }}><span>Telefon raqam</span><PhoneInput value={phone} onChange={setPhone} autoComplete="username" /></div>
      <label className="fld"><span>PIN kod</span><div className="inp"><input type="password" inputMode="numeric" maxLength={8} placeholder="••••" value={pin} autoComplete="current-password"
        onChange={e => setPin(e.target.value.replace(/\D/g, ''))} onKeyDown={e => e.key === 'Enter' && go()} /></div></label>
      <div className="small" style={{ color: 'var(--red)', fontWeight: 700, marginTop: 8, minHeight: 16 }}>{err}</div>
      <button className="primary" style={{ marginTop: 4 }} disabled={busy} onClick={() => go()}>{busy ? 'Tekshirilmoqda…' : 'Kirish'}</button>
    </div>
    {demo && <><Sec style={{ textAlign: 'left' }}>Sinov uchun tezkor kirish</Sec>
      <div className="card" style={{ padding: '4px 14px', textAlign: 'left' }}>{DEMO.map(d => <div className="li" key={d[2]} style={{ cursor: 'pointer' }} onClick={() => go(d[2], d[3])}>
        <Avatar name={d[0]} cls="wk" /><div className="li-main"><b>{d[0]}</b><span>{d[1]} · PIN {d[3]}</span></div><div className="li-end muted"><Icon n="next" s={18} /></div></div>)}</div></>}
  </div></main>
}

// ---------- mijozlar qarzi bloki ----------
export function DebtCard() {
  const app = useApp(), nav = useNavigate()
  const C = useLoad('/customers')
  if (!C.data) return null
  const top = C.data.items.filter(x => x.debt > 0).slice(0, 3)
  return <>
    <Sec link="Barcha mijozlar" onLink={() => nav('/cust')}>Mijozlar qarzi</Sec>
    <div className="card">
      <div className="row"><div><div className="small muted">Umumiy qarz</div><b style={{ fontSize: 22, color: 'var(--red)', letterSpacing: '-.4px' }}>{som(C.data.total)}</b></div>
        <div style={{ textAlign: 'right' }} className="small muted">Bugun qarzga: <b style={{ color: 'var(--ink)' }}>{fmt(C.data.today_credit)}</b><br />Bugun qaytdi: <b style={{ color: 'var(--green)' }}>{fmt(C.data.today_repaid)}</b></div></div>
      {top.map(c => <div className="li" key={c.id} style={{ cursor: 'pointer' }} onClick={() => app.sheet.open(<CustomerSheet id={c.id} />)}>
        <Avatar name={c.name} cls="cu" /><div className="li-main"><b>{c.name}</b><span>{c.phone}</span></div><div className="li-end">{debtTag(c.debt)}</div></div>)}
    </div>
  </>
}

// ---------- mijozlar ----------
export function CustomersPage() {
  const app = useApp()
  const C = useLoad('/customers')
  const [q, setQ] = useState('')
  const items = C.data?.items || []
  const M = nameMatch(items, q), list = M ?? items
  return <Shell title="Mijozlar" sub="Qarzlar hisobi" back="/sales" active="/sales" fab={['Yangi mijoz', () => app.sheet.open(<NewCustomerSheet />)]}>
    {!C.data ? <Loading /> : <>
      <Hero lbl="Mijozlarning umumiy qarzi" big={fmt(C.data.total)} sub={`${items.filter(x => x.debt > 0).length} ta mijoz qarzdor · jami ${items.length} ta mijoz`} />
      <Sec>Mijozlar</Sec>
      <div className="inp" style={{ marginBottom: 10, background: 'var(--surface)' }}><input placeholder="Ism yoki telefon bo‘yicha qidiring" value={q} onChange={e => setQ(e.target.value)} /></div>
      {list.map(c => <div className="card wcard" key={c.id} onClick={() => app.sheet.open(<CustomerSheet id={c.id} />)}>
        <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}><Avatar name={c.name} cls="cu" />
          <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 14.5 }}><Hl text={c.name} q={q} /></b><div className="small muted">{c.phone ? <Hl text={c.phone} q={q} /> : 'Telefon yo‘q'}{c.limit ? ' · chegara ' + fmt(c.limit) : ''}</div></div>
          <div>{debtTag(c.debt)}</div></div>
        {c.limit > 0 && c.debt > c.limit && <div className="small" style={{ color: 'var(--red)', marginTop: 8, fontWeight: 700 }}>Qarz chegarasidan oshgan</div>}
      </div>)}
      {!items.length && <Empty card>Hali mijoz yo‘q</Empty>}
    </>}
  </Shell>
}

// ---------- tayyor non ombori ----------
export function StockPage({ active = '/' }) {
  const app = useApp(), admin = app.me.user.role === 'admin'
  const S = useLoad('/stock')
  const d = S.data
  const sell = id => app.sheet.open(<SellSheet batchId={id} />)
  return <Shell title="Ombor" sub={admin ? 'Tayyor va pishayotgan non' : `${app.me.user.name} · ${app.me.user.role_name} · ${app.company.name}`} back={admin ? '/' : null} active={admin ? '/sales' : active}
    right={!admin && <HeadBtn icon="logout" onClick={app.logout} />} fab={['Sotish', () => sell()]}>
    {!d ? <Loading /> : <>
      <Hero style={GREEN} lbl="Sotuvga tayyor non" big={fmt(d.totals.ready)} unit="dona"
        cells={[['Bugun yopildi', fmt(d.totals.baked)], ['Bugun sotildi', fmt(d.totals.sold)], ['Tayyorlanmoqda', '≈ ' + fmt(d.totals.coming)]]} />
      <Sec>Non turlari bo‘yicha</Sec>
      {d.types.map(x => <div className="card" key={x.type_id}><div className="stock"><div><b style={{ fontSize: 15.5 }}>{x.name}</b>
        <div className="small muted">{fmt(x.price)} so‘m · bugun yopildi {fmt(x.baked)} · sotildi {fmt(x.sold)}{x.coming ? ' · yo‘lda ≈ ' + fmt(x.coming) : ''}</div></div>
        <div className="n">{fmt(x.ready)}<small>tayyor</small></div></div></div>)}
      {!d.types.length && <Empty card>Hozircha non yo‘q</Empty>}
      <Sec>Tayyor partiyalar</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{d.ready.map(b => <div className="li" key={b.id}><div className="li-ic in"><Icon n="store" /></div>
        <div className="li-main"><b>Xamir №{b.label} · {b.type_name}</b><span>{dfmt(b.day)} · {b.times.pishirish} da yopildi · {b.qty} dona</span></div>
        <div className="li-end"><b style={{ color: 'var(--green)' }}>{b.left} dona</b><a className="small" style={{ color: 'var(--green)', fontWeight: 800, cursor: 'pointer' }} onClick={() => sell(b.id)}>Sotish</a></div></div>)}
        {!d.ready.length && <Empty>Tayyor non qolmagan</Empty>}</div>
      {d.baking.length > 0 && <><Sec>Tayyorlanmoqda</Sec>{d.baking.map(b => <StaffCard key={b.id} b={b} />)}</>}
    </>}
  </Shell>
}
