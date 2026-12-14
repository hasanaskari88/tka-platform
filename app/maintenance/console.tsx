'use client'

import { useEffect, useState } from 'react'
import { Wrench } from 'lucide-react'

const CONTROL_URL = 'https://tka-runtime-control.tka-platform-control.workers.dev/state'
type State = { maintenance: boolean; target: 'prod' | 'test' }
type Diagnostics = { environments?: { production?: any; test?: any }; comparison?: { status?: string; totals?: any }; checkedAt?: string }

export default function MaintenanceConsole() {
  const [state, setState] = useState<State | null>(null)
  const [token, setToken] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Memuat status kontrol…')
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null)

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
      if (authorized && token.trim()) void inspectRuntime(token)
    } catch {
      setState(null)
      setMessage('Kontrol runtime tidak tersedia. Sistem tetap terkunci demi keamanan.')
    }
  }

  async function inspectRuntime(operatorToken: string) {
    setMessage('Memeriksa Production dan Test secara terpisah…')
    try {
      const response = await fetch('/api/runtime/inspect', {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + operatorToken },
        cache: 'no-store',
      })
      const data = await response.json()
      if (!response.ok || data.success !== true) throw new Error(data.error || 'Pemeriksaan database gagal.')
      setDiagnostics(data)
      setMessage('Pemeriksaan database selesai. Status tiap proyek ditampilkan terpisah.')
    } catch (error) {
      setDiagnostics(null)
      setMessage(error instanceof Error ? error.message : 'Pemeriksaan database gagal.')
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
      setMessage('Operator terverifikasi. Memulai pemeriksaan database…')
      void inspectRuntime(token)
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
    if (!enabled) {
      const active = state?.target === 'test' ? diagnostics?.environments?.test : diagnostics?.environments?.production
      if (active?.identity !== 'match' || active?.inspector !== 'ready' || active?.reachable !== 'yes') {
        setMessage('Website belum boleh dibuka: identitas dan pemeriksaan database target aktif belum berhasil diverifikasi.')
        return
      }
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
      if (!enabled) window.location.assign('/')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal mengubah status.')
    } finally {
      setBusy(false)
    }
  }

  function lockOperator() {
    setAuthorized(false)
    setToken('')
    setDiagnostics(null)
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
            <p>Target runtime yang dipilih: <strong>{state?.target === 'prod' ? 'Production' : 'Test'}</strong>. Identitas koneksi diverifikasi terpisah di bawah.</p>
            <p className="mt-2 font-semibold">Status database dibaca langsung dari kedua proyek, bukan dari metadata target Worker.</p>
            {diagnostics && <div className="mt-3 space-y-2">
              {(['production', 'test'] as const).map((key) => {
                const item = diagnostics.environments?.[key]
                return <div key={key} className="rounded-lg bg-white p-3">
                  <p className="font-bold">{key === 'production' ? 'Production' : 'Test'}</p>
                  <p>Identitas: {item?.identity || 'unknown'} · Koneksi: {item?.reachable || 'unknown'} · Inspektor: {item?.inspector || 'not_checked'}</p>
                  <p className="text-xs text-slate-500">{item?.errorCode || 'Tidak ada kode masalah'}</p>
                </div>
              })}
              <button disabled={busy} onClick={() => void inspectRuntime(token)} className="w-full rounded-xl border px-3 py-2 font-semibold">Periksa ulang kedua database</button>
            </div>}
            <p className="mt-3 text-xs text-slate-600">Kontrol switch dan Force Switch sengaja belum ditampilkan sampai seluruh routing dan sinkronisasi terpasang serta lulus uji terpadu.</p>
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
        <p className="mt-5 text-xs leading-5 text-slate-500">Token hanya berada di memori halaman. Panel ini tetap dapat dibuka tanpa login Supabase. Tombol perpindahan database belum ditampilkan.</p>
      </section>
    </main>
  )
}
