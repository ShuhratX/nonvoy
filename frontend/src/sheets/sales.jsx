import { useEffect, useState } from 'react'
import { api } from '../api'
import { Icon, Loading, Num, Text, Prev, Seg, Sec, Amts, Avatar, SearchPick, debtTag, fmt, som, num, dfmt, short, useApp, useBusy, useLoad } from '../lib'
import { SaleRow } from '../components'
import { Btns } from './production'

// ---------- non sotish ----------
export function SellSheet({ batchId }) {
  const app = useApp(), admin = app.me.user.role === 'admin', co = app.company
  const R = useLoad('/batches?scope=ready')
  const Md = useLoad(co.use_mediators ? '/mediators' : null)
  const Cu = useLoad(co.use_debt ? '/customers' : null)
  const [bid, setBid] = useState(null)
  const [qty, setQty] = useState('10'), [price, setPrice] = useState('')
  const [ch, setCh] = useState('d'), [medId, setMedId] = useState(null)
  const [pm, setPm] = useState('n'), [cid, setCid] = useState(null), [nc, setNc] = useState(null), [paid, setPaid] = useState('0')
  const [busy, run] = useBusy()
  const ready = R.data || []
  useEffect(() => {
    if (R.data && bid == null && R.data.length) { const b = R.data.find(x => x.id === batchId) || R.data[0]; setBid(b.id); setPrice(String(b.price)) }
  }, [R.data])
  useEffect(() => { if (Md.data?.items?.length && medId == null) setMedId(Md.data.items[0].id) }, [Md.data])
  if (!R.data) return <Loading />
  if (!ready.length) return <><h2>Non sotish</h2><div className="empty">Sotuvga tayyor non yo‘q</div><button className="ghost" onClick={app.sheet.close}>Yopish</button></>
  const b = ready.find(x => x.id === bid) || ready[0]
  const q = Math.round(num(qty)), p = Math.round(num(price)), r = q * p, over = q > b.left
  const med = ch === 'm' ? (Md.data?.items || []).find(x => x.id === medId) : null
  const com = med ? (med.kind === 'per' ? Math.round(med.value * q) : Math.round(q * p * med.value / 100)) : 0
  const cost = (b.unit || 0) * q, pr = r - cost - com
  const custs = Cu.data?.items || [], cust = custs.find(x => x.id === cid)
  const pd = pm === 'q' ? Math.min(num(paid), r) : r, dbt = r - pd, old = cust ? cust.debt : 0
  const credit = pm === 'q'
  const bad = !q || !p || over || (credit && !cust && !(nc && nc.name.trim())) || (credit && num(paid) > r)
  const ok = () => run(async () => {
    const body = { batch_id: b.id, qty: q, price: p }
    if (med) body.mediator_id = med.id
    if (credit) { body.paid = Math.round(pd); if (nc) body.new_customer = { name: nc.name.trim(), phone: nc.phone.trim() }; else body.customer_id = cust.id }
    await api('/sales', { method: 'POST', body })
    app.sheet.close(); app.bump(); app.toast(`${q} dona sotildi${credit && dbt > 0 ? ' · qarzga yozildi' : ''}`)
  })
  return <>
    <h2>Non sotish</h2><div className="subt">{admin ? 'Tannarx va foyda darhol hisoblanadi' : 'Sotilgan non va to‘lovni kiriting'}</div>
    <label className="fld"><span>Qaysi xamirdan</span><div className="inp"><select value={b.id} onChange={e => { const x = ready.find(y => y.id === +e.target.value); setBid(x.id); setPrice(String(x.price)) }}>
      {ready.map(x => <option key={x.id} value={x.id}>№{x.label} · {x.type_name} · {x.left} dona qoldi</option>)}</select></div></label>
    <label className="fld"><span>Soni</span><div className="stepq">
      <button type="button" onClick={() => setQty(String(Math.max(1, q - 10)))}>−</button>
      <div className="inp"><input type="number" inputMode="numeric" value={qty} onChange={e => setQty(e.target.value)} /></div>
      <button type="button" onClick={() => setQty(String(Math.min(b.left, q + 10)))}>+</button></div></label>
    <Num label="1 dona narxi" value={price} onChange={setPrice} unit="so‘m" />
    {co.use_mediators && <label className="fld"><span>Savdo kanali</span><Seg value={ch} onChange={setCh} options={[['d', 'To‘g‘ridan-to‘g‘ri'], ['m', 'Vositachi orqali']]} /></label>}
    {ch === 'm' && <label className="fld"><span>Vositachi</span><div className="inp"><select value={medId || ''} onChange={e => setMedId(+e.target.value)}>
      {(Md.data?.items || []).map(m => <option key={m.id} value={m.id}>{m.name} · {m.code} · {m.kind === 'per' ? fmt(m.value) + ' so‘m / dona' : m.value + '%'}</option>)}</select></div></label>}
    {co.use_debt && <>
      <label className="fld"><span>To‘lov</span><Seg value={pm} onChange={setPm} options={[['n', 'Naqd'], ['q', 'Qarzga']]} /></label>
      {credit && <>
        <label className="fld"><span>Mijoz</span></label>
        {nc ? <div className="two">
          <label className="fld"><span>Ismi</span><div className="inp"><input value={nc.name} autoFocus onChange={e => setNc({ ...nc, name: e.target.value })} /></div></label>
          <label className="fld"><span>Telefon</span><div className="inp"><input type="tel" placeholder="+998" value={nc.phone} onChange={e => setNc({ ...nc, phone: e.target.value })} /></div></label>
        </div> : <SearchPick items={custs} value={cid} onChange={setCid} placeholder="Ism yoki telefon bo‘yicha qidiring" cls="cu" tag={x => debtTag(x.debt)}
          newLabel="+ Yangi mijoz qo‘shish" onNew={q2 => { setCid(null); setNc({ name: q2, phone: '' }) }} />}
        {nc && <a className="lnk" onClick={() => setNc(null)}>Ro‘yxatdan tanlash</a>}
        <Num label="Hozir to‘landi" value={paid} onChange={setPaid} unit="so‘m" />
      </>}
    </>}
    <Prev rows={[
      [admin ? 'Tushum' : 'Jami summa', som(r), admin ? {} : { tot: 1 }],
      admin && ['Tannarx (' + fmt(b.unit) + ' × ' + q + ')', '−' + fmt(cost)],
      admin && med && [med.name + ' haqi', '−' + fmt(com)],
      admin && ['Sof foyda', som(pr), { tot: 1, color: pr < 0 ? 'var(--red)' : undefined }],
      p && p !== b.price && ['Belgilangan narx', fmt(b.price) + ' so‘m', { color: 'var(--crust)' }],
      credit && (cust || nc) && ['Hozir to‘landi', fmt(pd)],
      credit && (cust || nc) && ['Qarzga yoziladi', fmt(dbt), { color: 'var(--red)' }],
      credit && (cust || nc) && [(cust ? cust.name : nc.name || 'Yangi mijoz') + ' qarzi', fmt(old) + ' → ' + fmt(old + dbt)],
      credit && !cust && !nc && { text: 'Mijozni tanlang yoki yangi mijoz qo‘shing', color: 'var(--crust)' },
      credit && cust && cust.limit > 0 && old + dbt > cust.limit && { text: `Qarz chegarasi ${fmt(cust.limit)} so‘mdan oshadi` },
      over && { text: `Omborda faqat ${b.left} dona bor` },
      credit && num(paid) > r && { text: 'To‘langan summa savdodan ko‘p' }
    ]} />
    <Btns busy={busy} green label="Savdoni saqlash" disabled={bad} onOk={ok} />
  </>
}

// ---------- mijozlar ----------
export function CustomerSheet({ id }) {
  const app = useApp()
  const C = useLoad('/customers/' + id)
  const [f, setF] = useState(null)
  const [busy, run] = useBusy()
  useEffect(() => { if (C.data && !f) setF({ phone: C.data.phone, limit: String(C.data.limit) }) }, [C.data])
  if (!C.data || !f) return <Loading />
  const c = C.data
  const save = () => api('/customers/' + id, { method: 'PATCH', body: { phone: f.phone, limit: Math.round(num(f.limit)) } })
  return <>
    <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}><Avatar name={c.name} cls="cu" /><div style={{ minWidth: 0 }}><h2>{c.name}</h2>
      <div className="subt">{c.phone ? <a href={'tel:' + c.phone.replace(/\s/g, '')} style={{ color: 'var(--crust)' }}>{c.phone}</a> : 'Telefon yo‘q'}</div></div><div style={{ marginLeft: 'auto' }}>{debtTag(c.debt)}</div></div>
    <div className="grid2" style={{ marginTop: 14 }}>
      <div className="mini" style={{ background: 'var(--red-soft)' }}><span>Umumiy qarz</span><b style={{ color: 'var(--red)' }}>{fmt(c.debt)}</b></div>
      <div className="mini"><span>Qarz chegarasi</span><b>{c.limit ? fmt(c.limit) : 'Belgilanmagan'}</b></div>
      <div className="mini"><span>Bu oy qarzga oldi</span><b>{fmt(c.month_credit)}</b></div>
      <div className="mini g"><span>Bu oy to‘ladi</span><b>{fmt(c.month_repaid)}</b></div>
    </div>
    <div className="two"><Text label="Telefon" type="tel" value={f.phone} onChange={v => setF({ ...f, phone: v })} /><Num label="Qarz chegarasi" value={f.limit} onChange={v => setF({ ...f, limit: v })} unit="so‘m" /></div>
    <Sec>Harakatlar</Sec>
    <div>{c.history.map((h, i) => <div className="li" key={i}><div className={'li-ic ' + (h.kind === 'repay' ? 'in' : 'out')}><Icon n={h.kind === 'repay' ? 'wallet' : 'cart'} /></div>
      <div className="li-main"><b>{h.title}</b><span>{dfmt(h.day)} · {h.time}{h.paid ? ' · ' + fmt(h.paid) + ' to‘langan' : ''}{h.note ? ' · ' + h.note : ''}</span></div>
      <div className="li-end"><b className={h.kind === 'repay' ? 'pos' : 'neg'} style={{ fontSize: 13.5 }}>{h.kind === 'repay' ? '−' : '+'}{fmt(h.amount)}</b></div></div>)}
      {!c.history.length && <div className="empty">Harakat yo‘q</div>}</div>
    <button className="primary g" disabled={c.debt <= 0 || busy} onClick={() => run(async () => { await save(); app.sheet.open(<RepaySheet c={c} />) })}><Icon n="wallet" /> Qarz to‘lovini qabul qilish</button>
    <button className="ghost" onClick={() => run(async () => { await save(); app.sheet.close(); app.bump() })}>Saqlash va yopish</button>
  </>
}

export function RepaySheet({ c }) {
  const app = useApp()
  const [a, setA] = useState(String(c.debt)), [note, setNote] = useState('')
  const [busy, run] = useBusy()
  const v = Math.round(num(a))
  const ok = () => run(async () => { await api(`/customers/${c.id}/repay`, { method: 'POST', body: { amount: v, note } }); app.sheet.close(); app.bump(); app.toast(`${c.name}: ${fmt(v)} so‘m qabul qilindi`) })
  return <>
    <h2>Qarz to‘lovini qabul qilish</h2><div className="subt">{c.name} · qarzi {som(c.debt)}</div>
    <Num label="Summa" value={a} onChange={setA} unit="so‘m" />
    <Amts list={[...[50000, 100000, 200000].filter(x => x < c.debt).map(x => [x, short(x)]), [c.debt, 'Hammasi']]} onPick={x => setA(String(x))} />
    <Text label="Izoh" placeholder="Ixtiyoriy" value={note} onChange={setNote} />
    <Prev rows={[['Qarz', fmt(c.debt) + ' → ' + fmt(Math.max(0, c.debt - v))], ['Kassaga kiradi', '+' + fmt(v), { tot: 1, color: 'var(--green)' }], v > c.debt && { text: 'Summa qarzdan ko‘p' }]} />
    <Btns busy={busy} green label="To‘lov qabul qilindi" disabled={!v || v > c.debt} onOk={ok} />
  </>
}

export function NewCustomerSheet() {
  const app = useApp()
  const [f, setF] = useState({ name: '', phone: '', limit: '0' })
  const [busy, run] = useBusy()
  const ok = () => run(async () => { await api('/customers', { method: 'POST', body: { name: f.name, phone: f.phone, limit: Math.round(num(f.limit)) } }); app.sheet.close(); app.bump(); app.toast('Mijoz qo‘shildi') })
  return <>
    <h2>Yangi mijoz</h2><div className="subt">Qarzga non oladigan mijoz</div>
    <Text label="Ismi yoki do‘kon nomi" placeholder="Masalan: Anvar aka do‘koni" value={f.name} onChange={v => setF({ ...f, name: v })} />
    <Text label="Telefon" type="tel" placeholder="+998" value={f.phone} onChange={v => setF({ ...f, phone: v })} />
    <Num label="Qarz chegarasi (ixtiyoriy)" value={f.limit} onChange={v => setF({ ...f, limit: v })} unit="so‘m" />
    <Btns busy={busy} label="Saqlash" disabled={!f.name.trim()} onOk={ok} />
  </>
}

// ---------- vositachilar ----------
export function MedSheet({ id }) {
  const app = useApp()
  const M = useLoad('/mediators/' + id)
  if (!M.data) return <Loading />
  const m = M.data, T = m.today
  return <>
    <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}><Avatar name={m.name} /><div><h2>{m.name}</h2><div className="subt">{m.place}</div></div></div>
    <div className="row" style={{ marginTop: 14 }}><span className="small muted">Referal kod</span><span className="code" style={{ fontSize: 13 }}>{m.code}</span></div>
    <div className="row" style={{ marginTop: 8 }}><span className="small muted">Vositachi haqi</span><b className="small">{m.kind === 'per' ? fmt(m.value) + ' so‘m / dona' : m.value + '% savdodan'}</b></div>
    <div className="grid2" style={{ marginTop: 14 }}>
      <div className="mini"><span>Bugun sotildi</span><b>{T.qty} dona</b></div><div className="mini"><span>Savdo summasi</span><b>{fmt(T.rev)}</b></div>
      <div className="mini" style={{ background: 'var(--blue-soft)' }}><span>To‘lanadigan haqi</span><b style={{ color: 'var(--blue)' }}>{fmt(T.com)}</b></div>
      <div className="mini g"><span>Bizga sof foyda</span><b>{fmt(T.profit)}</b></div>
    </div>
    <Sec>Bugungi savdolar</Sec>
    <div>{m.sales.map(s => <SaleRow key={s.id} s={s} admin />)}{!m.sales.length && <div className="empty">Hali savdo yo‘q</div>}</div>
    <button className="ghost" onClick={app.sheet.close}>Yopish</button>
  </>
}

export function NewMedSheet() {
  const app = useApp()
  const [f, setF] = useState({ name: '', place: '', code: '', kind: 'per', value: '300' })
  const [busy, run] = useBusy()
  const ok = () => run(async () => { await api('/mediators', { method: 'POST', body: { ...f, value: num(f.value) } }); app.sheet.close(); app.bump(); app.toast('Vositachi qo‘shildi') })
  return <>
    <h2>Yangi vositachi</h2><div className="subt">Referal kod orqali savdolar hisoblanadi</div>
    <Text label="Ism yoki do‘kon nomi" placeholder="Masalan: Jasur aka" value={f.name} onChange={v => setF({ ...f, name: v })} />
    <Text label="Manzil" placeholder="Bozor, do‘kon, kafe" value={f.place} onChange={v => setF({ ...f, place: v })} />
    <Text label="Referal kod" placeholder="JASUR" value={f.code} onChange={v => setF({ ...f, code: v.toUpperCase() })} />
    <label className="fld"><span>Haq turi</span><Seg value={f.kind} onChange={v => setF({ ...f, kind: v, value: v === 'per' ? '300' : '5' })} options={[['per', 'Har bir non uchun'], ['pct', 'Savdodan foiz']]} /></label>
    <Num label="Miqdori" value={f.value} onChange={v => setF({ ...f, value: v })} unit={f.kind === 'per' ? 'so‘m' : '%'} />
    <Btns busy={busy} label="Saqlash" disabled={!f.name.trim()} onOk={ok} />
  </>
}
