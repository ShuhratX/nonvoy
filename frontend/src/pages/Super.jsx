import { useState } from 'react'
import { api } from '../api'
import { Shell, HeadBtn } from '../components'
import { Avatar, Empty, Hero, Icon, Loading, Num, Sec, Spark, Text, agoTxt, dfmt, useApp, useBusy, useLoad } from '../lib'
import { Btns } from '../sheets/production'
import { ProfileSheet } from '../sheets/money'
import { Phone, phoneOk } from '../phone'

const KST = { faol: ['p', 'Faol'], sust: ['w', 'Sust'], off: ['n', 'To‘xtagan'], new: ['z', 'Boshlamagan'], blok: ['n', 'Bloklangan'] }
const kBadge = s => <span className={'bal ' + KST[s][0]}>{KST[s][1]}</span>
const G = { all: null, faol: ['faol'], sust: ['sust'], off: ['off', 'new', 'blok'] }

export function SuperHome() {
  const app = useApp()
  const L = useLoad('/super/companies')
  const [f, setF] = useState('all')
  const list = L.data || []
  const c = x => list.filter(o => x.includes(o.status)).length
  const shown = list.filter(o => !G[f] || G[f].includes(o.status))
  return <Shell title="Asosiy admin" sub="Korxonalar nazorati" right={<HeadBtn icon="gear" onClick={() => app.sheet.open(<SuperMenuSheet />)} />} fab={['Korxona qo‘shish', () => app.sheet.open(<NewCompanySheet />)]}>
    {!L.data ? <Loading /> : <>
      <Hero lbl="Ulangan korxonalar" big={list.length} unit="ta" sub="Faollik oxirgi 14 kun bo‘yicha"
        cells={[['Faol', c(['faol'])], ['Sust (2–7 kun)', c(['sust'])], ['Ishlatmayapti', c(['off', 'new', 'blok'])]]} />
      <div className="chips" style={{ marginTop: 14 }}>{[['all', 'Hammasi'], ['faol', 'Faol'], ['sust', 'Sust'], ['off', 'Ishlatmayapti']].map(([k, t]) =>
        <button key={k} className={'chip' + (f === k ? ' on' : '')} onClick={() => setF(k)}>{t}</button>)}</div>
      {shown.map(k => <div className="card wcard" key={k.id} onClick={() => app.sheet.open(<CompanySheet id={k.id} />)}>
        <div className="row" style={{ alignItems: 'flex-start' }}><div style={{ minWidth: 0 }}><b style={{ fontSize: 15 }}>{k.name}</b><div className="small muted">{k.city} · {k.admin?.name}</div></div>{kBadge(k.status)}</div>
        <div className="row" style={{ marginTop: 10, alignItems: 'flex-end' }}><div className="small muted">Oxirgi faollik: <b style={{ color: 'var(--ink)' }}>{agoTxt(k.last)}</b><br />{k.staff} xodim · 14 kunda {k.series.reduce((a, b) => a + b, 0)} amal</div><Spark a={k.series} /></div>
      </div>)}
      {!shown.length && <Empty card>Bu bo‘limda korxona yo‘q</Empty>}
    </>}
  </Shell>
}

function CompanySheet({ id }) {
  const app = useApp()
  const K = useLoad('/super/companies/' + id)
  const [busy, run] = useBusy()
  if (!K.data) return <Loading />
  const k = K.data, total = k.series.reduce((a, b) => a + b, 0)
  const tog = () => run(async () => { await api('/super/companies/' + id, { method: 'PATCH', body: { blocked: !k.blocked } }); app.sheet.close(); app.bump(); app.toast(k.name + (k.blocked ? ' faollashtirildi' : ' bloklandi')) })
  return <>
    <div className="row" style={{ alignItems: 'flex-start' }}><div style={{ minWidth: 0 }}><h2>{k.name}</h2><div className="subt">{k.city} · ulangan {dfmt(k.created)}</div></div>{kBadge(k.status)}</div>
    <div className="grid2" style={{ marginTop: 14 }}>
      <div className="mini"><span>Oxirgi faollik</span><b>{agoTxt(k.last)}</b></div><div className="mini"><span>Xodimlar</span><b>{k.staff} ta</b></div>
      <div className="mini"><span>14 kunda amallar</span><b>{total} ta</b></div><div className="mini"><span>Ishlagan kunlar</span><b>{k.series.filter(Boolean).length} / 14</b></div>
      <div className="mini"><span>Bu oy xamirlar</span><b>{k.month_batches} ta</b></div><div className="mini"><span>Bu oy savdolar</span><b>{k.month_sales} ta</b></div>
    </div>
    <Sec>Kunlik faollik (14 kun)</Sec>
    <div className="card"><Spark a={k.series} big /><div className="row small muted" style={{ marginTop: 6 }}><span>13 kun oldin</span><span>bugun</span></div></div>
    <Sec>Korxona admini</Sec>
    {k.admin && <div className="card" style={{ padding: '4px 14px' }}><div className="li"><Avatar name={k.admin.name} cls="wk" /><div className="li-main"><b>{k.admin.name}</b>
      <span><a href={'tel:' + k.admin.phone.replace(/\s/g, '')} style={{ color: 'var(--crust)' }}>{k.admin.phone}</a></span></div></div></div>}
    <button className="ghost" style={{ marginTop: 14 }} onClick={() => app.sheet.open(<EditCompanySheet k={k} />)}><Icon n="edit" /> Tahrirlash va PIN kodni tiklash</button>
    {k.blocked ? <button className="primary g" disabled={busy} onClick={tog}><Icon n="check" /> Faollashtirish</button>
      : <button className="ghost" style={{ marginTop: 14, color: 'var(--red)', borderColor: 'var(--red-soft)' }} disabled={busy} onClick={tog}>Bloklash</button>}
    <button className="ghost" onClick={app.sheet.close}>Yopish</button>
  </>
}

function NewCompanySheet() {
  const app = useApp()
  const [f, setF] = useState({ name: '', city: '', admin_name: '', admin_phone: '', admin_pin: '' })
  const [busy, run] = useBusy()
  const set = k => v => setF({ ...f, [k]: v })
  const ok = () => run(async () => {
    await api('/super/companies', { method: 'POST', body: f })
    app.sheet.close(); app.bump(); app.toast('Korxona qo‘shildi. Admin shu telefon va PIN bilan kiradi')
  })
  return <>
    <h2>Yangi korxona</h2><div className="subt">Korxona va uning adminini qo‘shing</div>
    <Text label="Korxona nomi" placeholder="Masalan: Bahor nonvoyxonasi" value={f.name} onChange={set('name')} />
    <Text label="Manzil" placeholder="Shahar, tuman" value={f.city} onChange={set('city')} />
    <Sec>Korxona admini</Sec>
    <Text label="Ism familiya" value={f.admin_name} onChange={set('admin_name')} />
    <Phone label="Telefon" value={f.admin_phone} onChange={set('admin_phone')} />
    <Text label="PIN kod" inputMode="numeric" maxLength={8} placeholder="4–8 ta raqam" value={f.admin_pin} onChange={v => set('admin_pin')(v.replace(/\D/g, ''))} />
    <Btns busy={busy} label="Korxonani qo‘shish" disabled={!f.name.trim() || !f.admin_name.trim() || !f.admin_phone || !phoneOk(f.admin_phone) || f.admin_pin.length < 4} onOk={ok} />
  </>
}

function SuperMenuSheet() {
  const app = useApp()
  return <>
    <h2>{app.me.user.name}</h2><div className="subt">{app.me.user.phone}</div>
    <button className="ghost" style={{ marginTop: 14 }} onClick={() => app.sheet.open(<ProfileSheet />)}><Icon n="users" /> Mening ma’lumotlarim va PIN kod</button>
    <button className="ghost" style={{ color: 'var(--red)', borderColor: 'var(--red-soft)' }} onClick={app.logout}>Chiqish</button>
    <button className="ghost" onClick={app.sheet.close}>Yopish</button>
  </>
}

function EditCompanySheet({ k }) {
  const app = useApp()
  const [f, setF] = useState({ name: k.name, city: k.city || '', admin_name: k.admin?.name || '', admin_phone: k.admin?.phone || '', pin: '' })
  const [busy, run] = useBusy()
  const set = x => v => setF({ ...f, [x]: v })
  const ok = () => run(async () => {
    if (f.name !== k.name || f.city !== (k.city || ''))
      await api('/super/companies/' + k.id, { method: 'PATCH', body: { name: f.name.trim(), city: f.city.trim() } })
    if (k.admin) {
      const body = { name: f.admin_name, phone: f.admin_phone }
      if (f.pin) body.pin = f.pin
      await api('/super/companies/' + k.id + '/admin', { method: 'PATCH', body })
    }
    app.sheet.close(); app.bump()
    app.toast(f.pin ? 'Saqlandi. Adminga yangi PIN kodni ayting: ' + f.pin : 'Saqlandi')
  })
  const gen = () => set('pin')(String(Math.floor(1000 + Math.random() * 9000)))
  return <>
    <h2>{k.name}</h2><div className="subt">Korxona va admin ma’lumotlarini tahrirlash</div>
    <Text label="Korxona nomi" value={f.name} onChange={set('name')} />
    <Text label="Manzil" placeholder="Shahar, tuman" value={f.city} onChange={set('city')} />
    {k.admin && <>
      <Sec>Korxona admini</Sec>
      <Text label="Ism familiya" value={f.admin_name} onChange={set('admin_name')} />
      <Phone label="Telefon" value={f.admin_phone} onChange={set('admin_phone')} />
      <Sec>PIN kodni tiklash</Sec>
      <div className="small muted" style={{ marginBottom: 8 }}>Admin PIN kodni unutgan bo‘lsa, yangisini kiriting va unga ayting. O‘zgartirmasangiz, bo‘sh qoldiring</div>
      <div className="two"><Text label="Yangi PIN kod" inputMode="numeric" maxLength={8} placeholder="4–8 raqam" value={f.pin} onChange={v => set('pin')(v.replace(/\D/g, ''))} />
        <button type="button" className="ghost" style={{ alignSelf: 'flex-end' }} onClick={gen}>Tasodifiy</button></div>
    </>}
    <Btns busy={busy} label="Saqlash" onOk={ok}
      disabled={!f.name.trim() || (k.admin && (!f.admin_name.trim() || !f.admin_phone.trim())) || !phoneOk(f.admin_phone) || (f.pin && f.pin.length < 4)} />
  </>
}
