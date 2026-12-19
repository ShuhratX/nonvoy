import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'

// Kutilmagan xatoda bo'sh ekran o'rniga qayta yuklash tugmasi (o'rnatilgan ilovada brauzerning yangilash tugmasi yo'q)
class Guard extends React.Component {
  state = { err: null }
  static getDerivedStateFromError(err) { return { err } }
  componentDidCatch(err) { console.error(err) }
  render() {
    if (!this.state.err) return this.props.children
    return <div className="phone"><main id="view"><div className="login"><div className="logo2">N</div><h1>Nonvoy</h1>
      <div className="card" style={{ marginTop: 18 }}><b>Kutilmagan xatolik yuz berdi</b>
        <div className="small muted" style={{ marginTop: 6 }}>Ilovani qayta yuklang. Kiritilgan ma’lumotlar serverda saqlangan.</div>
        <button className="primary" onClick={() => window.location.replace('/')}>Qayta yuklash</button></div></div></main></div>
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode><Guard><App /></Guard></React.StrictMode>)
