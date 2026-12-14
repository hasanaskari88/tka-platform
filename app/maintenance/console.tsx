'use client'

import { useEffect, useState } from 'react'
import { Wrench } from 'lucide-react'

const CONTROL_URL = 'https://tka-runtime-control.tka-platform-control.workers.dev/state'
type State = { maintenance: boolean; target: 'prod' | 'test' }
type OutboxStatus = { pending_events: number; oldest_pending_at: string | null; sequence_mismatches: number; sequences: Record<string, number> }
type Diagnostics = { environments?: { production?: any; test?: any }; outbox?: { production?: OutboxStatus | null; test?: OutboxStatus | null; errors?: { production?: string | null; test?: string | null } }; comparison?: { status?: string; totals?: any }; checkedAt?: string }

export default function MaintenanceConsole() {
  const [state, setState] = useState<State | null>(null)
  const [token, setToken] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Masukkan token operator untuk membuka panel khusus.')
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null)
  const [operationNote, setOperationNote] = useState('Belum ada catatan operasi pada browser ini.')

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('tka-runtime-operation-note')
      if (saved) setOperationNote(saved)
    } catch {
      // Local note storage is optional; the switch itself does not depend on it.
    }
  }, [])

  function saveOperationNote(note: string) {
    setOperationNote(note)
    try {
      window.localStorage.setItem('tka-runtime-operation-note', note)
    } catch {
      // The note remains visible in memory for this page session.
    }
  }

  async function refresh(): Promise<boolean> {
    if (!authorized || !token.trim()) {
      setMessage('Verifikasi token operator terlebih dahulu.')
      return false
    }
    try {
      const response = await fetch(CONTROL_URL, { cache: 'no-store' })
      if (!response.ok) throw new Error('Kontrol runtime tidak merespons.')
      const data = await response.json()
      if (typeof data.maintenance !== 'boolean' || !['prod', 'test'].includes(data.target)) {
        throw new Error('Status kontrol tidak valid.')
      }
      setState(data)
      setMessage('Status Worker berhasil dibaca.')
      return true
    } catch {
      setState(null)
      setMessage('Kontrol runtime tidak tersedia. Sistem tetap terkunci demi keamanan.')
      return false
    }
  }

  async function inspectRuntime(operatorToken: string): Promise<boolean> {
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
      setMessage('Pemeriksaan database dan antrean selesai.')
      return true
    } catch (error) {
      setDiagnostics(null)
      setMessage(error instanceof Error ? error.message : 'Pemeriksaan database gagal.')
      return false
    }
  }

  async function refreshAll() {
    if (!authorized || !token.trim()) {
      setMessage('Verifikasi token operator terlebih dahulu.')
      return
    }
    setBusy(true)
    setMessage('Memperbarui status Worker, database, dan antrean…')
    try {
      const [workerOk, databaseOk] = await Promise.all([refresh(), inspectRuntime(token)])
      setMessage(workerOk && databaseOk
        ? 'Status terbaru berhasil diperbarui: Worker, Production, Test, dan antrean.'
        : 'Sebagian status gagal diperbarui. Periksa koneksi lalu coba refresh kembali.')
    } finally {
      setBusy(false)
    }
  }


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
      const note = `${new Date().toLocaleString('id-ID')} — Maintenance ${enabled ? 'ON' : 'OFF'}; target runtime: ${data.target === 'prod' ? 'Production' : 'Test'}.`
      setOperationNote(note)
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


  async function switchRuntime(mode: 'planned' | 'force') {
    if (!authorized || !token.trim() || !state?.maintenance) {
      setMessage('Verifikasi operator dan aktifkan Maintenance terlebih dahulu.')
      return
    }
    const target = state.target === 'prod' ? 'test' : 'prod'
    if (mode === 'force') {
      if (state.target !== 'prod' || target !== 'test') {
        setMessage('Force Switch hanya tersedia dari Production ke Test.')
        return
      }
      const test = diagnostics?.environments?.test
      if (test?.identity !== 'match' || test?.reachable !== 'yes' || test?.inspector !== 'ready') {
        setMessage('Force Switch belum tersedia: database Test harus terjangkau dan identitasnya cocok.')
        return
      }
      if (!window.confirm('FORCE SWITCH DARURAT ke TEST? Perubahan terbaru di Production yang belum tersinkron dapat hilang dari aplikasi. Lanjutkan hanya jika Production tidak dapat digunakan.')) return
    } else {
      const production = diagnostics?.environments?.production
      const test = diagnostics?.environments?.test
      const ready = (item: any) => item?.identity === 'match' && item?.reachable === 'yes' && item?.inspector === 'ready'
      if (!ready(production) || !ready(test)) {
        setMessage('Perpindahan terencana memerlukan kedua database sehat dan terverifikasi.')
        return
      }
      if (!window.confirm(`Pindahkan runtime dari ${state.target === 'prod' ? 'Production' : 'Test'} ke ${target === 'test' ? 'Test' : 'Production'}? Maintenance akan tetap aktif sampai pemeriksaan selesai.`)) return
    }

    setBusy(true)
    setMessage(mode === 'force' ? 'Menjalankan Force Switch darurat…' : 'Memeriksa sinkronisasi dan menjalankan perpindahan…')
    try {
      const response = await fetch('/api/runtime/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ target, mode }),
        cache: 'no-store',
      })
      const data = await response.json()
      if (!response.ok || data.success !== true) throw new Error(data.error || 'Perpindahan database ditolak.')
      setState({ maintenance: true, target })
      const note = [
        `Waktu: ${data.verifiedAt || new Date().toISOString()}`,
        `Perpindahan: ${data.from === 'prod' ? 'Production' : 'Test'} → ${target === 'test' ? 'Test' : 'Production'}`,
        `Mode: ${mode === 'force' ? 'FORCE DARURAT' : 'NORMAL / TERENCANA'}`,
        `Catatan: ${data.note || 'Target runtime berhasil dipindahkan.'}`,
        'Maintenance tetap ON; verifikasi database tujuan sebelum membuka website.',
      ].join('\n')
      setOperationNote(note)
      setMessage(data.note || 'Target runtime berhasil dipindahkan. Maintenance tetap aktif.')
      await refresh()
      await inspectRuntime(token)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Perpindahan database gagal.')
    } finally {
      setBusy(false)
    }
  }

  function lockOperator() {
    setAuthorized(false)
    setState(null)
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
        {authorized && <div className="mt-6 rounded-xl bg-slate-50 p-4 text-sm">
          Status Worker Maintenance: <strong>{state ? (state.maintenance ? 'Aktif' : 'Nonaktif') : 'Tidak tersedia'}</strong>
          <br />Target tersimpan di Worker: <strong>{state?.target === 'prod' ? 'Production' : state?.target === 'test' ? 'Test' : '—'}</strong>
        </div>}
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
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-bold">Antrean sinkronisasi Production ↔ Test</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(['production', 'test'] as const).map((key) => {
                    const queue = diagnostics.outbox?.[key]
                    return <div key={key} className="rounded-lg bg-white p-3">
                      <p className="text-xs font-semibold text-slate-500">{key === 'production' ? 'Production' : 'Test'}</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{queue ? queue.pending_events : '—'} <span className="text-xs font-medium">pending</span></p>
                      <p className="text-xs text-slate-600">Mismatch sequence: {queue ? queue.sequence_mismatches : '—'}</p>
                      {diagnostics.outbox?.errors?.[key] && <p className="mt-1 text-xs text-rose-700">{diagnostics.outbox.errors[key]}</p>}
                    </div>
                  })}
                </div>
                <p className="mt-2 text-xs text-slate-600">Antrean kosong dan mismatch 0 diperlukan untuk perpindahan terencana. Waktu pemeriksaan: {diagnostics.checkedAt ? new Date(diagnostics.checkedAt).toLocaleString('id-ID') : '—'}.</p>
              </div>
            </div>}
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-slate-700">
              <p className="font-bold text-amber-900">Sinkronisasi final (opsional)</p>
              <p className="mt-1">Saat Maintenance sudah ON dan Production masih dapat diakses, jalankan workflow dengan pilihan <strong>drain=true</strong>. Setelah berhasil, kembali ke panel lalu periksa ulang database. Switch normal tetap akan menolak perpindahan jika antrean belum kosong. Jika Production tidak dapat diakses, lewati langkah ini dan gunakan Force Switch.</p>
              <a className="mt-2 inline-block font-semibold text-blue-700 underline" href="https://github.com/hasanaskari88/tka-platform-migration/actions/workflows/sync-outbox.yml" target="_blank" rel="noreferrer">Buka workflow sinkronisasi final di GitHub Actions</a>
            </div>
            <p className="mt-3 text-xs text-slate-600">Perpindahan hanya dapat dilakukan saat Maintenance aktif. Tombol normal memeriksa kedua database, antrean sinkronisasi, dan sequence di server. Force Switch hanya menuju Test dan tidak membutuhkan koneksi Production.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button disabled={busy || !state?.maintenance || !diagnostics?.environments?.production || !diagnostics?.environments?.test || diagnostics.environments.production.identity !== 'match' || diagnostics.environments.production.reachable !== 'yes' || diagnostics.environments.production.inspector !== 'ready' || diagnostics.environments.test.identity !== 'match' || diagnostics.environments.test.reachable !== 'yes' || diagnostics.environments.test.inspector !== 'ready'}
                onClick={() => void switchRuntime('planned')}
                className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 font-semibold text-blue-900 disabled:opacity-40">
                {state?.target === 'prod' ? 'Pindah terencana ke Test' : 'Kembali terencana ke Production'}
              </button>
              <button disabled={busy || !state?.maintenance || state?.target !== 'prod' || diagnostics?.environments?.test?.identity !== 'match' || diagnostics?.environments?.test?.reachable !== 'yes' || diagnostics?.environments?.test?.inspector !== 'ready'}
                onClick={() => void switchRuntime('force')}
                className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 font-semibold text-rose-900 disabled:opacity-40">
                Force Switch darurat ke Test
              </button>
              <button disabled={busy || !state || state.maintenance} onClick={() => void setMaintenance(true)}
                className="rounded-xl bg-amber-600 px-4 py-3 font-semibold text-white disabled:opacity-40">Aktifkan Maintenance</button>
              <button disabled={busy || !state || !state.maintenance} onClick={() => void setMaintenance(false)}
                className="rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white disabled:opacity-40">Matikan Maintenance</button>
            </div>
          </div>
        )}
        {authorized && <button disabled={busy} onClick={() => void refreshAll()} className="mt-3 w-full rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-900 disabled:opacity-40">{busy ? 'Memperbarui…' : 'Refresh status terbaru'}</button>}
        {authorized && <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <p className="font-bold text-slate-800">Catatan operasi terakhir (tersimpan di browser ini)</p>
          <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-xs text-slate-600">{operationNote}</pre>
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(operationNote).then(() => setMessage('Catatan operasi disalin.')).catch(() => setMessage('Catatan tidak dapat disalin dari browser ini.')) }} className="mt-3 rounded-lg border bg-white px-3 py-2 text-xs font-semibold">Salin catatan</button>
        </div>}
        <p role="status" className="mt-4 text-sm text-slate-600">{message}</p>
        <p className="mt-5 text-xs leading-5 text-slate-500">Token hanya berada di memori halaman. Panel ini dapat dibuka tanpa login Supabase. Setelah perpindahan, Maintenance tetap aktif; periksa target dan kedua database sebelum membuka website kembali.</p>
      </section>
    </main>
  )
}
