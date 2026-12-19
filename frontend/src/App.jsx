import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { api, getToken, setToken } from './api'
import { AppProvider, Loading, SheetHost, Toast, isMaker, isSeller, rolesOf } from './lib'
import { PricesSheet } from './sheets/production'
import { Login, StockPage, CustomersPage } from './pages/Shared'
import { SuperHome } from './pages/Super'
import { Home, Prod, BatchPage, Sales, Mediators, Kassa, Report, Supply } from './pages/Admin'
import { Tasks, Today, Me, SellerSales } from './pages/Staff'

function RoleRoutes({ user, company }) {
  const role = user.role, seller = isSeller(user), maker = isMaker(user)
  if (role === 'super') return <Routes><Route path="*" element={<SuperHome />} /></Routes>
  if (role === 'admin') return <Routes>
    <Route path="/" element={<Home />} /><Route path="/prod" element={<Prod />} /><Route path="/batch/:id" element={<BatchPage />} />
    <Route path="/sales" element={<Sales />} /><Route path="/kassa" element={<Kassa />} /><Route path="/report" element={<Report />} />
    <Route path="/supply" element={<Supply />} /><Route path="/stock" element={<StockPage />} />
    {company.use_mediators && <Route path="/med" element={<Mediators />} />}
    {company.use_debt && <Route path="/cust" element={<CustomersPage />} />}
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
  // ishlab chiqarish ham, sotuv ham qiladigan xodim
  if (seller && maker) return <Routes>
    <Route path="/" element={<Tasks />} /><Route path="/today" element={<Today />} /><Route path="/stock" element={<StockPage active="/stock" />} />
    <Route path="/sales" element={<SellerSales />} /><Route path="/me" element={<Me />} />
    {company.use_debt && <Route path="/cust" element={<CustomersPage />} />}
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
  if (seller) return <Routes>
    <Route path="/" element={<StockPage />} /><Route path="/sales" element={<SellerSales />} /><Route path="/me" element={<Me />} />
    {company.use_debt && <Route path="/cust" element={<CustomersPage />} />}
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
  return <Routes>
    <Route path="/" element={<Tasks />} /><Route path="/today" element={<Today />} /><Route path="/me" element={<Me />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
}

export default function App() {
  const [me, setMe] = useState(null)
  const [ready, setReady] = useState(false)
  const [demo, setDemo] = useState(false)
  const [ver, setVer] = useState(0)
  const [sheet, setSheet] = useState(null)
  const [toastS, setToastS] = useState(null)
  const tt = useRef()

  useEffect(() => {
    api('/health').then(h => setDemo(!!h.demo)).catch(() => {})
    if (!getToken()) { setReady(true); return }
    api('/auth/me').then(setMe).catch(() => setToken(null)).finally(() => setReady(true))
  }, [])
  useEffect(() => {
    const out = () => { setMe(null); setSheet(null); sheetOn.current = false }
    window.addEventListener('nonvoy-logout', out)
    return () => window.removeEventListener('nonvoy-logout', out)
  }, [])

  // Telefondagi "ortga" tugmasi avval ochiq oynani yopsin: oyna ochilganda tarixga yozuv qo'shiladi
  const sheetOn = useRef(false), popDone = useRef(null)
  const openSheet = useCallback(node => {
    if (!sheetOn.current) { sheetOn.current = true; window.history.pushState({ ...window.history.state, sheet: 1 }, '') }
    setSheet(node)
  }, [])
  const closeSheet = useCallback(() => {
    setSheet(null)
    if (!sheetOn.current) return Promise.resolve()
    sheetOn.current = false
    if (!window.history.state?.sheet) return Promise.resolve()
    // Oyna yozuvini tarixdan olib tashlaymiz; keyingi o'tish (nav) shundan keyin bo'lishi kerak
    return new Promise(res => { popDone.current = res; window.history.back() })
  }, [])
  useEffect(() => {
    const pop = () => {
      if (popDone.current) { const r = popDone.current; popDone.current = null; r(); return }
      if (sheetOn.current) { sheetOn.current = false; setSheet(null) }
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])

  const toast = useCallback((text, err) => {
    setToastS({ text, err }); clearTimeout(tt.current); tt.current = setTimeout(() => setToastS(null), err ? 3500 : 2200)
  }, [])
  const logout = useCallback(() => { setToken(null); setSheet(null); sheetOn.current = false; setMe(null); window.history.replaceState(null, '', '/') }, [])
  const value = useMemo(() => ({
    me, company: me?.company, ver, toast, logout,
    bump: () => setVer(v => v + 1),
    setCompany: c => setMe(m => ({ ...m, company: c })),
    setMe: d => setMe(m => ({ ...m, ...d })),
    sheet: { open: openSheet, close: closeSheet },
    openPrices: () => openSheet(<PricesSheet />)
  }), [me, ver, toast, logout, openSheet, closeSheet])

  return <AppProvider value={value}>
    <BrowserRouter>
      <div className="phone">
        {!ready ? <main id="view"><Loading /></main>
          : !me ? <Login demo={demo} onLogin={r => { setMe({ user: r.user, company: r.company }); window.history.replaceState(null, '', '/'); toast('Xush kelibsiz, ' + r.user.name.split(' ')[0]) }} />
            : <RoleRoutes key={me.user.id + ':' + rolesOf(me.user).join()} user={me.user} company={me.company || {}} />}
        {/* Chiqilganda oyna yopilish animatsiyasida ham chizilmasin: uning ichi app.me ga tayanadi */}
        {me && <SheetHost node={sheet} close={closeSheet} />}
        <Toast t={toastS} />
      </div>
    </BrowserRouter>
  </AppProvider>
}
