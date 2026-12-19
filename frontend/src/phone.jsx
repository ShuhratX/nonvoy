import { useEffect, useState } from 'react'

// [ISO, nomi, kod, raqam guruhlari (kodsiz qism)]
export const COUNTRIES = [
  ['UZ', 'O‘zbekiston', '998', [2, 3, 2, 2]],
  ['KZ', 'Qozog‘iston', '7', [3, 3, 2, 2]],
  ['RU', 'Rossiya', '7', [3, 3, 2, 2]],
  ['KG', 'Qirg‘iziston', '996', [3, 3, 3]],
  ['TJ', 'Tojikiston', '992', [2, 3, 2, 2]],
  ['TM', 'Turkmaniston', '993', [2, 2, 2, 2]],
  ['AF', 'Afg‘oniston', '93', [2, 3, 4]],
  ['AZ', 'Ozarbayjon', '994', [2, 3, 2, 2]],
  ['TR', 'Turkiya', '90', [3, 3, 2, 2]],
  ['UA', 'Ukraina', '380', [2, 3, 2, 2]],
  ['BY', 'Belarus', '375', [2, 3, 2, 2]],
  ['KR', 'Janubiy Koreya', '82', [2, 4, 4]],
  ['AE', 'BAA', '971', [2, 3, 4]],
  ['CN', 'Xitoy', '86', [3, 4, 4]],
  ['DE', 'Germaniya', '49', [3, 4, 4]],
  ['GB', 'Buyuk Britaniya', '44', [4, 6]],
  ['US', 'AQSh', '1', [3, 3, 4]]
]
const BY_ISO = Object.fromEntries(COUNTRIES.map(c => [c[0], c]))
const UZ = BY_ISO.UZ
const maxLen = c => c[3].reduce((a, b) => a + b, 0)
const flag = iso => String.fromCodePoint(...[...iso].map(ch => 0x1F1A5 + ch.charCodeAt(0)))

function fmtNat(c, d) {
  const out = []
  let i = 0
  for (const g of c[3]) { if (i >= d.length) break; out.push(d.slice(i, i + g)); i += g }
  if (i < d.length) out.push(d.slice(i))
  return out.join(' ')
}

/** "+998 90 123 45 67" → [davlat, "901234567"]. Kodsiz 9 raqam — eski O'zbekiston yozuvi. */
export function parsePhone(v) {
  const s = String(v || '').trim()
  const d = s.replace(/\D/g, '')
  if (!d) return [null, '']
  if (!s.startsWith('+') && d.length <= 9) return [UZ, d]
  const hits = COUNTRIES.filter(c => d.startsWith(c[2])).sort((a, b) => b[2].length - a[2].length)
  if (!hits.length) return [UZ, d.slice(-9)]
  let c = hits[0]
  if (c[2] === '7') c = d[1] === '7' ? BY_ISO.KZ : BY_ISO.RU
  return [c, d.slice(c[2].length)]
}

const build = (c, d) => d ? '+' + c[2] + ' ' + fmtNat(c, d) : ''

/** Raqam to'liq kiritilganmi (bo'sh bo'lsa ham true). */
export function phoneOk(v) {
  const [c, d] = parsePhone(v)
  return !d || d.length === maxLen(c)
}

export function PhoneInput({ value, onChange, autoFocus, autoComplete }) {
  const [c0, d0] = parsePhone(value)
  const [iso, setIso] = useState((c0 || UZ)[0])
  // Tashqaridan kelgan qiymat (masalan, yuklangan ma'lumot) o'zgarsa — davlatni yangilash
  useEffect(() => { if (c0 && c0[0] !== iso && build(BY_ISO[iso], d0) !== value) setIso(c0[0]) }, [value])
  const c = BY_ISO[iso]
  const d = c0 && c0[0] === iso ? d0 : c0 ? d0.slice(0, maxLen(c)) : ''

  const type = raw => {
    if (raw.trim().startsWith('+')) {  // to'liq raqam joylashtirildi
      const [pc, pd] = parsePhone(raw)
      if (pc) { setIso(pc[0]); return onChange(build(pc, pd.slice(0, maxLen(pc)))) }
    }
    onChange(build(c, raw.replace(/\D/g, '').slice(0, maxLen(c))))
  }
  const pick = newIso => { setIso(newIso); const nc = BY_ISO[newIso]; onChange(build(nc, d.slice(0, maxLen(nc)))) }

  return <div className="inp tel">
    <span className="cc"><i aria-hidden="true">{flag(c[0])}</i>+{c[2]}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      <select value={iso} onChange={e => pick(e.target.value)} aria-label="Davlat kodi">
        {COUNTRIES.map(x => <option key={x[0]} value={x[0]}>{flag(x[0])} {x[1]} (+{x[2]})</option>)}
      </select></span>
    <input type="tel" inputMode="tel" placeholder={fmtNat(c, '9012345678901'.slice(0, maxLen(c)))} value={fmtNat(c, d)}
      onChange={e => type(e.target.value)} autoFocus={autoFocus} autoComplete={autoComplete} aria-label="Telefon raqam" />
  </div>
}

export function Phone({ label, value, onChange, ...p }) {
  // <label> emas: aks holda yorliqni bosish davlat ro'yxatini ochib yuboradi
  return <div className="fld"><span>{label}</span><PhoneInput value={value} onChange={onChange} {...p} /></div>
}
