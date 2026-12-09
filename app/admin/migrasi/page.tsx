import { redirect } from 'next/navigation'
import {
  ArrowLeft,
  ArrowLeftRight,
  ClipboardCheck,
  Database,
  FileSearch,
  History,
  ShieldCheck,
  Workflow,
} from 'lucide-react'
import Link from 'next/link'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'

const modules = [
  {
    icon: FileSearch,
    title: 'Pemeriksaan database',
    description: 'Memeriksa koneksi, tabel, kolom, indeks, fungsi, dan kebijakan database.',
    status: 'Tahap berikutnya',
  },
  {
    icon: ArrowLeftRight,
    title: 'Perbandingan Production dan Test',
    description: 'Menampilkan perbedaan struktur serta jumlah dan isi data tanpa mengubah keduanya.',
    status: 'Tahap berikutnya',
  },
  {
    icon: ClipboardCheck,
    title: 'Validasi sebelum sinkronisasi',
    description: 'Memeriksa ketergantungan data dan menampilkan rencana perubahan sebelum diterapkan.',
    status: 'Tahap berikutnya',
  },
  {
    icon: History,
    title: 'Riwayat pemeriksaan',
    description: 'Menyimpan ringkasan hasil pemeriksaan dan pekerjaan migrasi.',
    status: 'Tahap berikutnya',
  },
]

export const dynamic = 'force-dynamic'

export default async function MigrationDashboardPage() {
  const access = await requireTrustedAdmin()

  if (!access.authorized) {
    if (access.status === 401) redirect('/login')
    redirect('/')
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/admin"
              className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-indigo-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Dashboard Admin
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Pusat Migrasi Database
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Pemeriksaan dan sinkronisasi terarah antara Production dan Test.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4" />
            Akses admin dan guru
          </div>
        </div>

        <section className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700">
              <Workflow className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">Lingkungan database</h2>
              <p className="text-sm text-slate-500">
                Production menjadi sumber utama; Test menjadi lingkungan validasi.
              </p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <div className="flex items-center gap-2 text-emerald-800">
                <Database className="h-5 w-5" />
                <span className="font-semibold">Production</span>
              </div>
              <p className="mt-1 text-sm text-slate-600">Database website aktif</p>
              <p className="mt-3 text-xs font-medium text-emerald-700">Sumber data utama</p>
            </div>

            <div className="hidden text-slate-400 md:block">
              <ArrowLeftRight className="h-6 w-6" />
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4">
              <div className="flex items-center gap-2 text-sky-800">
                <Database className="h-5 w-5" />
                <span className="font-semibold">Test</span>
              </div>
              <p className="mt-1 text-sm text-slate-600">Database pengujian</p>
              <p className="mt-3 text-xs font-medium text-sky-700">Tujuan validasi</p>
            </div>
          </div>

          <div className="mt-4 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
            Status koneksi belum diperiksa dari halaman ini. Membuka halaman tidak menjalankan
            perubahan apa pun pada Production maupun Test.
          </div>
        </section>

        <section>
          <div className="mb-3">
            <h2 className="text-lg font-semibold text-slate-900">Pusat pekerjaan</h2>
            <p className="text-sm text-slate-500">
              Modul disiapkan bertahap. Pemeriksaan awal akan bersifat baca-saja.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {modules.map((module) => {
              const Icon = module.icon
              return (
                <article
                  key={module.title}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="rounded-lg bg-slate-100 p-2.5 text-slate-700">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
                      {module.status}
                    </span>
                  </div>
                  <h3 className="mt-4 font-semibold text-slate-900">{module.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{module.description}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <h2 className="text-sm font-semibold text-amber-900">Perlindungan data</h2>
              <p className="mt-1 text-sm leading-6 text-amber-900/80">
                Tahap halaman ini hanya menyediakan pusat navigasi. Belum ada penyalinan,
                penghapusan, perubahan skema, atau pergantian koneksi database aplikasi.
                Setiap operasi sinkronisasi akan dibuat terpisah dengan pemeriksaan dan
                konfirmasi sebelum dijalankan.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
