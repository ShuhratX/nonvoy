const TK = 'nonvoy_token'

export function getToken() {
  try { return localStorage.getItem(TK) } catch { return null }
}

export function setToken(t) {
  try { t ? localStorage.setItem(TK, t) : localStorage.removeItem(TK) } catch { /* brauzer xotirasi yopiq */ }
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const t = getToken()
  if (t) headers.Authorization = 'Bearer ' + t
  let r
  try {
    r = await fetch('/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  } catch {
    throw new Error('Internet aloqasi yo‘q. Qayta urinib ko‘ring')
  }
  const d = await r.json().catch(() => ({}))
  if (r.status === 401 && path !== '/auth/login') {
    setToken(null)
    window.dispatchEvent(new Event('nonvoy-logout'))
  }
  if (!r.ok) {
    const msg = typeof d.detail === 'string' ? d.detail : Array.isArray(d.detail) ? 'Ma’lumot noto‘g‘ri kiritildi' : 'Xatolik yuz berdi'
    throw new Error(msg)
  }
  return d
}
