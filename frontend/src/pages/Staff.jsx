import { Shell, HeadBtn, StaffCard, SaleRow } from '../components'
import { Empty, Hero, Icon, Loading, Sec, fmt, dfmt, rolesOf, stagesOf, ratesTxt, useApp, useLoad } from '../lib'
import { NewBatchSheet, AdvanceStaffSheet, SplitSheet } from '../sheets/production'
import { SellSheet } from '../sheets/sales'
import { DebtCard } from './Shared'

const sub = app => `${app.me.user.name} · ${app.me.user.role_name} · ${app.company.name}`

function useStaff() {
  const app = useApp(), role = app.me.user.role
  const st = stagesOf(app.me.user)
  const can = b => b.stage < 4 && st.includes(['qorish', 'oshirish', 'zuvala', 'pishirish'][b.stage])
  const card = b => <StaffCard key={b.id} b={b} canAct={can(b)} onAct={() => app.sheet.open(<AdvanceStaffSheet b={b} />)} onSplit={() => app.sheet.open(<SplitSheet b={b} />)} />
  return { app, role, can, card }
}

export function Tasks() {
  const { app, role, can, card } = useStaff()
  const L = useLoad('/batches?scope=work'), Me = useLoad('/me/ledger')
  const list = L.data || [], wait = list.filter(can), other = list.filter(b => !can(b))
  return <Shell title="Vazifalar" sub={sub(app)} active="/" right={<HeadBtn icon="logout" onClick={app.logout} />}>
    {!L.data || !Me.data ? <Loading /> : <>
      <Hero lbl={`Salom, ${app.me.user.name.split(' ')[0]}!`} big={wait.length} unit="ta ish kutmoqda"
        cells={[['Bugun xamir', Me.data.today.count + ' ta'], ['Bugun ishladim', fmt(Me.data.today.earned)], ['Vazifam', app.me.user.role_name]]} />
      {rolesOf(app.me.user).includes('xamirchi') && <div className="quick" style={{ gridTemplateColumns: '1fr' }}><button className="qbtn" onClick={() => app.sheet.open(<NewBatchSheet />)}>
        <span className="qi"><Icon n="dough" /></span>Yangi xamir qorish</button></div>}
      <Sec>Sizni kutayotgan ishlar</Sec>
      {wait.map(card)}{!wait.length && <Empty card>Hozircha siz uchun ish yo‘q</Empty>}
      {other.length > 0 && <><Sec>Boshqa bosqichdagi xamirlar</Sec>{other.map(card)}</>}
    </>}
  </Shell>
}

export function Today() {
  const { app, card } = useStaff()
  const L = useLoad('/batches?scope=board')
  const n = new Date(), today = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0')
  const list = (L.data || []).filter(b => b.stage < 4 || b.day === today)
  return <Shell title="Bugungi xamirlar" sub={sub(app)} active="/today" right={<HeadBtn icon="logout" onClick={app.logout} />}>
    {!L.data ? <Loading /> : list.map(card)}{L.data && !list.length && <Empty card>Bugun xamir yo‘q</Empty>}
  </Shell>
}

export function Me() {
  const app = useApp()
  const L = useLoad('/me/ledger')
  const w = L.data
  return <Shell title="Hisobim" sub={sub(app)} active="/me" right={<HeadBtn icon="logout" onClick={app.logout} />}>
    {!w ? <Loading /> : <>
      <Hero lbl={w.balance > 0 ? 'Sizga to‘lanishi kerak' : w.balance < 0 ? 'Olgan avansingiz (qarz)' : 'Hisob teng'} big={fmt(Math.abs(w.balance))}
        sub={`Har bir xamir uchun haqingiz: ${ratesTxt(w)} so‘m`} cells={[['Bu oy xamir', w.month.count + ' ta'], ['Ishladim', fmt(w.month.earned)], ['Oldim', fmt(w.month.paid)]]} />
      <Sec>Qatnashgan xamirlarim</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{w.batches.map((b, i) => <div className="li" key={i}><div className="li-ic"><Icon n="dough" /></div>
        <div className="li-main"><b>Xamir №{b.label} · {b.type_name}</b><span>{dfmt(b.day)}</span></div><div className="li-end"><b className="pos" style={{ fontSize: 13.5 }}>+{fmt(b.amount)}</b></div></div>)}
        {!w.batches.length && <Empty>Hali xamir yo‘q</Empty>}</div>
      <Sec>Olgan pullarim</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{w.payouts.map(p => <div className="li" key={p.id}><div className="li-ic out"><Icon n="wallet" /></div>
        <div className="li-main"><b>{p.kind}</b><span>{dfmt(p.day)} · {p.time}</span></div><div className="li-end"><b className="neg" style={{ fontSize: 13.5 }}>−{fmt(p.amount)}</b></div></div>)}
        {!w.payouts.length && <Empty>To‘lov yo‘q</Empty>}</div>
    </>}
  </Shell>
}

export function SellerSales() {
  const app = useApp()
  const L = useLoad('/sales'), S = useLoad('/stock')
  const d = L.data
  return <Shell title="Sotuv" sub={sub(app)} active="/sales" right={<HeadBtn icon="logout" onClick={app.logout} />} fab={['Sotish', () => app.sheet.open(<SellSheet />)]}>
    {!d ? <Loading /> : <>
      <Hero lbl="Bugun men sotdim" big={fmt(d.totals.rev)} cells={[['Sotildi', fmt(d.totals.qty) + ' dona'], ['Qo‘limdagi pul', fmt(d.collected)], ['Omborda', fmt(S.data?.totals.ready || 0) + ' dona']]} />
      {app.company.use_debt && <DebtCard />}
      <Sec>Mening savdolarim</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{d.items.map(s => <SaleRow key={s.id} s={s} />)}{!d.items.length && <Empty>Bugun savdo yo‘q</Empty>}</div>
    </>}
  </Shell>
}
