'use client'

import { useEffect, useState } from 'react'
import { Wrench } from 'lucide-react'

const CONTROL_URL = 'https://tka-runtime-control.tka-platform-control.workers.dev/state'
type State = { maintenance: boolean; target: 'prod' | 'test' }

export default function MaintenanceConsole() {
  const [state, setState] = useState<State | null>(null)
  const [token, setToken] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Memuat status kontrol…')

  async function refresh() {
    try {
      const response = await fetch(CONTROL_URL, { cache: 'no-store' })
      if (!response.ok) throw new Error('Kontrol runtime tidak merespons.')
      const data = await response.json()
      if (typeof data.maintenance !== 'boolean' || !['prod', 'test'].includes(data.target)) {
        throw new Error('Status kontrol tidak valid.')
      }
      setState(data)
      setMessage('Status berhasil dibaca.')
    } catch {
      setState(null)
      setMessage('Kontrol runtime tidak tersedia. Sistem tetap terkunci demi keamanan.')
    }
  }

  useEffect(() => { void refresh() }, [])

  async function unlockOperator() {
    if (!token.trim()) {
      setMessage('Masukkan token operator yang telah disimpan sebagai Secret di Cloudflare.')
      return
    }
    setBusy(true)
    setMessage('Memeriksa token operator…')
    try {
      const response = await fetch(CONTROL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ authorize: true }),
      })
      const data = await response.json()
      if (!response.ok || data.authorized !== true || typeof data.maintenance !== 'boolean' || !['prod', 'test'].includes(data.target)) {
        throw new Error(data.error || 'Token operator tidak dapat diverifikasi.')
      }
      setState({ maintenance: data.maintenance, target: data.target })
      setAuthorized(true)
      setMessage('Operator terverifikasi. Tidak ada perubahan status yang dilakukan.')
    } catch (error) {
      setAuthorized(false)
      setMessage(error instanceof Error ? error.message : 'Verifikasi operator gagal.')
    } finally {
      setBusy(false)
    }
  }

  async function setMaintenance(enabled: boolean) {
    if (!authorized || !token.trim()) {
      setMessage('Verifikasi token operator terlebih dahulu.')
      return
    }
    const confirmText = enabled
      ? 'Aktifkan Maintenance untuk semua pengguna?'
      : 'Matikan Maintenance dan buka kembali website untuk semua pengguna?'
    if (!window.confirm(confirmText)) return
    setBusy(true)
    setMessage('Mengirim perubahan…')
    try {
      const response = await fetch(CONTROL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ maintenance: enabled }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Perubahan ditolak.')
      setState(data)
      setMessage(enabled ? 'Maintenance aktif. Semua role diblokir dari aplikasi.' : 'Maintenance nonaktif.')
      setAuthorized(false)
      setToken('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal mengubah status.')
    } finally {
      setBusy(false)
    }
  }

  function lockOperator() {
    setAuthorized(false)
    setToken('')
    setMessage('Panel operator dikunci kembali.')
  }

  return (
    <main className="flex min-h-[75vh] items-center justify-center px-4 py-12">
      <section className="w-full max-w-xl rounded-3xl border border-amber-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Wrench className="h-7 w-7" />
        </div>
        <p className="mt-5 text-center text-xs font-bold uppercase tracking-[0.2em] text-amber-700">Kontrol pemeliharaan</p>
        <h1 className="mt-2 text-center text-2xl font-extrabold text-slate-900">SD NEGERI GETASAN</h1>
        <div className="mt-6 rounded-xl bg-slate-50 p-4 text-sm">
          Status Worker Maintenance: <strong>{state ? (state.maintenance ? 'Aktif' : 'Nonaktif') : 'Tidak tersedia'}</strong>
          <br />Target tersimpan di Worker: <strong>{state?.target === 'prod' ? 'Production' : state?.target === 'test' ? 'Test' : '—'}</strong>
        </div>
        <label className="mt-5 block text-sm font-semibold text-slate-700">Token operator (hanya di memori halaman)</label>
        <input type="password" autoComplete="off" value={token} onChange={e => { setToken(e.target.value); setAuthorized(false) }}
          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" placeholder="Tempel token operator" />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <button disabled={busy || !token.trim() || authorized} onClick={() => void unlockOperator()}
            className="rounded-xl bg-slate-800 px-4 py-3 font-semibold text-white disabled:opacity-40">Buka panel operator</button>
          <button disabled={busy || !authorized} onClick={lockOperator}
            className="rounded-xl border px-4 py-3 font-semibold disabled:opacity-40">Kunci panel</button>
        </div>
        {authorized && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-slate-800">
            <p className="font-bold text-emerald-800">Panel operator terbuka</p>
            <p className="mt-2">Status gate Maintenance: {state?.maintenance ? 'aktif' : 'nonaktif'}.</p>
            <p>Target Worker tersimpan: {state?.target === 'prod' ? 'Production' : 'Test'} (metadata, bukan bukti database aktif).</p>
            <p className="mt-2">Identitas database aplikasi: belum dibuktikan dari Worker. Periksa di halaman admin migrasi.</p>
            <p className="mt-2 font-semibold">Switch database, Force Switch, dan sinkronisasi belum tersedia.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button disabled={busy || !state || state.maintenance} onClick={() => void setMaintenance(true)}
                className="rounded-xl bg-amber-600 px-4 py-3 font-semibold text-white disabled:opacity-40">Aktifkan Maintenance</button>
              <button disabled={busy || !state || !state.maintenance} onClick={() => void setMaintenance(false)}
                className="rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white disabled:opacity-40">Matikan Maintenance</button>
            </div>
          </div>
        )}
        <button disabled={busy} onClick={() => void refresh()} className="mt-3 w-full rounded-xl border px-4 py-3 text-sm font-semibold disabled:opacity-40">Periksa status</button>
        <p role="status" className="mt-4 text-sm text-slate-600">{message}</p>
        <p className="mt-5 text-xs leading-5 text-slate-500">Token tidak disimpan di browser. Memverifikasi token hanya membuka informasi operator dan tidak mengubah Maintenance, target, database, atau deployment.</p>
      </section>
    </main>
  )
}
