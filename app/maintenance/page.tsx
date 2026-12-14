export const metadata = {
  title: 'Informasi Pemeliharaan | SD Negeri Getasan',
  robots: { index: false, follow: false },
}

export default function MaintenancePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12">
      <section className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700" aria-hidden="true">
          <span className="text-2xl">ⓘ</span>
        </div>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-amber-700">Informasi layanan</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">SD NEGERI GETASAN</h1>
        <h2 className="mt-6 text-xl font-bold text-slate-800">Situs sedang dalam pemeliharaan</h2>
        <p className="mt-3 leading-7 text-slate-600">
          Kami sedang melakukan pemeliharaan layanan agar situs dapat kembali digunakan dengan baik.
          Silakan mencoba kembali beberapa saat lagi. Terima kasih atas pengertian Anda.
        </p>
      </section>
    </main>
  )
}
