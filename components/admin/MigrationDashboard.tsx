'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft, ArrowLeftRight, CheckCircle2, ClipboardCheck,
  Database, History, LockKeyhole, ShieldCheck, Wrench,
} from 'lucide-react'
import Link from 'next/link'

type MaintenanceState = { enabled: boolean; message: string; updatedAt: string | null }
type ControlEvent = {
  id: string; event_type: string; result: string
  details: Record<string, unknown> | null; created_at: string
}
type InspectionCategory = {
  key: string; label: string; productionCount: number; testCount: number
  sameCount: number; onlyProduction: string[]; onlyTest: string[]; different: string[]
}
type InspectionResult = {
  inspectedAt: string
  totals: { same: number; onlyProduction: number; onlyTest: number; different: number }
  categories: InspectionCategory[]
  mode: 'read-only'
}
type Props = { initialMaintenance: MaintenanceState; activeEnvironment: string; events: ControlEvent[] }

const eventLabels: Record<string, string> = {
  maintenance_enabled: 'Catatan Maintenance database diaktifkan',
  maintenance_disabled: 'Catatan Maintenance database dinonaktifkan',
  inspection_completed: 'Pemeriksaan selesai',
  sync_plan_created: 'Rencana sinkronisasi dibuat',
  environment_switch: 'Perpindahan lingkungan',
  sync_executed: 'Sinkronisasi dilaksanakan',
}

export default function MigrationDashboard({ initialMaintenance, activeEnvironment, events }: Props) {
  const router = useRouter()
  const [maintenance, setMaintenance] = useState(initialMaintenance)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [inspection, setInspection] = useState<InspectionResult | null>(null)
  const [inspectionBusy, setInspectionBusy] = useState(false)
  const [inspectionError, setInspectionError] = useState<string | null>(null)

  async function runInspection() {
    setInspectionBusy(true)
    setInspectionError(null)
    setInspection(null)
    try {
      const response = await fetch('/api/admin/migration/inspect', {
        method: 'GET',
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.error || 'Pemeriksaan database gagal.')
      setInspection(payload as InspectionResult)
    } catch (err) {
      setInspectionError(err instanceof Error ? err.message : 'Pemeriksaan database gagal.')
    } finally {
      setInspectionBusy(false)
    }
  }

  async function changeMaintenance() {
    const enabled = !maintenance.enabled
    const prompt = enabled
      ? 'Aktifkan catatan Maintenance di Supabase? Ini hanya menyimpan status database dan TIDAK mengunci website. Untuk menghentikan akses website, gunakan kontrol Maintenance Cloudflare pada halaman /maintenance.'
      : 'Nonaktifkan catatan Maintenance di Supabase? Ini tidak mengubah status Maintenance website di Cloudflare.'
    if (!window.confirm(prompt)) return

    setBusy(true); setError(null); setNotice(null)
    try {
      const response = await fetch('/api/admin/migration/maintenance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ enabled, message: maintenance.message }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(payload?.activeSessions
          ? `Masih ada ${payload.activeSessions} sesi ujian berjalan. Selesaikan ujian terlebih dahulu.`
          : payload?.error || 'Status Maintenance gagal diperbarui.')
      }
      setMaintenance((old) => ({
        ...old,
        enabled: Boolean(payload?.maintenance?.enabled),
        message: payload?.maintenance?.message || old.message,
        updatedAt: payload?.maintenance?.updated_at || new Date().toISOString(),
      }))
      setNotice(enabled ? 'Catatan Maintenance database berhasil diaktifkan. Status website tidak berubah.' : 'Catatan Maintenance database berhasil dinonaktifkan. Status website tidak berubah.')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.')
    } finally { setBusy(false) }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <header>
          <Link href="/admin" className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-700">
            <ArrowLeft className="h-4 w-4" /> Kembali ke Dashboard Admin
          </Link>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Pusat Migrasi Database</h1>
              <p className="mt-1 text-sm text-slate-600">Kendali, pemeriksaan, dan perpindahan lingkungan database dalam satu alur.</p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-4 w-4" /> Akses guru/admin
            </span>
          </div>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
        {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <Heading number="01" title="Status sumber utama" subtitle="Informasi status saja; bagian ini tidak mengubah koneksi." />
          <div className="grid gap-3 sm:grid-cols-2">
            <StatusCard color="emerald" title="Sumber utama: Production" detail="Production adalah sumber data resmi website." />
            <StatusCard color="sky" title={`Aktif digunakan: ${activeEnvironment}`} detail="Lingkungan yang sedang dipakai deployment ini." />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <Heading number="02" title="Catatan Maintenance Database (Supabase)" subtitle="Mengubah catatan status di Supabase saja; tidak mengaktifkan atau menonaktifkan Maintenance website." />
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${maintenance.enabled ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                <span className="font-semibold text-slate-900">{maintenance.enabled ? 'Catatan database AKTIF' : 'Catatan database NONAKTIF'}</span>
              </div>
              <p className="mt-1 text-sm text-slate-500">{maintenance.enabled ? 'Catatan Maintenance tersimpan aktif di Supabase. Website tetap mengikuti status Cloudflare Worker.' : 'Catatan Maintenance di Supabase tidak aktif. Status akses website tetap dikendalikan Cloudflare Worker.'}</p>
              {maintenance.updatedAt && <p className="mt-2 text-xs text-slate-400">Pembaruan terakhir: {new Date(maintenance.updatedAt).toLocaleString('id-ID')}</p>}
            </div>
            <button type="button" onClick={changeMaintenance} disabled={busy}
              className={`inline-flex min-w-44 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 ${maintenance.enabled ? 'bg-slate-700 hover:bg-slate-800' : 'bg-amber-600 hover:bg-amber-700'}`}>
              <Wrench className="h-4 w-4" /> {busy ? 'Menyimpan...' : maintenance.enabled ? 'Nonaktifkan Catatan Database' : 'Aktifkan Catatan Database'}
            </button>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">Perubahan ini hanya memperbarui catatan di Supabase dan tidak mengunci atau membuka website. Pemblokiran akses website dikendalikan secara terpisah oleh Cloudflare Worker melalui halaman /maintenance. Penyimpanan catatan tetap ditolak jika masih ada sesi ujian berstatus berjalan atau dijeda.</p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <Heading number="03" title="Pemeriksaan dinamis" subtitle="Membaca metadata aktual Production dan Test tanpa membaca isi data siswa." />
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">Inventaris dan perbandingan struktur database</p>
              <p className="mt-1 text-sm leading-6 text-slate-500">Tabel, kolom, constraint, indeks, fungsi, trigger, kebijakan RLS, dan enum ditemukan langsung dari katalog database.</p>
            </div>
            <button type="button" onClick={runInspection} disabled={inspectionBusy}
              className="inline-flex min-w-48 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-50">
              <ClipboardCheck className="h-4 w-4" /> {inspectionBusy ? 'Memeriksa...' : 'Jalankan pemeriksaan'}
            </button>
          </div>
          {inspectionError && <div role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">{inspectionError}</div>}
          {inspection && <>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Metric label="Sama" value={inspection.totals.same} />
              <Metric label="Hanya Production" value={inspection.totals.onlyProduction} />
              <Metric label="Hanya Test" value={inspection.totals.onlyTest} />
              <Metric label="Berbeda" value={inspection.totals.different} />
            </div>
            <p className="mt-3 text-xs text-slate-500">Pemeriksaan read-only · {new Date(inspection.inspectedAt).toLocaleString('id-ID')}</p>
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr><th className="px-3 py-3">Objek</th><th className="px-3 py-3 text-right">Production</th><th className="px-3 py-3 text-right">Test</th><th className="px-3 py-3 text-right">Sama</th><th className="px-3 py-3 text-right">Selisih</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inspection.categories.map((item) => <tr key={item.key}>
                    <td className="px-3 py-3 font-medium text-slate-800">{item.label}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{item.productionCount}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{item.testCount}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-emerald-700">{item.sameCount}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{item.onlyProduction.length + item.onlyTest.length + item.different.length}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            <div className="mt-3 space-y-2">
              {inspection.categories.map((item) => {
                const differences = [
                  ...item.onlyProduction.map((name) => ({ name, status: 'Hanya Production' })),
                  ...item.onlyTest.map((name) => ({ name, status: 'Hanya Test' })),
                  ...item.different.map((name) => ({ name, status: 'Definisi berbeda' })),
                ]
                return <details key={item.key} className="rounded-xl border border-slate-200 px-3 py-2">
                  <summary className="cursor-pointer py-1 text-sm font-medium text-slate-800">{item.label} · {differences.length} perbedaan</summary>
                  {differences.length === 0 ? <p className="py-2 text-sm text-emerald-700">Tidak ada perbedaan.</p> : (
                    <ul className="mt-2 space-y-2 border-t border-slate-100 pt-2">
                      {differences.map((difference) => <li key={difference.status + difference.name} className="flex flex-col gap-0.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                        <code className="break-all text-slate-700">{difference.name}</code>
                        <span className="shrink-0 text-slate-500">{difference.status}</span>
                      </li>)}
                    </ul>
                  )}
                </details>
              })}
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">Pemeriksaan ini hanya membaca metadata. Belum ada penyesuaian struktur, perubahan hak akses, atau sinkronisasi konten yang dijalankan.</p>
          </>}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <Heading number="04" title="Rencana Sinkronisasi" subtitle="Rencana perubahan ditinjau sebelum pelaksanaan." />
          <div className="rounded-xl border border-dashed border-slate-300 p-4 text-sm leading-6 text-slate-600">
            Menunggu hasil pemeriksaan. Tidak ada data yang disalin, diperbarui, atau dihapus sebelum rencana lengkap dan konflik ditampilkan.
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <Heading number="05" title="Switch / Perpindahan" subtitle="Perpindahan koneksi aplikasi berbeda dari sinkronisasi data." />
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-violet-700" />
              <div>
                <p className="text-sm font-semibold text-slate-800">Belum dapat dijalankan dengan aman</p>
                <p className="mt-1 text-sm leading-6 text-slate-600">Koneksi Test saat ini disiapkan untuk deployment Preview. Perpindahan dari Production membutuhkan konfigurasi runtime terpisah agar tidak mengganti koneksi global secara mendadak.</p>
              </div>
            </div>
            <button type="button" disabled className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-200 px-4 py-3 text-sm font-semibold text-slate-500">
              <ArrowLeftRight className="h-4 w-4" /> Switch belum tersedia
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <Heading number="06" title="Pelaksanaan dan Riwayat" subtitle="Setiap tindakan penting dicatat agar dapat ditelusuri." />
          <Info icon={<ClipboardCheck className="h-5 w-5" />} title="Pelaksanaan sinkronisasi belum dibuka">
            Menunggu pemeriksaan, rencana, dan persetujuan perpindahan yang aman.
          </Info>
          <div className="mb-3 mt-5 flex items-center gap-2 text-sm font-semibold text-slate-800"><History className="h-4 w-4" /> Riwayat tindakan</div>
          {events.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">Belum ada tindakan yang tercatat.</p>
          ) : (
            <ol className="space-y-3">
              {events.map((event) => <li key={event.id} className="flex items-start gap-3 rounded-xl border border-slate-100 p-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div><p className="text-sm font-medium text-slate-800">{eventLabels[event.event_type] || event.event_type}</p>
                  <p className="mt-1 text-xs text-slate-500">{new Date(event.created_at).toLocaleString('id-ID')} · {event.result}</p></div>
              </li>)}
            </ol>
          )}
        </section>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm leading-6 text-amber-900">
          <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" /> Perlindungan data</div>
          <p className="mt-1">Halaman ini tidak mengganti koneksi database aplikasi, tidak menghapus data, dan tidak menjalankan sinkronisasi otomatis. Fitur yang belum memiliki koneksi dan validasi lengkap tetap dinonaktifkan.</p>
        </div>
      </div>
    </div>
  )
}

function Heading({ number, title, subtitle }: { number: string; title: string; subtitle: string }) {
  return <div className="mb-4 flex items-center gap-3">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-sm font-bold text-indigo-700">{number}</span>
    <div><h2 className="font-semibold text-slate-900">{title}</h2><p className="text-sm text-slate-500">{subtitle}</p></div>
  </div>
}

function StatusCard({ color, title, detail }: { color: 'emerald' | 'sky'; title: string; detail: string }) {
  const styles = color === 'emerald'
    ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800'
    : 'border-sky-200 bg-sky-50/60 text-sky-800'
  return <div className={`rounded-xl border p-4 ${styles}`}>
    <div className="flex items-center gap-2"><Database className="h-5 w-5" /><span className="font-semibold">{title}</span></div>
    <p className="mt-2 text-sm text-slate-600">{detail}</p>
  </div>
}

function Info({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
    <span className="mt-0.5 shrink-0 text-slate-500">{icon}</span>
    <div><p className="text-sm font-semibold text-slate-800">{title}</p><p className="mt-1 text-sm leading-6 text-slate-600">{children}</p></div>
  </div>
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
    <p className="text-xs text-slate-500">{label}</p>
    <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{value}</p>
  </div>
}
