import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Shell, HeadBtn, BatchCard, SaleRow, Stepper, badge } from '../components'
import { Avatar, Empty, Hero, Icon, Loading, Prev, Sec, BLUE, balTag, fmt, som, dfmt, mlabel, shiftM, nameMatch, Hl, supTag, todayLabel, STAGES, ratesTxt, useApp, useLoad } from '../lib'
import { NewBatchSheet, AdvanceSheet, SplitSheet, CrewSheet, BatchPriceSheet } from '../sheets/production'
import { SellSheet, MedSheet, NewMedSheet } from '../sheets/sales'
import { PaySheet, WorkerSheet, NewWorkerSheet, PurchaseSheet, SupplierSheet, NewSupplierSheet, ExpenseSheet, SettingsSheet } from '../sheets/money'
import { DebtCard } from './Shared'

const pct = (a, b) => b ? Math.round(a / b * 100) : 0

// ---------- asosiy ----------
export function Home() {
  const app = useApp(), nav = useNavigate(), co = app.company
  const D = useLoad('/dashboard')
  const d = D.data
  return <Shell title={co.name} sub={todayLabel()} logo active="/"
    right={<>{co.use_mediators && <HeadBtn icon="tag" label="Narxlar" onClick={app.openPrices} />}<HeadBtn icon="gear" onClick={() => app.sheet.open(<SettingsSheet />)} /></>}>
    {!d ? <Loading /> : <>
      <Hero lbl="Bugungi sof foyda" big={fmt(d.totals.profit)} sub={`Tushumdan ${pct(d.totals.profit, d.totals.rev)}% foyda`}
        cells={[['Tushum', fmt(d.totals.rev)], ['Tannarx', fmt(d.totals.cost)], co.use_mediators ? ['Vositachilarga', fmt(d.totals.com)] : ['Ish haqi berildi', fmt(d.paid_today)]]} />
      <div className="kpis">
        <div className="kpi"><span>Sotilgan non</span><b>{fmt(d.totals.qty)}</b><em>dona</em></div>
        <div className="kpi" style={{ cursor: 'pointer' }} onClick={() => nav('/stock')}><span>Sotuvda qolgan</span><b>{fmt(d.stock)}</b><em>dona tayyor non</em></div>
        {co.use_mediators ? <div className="kpi"><span>Vositachi orqali</span><b>{pct(d.mediated.rev, d.totals.rev)}%</b><em>{som(d.mediated.rev)}</em></div>
          : <div className="kpi" style={{ cursor: 'pointer' }} onClick={() => nav('/kassa')}><span>Kassada</span><b>{fmt(d.cash)}</b><em>so‘m</em></div>}
        <div className="kpi"><span>Jarayondagi xamir</span><b>{d.working.length}</b><em>partiya</em></div>
      </div>
      <div className="quick">
        <button className="qbtn" onClick={() => app.sheet.open(<NewBatchSheet />)}><span className="qi"><Icon n="plus" /></span>Yangi xamir</button>
        <button className="qbtn g" onClick={() => app.sheet.open(<SellSheet />)}><span className="qi"><Icon n="cart" /></span>Non sotish</button>
      </div>
      <Sec link="Ombor" onLink={() => nav('/stock')}>Jarayonlar oqimi</Sec>
      <div className="flow">
        {[1, 2, 3].map(k => <div key={k} className={'f' + (d.flow[k] ? ' hot' : '')} onClick={() => nav('/prod')}><b>{d.flow[k]}</b><span>{STAGES[k - 1].done}</span></div>)}
        <div className={'f' + (d.flow[4] ? ' sale' : '')} onClick={() => nav('/stock')}><b>{d.flow[4]}</b><span>Sotuvda</span></div>
      </div>
      <Sec>Keyingi qadamni kutmoqda</Sec>
      {d.working.map(b => <BatchCard key={b.id} b={b} onOpen={() => nav('/batch/' + b.id)} onNext={() => app.sheet.open(<AdvanceSheet b={b} />)} />)}
      {!d.working.length && <Empty card>Hamma xamirlar pishgan</Empty>}
      <Sec link="Barchasi" onLink={() => nav('/sales')}>So‘nggi savdolar</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{d.recent.map(s => <SaleRow key={s.id} s={s} admin />)}{!d.recent.length && <Empty>Bugun savdo yo‘q</Empty>}</div>
    </>}
  </Shell>
}

// ---------- xamirlar ----------
export function Prod() {
  const app = useApp(), nav = useNavigate()
  const L = useLoad('/batches?scope=board')
  const [f, setF] = useState('all')
  const st = b => b.stage < 4 ? 'work' : b.left > 0 ? 'sale' : 'end'
  const list = (L.data || []).filter(b => f === 'all' || st(b) === f)
  return <Shell title="Ishlab chiqarish" sub="Xamirlar va jarayonlar" active="/prod" right={app.company.use_mediators && <HeadBtn icon="tag" label="Narxlar" onClick={app.openPrices} />}
    fab={['Yangi xamir', () => app.sheet.open(<NewBatchSheet />)]}>
    <div className="chips">{[['all', 'Hammasi'], ['work', 'Jarayonda'], ['sale', 'Sotuvda'], ['end', 'Yakunlangan']].map(([k, t]) =>
      <button key={k} className={'chip' + (f === k ? ' on' : '')} onClick={() => setF(k)}>{t}</button>)}</div>
    {!L.data ? <Loading /> : list.map(b => <BatchCard key={b.id} b={b} onOpen={() => nav('/batch/' + b.id)}
      onNext={() => app.sheet.open(<AdvanceSheet b={b} />)} onSell={() => app.sheet.open(<SellSheet batchId={b.id} />)} />)}
    {L.data && !list.length && <Empty card>Bu bo‘limda xamir yo‘q</Empty>}
  </Shell>
}

export function BatchPage() {
  const app = useApp(), { id } = useParams()
  const B = useLoad('/batches/' + id), Sl = useLoad('/batches/' + id + '/sales')
  const b = B.data
  if (!b) return <Shell title="Xamir" back="/prod" active="/prod"><Loading /></Shell>
  const est = b.est_total ?? b.total, sales = Sl.data || []
  const T = sales.reduce((a, s) => ({ rev: a.rev + s.total, cost: a.cost + s.cost, com: a.com + s.commission, qty: a.qty + s.qty, med: a.med + (s.mediator ? s.total : 0) }), { rev: 0, cost: 0, com: 0, qty: 0, med: 0 })
  let cum = 0
  return <Shell title={'Xamir №' + b.label} sub={dfmt(b.day) + ' · ' + b.type_name} back="/prod" active="/prod">
    <div className="bhero">
      <div className="row"><div><div style={{ fontSize: 19, fontWeight: 800 }}>Xamir №{b.label}</div><div className="small muted" style={{ fontWeight: 600 }}>{dfmt(b.day)} · {b.type_name} · {b.kg} kg un · {b.stage >= 4 ? b.qty + ' ta sifatli non' : 'reja: ' + b.plan + ' non'}</div>
        {b.flours?.length > 1 && <div className="small muted">{b.flours.map(f => f.name + ' ' + f.kg + ' kg').join(' + ')}</div>}</div>{badge(b)}</div>
      <div className="unitbox"><div><span>1 non tannarxi{b.stage < 4 ? ' (hozircha)' : ''}</span><b>{som(b.unit)}</b></div>
        <div className="r">Jami xarajat<b>{fmt(b.total)}</b>{b.stage < 4 && <div style={{ marginTop: 4 }}>Taxminiy yakuniy: {fmt(est / b.plan)}</div>}</div></div>
      <div className="pricebar"><div><span>Sotuv narxi{b.own_price ? ' · shu xamir uchun' : ''}</span><b>{som(b.price)}</b>
        <em>1 non foydasi: {fmt(b.price - (b.stage < 4 ? est / b.plan : b.unit))} so‘m{b.stage < 4 ? ' (taxminan)' : ''}</em></div>
        <button onClick={() => app.sheet.open(<BatchPriceSheet b={b} />)}><Icon n="edit" s={16} /> O‘zgartirish</button></div>
      <Stepper b={b} />
      {b.stage < 4 && <button className="primary" onClick={() => app.sheet.open(<AdvanceSheet b={b} />)}>{STAGES[b.stage].to} o‘tkazish <Icon n="next" /></button>}
      {b.stage >= 1 && b.stage < 3 && <button className="ghost" onClick={() => app.sheet.open(<SplitSheet b={b} />)}>Xamirni bo‘lish — boshqa non ham qilish</button>}
      {b.part && <div className="small muted" style={{ marginTop: 10 }}>Bu bo‘lingan xamirning {b.part} qismi</div>}
    </div>
    <Sec link={b.part ? null : 'O‘zgartirish'} onLink={() => app.sheet.open(<CrewSheet b={b} />)}>Xamirda qatnashganlar</Sec>
    <div className="card" style={{ padding: '4px 14px' }}>{b.crew.map((w, i) => <div className="li" key={i}><Avatar name={w.name} cls="wk" /><div className="li-main"><b>{w.name}</b><span>{w.role_name}</span></div><div className="li-end"><b>+{fmt(w.amount)}</b></div></div>)}
      {!b.crew.length && <Empty>Ishchi belgilanmagan</Empty>}</div>
    <Sec>Jarayonlar bo‘yicha tannarx</Sec>
    <div className="card">{STAGES.slice(0, 4).map((s, i) => {
      const g = b.costs.find(x => x.stage === s.key)
      if (i < b.stage) {
        cum += g ? g.total : 0
        const qq = i === 3 ? b.qty : b.plan
        return <div className="st" key={i}><div className="n">{i + 1}</div>
          <div className="st-h"><b>{s.name} <span className="small muted">· {b.times[s.key]}</span></b><span className="add">+{fmt(g?.total)}</span></div>
          {g && <div className="st-items">{g.items.map((x, j) => <div key={j}><span>{x.label}</span><b>{fmt(x.amount)}</b></div>)}</div>}
          <div className="st-cum"><div className="row"><span>Yig‘ilgan: {som(cum)}</span><span style={{ color: 'var(--crust)' }}>1 non: {fmt(cum / qq)}</span></div>
            <div className="bar"><i style={{ width: Math.min(100, cum / est * 100) + '%' }} /></div></div></div>
      }
      return <div className="st pend" key={i}><div className="n">{i + 1}</div><div className="st-h"><b className="muted">{s.name}</b></div>
        <div className="small muted" style={{ marginTop: 2 }}>{i === b.stage ? 'Navbatdagi jarayon' : 'Kutilmoqda'}</div></div>
    })}</div>
    {b.stage >= 4 && <>
      <Sec>Sotuv natijasi</Sec>
      <div className="card">
        <div className="grid2"><div className="mini"><span>Pishdi</span><b>{b.qty} dona</b></div><div className="mini"><span>Brak</span><b>{b.brak} dona</b></div>
          <div className="mini"><span>Sotildi</span><b>{b.sold} dona</b></div><div className="mini"><span>Qoldi</span><b>{b.left} dona</b></div></div>
        <Prev rows={[['Tushum', som(T.rev)], ['Sotilgan non tannarxi', '−' + fmt(T.cost)], (app.company.use_mediators || T.com > 0) && ['Vositachi haqi', '−' + fmt(T.com)],
          ['Sof foyda', som(T.rev - T.cost - T.com), { tot: 1 }]]} />
        {T.rev > 0 && app.company.use_mediators && <><div className="split"><i style={{ width: (T.rev - T.med) / T.rev * 100 + '%' }} /><i style={{ width: T.med / T.rev * 100 + '%' }} /></div>
          <div className="legend"><span>To‘g‘ridan: {fmt(T.rev - T.med)}</span><span className="m">Vositachi: {fmt(T.med)}</span></div></>}
        {b.left > 0 && <div className="small muted" style={{ marginTop: 10 }}>Qolgan non tannarx qiymati: <b style={{ color: 'var(--ink)' }}>{som(b.left * b.unit)}</b></div>}
      </div>
      {sales.length > 0 && <div className="card" style={{ padding: '4px 14px' }}>{sales.map(s => <SaleRow key={s.id} s={s} admin />)}</div>}
      {b.left > 0 && <button className="primary g" onClick={() => app.sheet.open(<SellSheet batchId={b.id} />)}><Icon n="cart" /> Shu xamirdan sotish</button>}
    </>}
  </Shell>
}

// ---------- sotuv ----------
export function Sales() {
  const app = useApp(), co = app.company
  const L = useLoad('/sales')
  const d = L.data
  return <Shell title="Sotuv" sub="Bugungi savdolar" active="/sales" right={co.use_mediators && <HeadBtn icon="tag" label="Narxlar" onClick={app.openPrices} />}
    fab={['Sotish', () => app.sheet.open(<SellSheet />)]}>
    {!d ? <Loading /> : <>
      <Hero lbl="Bugungi tushum" big={fmt(d.totals.rev)} cells={[['Sotildi', fmt(d.totals.qty) + ' dona'], ['Sof foyda', fmt(d.totals.profit)], ['Savdolar', d.totals.count + ' ta']]} />
      {co.use_debt && <DebtCard />}
      {co.use_mediators && <><Sec>Savdo kanallari</Sec>
        <div className="card">
          <div className="split"><i style={{ width: (d.totals.rev ? d.direct.rev / d.totals.rev * 100 : 50) + '%' }} /><i style={{ width: (d.totals.rev ? d.mediated.rev / d.totals.rev * 100 : 50) + '%' }} /></div>
          <div className="grid2" style={{ marginTop: 10 }}>
            <div className="mini"><span>To‘g‘ridan-to‘g‘ri</span><b>{fmt(d.direct.rev)}</b><span>{d.direct.qty} dona · foyda {fmt(d.direct.profit)}</span></div>
            <div className="mini" style={{ background: 'var(--blue-soft)' }}><span>Vositachi orqali</span><b style={{ color: 'var(--blue)' }}>{fmt(d.mediated.rev)}</b><span>{d.mediated.qty} dona · foyda {fmt(d.mediated.profit)}</span></div>
          </div></div></>}
      <Sec>Savdolar ro‘yxati</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{d.items.map(s => <SaleRow key={s.id} s={s} admin />)}{!d.items.length && <Empty>Hali savdo yo‘q</Empty>}</div>
    </>}
  </Shell>
}

// ---------- vositachilar ----------
export function Mediators() {
  const app = useApp()
  const L = useLoad('/mediators')
  const d = L.data
  const max = d ? Math.max(1, ...d.items.map(m => m.today.rev)) : 1
  return <Shell title="Vositachilar" sub="Referal savdolar" active="/med" fab={['Vositachi', () => app.sheet.open(<NewMedSheet />)]}>
    {!d ? <Loading /> : <>
      <Hero style={BLUE} lbl="Vositachilar orqali bugungi savdo" big={fmt(d.today.rev)} sub={`Umumiy tushumning ${pct(d.today.rev, d.all_rev)}% qismi`}
        cells={[['Sotildi', d.today.qty + ' dona'], ['Ularning haqi', fmt(d.today.com)], ['Bizga foyda', fmt(d.today.profit)]]} />
      <Sec>Vositachilar reytingi</Sec>
      {[...d.items].sort((a, b) => b.today.rev - a.today.rev).map(m => <div className="card mcard" key={m.id} onClick={() => app.sheet.open(<MedSheet id={m.id} />)}>
        <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}><Avatar name={m.name} /><div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 14.5 }}>{m.name}</b>
          <div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.place}</div></div><span className="code">{m.code}</span></div>
        <div className="bar" style={{ marginTop: 12 }}><i style={{ width: m.today.rev / max * 100 + '%', background: 'linear-gradient(90deg,#8DB0DE,var(--blue))' }} /></div>
        <div className="row small" style={{ marginTop: 8 }}><span className="muted">{m.today.qty} dona · {som(m.today.rev)}</span><span style={{ fontWeight: 700, color: 'var(--blue)' }}>Haqi: {fmt(m.today.com)}</span></div>
      </div>)}
      {!d.items.length && <Empty card>Hali vositachi yo‘q</Empty>}
    </>}
  </Shell>
}

// ---------- kassa ----------
export function Kassa() {
  const app = useApp(), nav = useNavigate()
  const K = useLoad('/cash'), Wk = useLoad('/workers')
  const k = K.data
  return <Shell title="Kassa" sub={todayLabel()} active="/kassa" fab={['Pul berish', () => app.sheet.open(<PaySheet />)]}>
    {!k ? <Loading /> : <>
      <Hero lbl="Kassadagi pul" big={fmt(k.balance)} cells={[['Kun boshida', fmt(k.open)], ['Kirim', '+' + fmt(k.inflow)], ['Chiqim', '−' + fmt(k.outflow)]]} />
      <div className="quick">
        <button className="qbtn" onClick={() => app.sheet.open(<PaySheet />)}><span className="qi"><Icon n="wallet" /></span>Ishchiga pul berish</button>
        <button className="qbtn g" onClick={() => nav('/report')}><span className="qi"><Icon n="chart" /></span>Oylik hisobot</button>
        <button className="qbtn" onClick={() => app.sheet.open(<PurchaseSheet />)}><span className="qi"><Icon n="box" /></span>Xarid qilish</button>
        <button className="qbtn" onClick={() => nav('/supply')}><span className="qi"><Icon n="truck" /></span>Ta’minot va qarzlar</button>
      </div>
      <button className="ghost" onClick={() => app.sheet.open(<ExpenseSheet />)}>Boshqa chiqim: egasiga topshirish, ijara…</button>
      <Sec link="+ Yangi xodim" onLink={() => app.sheet.open(<NewWorkerSheet />)}>Xodimlar</Sec>
      {(Wk.data || []).map(w => <div className="card wcard" key={w.id} onClick={() => app.sheet.open(<WorkerSheet id={w.id} />)} style={w.active ? undefined : { opacity: .55 }}>
        <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}><Avatar name={w.name} cls="wk" />
          <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 14.5 }}>{w.name}</b><div className="small muted">{w.role_name} · {ratesTxt(w)} / xamir{w.today_paid ? ` · bugun ${fmt(w.today_paid)} oldi` : ''}{!w.active ? ' · o‘chirilgan' : ''}</div></div>
          <div style={{ textAlign: 'right' }}>{balTag(w.balance)}<div className="small muted" style={{ marginTop: 4 }}>Bu oy {w.month_count} xamir</div></div></div></div>)}
      <Sec>Bugungi kassa harakati</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{k.ops.map((o, i) => <div className="li" key={i}><div className={'li-ic ' + (o.inn ? 'in' : 'out')}><Icon n={o.inn ? 'cart' : 'wallet'} /></div>
        <div className="li-main"><b>{o.title}</b><span>{o.t} · {o.sub}</span></div><div className="li-end"><b className={o.inn ? 'pos' : 'neg'} style={{ fontSize: 13.5 }}>{o.inn ? '+' : '−'}{fmt(o.amount)}</b></div></div>)}
        {!k.ops.length && <Empty>Bugun harakat yo‘q</Empty>}</div>
    </>}
  </Shell>
}

// ---------- oylik hisobot ----------
export function Report() {
  const app = useApp(), co = app.company
  const [m, setM] = useState(null)
  const R = useLoad('/reports/month' + (m ? '?m=' + m : ''))
  const r = R.data
  return <Shell title="Oylik hisobot" sub="Savdo, kassa va ish haqi" back="/kassa" active="/kassa">
    {!r ? <Loading /> : <>
      <div className="mnav"><button disabled={shiftM(r.month, -1) < r.first_month} onClick={() => setM(shiftM(r.month, -1))}><Icon n="back" /></button><b>{mlabel(r.month)}</b>
        <button disabled={r.month >= r.current_month} onClick={() => setM(shiftM(r.month, 1))}><Icon n="back" /></button></div>
      <Hero lbl="Oy bo‘yicha sof foyda" big={fmt(r.totals.profit)} sub={`${r.totals.days} ish kuni · ${fmt(r.totals.qty)} dona non sotildi`}
        cells={[['Tushum', fmt(r.totals.rev)], ['Tannarx', fmt(r.totals.cost)], co.use_mediators ? ['Vositachilarga', fmt(r.totals.com)] : ['Ish haqi', fmt(r.cash.payouts)]]} />
      <Sec>Ish haqi hisobi</Sec>
      <div className="card">
        {r.workers.map(w => <div className="li" key={w.id} style={{ alignItems: 'flex-start' }}><Avatar name={w.name} cls="wk" /><div className="li-main"><b>{w.name}</b>
          <span className="wrap">{w.count} xamir · ishladi {fmt(w.earned)} · oldi {fmt(w.paid)}{w.start ? ' · oy boshida ' + (w.start > 0 ? 'haqdor ' : 'qarzdor ') + fmt(Math.abs(w.start)) : ''}</span></div>
          <div className="li-end">{balTag(w.end)}</div></div>)}
        {!r.workers.length && <Empty>Bu oy ish haqi harakati yo‘q</Empty>}
        <Prev rows={[['Xamirlardan ishlab topildi', som(r.workers_total.earned)], ['Kassadan berildi', '−' + fmt(r.workers_total.paid)],
          ['Ishchilar haqdor', som(r.workers_total.owed), { color: 'var(--green)' }], ['Ishchilar qarzdor', som(r.workers_total.over), { color: 'var(--red)' }],
          ['Oy oxiriga ' + (r.workers_total.owed >= r.workers_total.over ? 'to‘lanishi kerak' : 'ishchilardan olinadi'), som(Math.abs(r.workers_total.owed - r.workers_total.over)), { tot: 1, c: 1 }]]} />
        <div className="small muted" style={{ marginTop: 8 }}>Ishlab topilgan pul — xamirda qatnashgani uchun belgilangan haq. Qoldiq oldingi oylardan o‘tib keladi.</div>
      </div>
      <Sec>Ish haqi to‘lovlari</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{r.payouts.map(p => <div className="li" key={p.id}><div className="li-ic out"><Icon n="wallet" /></div>
        <div className="li-main"><b>{p.name}</b><span>{dfmt(p.day)} · {p.time} · {p.kind}{p.note ? ' · ' + p.note : ''}</span></div><div className="li-end"><b className="neg" style={{ fontSize: 13.5 }}>−{fmt(p.amount)}</b></div></div>)}
        {!r.payouts.length && <Empty>To‘lov yo‘q</Empty>}</div>
      {co.use_debt && <><Sec>Mijozlar qarzi</Sec>
        <div className="card">
          {r.customers.map(c => <div className="li" key={c.id}><Avatar name={c.name} cls="cu" /><div className="li-main"><b>{c.name}</b><span className="wrap">qarzga {fmt(c.credit)} · qaytardi {fmt(c.repaid)}</span></div>
            <div className="li-end">{c.end > 0 ? <span className="bal n">Qarz {fmt(c.end)}</span> : <span className="bal z">Qarz yo‘q</span>}</div></div>)}
          {!r.customers.length && <Empty>Qarz harakati yo‘q</Empty>}
          <Prev rows={[['Bu oy qarzga sotildi', som(r.customers_total.credit)], ['Bu oy qaytarildi', '−' + fmt(r.customers_total.repaid), { color: 'var(--green)' }],
            ['Oy oxiridagi umumiy qarz', som(r.customers_total.end), { tot: 1, c: 1 }]]} />
        </div></>}
      <Sec>Ta’minotchilar</Sec>
      <div className="card"><Prev style={{ marginTop: 0 }} rows={[['Bu oy xarid qilindi', som(r.suppliers.total)], ['Bu oy to‘landi', '−' + fmt(r.suppliers.paid), { color: 'var(--green)' }],
        ['Oy oxiridagi qarzimiz', som(r.suppliers.end), { tot: 1, c: 1 }]]} /></div>
      <Sec>Kassa harakati</Sec>
      <div className="card"><Prev style={{ marginTop: 0 }} rows={[['Kirim — savdo', '+' + fmt(r.cash.sales), { color: 'var(--green)' }],
        r.cash.repays > 0 && ['Kirim — qarz to‘lovlari', '+' + fmt(r.cash.repays), { color: 'var(--green)' }],
        ['Chiqim — ish haqi hisobi', '−' + fmt(r.cash.payouts), { color: 'var(--red)' }], ['Chiqim — ta’minotchilarga', '−' + fmt(r.cash.suppliers), { color: 'var(--red)' }],
        r.cash.expenses > 0 && ['Chiqim — boshqa', '−' + fmt(r.cash.expenses), { color: 'var(--red)' }], ['Farq', som(r.cash.net), { tot: 1 }]]} /></div>
    </>}
  </Shell>
}

// ---------- ta'minot ----------
export function Supply() {
  const app = useApp()
  const L = useLoad('/supply')
  const [q, setQ] = useState('')
  const d = L.data
  const sups = d ? (nameMatch(d.suppliers, q) ?? d.suppliers) : []
  return <Shell title="Ta’minot" sub="Ta’minotchilar, xaridlar va xomashyo" back="/kassa" active="/kassa" fab={['Xarid', () => app.sheet.open(<PurchaseSheet />)]}>
    {!d ? <Loading /> : <>
      <Hero style={BLUE} lbl="Ta’minotchilarga qarzimiz" big={fmt(d.debt)} cells={[['Bu oy xarid', fmt(d.month_total)], ['Bu oy to‘landi', fmt(d.month_paid)], ['Ta’minotchilar', d.suppliers.length + ' ta']]} />
      <Sec>Xomashyo ombori</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{d.materials.map(x => {
        const low = x.stock < 0 || (x.days != null && x.days < 3)
        return <div className="mat" key={x.id}><div className="li-ic"><Icon n="box" /></div><div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 14.5 }}>{x.name}</b>
          <div className="small muted">{fmt(x.price)} so‘m/{x.unit}{x.per_day ? ` · kuniga ≈ ${x.per_day} ${x.unit}` : ''}</div></div>
          <div className="q" style={low ? { color: 'var(--red)' } : undefined}>{Math.round(x.stock * 10) / 10} {x.unit}<small>{x.days == null ? '' : x.days < 3 ? 'Kam qoldi' : '≈ ' + Math.floor(x.days) + ' kunga yetadi'}</small></div></div>
      })}</div>
      <Sec link="+ Yangi" onLink={() => app.sheet.open(<NewSupplierSheet />)}>Ta’minotchilar</Sec>
      <div className="inp" style={{ marginBottom: 10, background: 'var(--surface)' }}><input placeholder="Nomi yoki telefon bo‘yicha qidiring" value={q} onChange={e => setQ(e.target.value)} /></div>
      {sups.map(x => <div className="card wcard" key={x.id} onClick={() => app.sheet.open(<SupplierSheet id={x.id} />)}><div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}><Avatar name={x.name} cls="sp" />
        <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 14.5 }}><Hl text={x.name} q={q} /></b><div className="small muted">{x.phone ? <Hl text={x.phone} q={q} /> : 'Telefon yo‘q'}{x.note ? ' · ' + x.note : ''}</div></div>
        <div>{supTag(x.debt)}</div></div></div>)}
      {!d.suppliers.length && <Empty card>Hali ta’minotchi yo‘q</Empty>}
      <Sec>So‘nggi xaridlar</Sec>
      <div className="card" style={{ padding: '4px 14px' }}>{d.recent.map(x => <div className="li" key={x.id}><div className="li-ic out"><Icon n="box" /></div>
        <div className="li-main"><b>{x.supplier}</b><span>{dfmt(x.day)} · {x.items_txt}</span></div>
        <div className="li-end"><b>{fmt(x.total)}</b><span className={'small ' + (x.debt > 0 ? 'neg' : 'muted')}>{x.debt > 0 ? 'qarzga ' + fmt(x.debt) : 'to‘langan'}</span></div></div>)}
        {!d.recent.length && <Empty>Hali xarid yo‘q</Empty>}</div>
    </>}
  </Shell>
}
