import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { Icon, Loading, Num, Prev, Seg, Sec, Amts, fmt, som, r2, r3, num, gq, subOf, useApp, useBusy, useLoad, STAGES, dfmt, rolesOf, rateOf, ROLE_NAME } from '../lib'

const Btns = ({ busy, label, icon = 'check', onOk, disabled, green }) => {
  const { sheet } = useApp()
  return <>
    <button className={'primary' + (green ? ' g' : '')} disabled={busy || disabled} onClick={onOk}><Icon n={icon} /> {busy ? 'Saqlanmoqda…' : label}</button>
    <button className="ghost" onClick={sheet.close}>Bekor qilish</button>
  </>
}
export { Btns }

// xomashyo qatori (g / ml / dona bilan)
let rowKey = 0
export const mkRow = (material_id, qtyBase, mats) => {
  const m = mats.find(x => x.id === material_id)
  return { key: ++rowKey, material_id, val: String(r3(qtyBase * subOf(m?.unit)[1])) }
}
export const rowsToIng = (rows, mats) => rows.map(r => {
  const m = mats.find(x => x.id === +r.material_id)
  return { material_id: +r.material_id, qty: num(r.val) / subOf(m?.unit)[1] }
}).filter(x => x.qty > 0)

export function IngRows({ rows, setRows, mats }) {
  const opts = mats.filter(m => !m.is_flour)
  const upd = (k, p) => setRows(rows.map(r => r.key === k ? { ...r, ...p } : r))
  return <>{rows.map(r => {
    const m = mats.find(x => x.id === +r.material_id)
    return <div className="irow" key={r.key}>
      <div className="inp" style={{ flex: 1.3 }}><select value={r.material_id} onChange={e => upd(r.key, { material_id: +e.target.value })}>
        {opts.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>
      <div className="inp" style={{ flex: 1 }}><input type="number" inputMode="decimal" value={r.val} onChange={e => upd(r.key, { val: e.target.value })} /><em>{subOf(m?.unit)[0]}</em></div>
      <button className="rx" onClick={() => setRows(rows.filter(x => x.key !== r.key))} aria-label="O‘chirish">×</button>
    </div>
  })}</>
}

// xamirdagi ishchilar: har bir "ishchi + rol" juftligi alohida ("12:xamirchi"); har biriga o'z roli haqi yoziladi
export const crewKey = (id, role) => id + ':' + role
export const crewPairs = workers => workers.flatMap(w => rolesOf(w).map(r => ({ w, role: r, key: crewKey(w.id, r) })))
export const crewBody = sel => sel.map(k => { const [id, role] = k.split(':'); return { worker_id: +id, role } })
export const crewSum = (workers, sel) => crewPairs(workers).filter(p => sel.includes(p.key)).reduce((a, p) => a + rateOf(p.w, p.role), 0)

export function crewChips(workers, sel, setSel, admin) {
  return <div className="crew">{crewPairs(workers).map(({ w, role, key }) => <button type="button" key={key} className={'cw' + (sel.includes(key) ? ' on' : '')}
    onClick={() => setSel(sel.includes(key) ? sel.filter(x => x !== key) : [...sel, key])}>
    {w.name}{rolesOf(w).length > 1 && <span style={{ fontWeight: 600, opacity: .75 }}> · {ROLE_NAME[role]}</span>}{admin && <em> {fmt(rateOf(w, role))}</em>}</button>)}</div>
}

// un turlari qatori (xamirda — kg, retseptda — %)
export const flourMats = mats => mats.filter(m => m.is_flour)
export const mainFlour = mats => mats.find(m => m.code === 'un') || flourMats(mats)[0]
const fRow = (material_id, val) => ({ key: ++rowKey, material_id, val: String(val) })
/** Non turining odatiy aralashmasi bo'yicha `k` kg unni qatorlarga bo'ladi. */
export function mixRows(t, k, mats) {
  const mix = t.recipe.filter(r => r.per === 'un' && mats.some(m => m.id === r.material_id && m.is_flour))
  const tot = mix.reduce((a, r) => a + r.qty, 0)
  if (!tot) { const un = mainFlour(mats); return un ? [fRow(un.id, r3(k))] : [] }
  const rows = mix.map(r => fRow(r.material_id, r3(k * r.qty / tot)))
  rows[rows.length - 1].val = String(r3(k - rows.slice(0, -1).reduce((a, r) => a + num(r.val), 0)))
  return rows
}
export const sumRows = rows => r3(rows.reduce((a, r) => a + num(r.val), 0))

export function FlourRows({ rows, setRows, mats, pct }) {
  const fl = flourMats(mats)
  const upd = (k, p) => setRows(rows.map(r => r.key === k ? { ...r, ...p } : r))
  const free = fl.find(m => !rows.some(r => +r.material_id === m.id))
  return <>{rows.map(r => <div className="irow" key={r.key}>
    <div className="inp" style={{ flex: 1.3 }}><select value={r.material_id} onChange={e => upd(r.key, { material_id: +e.target.value })}>
      {fl.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>
    <div className="inp" style={{ flex: 1 }}><input type="number" inputMode="decimal" value={r.val} onChange={e => upd(r.key, { val: e.target.value })} /><em>{pct ? '%' : 'kg'}</em></div>
    {rows.length > 1 ? <button className="rx" onClick={() => setRows(rows.filter(x => x.key !== r.key))} aria-label="O‘chirish">×</button> : <span className="rx" />}
  </div>)}
    {free && <a className="lnk" onClick={() => setRows([...rows, fRow(free.id, 0)])}>+ Un turi qo‘shish</a>}</>
}

// ---------- yangi xamir ----------
export function NewBatchSheet() {
  const app = useApp(), nav = useNavigate(), admin = app.me.user.role === 'admin'
  const T = useLoad('/types'), Wk = useLoad('/workers'), Mt = useLoad('/materials')
  const [tid, setTid] = useState(null)
  const [fr, setFr] = useState([])  // un turlari, kg
  const [plan, setPlan] = useState('')
  const [crew, setCrew] = useState(null)
  const [rows, setRows] = useState([])
  const [prev, setPrev] = useState(null)
  const lastKg = useRef(50)
  const [busy, run] = useBusy()
  const types = T.data || [], mats = Mt.data || [], workers = Wk.data || []
  const t = types.find(x => x.id === tid)
  const kg = sumRows(fr)
  const flours = fr.map(r => ({ material_id: +r.material_id, qty: num(r.val) })).filter(x => x.qty > 0)
  const resetFor = (tt, k) => {
    setPlan(String(Math.round(k * tt.per_kg)))
    setRows(tt.recipe.filter(r => r.per === 'kg').map(r => mkRow(r.material_id, r.qty * k, mats)))
    setFr(mixRows(tt, k, mats))
    lastKg.current = k
  }
  useEffect(() => { if (types.length && mats.length && tid == null) { setTid(types[0].id); resetFor(types[0], 50) } }, [types.length, mats.length])
  useEffect(() => { if (Wk.data && crew == null) setCrew(crewPairs(Wk.data).filter(p => p.role !== 'sotuvchi').map(p => p.key)) }, [Wk.data])
  const ing = useMemo(() => rowsToIng(rows, mats), [rows, mats])
  useEffect(() => {
    if (!admin || !t || !kg || !num(plan)) return
    const h = setTimeout(() => api('/batches/preview', { method: 'POST', body: { type_id: t.id, kg, plan: Math.round(num(plan)), crew: crewBody(crew || []), ingredients: ing, flours } }).then(setPrev).catch(() => {}), 250)
    return () => clearTimeout(h)
  }, [tid, fr, plan, crew, ing])
  if (!T.data || !Mt.data || !Wk.data) return <Loading />
  // un miqdori o'zgarsa — kutilgan non va retsept jami un bo'yicha qayta hisoblanadi
  const onFlour = nf => {
    setFr(nf)
    const k = sumRows(nf)
    if (t && k && k !== lastKg.current) { setPlan(String(Math.round(k * t.per_kg))); if (lastKg.current) setRows(rows.map(r => ({ ...r, val: String(r3(num(r.val) * k / lastKg.current)) }))); lastKg.current = k }
  }
  const single = fr.length === 1 && flourMats(mats).length === 1
  const dona = t ? t.recipe.filter(r => r.per === 'dona') : []
  const ok = () => run(async () => {
    const b = await api('/batches', { method: 'POST', body: { type_id: tid, kg, plan: Math.round(num(plan)), crew: crewBody(crew || []), ingredients: ing, flours } })
    const closed = app.sheet.close(); app.bump(); app.toast(`Xamir №${b.label} qorildi`)
    if (admin) { await closed; nav('/batch/' + b.id) }
  })
  return <>
    <h2>Yangi xamir qorish</h2><div className="subt">{admin ? 'Qorish xarajatlari avtomatik hisoblanadi' : 'Xamir ma’lumotlarini kiriting'}</div>
    <label className="fld"><span>Non turi</span><Seg value={tid} wrap={types.length > 3} onChange={v => { setTid(v); resetFor(types.find(x => x.id === v), kg || 50) }} options={types.map(x => [x.id, x.name])} /></label>
    <label className="fld"><span>Qatnashadigan ishchilar</span>{crewChips(workers, crew || [], setCrew, admin)}</label>
    {single ? <div className="two"><Num label="Un miqdori" value={fr[0].val} onChange={v => onFlour([{ ...fr[0], val: v }])} unit="kg" /><Num label="Kutilgan non" value={plan} onChange={setPlan} unit="dona" /></div>
      : <><label className="fld"><span>Un</span></label>
        <FlourRows rows={fr} setRows={onFlour} mats={mats} />
        <div className="two"><label className="fld"><span>Jami un</span><div className="inp"><input readOnly value={kg} /><em>kg</em></div></label>
          <Num label="Kutilgan non" value={plan} onChange={setPlan} unit="dona" /></div></>}
    <Sec link="Retsept bo‘yicha" onLink={() => t && resetFor(t, kg || 50)}>Xamir tarkibi</Sec>
    <div className="small muted">Un yuqorida. Bu xamir uchun miqdorlarni o‘zgartirish yoki xomashyo qo‘shish mumkin.</div>
    <IngRows rows={rows} setRows={setRows} mats={mats} />
    <a className="lnk" onClick={() => { const m = mats.find(x => !x.is_flour); m && setRows([...rows, mkRow(m.id, 0, mats)]) }}>+ Xomashyo qo‘shish</a>
    {dona.length > 0 && <div className="small muted" style={{ marginTop: 6 }}>Zuvalada qo‘shiladi: {dona.map(r => r.name.toLowerCase() + ' ' + gq(r.qty * num(plan), r.unit)).join(', ')}</div>}
    {admin && prev && <Prev rows={[...prev.items.map(x => [x.label, fmt(x.amount)]), ['Qorish xarajati', som(prev.total), { tot: 1, c: 1 }],
      ['1 non tannarxi (hozir)', fmt(prev.total / Math.max(1, num(plan)))], ['Taxminiy yakuniy tannarx', fmt(prev.est_total / Math.max(1, num(plan)))]]} />}
    <Btns busy={busy} label="Xamir qorildi" icon="dough" disabled={!kg || !num(plan)} onOk={ok} />
  </>
}

// ---------- keyingi bosqich (admin) ----------
export function AdvanceSheet({ b }) {
  const app = useApp()
  const N = useLoad('/batches/' + b.id + '/next')
  const [vals, setVals] = useState(null)
  const [brak, setBrak] = useState('0')
  const [busy, run] = useBusy()
  useEffect(() => { if (N.data && !vals) setVals(N.data.items.map(x => String(x.amount))) }, [N.data])
  if (!N.data || !vals) return <Loading />
  const st = STAGES[b.stage], pis = N.data.stage === 'pishirish'
  const sc = vals.reduce((a, v) => a + num(v), 0), br = pis ? Math.min(num(brak), b.plan) : 0, q = b.plan - br
  const ok = () => run(async () => {
    await api(`/batches/${b.id}/advance`, { method: 'POST', body: { brak: br, items: N.data.items.map((x, i) => ({ ...x, amount: Math.round(num(vals[i])) })) } })
    app.sheet.close(); app.bump(); app.toast(`Xamir №${b.label}: ${st.name.toLowerCase()} bajarildi`)
  })
  return <>
    <h2>{st.to} o‘tkazish</h2><div className="subt">Xamir №{b.label} · {b.type_name} · {b.kg} kg un</div>
    {N.data.items.map((x, i) => <Num key={i} label={x.label} value={vals[i]} unit="so‘m" onChange={v => setVals(vals.map((y, j) => j === i ? v : y))} />)}
    {N.data.items.length === 0 && <div className="small muted" style={{ marginTop: 10 }}>Bu bosqichda xarajat yo‘q</div>}
    {pis && <div className="two"><Num label="Brak (kuygan, yaroqsiz)" value={brak} onChange={setBrak} unit="dona" />
      <label className="fld"><span>Sifatli non</span><div className="inp"><input readOnly value={q} /><em>dona</em></div></label></div>}
    <Prev rows={[['Oldingi jarayonlar', fmt(N.data.base)], ['Shu jarayon xarajati', '+' + fmt(sc)], ['Jami xarajat', som(N.data.base + sc)],
      ['1 non tannarxi', som(q ? (N.data.base + sc) / q : 0), { tot: 1, c: 1 }]]} />
    <Btns busy={busy} label={st.name + ' bajarildi'} onOk={ok} />
  </>
}

// ---------- keyingi bosqich (xodim) ----------
export function AdvanceStaffSheet({ b }) {
  const app = useApp()
  const [brak, setBrak] = useState('0')
  const [busy, run] = useBusy()
  const st = STAGES[b.stage], pis = st.key === 'pishirish', br = Math.min(num(brak), b.plan)
  const ok = () => run(async () => {
    await api(`/batches/${b.id}/advance`, { method: 'POST', body: { brak: pis ? br : 0 } })
    app.sheet.close(); app.bump(); app.toast(`Xamir №${b.label}: ${st.name.toLowerCase()} bajarildi`)
  })
  return <>
    <h2>{st.name} bajarildi</h2><div className="subt">Xamir №{b.label} · {dfmt(b.day)} · {b.type_name} · {b.kg} kg un</div>
    {pis && <div className="two"><Num label="Brak (kuygan, yaroqsiz)" value={brak} onChange={setBrak} unit="dona" />
      <label className="fld"><span>Sifatli non</span><div className="inp"><input readOnly value={b.plan - br} /><em>dona</em></div></label></div>}
    <Prev rows={[['Bajarilgan bosqich', st.name], ['Keyingi bosqich', STAGES[b.stage + 1].name]]} />
    <Btns busy={busy} label="Tasdiqlash" onOk={ok} />
  </>
}

// ---------- xamirni bo'lish ----------
export function SplitSheet({ b }) {
  const app = useApp(), admin = app.me.user.role === 'admin'
  const T = useLoad('/types')
  const [t2, setT2] = useState(null)
  const [share, setShare] = useState('50')
  const [p1, setP1] = useState(''), [p2, setP2] = useState('')
  const [busy, run] = useBusy()
  const types = T.data || []
  const auto = (sh, k2) => {
    const s = Math.min(95, Math.max(5, num(sh))) / 100, a = types.find(x => x.id === b.type_id), n = types.find(x => x.id === k2)
    if (a && n) { setP1(String(Math.round(b.kg * (1 - s) * a.per_kg))); setP2(String(Math.round(b.kg * s * n.per_kg))) }
  }
  useEffect(() => { if (types.length && t2 == null) { const o = types.find(x => x.id !== b.type_id) || types[0]; setT2(o.id); auto(share, o.id) } }, [types.length])
  if (!T.data || t2 == null) return <Loading />
  const s = Math.min(95, Math.max(5, num(share))) / 100, tc = b.total || 0, n2 = types.find(x => x.id === t2)
  const ok = () => run(async () => {
    const [a, n] = await api(`/batches/${b.id}/split`, { method: 'POST', body: { share: s, type_id: t2, plan_keep: Math.round(num(p1)), plan_new: Math.round(num(p2)) } })
    app.sheet.close(); app.bump(); app.toast(`Xamir bo‘lindi: №${a.label} va №${n.label}`)
  })
  return <>
    <h2>Xamirni bo‘lish</h2><div className="subt">Xamir №{b.label} · {b.type_name} · {r2(b.kg)} kg un</div>
    <label className="fld"><span>Ajratilgan qismdan qilinadigan non</span><div className="inp"><select value={t2} onChange={e => { setT2(+e.target.value); auto(share, +e.target.value) }}>
      {types.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div></label>
    <Num label="Ajratiladigan qism" value={share} onChange={v => { setShare(v); auto(v, t2) }} unit="%" />
    <Amts list={[25, 33, 50, 75].map(v => [v, v + '%'])} onPick={v => { setShare(String(v)); auto(v, t2) }} />
    <div className="two"><Num label={b.type_name + ' (qoladi)'} value={p1} onChange={setP1} unit="dona" /><Num label={n2.name + ' (yangi)'} value={p2} onChange={setP2} unit="dona" /></div>
    <div className="split2">
      <div className="mini"><span>{b.type_name}</span><b>{r2(b.kg * (1 - s))} kg · {fmt(num(p1))} dona</b></div>
      <div className="mini" style={{ background: 'var(--crust-soft)' }}><span>Yangi qism · {n2.name}</span><b>{r2(b.kg * s)} kg · {fmt(num(p2))} dona</b></div>
    </div>
    {admin && <Prev rows={[['Hozirgacha xarajat', som(tc)], ['Qoladigan qismga', fmt(tc * (1 - s)) + (num(p1) ? ' · 1 non ' + fmt(tc * (1 - s) / num(p1)) : '')],
      ['Yangi qismga', fmt(tc * s) + (num(p2) ? ' · 1 non ' + fmt(tc * s / num(p2)) : '')]]} />}
    <Btns busy={busy} label="Bo‘lish" disabled={!num(p1) || !num(p2)} onOk={ok} />
  </>
}

// ---------- xamirda qatnashganlar ----------
export function CrewSheet({ b }) {
  const app = useApp()
  const Wk = useLoad('/workers')
  const [sel, setSel] = useState(b.crew.map(c => crewKey(c.id, c.role)))
  const [busy, run] = useBusy()
  if (!Wk.data) return <Loading />
  const lab = crewSum(Wk.data, sel)
  const old = b.crew.reduce((a, c) => a + (c.amount || 0), 0), tot = (b.total || 0) - old + lab
  const ok = () => run(async () => { await api(`/batches/${b.id}/crew`, { method: 'POST', body: { crew: crewBody(sel) } }); app.sheet.close(); app.bump(); app.toast('Ishchilar saqlandi') })
  return <>
    <h2>Xamirda qatnashganlar</h2><div className="subt">Xamir №{b.label} · {b.type_name}</div>
    <label className="fld"><span>Ishchilarni belgilang</span>{crewChips(Wk.data, sel, setSel, true)}</label>
    <Prev rows={[['Ishchilar haqi', som(lab)], ['Jami xarajat', som(tot)], ['1 non tannarxi', som(tot / Math.max(1, b.qty)), { tot: 1, c: 1 }]]} />
    <Btns busy={busy} label="Saqlash" onOk={ok} />
  </>
}

// ---------- xamir narxi ----------
export function BatchPriceSheet({ b }) {
  const app = useApp()
  const [price, setPrice] = useState(String(b.price))
  const [scope, setScope] = useState('batch')
  const [busy, run] = useBusy()
  const u = b.stage < 4 ? (b.est_total || b.total) / b.plan : b.unit, q = b.stage >= 4 ? b.left : b.plan, p = num(price)
  const ok = () => run(async () => { await api(`/batches/${b.id}/price`, { method: 'PATCH', body: { price: Math.round(p), scope } }); app.sheet.close(); app.bump(); app.toast('Narx saqlandi') })
  return <>
    <h2>Sotuv narxini o‘zgartirish</h2><div className="subt">Xamir №{b.label} · {b.type_name} · tannarx {fmt(u)} so‘m{b.stage < 4 ? ' (taxminan)' : ''}</div>
    <Num label="1 dona narxi" value={price} onChange={setPrice} unit="so‘m" />
    <label className="fld"><span>Qayerga qo‘llansin</span><Seg value={scope} onChange={setScope} options={[['batch', 'Faqat shu xamir'], ['type', 'Barcha ' + b.type_name]]} /></label>
    <Prev rows={[['Hozirgi narx', fmt(b.price)], ['Yangi narx', fmt(p)], ['1 non foydasi', fmt(p - u), { color: p - u < 0 ? 'var(--red)' : 'var(--green)' }],
      [(b.stage >= 4 ? 'Qolgan ' : '') + q + ' non sotilsa foyda', som((p - u) * q), { tot: 1, color: p - u < 0 ? 'var(--red)' : undefined }]]} />
    <Btns busy={busy} green label="Narxni saqlash" disabled={!p} onOk={ok} />
  </>
}

// ---------- narxlar va non turlari ----------
export const recTxt = t => [...(t.recipe.filter(r => r.per === 'un').length > 1 ? t.recipe.filter(r => r.per === 'un').map(r => r.name.toLowerCase() + ' ' + Math.round(r.qty * 100) + '%') : []),
  ...t.recipe.filter(r => r.per === 'kg').map(r => r.name.toLowerCase() + ' ' + gq(r.qty, r.unit)),
  ...t.recipe.filter(r => r.per === 'dona').map(r => r.name.toLowerCase() + ' ' + gq(r.qty, r.unit) + '/dona')].join(', ') || 'belgilanmagan'

export function PricesSheet() {
  const app = useApp()
  const T = useLoad('/types')
  const [vals, setVals] = useState({})
  const [nt, setNt] = useState({ name: '', price: '', kg: '3' })
  const [busy, run] = useBusy()
  if (!T.data) return <Loading />
  const v = t => vals[t.id] ?? String(t.price)
  const ok = () => run(async () => {
    let n = 0
    for (const t of T.data) if (num(v(t)) && num(v(t)) !== t.price) { await api('/types/' + t.id, { method: 'PATCH', body: { price: Math.round(num(v(t))) } }); n++ }
    if (nt.name.trim()) {
      if (!num(nt.price)) throw new Error('Yangi non narxini kiriting')
      await api('/types', { method: 'POST', body: { name: nt.name.trim(), price: Math.round(num(nt.price)), per_kg: num(nt.kg) || 3 } }); n++
    }
    app.sheet.close(); app.bump(); app.toast(n ? 'Narxlar saqlandi' : 'O‘zgarish yo‘q')
  })
  return <>
    <h2>Sotuv narxlari</h2><div className="subt">Yangi narx keyingi savdolarga qo‘llanadi</div>
    {T.data.map(t => {
      const p = num(v(t)), u = t.unit
      return <div className="pr" key={t.id}>
        <div className="row"><b style={{ fontSize: 15 }}>{t.name}</b>{u != null && <span className="small muted">Tannarx ≈ {fmt(u)} so‘m</span>}</div>
        <a className="lnk" style={{ marginTop: 4 }} onClick={() => app.sheet.open(<RecipeSheet t={t} />)}>Retsept: {recTxt(t)} ›</a>
        <div className="inp"><input type="number" inputMode="numeric" value={v(t)} onChange={e => setVals({ ...vals, [t.id]: e.target.value })} /><em>so‘m / dona</em></div>
        {u != null && <div className="hint">1 non foydasi: <b className={p - u < 0 ? 'neg' : ''}>{p - u >= 0 ? '+' : ''}{fmt(p - u)} so‘m</b> ({p ? Math.round((p - u) / p * 100) : 0}%)</div>}
        {t.last_change && <div className="old">Oldingi narx: {fmt(t.last_change.old)} so‘m · {t.last_change.at} da o‘zgartirilgan</div>}
      </div>
    })}
    <Sec>Yangi non turi</Sec>
    <label className="fld" style={{ marginTop: 0 }}><span>Nomi</span><div className="inp"><input value={nt.name} placeholder="Masalan: Shirmoy non" onChange={e => setNt({ ...nt, name: e.target.value })} /></div></label>
    <div className="two"><Num label="Sotuv narxi" value={nt.price} onChange={x => setNt({ ...nt, price: x })} unit="so‘m" /><Num label="1 kg undan" value={nt.kg} onChange={x => setNt({ ...nt, kg: x })} unit="dona" /></div>
    <Btns busy={busy} label="Saqlash" onOk={ok} />
  </>
}

export function RecipeSheet({ t }) {
  const app = useApp(), admin = app.me.user.role === 'admin'
  const Mt = useLoad('/materials')
  const [y, setY] = useState(String(t.per_kg))
  const [rk, setRk] = useState(null), [rd, setRd] = useState(null), [rm, setRm] = useState(null)
  const [nm, setNm] = useState({ name: '', unit: 'kg', price: '' })
  const [busy, run] = useBusy()
  const mats = Mt.data || []
  useEffect(() => {
    if (Mt.data && !rk) {
      setRk(t.recipe.filter(r => r.per === 'kg').map(r => mkRow(r.material_id, r.qty, Mt.data)))
      setRd(t.recipe.filter(r => r.per === 'dona').map(r => mkRow(r.material_id, r.qty, Mt.data)))
      // un aralashmasi foizda; belgilanmagan bo'lsa — 100% asosiy un
      const mix = t.recipe.filter(r => r.per === 'un'), tot = mix.reduce((a, r) => a + r.qty, 0), un = mainFlour(Mt.data)
      setRm(tot ? mix.map(r => fRow(r.material_id, r2(r.qty / tot * 100))) : un ? [fRow(un.id, 100)] : [])
    }
  }, [Mt.data])
  if (!Mt.data || !rk) return <Loading />
  const K = rowsToIng(rk, mats), D = rowsToIng(rd, mats), yy = num(y) || 1
  const pr = id => mats.find(m => m.id === id)?.price || 0
  const mixTot = sumRows(rm), showMix = flourMats(mats).length > 1 || rm.length > 1
  const mixBad = rm.length > 0 && Math.abs(mixTot - 100) > 0.5
  const kgPrice = mixTot ? rm.reduce((a, r) => a + pr(+r.material_id) * num(r.val), 0) / mixTot : (mainFlour(mats)?.price || 0)
  const addMat = () => run(async () => {
    if (!nm.name.trim()) throw new Error('Xomashyo nomini kiriting')
    const fl = nm.unit === 'un'
    const m = await api('/materials', { method: 'POST', body: { name: nm.name.trim(), unit: fl ? 'kg' : nm.unit, is_flour: fl, price: Math.round(num(nm.price)) } })
    await Mt.reload()
    if (fl) setRm(r => [...r, fRow(m.id, 0)]); else setRk(r => [...r, { key: Date.now(), material_id: m.id, val: '0' }])
    setNm({ name: '', unit: 'kg', price: '' }); app.toast(m.name + ' qo‘shildi')
  })
  const ok = () => run(async () => {
    const M = rm.map(r => ({ material_id: +r.material_id, per: 'un', qty: num(r.val) / 100 })).filter(x => x.qty > 0)
    await api('/types/' + t.id, { method: 'PATCH', body: { per_kg: yy, recipe: [...M, ...K.map(x => ({ ...x, per: 'kg' })), ...D.map(x => ({ ...x, per: 'dona' }))] } })
    app.sheet.close(); app.bump(); app.toast(t.name + ' retsepti saqlandi')
  })
  const flour = kgPrice / yy, kc = K.reduce((a, x) => a + x.qty * pr(x.material_id), 0) / yy, dc = D.reduce((a, x) => a + x.qty * pr(x.material_id), 0)
  return <>
    <h2>{t.name} retsepti</h2><div className="subt">Yangi xamirlar shu retsept bo‘yicha hisoblanadi</div>
    <Num label="1 kg undan chiqadigan non" value={y} onChange={setY} unit="dona" />
    {showMix && <>
      <Sec>Un aralashmasi</Sec>
      <div className="small muted">Yangi xamir qorishda un shu ulushlarda taqsimlanadi. Xamirning o‘zida o‘zgartirish mumkin.</div>
      <FlourRows rows={rm} setRows={setRm} mats={mats} pct />
      {mixBad && <div className="small" style={{ color: 'var(--red)', fontWeight: 700, marginTop: 6 }}>Jami {mixTot}% — 100% bo‘lishi kerak</div>}
    </>}
    <Sec>1 kg un uchun</Sec>
    <IngRows rows={rk} setRows={setRk} mats={mats} />
    <a className="lnk" onClick={() => { const m = mats.find(x => !x.is_flour); m && setRk([...rk, mkRow(m.id, 0, mats)]) }}>+ Xomashyo qo‘shish</a>
    <Sec>1 dona non uchun (zuvalada)</Sec>
    <IngRows rows={rd} setRows={setRd} mats={mats} />
    <a className="lnk" onClick={() => { const m = mats.find(x => !x.is_flour); m && setRd([...rd, mkRow(m.id, 0, mats)]) }}>+ Xomashyo qo‘shish</a>
    {admin && <>
      <Sec>Yangi xomashyo turi</Sec>
      <div className="small muted">Ro‘yxatda yo‘q bo‘lsa (shakar, sut, tuxum, boshqa navdagi un…) shu yerda qo‘shing</div>
      <div className="irow"><div className="inp" style={{ flex: 1.4 }}><input placeholder="Nomi" value={nm.name} onChange={e => setNm({ ...nm, name: e.target.value })} /></div>
        <div className="inp" style={{ flex: .8 }}><select value={nm.unit} onChange={e => setNm({ ...nm, unit: e.target.value })}><option value="kg">kg</option><option value="l">litr</option><option value="dona">dona</option><option value="un">un turi (kg)</option></select></div></div>
      <div className="irow"><div className="inp" style={{ flex: 1 }}><input type="number" inputMode="numeric" placeholder="1 birlik narxi" value={nm.price} onChange={e => setNm({ ...nm, price: e.target.value })} /><em>so‘m</em></div>
        <button className="ghost" style={{ width: 'auto', margin: 0, padding: '11px 14px' }} onClick={addMat}>Qo‘shish</button></div>
      <Prev rows={[['Un (1 non uchun)', fmt(flour)], ['Boshqa xomashyo', fmt(kc + dc)], ['1 non xomashyo tannarxi', som(flour + kc + dc), { tot: 1, c: 1 }]]} />
    </>}
    <Btns busy={busy} label="Retseptni saqlash" disabled={mixBad} onOk={ok} />
  </>
}
