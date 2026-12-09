import { Wrench } from 'lucide-react'

export default function MaintenancePage() {
  return (
    <main className="flex min-h-[75vh] items-center justify-center px-4 py-12">
      <section className="w-full max-w-xl rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm sm:p-10">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Wrench className="h-8 w-8" />
        </div>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-amber-700">Pemeliharaan sistem</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Website sedang dalam pemeliharaan
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-slate-600">
          Kami sedang melakukan pemeriksaan dan penyesuaian sistem untuk menjaga layanan tetap stabil.
          Silakan kembali beberapa saat lagi.
        </p>
        <p className="mt-8 text-xs font-medium text-slate-400">SD NEGERI GETASAN</p>
      </section>
    </main>
  )
}
