'use client'

import { useCallback, useEffect, useState } from 'react'
import { LockKeyhole, RefreshCw, Wrench } from 'lucide-react'

const CONTROL_URL = 'https://tka-runtime-control.tka-platform-control.workers.dev/state'
type WorkerState = { maintenance: boolean; target: 'prod' | 'test' }

export default function WorkerMaintenancePanel() {
  const [state, setState] = useState<WorkerState | null>(null)
  const [token, setToken] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Memuat status gate website…')

  const refresh = useCallback(async () => {
    setBusy(true)
    try {
      const response = await fetch(CONTROL_URL, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok || typeof data.maintenance !== 'boolean' || !['prod', 'test'].includes(data.target)) throw new Error()
      setState(data)
      setMessage('Status gate Cloudflare berhasil dibaca.')
    } catch {
      setState(null)
      setMessage('Gate Cloudflare tidak dapat dibaca. Kontrol darurat tetap tersedia di /maintenance.')
    } finally { setBusy(false) }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  async function unlock() {
    if (!token.trim()) return
    setBusy(true); setMessage('Memverifikasi operator…')
    try {
      const response = await fetch(CONTROL_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ authorize: true }),
      })
      const data = await response.json()
      if (!response.ok || data.authorized !== true || typeof data.maintenance !== 'boolean' || !['prod', 'test'].includes(data.target)) throw new Error(data.error || 'Token operator tidak valid.')
      setState({ maintenance: data.maintenance, target: data.target })
      setAuthorized(true); setMessage('Operator terverifikasi; status belum diubah.')
    } catch (error) {
      setAuthorized(false); setMessage(error instanceof Error ? error.message : 'Verifikasi operator gagal.')
    } finally { setBusy(false) }
  }

  async function setMaintenance(enabled: boolean) {
    if (!authorized || !token) return
    if (!window.confirm(enabled ? 'Aktifkan gate Maintenance Cloudflare untuk seluruh website?' : 'Matikan gate Maintenance Cloudflare dan buka website?')) return
    setBusy(true); setMessage('Mengubah gate Maintenance…')
    try {
      const response = await fetch(CONTROL_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ maintenance: enabled }),
      })
      const data = await response.json()
      if (!response.ok || typeof data.maintenance !== 'boolean') throw new Error(data.error || 'Perubahan ditolak.')
      setState({ maintenance: data.maintenance, target: data.target })
      setAuthorized(false); setToken('')
      setMessage(enabled ? 'Gate Maintenance website aktif.' : 'Gate Maintenance website nonaktif.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal mengubah gate.')
    } finally { setBusy(false) }
  }

  return (
    <section className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-amber-50 p-3 text-amber-700"><Wrench className="h-5 w-5" /></div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">Gate Maintenance Website (Cloudflare)</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">Kontrol gate akses website yang sebelumnya ada di /maintenance kini tersedia langsung di Pusat Migrasi. Status ini berbeda dari catatan Maintenance Supabase di bagian bawah.</p>
        </div>
      </div>
      <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm">
        <p>Gate website: <strong>{state ? (state.maintenance ? 'AKTIF' : 'NONAKTIF') : 'Belum terbaca'}</strong></p>
        <p>Metadata target Worker: <strong>{state?.target === 'prod' ? 'Production' : state?.target === 'test' ? 'Test' : '—'}</strong> (bukan identitas DB aktif).</p>
      </div>
      <label className="mt-4 block text-sm font-semibold text-slate-700">Token operator Cloudflare (hanya memori halaman)</label>
      <input type="password" autoComplete="off" value={token} onChange={e => { setToken(e.target.value); setAuthorized(false) }} placeholder="Masukkan token operator"
        className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" />
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={busy || !token.trim() || authorized} onClick={() => void unlock()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"><LockKeyhole className="h-4 w-4" /> Verifikasi operator</button>
        <button type="button" disabled={busy} onClick={() => void refresh()} className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold disabled:opacity-40"><RefreshCw className="h-4 w-4" /> Periksa status</button>
      </div>
      {authorized && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <p className="text-sm font-semibold text-emerald-800">Operator terverifikasi</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button type="button" disabled={busy || !state || state.maintenance} onClick={() => void setMaintenance(true)} className="rounded-xl bg-amber-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">Aktifkan Maintenance</button>
          <button type="button" disabled={busy || !state || !state.maintenance} onClick={() => void setMaintenance(false)} className="rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">Buka kembali website</button>
        </div>
      </div>}
      <p role="status" className="mt-3 text-sm text-slate-600">{message}</p>
      <p className="mt-3 text-xs leading-5 text-slate-500">Token tidak disimpan. Kontrol darurat tetap tersedia di /maintenance agar gate dapat dikelola saat aplikasi/Supabase tidak dapat diakses. Mengubah gate tidak memindahkan database; perpindahan runtime memerlukan penggantian env Production dan deployment.</p>
    </section>
  )
}
