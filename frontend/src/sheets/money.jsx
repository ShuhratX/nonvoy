import { useEffect, useState } from 'react'
import { api } from '../api'
import { Icon, Loading, Num, Text, Prev, Seg, Sec, Amts, Avatar, Switch, SearchPick, balTag, balTxt, supTag, fmt, som, num, dfmt, short, useApp, useBusy, useLoad, ROLES, rolesOf, rateOf } from '../lib'
import { Phone, phoneOk } from '../phone'
import { Btns } from './production'

// ---------- ishchiga pul berish ----------
export function PaySheet({ workerId }) {
  const app = useApp()
  const Wk = useLoad('/workers'), K = useLoad('/cash')
  const [wid, setWid] = useState(workerId || null)
  const [kind, setKind] = useState('Avans'), [a, setA] = useState('200000'), [note, setNote] = useState('')
  const [busy, run] = useBusy()
  useEffect(() => { if (Wk.data && !wid && Wk.data.length) setWid(Wk.data[0].id) }, [Wk.data])
  if (!Wk.data || !K.data) return <Loading />
  const w = Wk.data.find(x => x.id === wid), c = K.data.balance, v = Math.round(num(a))
  const ok = () => run(async () => { await api('/payouts', { method: 'POST', body: { worker_id: wid, amount: v, kind, note } }); app.sheet.close(); app.bump(); app.toast(`${w.name}: ${fmt(v)} so‘m berildi`) })
  return <>
    <h2>Ishchiga pul berish</h2><div className="subt">Kassada {som(c)} bor</div>
    <label className="fld"><span>Ishchi</span><div className="inp"><select value={wid || ''} onChange={e => setWid(+e.target.value)}>
      {Wk.data.map(x => <option key={x.id} value={x.id}>{x.name} · {x.role_name}</option>)}</select></div></label>
    <label className="fld"><span>To‘lov turi</span><Seg value={kind} onChange={setKind} options={[['Avans', 'Avans'], ['Oylik', 'Oylik'], ['Bonus', 'Bonus']]} /></label>
    <Num label="Summa" value={a} onChange={setA} unit="so‘m" />
    <Amts list={[100000, 200000, 500000, 1000000].map(x => [x, short(x)])} onPick={x => setA(String(x))} />
    <Text label="Izoh" placeholder="Ixtiyoriy" value={note} onChange={setNote} />
    {w && <Prev rows={[['Kassada hozir', fmt(c)], ['Beriladi', '−' + fmt(v)], ['Kassada qoladi', som(c - v), { tot: 1, c: 1 }],
      ['Hisobi', balTxt(w.balance) + ' → ' + balTxt(w.balance - v), { color: w.balance - v < 0 ? 'var(--red)' : 'var(--green)' }],
      v > c && { text: 'Kassada yetarli pul yo‘q' }]} />}
    <Btns busy={busy} label="Pul berildi" disabled={!v || v > c || !w} onOk={ok} />
  </>
}

// ---------- xodim ----------
/** Har bir rol uchun 1 xamir haqi; bitta rolda — bitta maydon. */
function RateFields({ roles, rates, onChange }) {
  if (roles.length <= 1) return <Num label="Har bir xamir uchun haqi" value={rates[roles[0]] ?? ''} onChange={v => onChange({ ...rates, [roles[0]]: v })} unit="so‘m" />
  return <>{roles.map(r => <Num key={r} label={ROLES.find(x => x[0] === r)[1] + ' haqi (1 xamir)'} value={rates[r] ?? ''} onChange={v => onChange({ ...rates, [r]: v })} unit="so‘m" />)}
    <div className="small muted" style={{ marginTop: 6 }}>Xamirda ishchi qaysi rolda belgilansa, o‘sha rol haqi yoziladi</div></>
}
const ratesBody = f => Object.fromEntries(f.roles.map(r => [r, Math.round(num(f.rates[r]))]))
const ratesInit = w => Object.fromEntries(rolesOf(w).map(r => [r, String(rateOf(w, r))]))

/** Bir nechta rolni tanlash (kichik novvoyxonada bitta odam bir necha ishni qiladi). */
function RolePick({ value, onChange }) {
  const tog = r => onChange(value.includes(r) ? value.filter(x => x !== r) : ROLES.map(x => x[0]).filter(x => x === r || value.includes(x)))
  return <div className="fld"><span>Rollari <em style={{ fontStyle: 'normal', fontWeight: 600 }}>· bir nechtasini tanlash mumkin</em></span>
    <div className="crew">{ROLES.map(([v, l]) => <button type="button" key={v} className={'cw' + (value.includes(v) ? ' on' : '')} onClick={() => tog(v)}>{l}</button>)}</div>
    {!value.length && <div className="small" style={{ color: 'var(--red)', fontWeight: 700, marginTop: 6 }}>Kamida bitta rol tanlang</div>}</div>
}

export function WorkerSheet({ id }) {
  const app = useApp()
  const L = useLoad('/workers/' + id)
  const [f, setF] = useState(null)
  const [busy, run] = useBusy()
  useEffect(() => { if (L.data && !f) setF({ roles: rolesOf(L.data), phone: L.data.phone || '', pin: '', rates: ratesInit(L.data), active: L.data.active }) }, [L.data])
  if (!L.data || !f) return <Loading />
  const w = L.data
  const save = () => api('/workers/' + id, { method: 'PATCH', body: { roles: f.roles, phone: f.phone, rates: ratesBody(f), active: f.active, ...(f.pin ? { pin: f.pin } : {}) } })
  return <>
    <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}><Avatar name={w.name} cls="wk" /><div style={{ minWidth: 0 }}><h2>{w.name}</h2><div className="subt">{w.role_name}</div></div>
      <div style={{ marginLeft: 'auto' }}>{balTag(w.balance)}</div></div>
    <RolePick value={f.roles} onChange={v => setF({ ...f, roles: v })} />
    <Phone label="Telefon (kirish uchun)" value={f.phone} onChange={v => setF({ ...f, phone: v })} />
    <Text label={w.has_pin ? 'Yangi PIN (ixtiyoriy)' : 'PIN kod'} inputMode="numeric" maxLength={8} placeholder="4–8 ta raqam" value={f.pin} onChange={v => setF({ ...f, pin: v.replace(/\D/g, '') })} />
    <RateFields roles={f.roles} rates={f.rates} onChange={v => setF({ ...f, rates: v })} />
    <div className="small muted" style={{ marginTop: 6 }}>Yangi haq keyingi xamirlarga qo‘llanadi</div>
    <Switch on={f.active} onChange={v => setF({ ...f, active: v })} label="Faol xodim" sub="O‘chirilsa, ilovaga kira olmaydi va ro‘yxatlarda chiqmaydi" />
    <div className="grid2" style={{ marginTop: 14 }}>
      <div className="mini"><span>Bu oy xamirlar</span><b>{w.month.count} ta</b></div><div className="mini"><span>Bu oy ishladi</span><b>{fmt(w.month.earned)}</b></div>
      <div className="mini"><span>Bu oy oldi</span><b>{fmt(w.month.paid)}</b></div>
      <div className={'mini' + (w.balance >= 0 ? ' g' : '')}><span>Umumiy hisob</span><b style={w.balance < 0 ? { color: 'var(--red)' } : undefined}>{balTxt(w.balance)}</b></div>
    </div>
    <Sec>So‘nggi xamirlar</Sec>
    <div>{w.batches.map((b, i) => <div className="li" key={i}><div className="li-ic"><Icon n="dough" /></div><div className="li-main"><b>Xamir №{b.label} · {b.type_name}</b><span>{dfmt(b.day)}</span></div>
      <div className="li-end"><b className="pos" style={{ fontSize: 13.5 }}>+{fmt(b.amount)}</b></div></div>)}{!w.batches.length && <div className="empty">Xamir yo‘q</div>}</div>
    <Sec>So‘nggi to‘lovlar</Sec>
    <div>{w.payouts.map(p => <div className="li" key={p.id}><div className="li-ic out"><Icon n="wallet" /></div><div className="li-main"><b>{p.kind}</b><span>{dfmt(p.day)} · {p.time}{p.note ? ' · ' + p.note : ''}</span></div>
      <div className="li-end"><b className="neg" style={{ fontSize: 13.5 }}>−{fmt(p.amount)}</b></div></div>)}{!w.payouts.length && <div className="empty">To‘lov yo‘q</div>}</div>
    <button className="primary g" disabled={busy || !phoneOk(f.phone) || !f.roles.length} onClick={() => run(async () => { await save(); app.sheet.open(<PaySheet workerId={id} />) })}><Icon n="wallet" /> Pul berish</button>
    <button className="ghost" disabled={busy || !phoneOk(f.phone) || !f.roles.length} onClick={() => run(async () => { await save(); app.sheet.close(); app.bump(); app.toast('Saqlandi') })}>Saqlash va yopish</button>
  </>
}

export function NewWorkerSheet() {
  const app = useApp()
  const [f, setF] = useState({ name: '', roles: ['xamirchi'], rates: { xamirchi: '30000' }, phone: '', pin: '' })
  const [busy, run] = useBusy()
  const ok = () => run(async () => { await api('/workers', { method: 'POST', body: { name: f.name, roles: f.roles, rates: ratesBody(f), phone: f.phone, pin: f.pin } }); app.sheet.close(); app.bump(); app.toast('Xodim qo‘shildi') })
  return <>
    <h2>Yangi xodim</h2><div className="subt">Kassadan ish haqi berish va ilovaga kirish uchun</div>
    <Text label="Ism familiya" placeholder="Masalan: Otabek Nazarov" value={f.name} onChange={v => setF({ ...f, name: v })} />
    <RolePick value={f.roles} onChange={v => setF({ ...f, roles: v })} />
    <RateFields roles={f.roles} rates={f.rates} onChange={v => setF({ ...f, rates: v })} />
    <Phone label="Telefon (kirish uchun)" value={f.phone} onChange={v => setF({ ...f, phone: v })} />
    <Text label="PIN kod" inputMode="numeric" maxLength={8} placeholder="4–8 ta raqam" value={f.pin} onChange={v => setF({ ...f, pin: v.replace(/\D/g, '') })} />
    <div className="small muted" style={{ marginTop: 6 }}>Telefon va PIN berilsa, xodim ilovaga o‘z rollari bo‘yicha kiradi</div>
    <Btns busy={busy} label="Saqlash" disabled={!f.name.trim() || !phoneOk(f.phone) || !f.roles.length} onOk={ok} />
  </>
}

// ---------- boshqa chiqim ----------
export function ExpenseSheet() {
  const app = useApp()
  const K = useLoad('/cash')
  const [cat, setCat] = useState('Egasiga topshirildi'), [a, setA] = useState(''), [note, setNote] = useState('')
  const [busy, run] = useBusy()
  if (!K.data) return <Loading />
  const c = K.data.balance, v = Math.round(num(a))
  const ok = () => run(async () => { await api('/expenses', { method: 'POST', body: { amount: v, category: cat, note } }); app.sheet.close(); app.bump(); app.toast('Chiqim yozildi') })
  return <>
    <h2>Boshqa chiqim</h2><div className="subt">Kassada {som(c)} bor</div>
    <label className="fld"><span>Turi</span><Seg wrap value={cat} onChange={setCat} options={[['Egasiga topshirildi', 'Egasiga topshirildi'], ['Ijara', 'Ijara'], ['Kommunal', 'Kommunal'], ['Ta\'mirlash', 'Ta’mirlash'], ['Boshqa', 'Boshqa']]} /></label>
    <Num label="Summa" value={a} onChange={setA} unit="so‘m" />
    <Amts list={[[c, 'Hammasi'], ...[100000, 500000, 1000000].filter(x => x < c).map(x => [x, short(x)])]} onPick={x => setA(String(x))} />
    <Text label="Izoh" placeholder="Ixtiyoriy" value={note} onChange={setNote} />
    <Prev rows={[['Kassada qoladi', som(c - v), { tot: 1, c: 1 }], v > c && { text: 'Kassada yetarli pul yo‘q' }]} />
    <Btns busy={busy} label="Chiqimni yozish" disabled={!v || v > c} onOk={ok} />
  </>
}

// ---------- ta'minot ----------
let pk = 0
export function PurchaseSheet({ supplierId }) {
  const app = useApp()
  const Sp = useLoad('/supply'), K = useLoad('/cash')
  const [sid, setSid] = useState(supplierId || null), [ns, setNs] = useState(null)
  const [rows, setRows] = useState(null)
  const [pm, setPm] = useState('n'), [paid, setPaid] = useState('0')
  const [busy, run] = useBusy()
  useEffect(() => { if (Sp.data && !rows) { const un = Sp.data.materials.find(m => m.code === 'un') || Sp.data.materials[0]; setRows([{ key: ++pk, mid: un.id, qty: '', price: String(un.price) }]) } }, [Sp.data])
  if (!Sp.data || !K.data || !rows) return <Loading />
  const mats = Sp.data.materials, sups = Sp.data.suppliers, c = K.data.balance
  const mOf = id => mats.find(m => m.id === +id)
  const upd = (k, p) => setRows(rows.map(r => r.key === k ? { ...r, ...p } : r))
  const valid = rows.filter(r => num(r.qty) > 0 && num(r.price) > 0)
  const tot = Math.round(valid.reduce((a, r) => a + num(r.qty) * num(r.price), 0))
  const pd = pm === 'n' ? tot : Math.min(num(paid), tot), dbt = tot - pd
  const sup = sups.find(x => x.id === sid), old = sup ? sup.debt : 0
  const ok = () => run(async () => {
    const body = { items: valid.map(r => ({ material_id: +r.mid, qty: num(r.qty), price: Math.round(num(r.price)) })), paid: Math.round(pd) }
    if (ns) body.new_supplier = { name: ns.name.trim(), phone: ns.phone.trim(), note: '' }; else body.supplier_id = sid
    await api('/purchases', { method: 'POST', body })
    app.sheet.close(); app.bump(); app.toast(`Xarid saqlandi: ${fmt(tot)} so‘m${dbt ? ' · qarzga ' + fmt(dbt) : ''}`)
  })
  return <>
    <h2>Xarid qilish</h2><div className="subt">Ta’minotchidan xomashyo sotib olish · kassada {som(c)}</div>
    <label className="fld"><span>Ta’minotchi</span></label>
    {ns ? <>
      <label className="fld"><span>Nomi</span><div className="inp"><input autoFocus value={ns.name} onChange={e => setNs({ ...ns, name: e.target.value })} /></div></label>
      <Phone label="Telefon" value={ns.phone} onChange={v => setNs({ ...ns, phone: v })} />
    <a className="lnk" onClick={() => setNs(null)}>Ro‘yxatdan tanlash</a></>
      : <SearchPick items={sups} value={sid} onChange={setSid} placeholder="Nomi yoki telefon bo‘yicha qidiring" cls="sp" tag={x => supTag(x.debt)}
        sub={x => x.note ? x.note + ' · ' : ''} newLabel="+ Yangi ta’minotchi" onNew={q => { setSid(null); setNs({ name: q, phone: '' }) }} />}
    <Sec>Mahsulotlar</Sec>
    {rows.map(r => {
      const m = mOf(r.mid)
      return <div className="card prow" key={r.key}>
        <div className="row" style={{ gap: 6 }}><div className="inp" style={{ flex: 1 }}><select value={r.mid} onChange={e => upd(r.key, { mid: +e.target.value, price: String(mOf(e.target.value).price) })}>
          {mats.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <button className="rx" onClick={() => setRows(rows.filter(x => x.key !== r.key))} aria-label="O‘chirish">×</button></div>
        <div className="two"><Num label="Miqdori" value={r.qty} placeholder="0" onChange={v => upd(r.key, { qty: v })} unit={m.unit} /><Num label="Narxi (1 birlik)" value={r.price} onChange={v => upd(r.key, { price: v })} unit="so‘m" /></div>
        <div className="small muted" style={{ marginTop: 6 }}>Summa: {fmt(num(r.qty) * num(r.price))} so‘m · omborda {fmt(m.stock)} {m.unit}{num(r.price) !== m.price ? ' · oldingi narx ' + fmt(m.price) : ''}</div>
      </div>
    })}
    <a className="lnk" onClick={() => { const used = rows.map(r => +r.mid), m = mats.find(x => !used.includes(x.id)) || mats[0]; setRows([...rows, { key: ++pk, mid: m.id, qty: '', price: String(m.price) }]) }}>+ Mahsulot qo‘shish</a>
    <label className="fld"><span>To‘lov</span><Seg value={pm} onChange={setPm} options={[['n', 'Naqd'], ['q', 'Qarzga']]} /></label>
    {pm === 'q' && <Num label="Hozir to‘landi" value={paid} onChange={setPaid} unit="so‘m" />}
    <Prev rows={[['Jami xarid', som(tot), { tot: 1, c: 1 }], ['Kassadan to‘lanadi', '−' + fmt(pd)], dbt > 0 && ['Qarzga yoziladi', fmt(dbt), { color: 'var(--red)' }],
      (sup || ns) && dbt > 0 && [(sup ? sup.name : ns.name || 'Yangi ta’minotchi') + ' oldidagi qarzimiz', fmt(old) + ' → ' + fmt(old + dbt)],
      ['Kassada qoladi', fmt(c - pd)], !sup && !ns && { text: 'Ta’minotchini tanlang', color: 'var(--crust)' },
      pd > c && { text: 'Kassada yetarli pul yo‘q — qarzga oling yoki summani kamaytiring' }]} />
    <Btns busy={busy} label="Xaridni saqlash" disabled={(!sup && !(ns && ns.name.trim())) || !valid.length || pd > c} onOk={ok} />
  </>
}

export function SupplierSheet({ id }) {
  const app = useApp()
  const S = useLoad('/suppliers/' + id)
  const [f, setF] = useState(null)
  const [busy, run] = useBusy()
  useEffect(() => { if (S.data && !f) setF({ phone: S.data.phone, note: S.data.note }) }, [S.data])
  if (!S.data || !f) return <Loading />
  const x = S.data
  const save = () => api('/suppliers/' + id, { method: 'PATCH', body: { name: x.name, phone: f.phone, note: f.note } })
  return <>
    <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}><Avatar name={x.name} cls="sp" /><div style={{ minWidth: 0 }}><h2>{x.name}</h2>
      <div className="subt">{x.phone ? <a href={'tel:' + x.phone.replace(/\s/g, '')} style={{ color: 'var(--crust)' }}>{x.phone}</a> : 'Telefon yo‘q'}</div></div><div style={{ marginLeft: 'auto' }}>{supTag(x.debt)}</div></div>
    <div className="grid2" style={{ marginTop: 14 }}>
      <div className="mini" style={{ background: 'var(--red-soft)' }}><span>Qarzimiz</span><b style={{ color: 'var(--red)' }}>{fmt(x.debt)}</b></div>
      <div className="mini"><span>Bu oy xarid</span><b>{fmt(x.month_total)}</b></div>
      <div className="mini g"><span>Bu oy to‘ladik</span><b>{fmt(x.month_paid)}</b></div>
      <div className="mini"><span>Oxirgi xarid</span><b>{dfmt(x.last_day)}</b></div>
    </div>
    <Phone label="Telefon" value={f.phone} onChange={v => setF({ ...f, phone: v })} /><Text label="Nimalar yetkazadi" value={f.note} onChange={v => setF({ ...f, note: v })} />
    <Sec>Harakatlar</Sec>
    <div>{x.history.map((h, i) => <div className="li" key={i}><div className={'li-ic ' + (h.kind === 'pay' ? 'in' : 'out')}><Icon n={h.kind === 'pay' ? 'wallet' : 'box'} /></div>
      <div className="li-main"><b>{h.title}</b><span>{dfmt(h.day)} · {h.time}{h.kind === 'purchase' ? (h.paid ? ' · ' + fmt(h.paid) + ' naqd to‘landi' : ' · qarzga') : ''}{h.note ? ' · ' + h.note : ''}</span></div>
      <div className="li-end"><b className={h.kind === 'pay' ? 'pos' : ''} style={{ fontSize: 13.5 }}>{h.kind === 'pay' ? '−' : '+'}{fmt(h.amount)}</b></div></div>)}
      {!x.history.length && <div className="empty">Harakat yo‘q</div>}</div>
    <button className="primary" disabled={busy} onClick={() => run(async () => { await save(); app.sheet.open(<PurchaseSheet supplierId={id} />) })}><Icon n="box" /> Xarid qilish</button>
    <button className="primary g" disabled={busy || x.debt <= 0} onClick={() => run(async () => { await save(); app.sheet.open(<SupplierPaySheet s={x} />) })}><Icon n="wallet" /> Qarzni to‘lash</button>
    <button className="ghost" onClick={() => run(async () => { await save(); app.sheet.close(); app.bump() })}>Saqlash va yopish</button>
  </>
}

export function SupplierPaySheet({ s }) {
  const app = useApp()
  const K = useLoad('/cash')
  const [a, setA] = useState(''), [note, setNote] = useState('')
  const [busy, run] = useBusy()
  if (!K.data) return <Loading />
  const c = K.data.balance, v = Math.round(num(a))
  const ok = () => run(async () => { await api(`/suppliers/${s.id}/pay`, { method: 'POST', body: { amount: v, note } }); app.sheet.close(); app.bump(); app.toast(`${s.name}: ${fmt(v)} so‘m to‘landi`) })
  return <>
    <h2>Ta’minotchiga to‘lov</h2><div className="subt">{s.name} · qarzimiz {som(s.debt)}</div>
    <Num label="Summa" value={a} onChange={setA} unit="so‘m" placeholder="0" />
    <Amts list={[...[100000, 500000, 1000000].filter(x => x < s.debt).map(x => [x, short(x)]), [s.debt, 'Hammasi']]} onPick={x => setA(String(x))} />
    <Text label="Izoh" placeholder="Ixtiyoriy" value={note} onChange={setNote} />
    <Prev rows={[['Qarzimiz', fmt(s.debt) + ' → ' + fmt(Math.max(0, s.debt - v))], ['Kassadan chiqadi', '−' + fmt(v), { color: 'var(--red)' }], ['Kassada qoladi', som(c - v), { tot: 1, c: 1 }],
      v > s.debt && { text: 'Summa qarzdan ko‘p' }, v > c && { text: 'Kassada yetarli pul yo‘q' }]} />
    <Btns busy={busy} green label="To‘landi" disabled={!v || v > s.debt || v > c} onOk={ok} />
  </>
}

export function NewSupplierSheet() {
  const app = useApp()
  const [f, setF] = useState({ name: '', phone: '', note: '' })
  const [busy, run] = useBusy()
  const ok = () => run(async () => { await api('/suppliers', { method: 'POST', body: f }); app.sheet.close(); app.bump(); app.toast('Ta’minotchi qo‘shildi') })
  return <>
    <h2>Yangi ta’minotchi</h2><div className="subt">Xomashyo yetkazib beruvchi</div>
    <Text label="Nomi" placeholder="Masalan: “Oltin don” MChJ" value={f.name} onChange={v => setF({ ...f, name: v })} />
    <Phone label="Telefon" value={f.phone} onChange={v => setF({ ...f, phone: v })} />
    <Text label="Nimalar yetkazadi" placeholder="Un, yog‘..." value={f.note} onChange={v => setF({ ...f, note: v })} />
    <Btns busy={busy} label="Saqlash" disabled={!f.name.trim() || !phoneOk(f.phone)} onOk={ok} />
  </>
}

// ---------- sozlamalar ----------
export function SettingsSheet() {
  const app = useApp()
  const [f, setF] = useState({ ...app.company, cash_initial: String(app.company.cash_initial), heat_per_kg: String(app.company.heat_per_kg), gas_per_piece: String(app.company.gas_per_piece) })
  const [busy, run] = useBusy()
  const ok = () => run(async () => {
    const c = await api('/settings', { method: 'PATCH', body: { name: f.name, use_mediators: f.use_mediators, use_debt: f.use_debt, cash_initial: Math.round(num(f.cash_initial)), heat_per_kg: Math.round(num(f.heat_per_kg)), gas_per_piece: Math.round(num(f.gas_per_piece)) } })
    app.setCompany(c); app.sheet.close(); app.bump(); app.toast('Sozlamalar saqlandi')
  })
  return <>
    <h2>Sozlamalar</h2><div className="subt">{app.company.name} · ilova qaysi bo‘limlar bilan ishlashini tanlang</div>
    <Text label="Korxona nomi" value={f.name} onChange={v => setF({ ...f, name: v })} />
    <Switch on={f.use_mediators} onChange={v => setF({ ...f, use_mediators: v })} label="Vositachi orqali sotuv" sub="O‘chirilsa, vositachi bo‘limi, sotishdagi tanlov va hisobotlardagi vositachi qatorlari yashiriladi" />
    <Switch on={f.use_debt} onChange={v => setF({ ...f, use_debt: v })} label="Qarzga sotish" sub="Mijozlar ro‘yxati va ularning qarz hisobi. O‘chirilsa, sotishda “Qarzga” tanlovi yashiriladi" />
    <Num label="Kassaning boshlang‘ich qoldig‘i" value={f.cash_initial} onChange={v => setF({ ...f, cash_initial: v })} unit="so‘m" />
    <div className="two"><Num label="Issiqlik (1 kg un)" value={f.heat_per_kg} onChange={v => setF({ ...f, heat_per_kg: v })} unit="so‘m" />
      <Num label="Gaz/o‘tin (1 non)" value={f.gas_per_piece} onChange={v => setF({ ...f, gas_per_piece: v })} unit="so‘m" /></div>
    <Btns busy={busy} label="Saqlash" onOk={ok} />
    <button className="ghost" onClick={() => app.sheet.open(<ProfileSheet />)}><Icon n="users" /> Mening ma’lumotlarim va PIN kod</button>
    <button className="ghost" style={{ color: 'var(--red)', borderColor: 'var(--red-soft)' }} onClick={app.logout}>Chiqish</button>
  </>
}

// ---------- o'z ma'lumotlari va PIN kod (korxona admini, asosiy admin) ----------
export function ProfileSheet() {
  const app = useApp()
  const u = app.me.user
  const [f, setF] = useState({ name: u.name, phone: u.phone || '', new_pin: '', new_pin2: '', current_pin: '' })
  const [busy, run] = useBusy()
  const set = k => v => setF({ ...f, [k]: v })
  const digits = k => v => set(k)(v.replace(/\D/g, ''))
  const mismatch = f.new_pin !== f.new_pin2
  const ok = () => run(async () => {
    const body = { current_pin: f.current_pin, name: f.name, phone: f.phone }
    if (f.new_pin) body.new_pin = f.new_pin
    const r = await api('/auth/me', { method: 'PATCH', body })
    app.setMe(r); app.sheet.close(); app.toast(f.new_pin ? 'Saqlandi. Keyingi safar yangi PIN bilan kiring' : 'Ma’lumotlar saqlandi')
  })
  return <>
    <h2>Mening ma’lumotlarim</h2><div className="subt">Ism, kirish telefoni va PIN kod</div>
    <Text label="Ism familiya" value={f.name} onChange={set('name')} />
    <Phone label="Telefon (kirish uchun)" value={f.phone} onChange={set('phone')} />
    <Sec>Yangi PIN kod</Sec>
    <div className="small muted" style={{ marginBottom: 8 }}>O‘zgartirmasangiz, bo‘sh qoldiring</div>
    <div className="two"><Text label="Yangi PIN" type="password" inputMode="numeric" maxLength={8} placeholder="4–8 raqam" value={f.new_pin} onChange={digits('new_pin')} />
      <Text label="Takrorlang" type="password" inputMode="numeric" maxLength={8} value={f.new_pin2} onChange={digits('new_pin2')} /></div>
    {f.new_pin2 && mismatch && <div className="small" style={{ color: 'var(--red)', marginBottom: 8 }}>PIN kodlar bir xil emas</div>}
    <Sec>Tasdiqlash</Sec>
    <Text label="Joriy PIN kod" type="password" inputMode="numeric" maxLength={8} value={f.current_pin} onChange={digits('current_pin')} />
    <Btns busy={busy} label="Saqlash" onOk={ok}
      disabled={!f.name.trim() || !f.phone.trim() || !phoneOk(f.phone) || f.current_pin.length < 4 || mismatch || (f.new_pin && f.new_pin.length < 4)} />
  </>
}
