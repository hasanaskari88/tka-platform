'use client'

import { useEffect, useState, Suspense } from 'react'
import { createClient } from '@/lib/supabase/client'
import Navbar from '@/components/Navbar'
import Link from 'next/link'
import MathRenderer from '@/components/MathRenderer'
import { readBrowserCache, updateBrowserCacheList } from '@/lib/browser-cache'

function BankSoalManagementContent() {
  const [exams, setExams] = useState<any[]>([])
  const [subtests, setSubtests] = useState<any[]>([])
  const [announcements, setAnnouncements] = useState<any[]>([])
  const [materials, setMaterials] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // 🟢 STATE FILTER & SORTING DAFTAR UJIAN (DEFAULT TAB UTAMA: 'EXAM' / Ujian Resmi CBT)
  const [selectedSubtestFilter, setSelectedSubtestFilter] = useState<string>('ALL')
  const [sortBy, setSortBy] = useState<string>('newest')
  const [searchTerm, setSearchTerm] = useState('')
  const [publicationFilter, setPublicationFilter] = useState<'ALL' | 'PUBLISHED' | 'HIDDEN'>('ALL')
  const [scheduleFilter, setScheduleFilter] = useState<'ALL' | 'UPCOMING' | 'OPEN' | 'CLOSED' | 'NO_SCHEDULE' | 'INCOMPLETE'>('ALL')

  // State Form Edit / Tambah Ujian
  const [editingExamId, setEditingExamId] = useState<string | null>(null)
  const [isExamModalOpen, setIsExamModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [examAuthorDisplayName, setExamAuthorDisplayName] = useState('')
  const [selectedSubtest, setSelectedSubtest] = useState('')
  const [description, setDescription] = useState('')
  const [duration, setDuration] = useState(15)
  const [examToken, setExamToken] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [useSchedule, setUseSchedule] = useState(false)
  const [isPublished, setIsPublished] = useState(true)
  const [targetMode, setTargetMode] = useState<'BOTH' | 'EXAM_ONLY' | 'PRACTICE_ONLY'>('BOTH')

  // State Toggle Pengaturan CBT
  const [shuffleQuestions, setShuffleQuestions] = useState(true)
  const [shuffleOptions, setShuffleOptions] = useState(true)
  const [showResults, setShowResults] = useState(true)
  const [showExplanations, setShowExplanations] = useState(true)
  const [proctorEnabled, setProctorEnabled] = useState(false)
  const [proctorRequireFullscreen, setProctorRequireFullscreen] = useState(false)
  const [proctorMaxViolations, setProctorMaxViolations] = useState(3)

  // State Modal Master Subtes
  const [isSubtestModalOpen, setIsSubtestModalOpen] = useState(false)
  const [newSubtestName, setNewSubtestName] = useState('')
  const [editingSubtestId, setEditingSubtestId] = useState<string | null>(null)
  const [editingSubtestName, setEditingSubtestName] = useState('')

  // Pengaturan urutan jenis soal CBT berlaku global untuk semua paket ujian.
  const [isQuestionTypeOrderModalOpen, setIsQuestionTypeOrderModalOpen] = useState(false)
  const [questionTypeOrder, setQuestionTypeOrder] = useState<any[]>([])
  const [questionTypeOrderDraft, setQuestionTypeOrderDraft] = useState<string[]>([])
  const [loadingQuestionTypeOrder, setLoadingQuestionTypeOrder] = useState(false)
  const [savingQuestionTypeOrder, setSavingQuestionTypeOrder] = useState(false)

  // 📢 State Modal Kelola Pengumuman & Materi
  const [isCMSModalOpen, setIsCMSModalOpen] = useState(false)
  const [cmsTab, setCmsTab] = useState<'announcement' | 'material'>('announcement')

  // Mode View Editor CMS ('split' | 'edit' | 'preview')
  const [annViewMode, setAnnViewMode] = useState<'split' | 'edit' | 'preview'>('split')
  const [matViewMode, setMatViewMode] = useState<'split' | 'edit' | 'preview'>('split')

  // Form Pengumuman
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null)
  const [annTitle, setAnnTitle] = useState('')
  const [annContent, setAnnContent] = useState('')
  const [annCategory, setAnnCategory] = useState('Penting')

  // Form Materi
  const [editingMatId, setEditingMatId] = useState<string | null>(null)
  const [matTitle, setMatTitle] = useState('')
  const [matUrl, setMatUrl] = useState('')
  const [matDesc, setMatDesc] = useState('')
  const [matSubject, setMatSubject] = useState('Umum')
  const [matAuthorDisplayName, setMatAuthorDisplayName] = useState('')
  const [editingAuthorMatId, setEditingAuthorMatId] = useState<string | null>(null)
  const [quickAuthorName, setQuickAuthorName] = useState('')
  const [editingAuthorExamId, setEditingAuthorExamId] = useState<string | null>(null)
  const [quickExamAuthorName, setQuickExamAuthorName] = useState('')
  const [expandedDescriptionIds, setExpandedDescriptionIds] = useState<string[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [duplicatingExamId, setDuplicatingExamId] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const syncHomepageListItem = async (kind: 'exam' | 'announcement' | 'material', id: string, db: ReturnType<typeof createClient>) => {
    const config = kind === 'exam'
      ? { key: 'public:home:published-exams:v1', table: 'exams', select: '*, author:profiles!exams_created_by_fkey(full_name)', ttl: 10 * 60 * 1000, limit: 100 }
      : kind === 'announcement'
        ? { key: 'public:home:announcements:v1', table: 'announcements', select: '*', ttl: 5 * 60 * 1000, limit: 20 }
        : { key: 'public:home:materials:v2', table: 'study_materials', select: '*, author:profiles!study_materials_created_by_fkey(full_name)', ttl: 10 * 60 * 1000, limit: 50 }
    const cached = await readBrowserCache<any[]>(config.key)
    if (!cached) return
    const { data, error } = await db.from(config.table).select(config.select).eq('id', id).maybeSingle()
    if (error) return
    const row: any = data
    const visible = kind === 'exam'
      ? row?.is_published === true && row?.target_mode !== 'PRACTICE_ONLY'
      : kind === 'announcement' ? row?.is_active === true : row?.status === 'published'
    await updateBrowserCacheList(config.key, id, visible ? row : null, config.ttl, config.limit)
  }

  const fetchData = async () => {
    const supabase = createClient()

    // 1. Subtests
    const { data: subtestData } = await supabase
      .from('subtests')
      .select('*')
      .order('name', { ascending: true })

    if (subtestData) {
      setSubtests(subtestData)
      if (subtestData.length > 0 && !selectedSubtest) {
        setSelectedSubtest(subtestData[0].name)
      }
    }

    
    // 2. Exams
    const { data: examData, error: examError } = await supabase
      .from('exams')
      .select('*, author:profiles!exams_created_by_fkey(full_name)')
      .order('created_at', { ascending: false })

    if (examError) {
      console.error('Gagal mengambil data ujian:', examError)
    } else if (examData) {
      setExams(examData)
    }

    // 3. Announcements (Fault-tolerant)
    try {
      const { data: annData } = await supabase
        .from('announcements')
        .select('*')
        .order('created_at', { ascending: false })
      if (annData) setAnnouncements(annData)
    } catch (e) {}

    // 4. Materials (Fault-tolerant)
    try {
      const { data: matData, error: matError } = await supabase
        .from('study_materials')
        .select('*, author:profiles!study_materials_created_by_fkey(full_name)')
        .order('created_at', { ascending: false })

      if (matError) {
        console.error('Gagal mengambil data materi:', matError)
      } else if (matData) {
        setMaterials(matData)
      }
    } catch (e) {
      console.error('Gagal mengambil data materi:', e)
    }

    setLoading(false)
  }

  useEffect(() => {
    fetchData()
  }, [])

  const getQuestionTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      multiple_choice: 'Pilihan Ganda (PG)',
      complex_multiple_choice: 'Pilihan Ganda Kompleks (PGK)',
      true_false_matrix: 'Matriks Benar/Salah',
      essay: 'Essay / Uraian',
    }
    return labels[type] || type.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  }

  const openQuestionTypeOrderModal = async () => {
    setIsQuestionTypeOrderModalOpen(true)
    setLoadingQuestionTypeOrder(true)
    const { data, error } = await createClient().rpc('get_cbt_question_type_order')
    if (error) {
      alert(`Gagal memuat urutan jenis soal: ${error.message}`)
      setQuestionTypeOrder([])
      setQuestionTypeOrderDraft([])
    } else {
      const rows = Array.isArray(data) ? data : []
      setQuestionTypeOrder(rows)
      setQuestionTypeOrderDraft(rows.map((item: any) => String(item.question_type)))
    }
    setLoadingQuestionTypeOrder(false)
  }

  const moveQuestionTypeDraft = (index: number, direction: 'up' | 'down') => {
    setQuestionTypeOrderDraft((current) => {
      const target = direction === 'up' ? index - 1 : index + 1
      if (target < 0 || target >= current.length) return current
      const next = [...current]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const saveQuestionTypeOrder = async () => {
    setSavingQuestionTypeOrder(true)
    const { error } = await createClient().rpc('save_cbt_question_type_order', {
      p_question_types: questionTypeOrderDraft,
    })
    if (error) {
      alert(`Gagal menyimpan urutan jenis soal: ${error.message}`)
    } else {
      alert('Urutan jenis soal global berhasil disimpan.')
      setIsQuestionTypeOrderModalOpen(false)
    }
    setSavingQuestionTypeOrder(false)
  }

  const formatJakartaDateTimeInput = (value: string) => {
    if (!value) return ''
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(value))
    const part = (type: string) => parts.find((item) => item.type === type)?.value || ''
    return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`
  }

  const jakartaDateTimeToIso = (value: string) => {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
    if (!match) return null
    const [, year, month, day, hour, minute] = match
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour) - 7, Number(minute))).toISOString()
  }

  const formatJakartaDateTime = (value: string) =>
    new Date(value).toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short',
    })

  // Status jadwal dihitung dari timestamp absolut; tampilan waktunya tetap WIB.
  const getExamScheduleStatus = (exam: any) => {
    if (!exam.is_published) return 'HIDDEN'
    if (!exam.start_time && !exam.end_time) return 'NO_SCHEDULE'
    if (!exam.start_time || !exam.end_time) return 'INCOMPLETE'
    const now = Date.now()
    const start = new Date(exam.start_time).getTime()
    const end = new Date(exam.end_time).getTime()
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 'INCOMPLETE'
    if (now < start) return 'UPCOMING'
    if (now > end) return 'CLOSED'
    return 'OPEN'
  }

  const getExamScheduleLabel = (exam: any) => {
    const status = getExamScheduleStatus(exam)
    const labels: Record<string, string> = {
      HIDDEN: 'Disembunyikan', NO_SCHEDULE: 'Siap dibuka', INCOMPLETE: 'Jadwal perlu diperbaiki',
      UPCOMING: 'Belum dibuka', OPEN: 'Sedang berlangsung', CLOSED: 'Sudah ditutup',
    }
    return labels[status] || 'Status tidak diketahui'
  }


  // 🟢 LOGIKA PENYARINGAN (TAB KATEGORI & FILTER SUBTES) SERTA SORTING
  const filteredAndSortedExams = exams
    .filter((exam) => {
      // Bank Soal hanya menampilkan paket yang dapat digunakan untuk ujian resmi.
      if (exam.target_mode === 'PRACTICE_ONLY') return false

      // 2. Filter Subtes
      if (selectedSubtestFilter !== 'ALL') {
        if (String(exam.subtest || '').toUpperCase() !== selectedSubtestFilter.toUpperCase()) {
          return false
        }
      }

      if (publicationFilter === 'PUBLISHED' && !exam.is_published) return false
      if (publicationFilter === 'HIDDEN' && exam.is_published) return false

      if (scheduleFilter !== 'ALL' && getExamScheduleStatus(exam) !== scheduleFilter) return false

      const normalizedSearch = searchTerm.trim().toLowerCase()
      if (normalizedSearch) {
        const searchable = [exam.title, exam.description, exam.subtest, exam.author_display_name, exam.author?.full_name]
          .filter(Boolean).join(' ').toLowerCase()
        if (!searchable.includes(normalizedSearch)) return false
      }

      return true
    })
    .sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      }
      if (sortBy === 'oldest') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      }
      if (sortBy === 'title') {
        return (a.title || '').localeCompare(b.title || '')
      }
      return 0
    })

  const generateRandomToken = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    let generated = ''
    for (let i = 0; i < 6; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    setExamToken(generated)
  }

  const resetForm = () => {
    setEditingExamId(null)
    setIsExamModalOpen(false)
    setTitle('')
    setExamAuthorDisplayName('')
    if (subtests.length > 0) setSelectedSubtest(subtests[0].name)
    setDescription('')
    setDuration(15)
    setExamToken('')
    setStartTime('')
    setEndTime('')
    setUseSchedule(false)
    setIsPublished(true)
    setTargetMode('BOTH')
    setShuffleQuestions(true)
    setShuffleOptions(true)
    setShowResults(true)
    setShowExplanations(true)
    setProctorEnabled(false)
    setProctorRequireFullscreen(false)
    setProctorMaxViolations(3)
    setMsg(null)
  }

  const handleEditClick = (exam: any) => {
    setEditingExamId(exam.id)
    setIsExamModalOpen(true)
    setTitle(exam.title || '')
    setExamAuthorDisplayName(exam.author_display_name || '')
    setSelectedSubtest(exam.subtest || (subtests[0]?.name || 'KUANTITATIF'))
    setDescription(exam.description || '')
    setDuration(exam.duration_minutes || 15)
    setExamToken(exam.token || exam.token_code || '')
    setIsPublished(exam.is_published ?? true)
    setTargetMode(exam.show_results === false ? 'EXAM_ONLY' : (exam.target_mode || 'BOTH'))
    setShuffleQuestions(exam.shuffle_questions ?? true)
    setShuffleOptions(exam.shuffle_options ?? true)
    setShowResults(exam.show_results ?? true)
    setShowExplanations(exam.show_explanations ?? true)
    setProctorEnabled(Boolean(exam.proctor_enabled))
    setProctorRequireFullscreen(Boolean(exam.proctor_require_fullscreen))
    setProctorMaxViolations(Number(exam.proctor_max_violations) || 3)

    setUseSchedule(Boolean(exam.start_time || exam.end_time))
    setStartTime(exam.start_time ? formatJakartaDateTimeInput(exam.start_time) : '')
    setEndTime(exam.end_time ? formatJakartaDateTimeInput(exam.end_time) : '')

  }

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setMsg(null)

    if (useSchedule) {
      if (!startTime || !endTime) {
        setMsg('Jika penjadwalan digunakan, tanggal dan jam buka serta tutup wajib diisi.')
        setIsSubmitting(false)
        return
      }
      if (new Date(jakartaDateTimeToIso(endTime) || '').getTime() <= new Date(jakartaDateTimeToIso(startTime) || '').getTime()) {
        setMsg('Jadwal tutup harus lebih akhir daripada jadwal buka.')
        setIsSubmitting(false)
        return
      }
    }

    const supabase = createClient()
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      setMsg('Gagal mendapatkan identitas pengguna. Silakan login kembali.')
      setIsSubmitting(false)
      return
    }
    const payload = {
      title,
      author_display_name: examAuthorDisplayName.trim() || null,
      subtest: selectedSubtest.toUpperCase(),
      description,
      duration_minutes: Number(duration),
      token: examToken.trim() ? examToken.trim().toUpperCase() : null,
      token_code: examToken.trim() ? examToken.trim().toUpperCase() : null,
      start_time: useSchedule ? jakartaDateTimeToIso(startTime) : null,
      end_time: useSchedule ? jakartaDateTimeToIso(endTime) : null,
      is_published: isPublished,
      target_mode: showResults ? targetMode : 'EXAM_ONLY',
      shuffle_questions: shuffleQuestions,
      shuffle_options: shuffleOptions,
      show_results: showResults,
      show_explanations: showExplanations,
    }

    let error: any = null

    let savedExamId = editingExamId

    if (editingExamId) {
      const res = await supabase.from('exams').update(payload).eq('id', editingExamId)
      error = res.error
    } else {
      const res = await supabase.from('exams').insert([
        { ...payload, created_by: user.id },
      ]).select('id').single()
      error = res.error
      if (!error) savedExamId = res.data?.id || null
    }

    if (!error && savedExamId) {
      const settingsResponse = await fetch(`/api/admin/exams/${savedExamId}/proctor-settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: proctorEnabled,
          requireFullscreen: proctorRequireFullscreen,
          maxViolations: proctorMaxViolations,
        }),
      })
      const settingsPayload = await settingsResponse.json().catch(() => ({}))
      if (!settingsResponse.ok) {
        error = new Error(settingsPayload.error || 'Pengaturan pengawasan gagal disimpan.')
      }
    }

    if (error) {
      setMsg(`Error: ${error.message}`)
    } else {
      setMsg(editingExamId ? 'Paket ujian berhasil diperbarui!' : 'Ujian baru berhasil ditambahkan!')
      if (savedExamId) await syncHomepageListItem('exam', savedExamId, supabase)
      resetForm()
      fetchData()
    }
    setIsSubmitting(false)
  }
const handleQuickExamAuthorSave = async (examId: string) => {
  const supabase = createClient()

  const { error } = await supabase
    .from('exams')
    .update({
      author_display_name: quickExamAuthorName.trim() || null,
    })
    .eq('id', examId)

  if (error) {
    alert(`Gagal mengubah nama penulis: ${error.message}`)
    return
  }

  await syncHomepageListItem('exam', examId, supabase)
  alert('Nama penulis ujian berhasil diperbarui!')
  setEditingAuthorExamId(null)
  setQuickExamAuthorName('')
  fetchData()
}
  const handleDeleteExam = async (id: string, examTitle: string) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus ujian "${examTitle}" beserta seluruh soalnya?`)) return
    const supabase = createClient()
    const { error } = await supabase.from('exams').delete().eq('id', id)
    if (error) { alert(`Gagal menghapus ujian: ${error.message}`); return }
    await updateBrowserCacheList('public:home:published-exams:v1', id, null, 10 * 60 * 1000, 100)
    fetchData()
  }

  const handleTogglePublish = async (exam: any) => {
    const supabase = createClient()
    const newStatus = !exam.is_published
    const { error } = await supabase.from('exams').update({ is_published: newStatus }).eq('id', exam.id)
    if (error) { alert(`Gagal mengubah publikasi ujian: ${error.message}`); return }
    await syncHomepageListItem('exam', exam.id, supabase)
    fetchData()
  }

  // Duplikasi membuat paket dan ID soal baru; sesi, jawaban, nilai, dan riwayat tidak disalin.
  const handleDuplicateExam = async (exam: any) => {
    if (duplicatingExamId) return
    setDuplicatingExamId(exam.id)
    const supabase = createClient()

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError || !user) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.')

      const questionResponse = await fetch(`/api/admin/exam/questions?examId=${encodeURIComponent(exam.id)}`, {
        method: 'GET',
        cache: 'no-store',
      })
      const questionPayload = await questionResponse.json().catch(() => null)
      if (!questionResponse.ok) {
        throw new Error(questionPayload?.error || 'Gagal membaca soal sumber.')
      }
      const copiedQuestions: any[] = Array.isArray(questionPayload?.questions)
        ? questionPayload.questions.map((question: any) => ({
            question_text: question.question_text,
            image_url: question.image_url,
            options: question.options,
            correct_option: question.correct_option,
            explanation: question.explanation,
            difficulty: question.difficulty,
            question_type: question.question_type,
            max_score: question.max_score,
            correct_answers: question.correct_answers,
            indicator: question.indicator,
            cognitive_level: question.cognitive_level,
            target_x: question.target_x,
            target_y: question.target_y,
            maze_width: question.maze_width,
            maze_height: question.maze_height,
            start_x: question.start_x,
            start_y: question.start_y,
            obstacles: question.obstacles,
            answer_mode: question.answer_mode,
            correct_answer: question.correct_answer,
          }))
        : []

      const confirmed = confirm(
        `Duplikasi paket "${exam.title}"?\\n\\n` +
        `• ${copiedQuestions.length} soal akan disalin dengan ID baru.\\n` +
        `• Paket salinan dibuat dalam status Hidden.\\n` +
        `• Token dan jadwal dikosongkan.\\n` +
        `• Riwayat ujian, jawaban, nilai, dan riwayat latihan tidak disalin.`
      )
      if (!confirmed) return

      const { data: newExam, error: examError } = await supabase
        .from('exams')
        .insert({
          title: `${exam.title || 'Paket'} (Salinan)`,
          description: exam.description || null,
          subtest: exam.subtest,
          duration_minutes: exam.duration_minutes || 15,
          is_published: false,
          token: null,
          token_code: null,
          start_time: null,
          end_time: null,
          shuffle_questions: exam.shuffle_questions ?? true,
          shuffle_options: exam.shuffle_options ?? true,
          show_results: exam.show_results ?? true,
          show_explanations: exam.show_explanations ?? true,
          target_mode: exam.show_results === false ? 'EXAM_ONLY' : (exam.target_mode || 'BOTH'),
          activity_type: exam.activity_type || 'QUIZ',
          created_by: user.id,
          author_display_name: exam.author_display_name || null,
        })
        .select('id')
        .single()
      if (examError || !newExam) throw new Error(`Gagal membuat paket salinan: ${examError?.message || 'ID paket baru tidak ditemukan.'}`)

      if (copiedQuestions.length > 0) {
        const rows = copiedQuestions.map((question) => ({ ...question, exam_id: newExam.id }))
        const { error: questionsError } = await supabase.from('questions').insert(rows)
        if (questionsError) {
          await supabase.from('questions').delete().eq('exam_id', newExam.id)
          await supabase.from('exams').delete().eq('id', newExam.id)
          throw new Error(`Penyalinan soal gagal; paket sementara sudah dicoba dibersihkan. ${questionsError.message}`)
        }
      }

      alert(`Paket berhasil diduplikasi. ${copiedQuestions.length} soal tersalin. Paket baru masih Hidden dan jadwal serta token kosong.`)
      await fetchData()
    } catch (error: any) {
      alert(error?.message || 'Terjadi kesalahan saat menduplikasi paket.')
    } finally {
      setDuplicatingExamId(null)
    }
  }

  // --- CRUD SUBTESTS ---
  const handleAddSubtest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSubtestName.trim()) return
    const supabase = createClient()
    const { error } = await supabase.from('subtests').insert([{ name: newSubtestName.trim().toUpperCase() }])
    if (error) alert(`Gagal menambah subtes: ${error.message}`)
    else {
      setNewSubtestName('')
      fetchData()
    }
  }

  const handleUpdateSubtest = async (id: string) => {
    if (!editingSubtestName.trim()) return
    const supabase = createClient()
    const { error } = await supabase.from('subtests').update({ name: editingSubtestName.trim().toUpperCase() }).eq('id', id)
    if (error) alert(`Gagal mengubah subtes: ${error.message}`)
    else {
      setEditingSubtestId(null)
      setEditingSubtestName('')
      fetchData()
    }
  }

  const handleDeleteSubtest = async (id: string, name: string) => {
    if (!confirm(`Hapus opsi subtes "${name}"?`)) return
    const supabase = createClient()
    await supabase.from('subtests').delete().eq('id', id)
    fetchData()
  }

  // --- 📢 CRUD PENGUMUMAN ---
  const resetAnnForm = () => {
    setEditingAnnId(null)
    setAnnTitle('')
    setAnnContent('')
    setAnnCategory('Penting')
  }

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!annTitle.trim() || !annContent.trim()) return alert('Judul dan konten pengumuman wajib diisi!')
    const supabase = createClient()

    if (editingAnnId) {
      const { error } = await supabase
        .from('announcements')
        .update({ title: annTitle, content: annContent, category: annCategory })
        .eq('id', editingAnnId)

      if (error) alert(`Gagal memperbarui pengumuman: ${error.message}`)
      else {
        await syncHomepageListItem('announcement', editingAnnId, supabase)
        alert('✅ Pengumuman berhasil diperbarui!')
        resetAnnForm()
        fetchData()
      }
    } else {
      const { data, error } = await supabase.from('announcements').insert([
        { title: annTitle, content: annContent, category: annCategory, is_active: true },
      ]).select('id').single()
      if (error) alert(`Gagal menambah pengumuman: ${error.message}`)
      else {
        if (data?.id) await syncHomepageListItem('announcement', data.id, supabase)
        resetAnnForm()
        fetchData()
      }
    }
  }

  const handleEditAnnClick = (ann: any) => {
    setEditingAnnId(ann.id)
    setAnnTitle(ann.title || '')
    setAnnContent(ann.content || '')
    setAnnCategory(ann.category || 'Penting')
  }

  const handleDeleteAnnouncement = async (id: string) => {
    if (!confirm('Hapus pengumuman ini?')) return
    const supabase = createClient()
    const { error } = await supabase.from('announcements').delete().eq('id', id)
    if (error) { alert(`Gagal menghapus pengumuman: ${error.message}`); return }
    await updateBrowserCacheList('public:home:announcements:v1', id, null, 5 * 60 * 1000, 20)
    if (editingAnnId === id) resetAnnForm()
    fetchData()
  }

  // --- 📚 CRUD MATERI ---
  const resetMatForm = () => {
  setEditingMatId(null)
  setMatTitle('')
  setMatUrl('')
  setMatDesc('')
  setMatSubject('Umum')
  setMatAuthorDisplayName('')
}

  const handleSaveMaterial = async (e: React.FormEvent) => {
  e.preventDefault()
  if (!matTitle.trim() || !matUrl.trim()) return alert('Judul dan URL Materi wajib diisi!')

  const supabase = createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()

  if (userError || !user) {
    alert('Gagal mendapatkan identitas pengguna. Silakan login kembali.')
    return
  }

  const materialData = {
    title: matTitle,
    file_url: matUrl,
    description: matDesc,
    subject: matSubject,
    author_display_name: matAuthorDisplayName.trim() || null,
  }

  if (editingMatId) {
    const { error } = await supabase
      .from('study_materials')
      .update(materialData)
      .eq('id', editingMatId)

    if (error) alert(`Gagal memperbarui materi: ${error.message}`)
    else {
      await syncHomepageListItem('material', editingMatId, supabase)
      alert('✅ Modul materi berhasil diperbarui!')
      resetMatForm()
      fetchData()
    }
  } else {
    const { data, error } = await supabase.from('study_materials').insert([
      {
        ...materialData,
        created_by: user.id,
      },
    ]).select('id').single()

    if (error) alert(`Gagal menambah materi: ${error.message}`)
    else {
      if (data?.id) await syncHomepageListItem('material', data.id, supabase)
      resetMatForm()
      fetchData()
    }
  }
}

  const handleEditMatClick = (mat: any) => {
    setEditingMatId(mat.id)
    setMatTitle(mat.title || '')
    setMatUrl(mat.file_url || '')
    setMatDesc(mat.description || '')
    setMatSubject(mat.subject || 'Umum')
    setMatAuthorDisplayName(mat.author_display_name || '')
  }
    const handleQuickAuthorSave = async (matId: string) => {
      const supabase = createClient()
    
      const { error } = await supabase
        .from('study_materials')
        .update({
          author_display_name: quickAuthorName.trim() || null,
        })
        .eq('id', matId)
    
      if (error) {
        alert(`Gagal mengubah nama penulis: ${error.message}`)
        return
      }
    
      await syncHomepageListItem('material', matId, supabase)
      alert('Nama penulis berhasil diperbarui!')
      setEditingAuthorMatId(null)
      setQuickAuthorName('')
      fetchData()
    }
  const handleDeleteMaterial = async (id: string) => {
    if (!confirm('Hapus materi ini?')) return
    const supabase = createClient()
    const { error } = await supabase.from('study_materials').delete().eq('id', id)
    if (error) { alert(`Gagal menghapus materi: ${error.message}`); return }
    await updateBrowserCacheList('public:home:materials:v2', id, null, 10 * 60 * 1000, 50)
    if (editingMatId === id) resetMatForm()
    fetchData()
  }

  // Helper Sisip Teks untuk Toolbar
  const insertAnnText = (str: string) => {
    setAnnContent((prev) => prev + str)
  }

  const insertMatText = (str: string) => {
    setMatDesc((prev) => prev + str)
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <Navbar />

      <main className="w-full min-w-0 max-w-none px-4 py-6 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row justify-between md:items-center border-b pb-4 border-slate-200 gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">
              Pengelolaan Bank Soal & Ujian
            </h1>
            <p className="text-slate-600 mt-1">
              Kelola paket ujian, bank soal, subtes, token, dan pengaturan CBT. Konten dan latihan dikelola pada halaman terpisah.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsSubtestModalOpen(true)}
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center space-x-1"
              suppressHydrationWarning
            >
              <span>⚙️</span>
              <span>Kelola Dropdown Subtes</span>
            </button>
            <button
              type="button"
              onClick={openQuestionTypeOrderModal}
              className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center space-x-1"
            >
              <span>↕️</span>
              <span>Atur Urutan Jenis Soal</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8">
          {/* Form Buat / Edit Ujian dalam modal */}
          {isExamModalOpen && (
            <div
              className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
              onClick={() => { setIsExamModalOpen(false); resetForm() }}
            >
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xl h-fit space-y-4 w-full max-w-3xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center pb-2 border-b">
              <h2 className="text-lg font-bold text-slate-800">
                {editingExamId ? '✏️ Edit Paket Ujian' : '➕ Tambah Ujian Baru'}
              </h2>
              <div className="flex items-center gap-2">
                {editingExamId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded font-semibold transition-colors"
                  >
                    Batal Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setIsExamModalOpen(false); resetForm() }}
                  className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded font-semibold transition-colors"
                  aria-label="Tutup form paket"
                >
                  ✕ Tutup
                </button>
              </div>
            </div>

            {msg && (
              <div
                className={`p-3 rounded-lg text-xs font-medium ${
                  msg.startsWith('Error')
                    ? 'bg-red-50 text-red-600 border border-red-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {msg}
              </div>
            )}

            <form onSubmit={handleSaveExam} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Judul Ujian / Paket
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Simulasi TKA Kuantitatif - Sesi 2"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                suppressHydrationWarning
              />
            </div>
          
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Nama Penulis Tampilan (Alias)
              </label>
              <input
                type="text"
                value={examAuthorDisplayName}
                onChange={(e) => setExamAuthorDisplayName(e.target.value)}
                placeholder="Kosongkan untuk menggunakan nama lengkap akun"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <p className="text-xs text-slate-500 mt-1">
                Contoh: Tim Penyusun, atau Guru Kelas 6.
                Jika kosong, nama lengkap akun akan digunakan.
              </p>
            </div>
              {/* Select Option Subtes Dinamis */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-semibold text-slate-700 uppercase">
                    Pilihan Subtes
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsSubtestModalOpen(true)}
                    className="text-[11px] text-amber-600 font-bold hover:underline"
                    suppressHydrationWarning
                  >
                    + Edit Opsi Subtes
                  </button>
                </div>
                <select
                  value={selectedSubtest}
                  onChange={(e) => setSelectedSubtest(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-indigo-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  suppressHydrationWarning
                >
                  {subtests.map((st) => (
                    <option key={st.id} value={st.name}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    suppressHydrationWarning
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Mode Peruntukan
                  </label>
                  <select
                    value={showResults ? targetMode : 'EXAM_ONLY'}
                    onChange={(e: any) => setTargetMode(e.target.value)}
                    disabled={!showResults}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold text-indigo-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    suppressHydrationWarning
                  >
                    <option value="BOTH">🌐 Keduanya (CBT & Latihan)</option>
                    <option value="EXAM_ONLY">🎯 Hanya Ujian Resmi (CBT)</option>
                    <option value="PRACTICE_ONLY">🎮 Hanya Latihan Mandiri</option>
                  </select>
                  {!showResults && (
                    <p className="mt-1 text-[10px] font-medium text-amber-700">
                      Nilai disembunyikan: paket otomatis dikunci untuk CBT saja.
                    </p>
                  )}
                </div>
              </div>

              {/* Status Visibilitas ke Siswa */}
              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-1">
                <label className="block text-xs font-bold text-indigo-900 uppercase">
                  👁 Status Tampilan di Layar Siswa
                </label>
                <select
                  value={isPublished ? 'published' : 'hidden'}
                  onChange={(e) => setIsPublished(e.target.value === 'published')}
                  className="w-full px-3 py-1.5 rounded-lg border border-indigo-200 text-xs font-bold text-indigo-800 bg-white"
                  suppressHydrationWarning
                >
                  <option value="published">🟢 Tampilkan di Layar Siswa (Published)</option>
                  <option value="hidden">🔴 Sembunyikan dari Siswa (Draft / Hidden)</option>
                </select>
              </div>

              {/* Token Ujian */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Token Ujian (Dapat Diubah)
                </label>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="Kosongkan jika bebas"
                    value={examToken}
                    onChange={(e) => setExamToken(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono font-bold uppercase text-indigo-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    suppressHydrationWarning
                  />
                  <button
                    type="button"
                    onClick={generateRandomToken}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg border transition-colors shrink-0"
                    title="Acak Token Baru"
                    suppressHydrationWarning
                  >
                    🎲 Acak
                  </button>
                </div>
              </div>

              {/* Penjadwalan opsional — waktu disimpan dan ditampilkan dalam WIB */}
              <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl space-y-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useSchedule}
                    onChange={(e) => {
                      const enabled = e.target.checked
                      setUseSchedule(enabled)
                      if (!enabled) { setStartTime(''); setEndTime('') }
                    }}
                    className="mt-0.5 rounded text-sky-600"
                  />
                  <span>
                    <span className="block text-xs font-bold text-sky-900">Gunakan Penjadwalan</span>
                    <span className="block text-[11px] text-sky-700 mt-0.5">Jika tidak dicentang, paket mengikuti status Published/Hidden dan dapat dibuka segera setelah ditampilkan.</span>
                  </span>
                </label>
                {useSchedule && <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Jadwal Buka
                  </label>
                  <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Jadwal Tutup
                  </label>
                  <input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    suppressHydrationWarning
                  />
                  </div>
                  </div>
                  <p className="text-[10px] text-sky-800">Zona waktu: WIB (Asia/Jakarta). Jadwal buka dan tutup wajib diisi; jadwal tutup harus setelah jadwal buka.</p>
                </>}
              </div>

              {/* Toggle Pengaturan Fitur CBT */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <span className="block text-xs font-bold text-slate-800 uppercase">
                  ⚙️ Pengaturan Fitur Ujian
                </span>

                <label className="flex items-center space-x-2 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                    className="rounded text-indigo-600"
                    suppressHydrationWarning
                  />
                  <span className="font-medium text-slate-700">🔀 Acak Urutan Soal</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={shuffleOptions}
                    onChange={(e) => setShuffleOptions(e.target.checked)}
                    className="rounded text-indigo-600"
                    suppressHydrationWarning
                  />
                  <span className="font-medium text-slate-700">🔀 Acak Pilihan Opsi (A/B/C/D)</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={showResults}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setShowResults(checked)
                      if (!checked) setTargetMode('EXAM_ONLY')
                    }}
                    className="rounded text-indigo-600"
                    suppressHydrationWarning
                  />
                  <span className="font-medium text-slate-700">📊 Tampilkan Nilai Setelah Selesai</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={showExplanations}
                    onChange={(e) => setShowExplanations(e.target.checked)}
                    className="rounded text-indigo-600"
                    suppressHydrationWarning
                  />
                  <span className="font-medium text-slate-700">💡 Tampilkan Kunci & Pembahasan</span>
                </label>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-3">
                <div>
                  <span className="block text-xs font-bold uppercase text-amber-900">🔐 Pengaturan Pengawasan Ujian</span>
                  <p className="mt-1 text-[10px] leading-relaxed text-amber-800">Tentukan sebelum peserta mulai ujian. Pengaturan akan dikunci setelah sesi peserta dibuat. Zoom layar tetap diperbolehkan dan bukan pelanggaran.</p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input type="checkbox" checked={proctorEnabled} onChange={(e) => setProctorEnabled(e.target.checked)} />
                  Aktifkan pencatatan perpindahan tab/aplikasi
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input type="checkbox" checked={proctorRequireFullscreen} onChange={(e) => setProctorRequireFullscreen(e.target.checked)} disabled={!proctorEnabled} />
                  Wajib menggunakan Full Screen (tidak disarankan untuk perangkat yang membutuhkan zoom browser)
                </label>
                <label className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-700">
                  Batas pelanggaran sebelum sesi dijeda
                  <select value={proctorMaxViolations} onChange={(e) => setProctorMaxViolations(Number(e.target.value))} disabled={!proctorEnabled} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5">
                    {[1,2,3,4,5,6,7,8,9,10,15,20,25,30,50].map((value) => <option key={value} value={value}>{value} kali</option>)}
                  </select>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Deskripsi / Petunjuk
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Latihan soal aljabar dan geometri dasar."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  suppressHydrationWarning
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full py-2.5 text-white font-medium rounded-lg text-sm transition-colors disabled:opacity-50 ${
                  editingExamId
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
                suppressHydrationWarning
              >
                {isSubmitting
                  ? 'Menyimpan...'
                  : editingExamId
                  ? 'Simpan Perubahan Paket Ujian'
                  : 'Simpan Ujian Baru'}
              </button>
            </form>
          </div>
            </div>
          )}

          {/* Daftar Ujian Aktif (Dengan Tab Kategori: Ujian Resmi -> Aktivitas Latihan -> Semua) */}
          <div className="space-y-4">
            
            {/* BILAH TAB NAVIGASI KATEGORI & FILTER SUBTES */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                
                {/* TAB SWITCHER (URUTAN BARU: UJIAN RESMI (CBT) -> AKTIVITAS LATIHAN -> SEMUA) */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700">🎯 Daftar paket ujian resmi (CBT)</div>
                  <button
                    type="button"
                    onClick={() => { resetForm(); setIsExamModalOpen(true) }}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm transition-colors"
                  >
                    + Tambah Paket
                  </button>
                </div>

                {/* FILTER SUBTES & SORTING */}
                <div className="flex flex-wrap items-stretch gap-2 w-full min-w-0 sm:flex-1 sm:justify-end">
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Cari judul, subtes, penulis..."
                    className="min-w-[180px] flex-1 basis-48 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                  <select
                    value={publicationFilter}
                    onChange={(e) => setPublicationFilter(e.target.value as 'ALL' | 'PUBLISHED' | 'HIDDEN')}
                    className="min-w-[145px] flex-1 basis-36 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
                  >
                    <option value="ALL">Semua status</option>
                    <option value="PUBLISHED">Published</option>
                    <option value="HIDDEN">Hidden</option>
                  </select>
                  <select
                    value={scheduleFilter}
                    onChange={(e) => setScheduleFilter(e.target.value as typeof scheduleFilter)}
                    className="min-w-[145px] flex-1 basis-36 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="ALL">Semua jadwal</option>
                    <option value="UPCOMING">Belum dibuka</option>
                    <option value="OPEN">Sedang berlangsung</option>
                    <option value="CLOSED">Sudah ditutup</option>
                    <option value="NO_SCHEDULE">Tanpa jadwal</option>
                    <option value="INCOMPLETE">Jadwal perlu diperbaiki</option>
                  </select>
                  <select
                    value={selectedSubtestFilter}
                    onChange={(e) => setSelectedSubtestFilter(e.target.value)}
                    className="min-w-[145px] flex-1 basis-36 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="ALL">🌐 Semua Subtes</option>
                    {subtests.map((st) => (
                      <option key={st.id} value={st.name}>
                        Subtes: {st.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="min-w-[145px] flex-1 basis-36 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="newest">⏱️ Terbaru</option>
                    <option value="oldest">⏱️ Terlama</option>
                    <option value="title">🔤 Judul (A-Z)</option>
                  </select>
                </div>

              </div>
            </div>

            <h2 className="text-lg font-bold text-slate-800 flex items-center justify-between">
              <span>📋 Daftar Ujian Terdaftar ({filteredAndSortedExams.length})</span>
            </h2>

            
            {/* DAFTAR PAKET — layout responsif agar judul, deskripsi, dan tombol tidak saling berebut ruang */}
            {loading ? (
              <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
                Memuat daftar ujian...
              </p>
            ) : filteredAndSortedExams.length > 0 ? (
              <div className="grid grid-cols-1 gap-4">
                {filteredAndSortedExams.map((exam) => {
                  const examDescription = String(exam.description || '')
                  const descriptionExpanded = expandedDescriptionIds.includes(exam.id)
                  const hasLongDescription = examDescription.length > 150

                  return (
                    <article
                      key={exam.id}
                      className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition-shadow hover:shadow-md ${
                        exam.is_published
                          ? 'border-slate-200'
                          : 'border-amber-300 bg-amber-50/20'
                      }`}
                    >
                      <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_360px]">
                        {/* Informasi paket */}
                        <section className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="max-w-full break-words rounded-full bg-indigo-50 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide text-indigo-700">
                              {exam.subtest || 'Tanpa Subtes'}
                            </span>

                            <button
                              type="button"
                              onClick={() => handleTogglePublish(exam)}
                              className={`rounded-full border px-2.5 py-1 text-[10px] font-bold transition-colors ${
                                exam.is_published
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              }`}
                              title="Klik untuk mengubah status visibilitas siswa"
                            >
                              {exam.is_published ? '🟢 Tampil pada Siswa' : '🔴 Sembunyi dari Siswa'}
                            </button>

                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                              ⏱ {exam.duration_minutes || 15} menit
                            </span>

                            <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                              getExamScheduleStatus(exam) === 'OPEN' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' :
                              getExamScheduleStatus(exam) === 'UPCOMING' ? 'border-sky-200 bg-sky-50 text-sky-700' :
                              getExamScheduleStatus(exam) === 'CLOSED' || getExamScheduleStatus(exam) === 'INCOMPLETE' ? 'border-amber-200 bg-amber-50 text-amber-700' :
                              'border-slate-200 bg-slate-100 text-slate-600'
                            }`}>
                              {getExamScheduleLabel(exam)}
                            </span>
                          </div>

                          <h3 className="mt-3 break-words text-lg font-extrabold leading-snug text-slate-900 [overflow-wrap:anywhere]">
                            {exam.title || 'Paket tanpa judul'}
                          </h3>

                          <div className="mt-1.5">
                            <p className={`break-words text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere] ${
                              descriptionExpanded ? 'whitespace-pre-line' : 'line-clamp-2'
                            }`}>
                              {examDescription || 'Tidak ada deskripsi atau petunjuk.'}
                            </p>
                            {hasLongDescription && (
                              <button
                                type="button"
                                onClick={() => setExpandedDescriptionIds((current) =>
                                  descriptionExpanded
                                    ? current.filter((id) => id !== exam.id)
                                    : [...current, exam.id]
                                )}
                                className="mt-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800"
                              >
                                {descriptionExpanded ? 'Tutup deskripsi' : 'Baca deskripsi lengkap'}
                              </button>
                            )}
                          </div>

                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleEditClick(exam)}
                              className="inline-flex min-h-9 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100"
                            >
                              ✏️ Edit Paket
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingAuthorExamId(exam.id)
                                setQuickExamAuthorName(exam.author_display_name || exam.author?.full_name || '')
                              }}
                              className="inline-flex min-h-9 items-center justify-center rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-700"
                            >
                              ✍️ Edit Penulis
                            </button>
                          </div>

                          {editingAuthorExamId === exam.id && (
                            <div className="mt-3 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3">
                              <label className="block text-xs font-bold text-indigo-900">
                                Ubah nama penulis ujian
                              </label>
                              <input
                                type="text"
                                value={quickExamAuthorName}
                                onChange={(e) => setQuickExamAuthorName(e.target.value)}
                                placeholder="Masukkan nama penulis..."
                                className="w-full rounded-lg border border-indigo-200 bg-white p-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleQuickExamAuthorSave(exam.id)}
                                  className="min-h-9 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                                >
                                  💾 Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingAuthorExamId(null)
                                    setQuickExamAuthorName('')
                                  }}
                                  className="min-h-9 rounded-lg bg-white px-3 py-2 text-xs font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                          )}
                        </section>

                        {/* Aksi utama: grid pada layar kecil, panel rapi pada desktop */}
                        <aside className="min-w-0 border-t border-slate-100 pt-3 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
                          <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                            Aksi pengelolaan
                          </p>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
                            <Link
                              href={`/admin/exam/${exam.id}/results`}
                              className="flex min-h-10 items-center justify-center rounded-lg bg-emerald-600 px-2 py-2 text-center text-[11px] font-bold leading-tight text-white transition hover:bg-emerald-700"
                            >
                              📊 Rekap Nilai
                            </Link>
                            <Link
                              href={`/admin/exam/${exam.id}/monitor`}
                              className="flex min-h-10 items-center justify-center rounded-lg bg-sky-600 px-2 py-2 text-center text-[11px] font-bold leading-tight text-white transition hover:bg-sky-700"
                            >
                              👁️ Pengawasan Live
                            </Link>
                            <Link
                              href={`/admin/exam/${exam.id}`}
                              className="flex min-h-10 items-center justify-center rounded-lg bg-indigo-600 px-2 py-2 text-center text-[11px] font-bold leading-tight text-white transition hover:bg-indigo-700"
                            >
                              📝 Kelola Soal
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleDuplicateExam(exam)}
                              disabled={duplicatingExamId !== null}
                              className="flex min-h-10 items-center justify-center rounded-lg bg-violet-50 px-2 py-2 text-center text-[11px] font-bold leading-tight text-violet-700 transition hover:bg-violet-100 disabled:opacity-50"
                            >
                              {duplicatingExamId === exam.id ? 'Menyalin…' : '⧉ Duplikasi'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteExam(exam.id, exam.title)}
                              className="col-span-2 flex min-h-10 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-2 py-2 text-center text-[11px] font-bold leading-tight text-rose-700 transition hover:bg-rose-100 sm:col-span-1 lg:col-span-2"
                            >
                              🗑️ Hapus Paket
                            </button>
                          </div>
                        </aside>
                      </div>

                      {/* Ringkasan pengaturan paket */}
                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-[10px] font-semibold sm:px-5">
                        {exam.token || exam.token_code ? (
                          <span className="max-w-full break-words rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-mono text-amber-800">
                            🔑 Token: {exam.token || exam.token_code}
                          </span>
                        ) : (
                          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-emerald-700">
                            🔓 Tanpa Token
                          </span>
                        )}

                        {exam.start_time && exam.end_time ? (
                          <span className="max-w-full break-words rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-sky-800">
                            🗓️ {formatJakartaDateTime(exam.start_time)} – {formatJakartaDateTime(exam.end_time)} WIB
                          </span>
                        ) : exam.start_time || exam.end_time ? (
                          <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-amber-800">
                            ⚠️ Jadwal belum lengkap — edit paket
                          </span>
                        ) : (
                          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600">
                            ⚡ Tanpa jadwal
                          </span>
                        )}

                        {exam.shuffle_questions && (
                          <span className="rounded-lg border border-indigo-100 bg-indigo-50 px-2.5 py-1.5 text-indigo-700">🔀 Soal Diacak</span>
                        )}
                        {exam.shuffle_options && (
                          <span className="rounded-lg border border-indigo-100 bg-indigo-50 px-2.5 py-1.5 text-indigo-700">🔀 Opsi Diacak</span>
                        )}
                        {exam.show_results ? (
                          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-emerald-700">📊 Tampil Nilai</span>
                        ) : (
                          <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-rose-700">🚫 Nilai Disembunyikan</span>
                        )}
                        <span className="rounded-lg border border-purple-100 bg-purple-50 px-2.5 py-1.5 font-bold uppercase text-purple-700">
                          {exam.target_mode === 'PRACTICE_ONLY'
                            ? '🎮 Latihan Mandiri'
                            : exam.target_mode === 'EXAM_ONLY'
                            ? '🎯 Ujian Resmi'
                            : '🌐 CBT & Latihan'}
                        </span>
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Tidak ada modul / paket ujian pada kategori tab atau filter subtes ini.
              </div>
            )}
            {/* AKHIR PERBAIKAN DAFTAR UJIAN */}
          </div>
        </div>
      </main>

      {/* 📢 MODAL HIGH-TECH CMS PENGUMUMAN & MATERI */}
      {isCMSModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4 font-sans text-xs">
          <div className="bg-white rounded-2xl max-w-5xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] flex flex-col overflow-hidden">
            {/* HEAD MODAL */}
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center space-x-2">
                <span>📢</span>
                <span>CMS Pengumuman & Modul Materi Siswa</span>
              </h3>
              <button
                onClick={() => {
                  setIsCMSModalOpen(false)
                  resetAnnForm()
                  resetMatForm()
                }}
                className="text-slate-400 hover:text-slate-600 font-bold text-base"
                suppressHydrationWarning
              >
                ✕
              </button>
            </div>

            {/* TAB NAVIGASI MODAL */}
            <div className="flex space-x-2 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setCmsTab('announcement')}
                className={`flex-1 py-2 rounded-lg font-bold transition-all ${
                  cmsTab === 'announcement' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                📢 Pengumuman Sekolah ({announcements.length})
              </button>
              <button
                type="button"
                onClick={() => setCmsTab('material')}
                className={`flex-1 py-2 rounded-lg font-bold transition-all ${
                  cmsTab === 'material' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                📚 Link Materi & Modul ({materials.length})
              </button>
            </div>

            {/* KONTEN TAB 1: PENGUMUMAN */}
            {cmsTab === 'announcement' && (
              <div className="space-y-4 overflow-y-auto pr-1 flex-1">
                {/* FORM INPUT / EDIT PENGUMUMAN DENGAN DUAL VIEW */}
                <form onSubmit={handleSaveAnnouncement} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b pb-2">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-indigo-900 uppercase text-xs">
                        {editingAnnId ? '✏️ Edit Pengumuman' : '➕ Tambah Pengumuman Baru'}
                      </span>
                      {editingAnnId && (
                        <button
                          type="button"
                          onClick={resetAnnForm}
                          className="text-[10px] bg-rose-100 text-rose-700 px-2 py-0.5 rounded font-bold hover:bg-rose-200"
                        >
                          ✕ Batal Edit
                        </button>
                      )}
                    </div>

                    {/* SWITCHER VIEW MODE */}
                    <div className="flex items-center space-x-1 bg-white p-0.5 rounded-lg border">
                      <button
                        type="button"
                        onClick={() => setAnnViewMode('edit')}
                        className={`px-2.5 py-1 text-[10px] font-bold rounded ${
                          annViewMode === 'edit' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        ✏️ Editor
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnnViewMode('split')}
                        className={`px-2.5 py-1 text-[10px] font-bold rounded ${
                          annViewMode === 'split' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        🌓 Dual View
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnnViewMode('preview')}
                        className={`px-2.5 py-1 text-[10px] font-bold rounded ${
                          annViewMode === 'preview' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        👁️ Live Preview
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">JUDUL PENGUMUMAN</label>
                      <input
                        type="text"
                        required
                        placeholder="Misal: Ujian Sekolah Dimulai Tanggal 28 Oktober..."
                        value={annTitle}
                        onChange={(e) => setAnnTitle(e.target.value)}
                        className="w-full p-2.5 border border-slate-300 rounded-xl font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">KATEGORI</label>
                      <select
                        value={annCategory}
                        onChange={(e) => setAnnCategory(e.target.value)}
                        className="w-full p-2.5 border border-slate-300 rounded-xl font-bold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      >
                        <option value="Penting">Penting</option>
                        <option value="Informasi">Informasi</option>
                        <option value="Jadwal">Jadwal Ujian</option>
                        <option value="Instruksi">Instruksi Guru</option>
                      </select>
                    </div>
                  </div>

                  {/* TOOLBAR FORMATTING TEKS / FORMAT / TABEL / RUMUS */}
                  <div className="space-y-1">
                    <label className="block font-bold text-slate-700">KONTEN PENGUMUMAN & DESKRIPSI</label>

                    <div className="flex flex-wrap gap-1 p-1.5 bg-slate-200/80 rounded-xl border border-slate-300">
                      <button
                        type="button"
                        onClick={() => insertAnnText('**Teks Tebal**')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded font-bold text-[10px] text-slate-800"
                        title="Teks Tebal"
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAnnText('*Teks Miring*')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded italic font-bold text-[10px] text-slate-800"
                        title="Teks Miring"
                      >
                        I
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAnnText('<u>Teks Garis Bawah</u>')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded underline font-bold text-[10px] text-slate-800"
                        title="Garis Bawah"
                      >
                        U
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAnnText('~~Teks Coret~~')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded line-through font-bold text-[10px] text-slate-800"
                        title="Coret"
                      >
                        S
                      </button>

                      <div className="w-px h-4 bg-slate-300 mx-1 self-center" />

                      <button
                        type="button"
                        onClick={() => insertAnnText('\n<div align="center">\nTeks Rata Tengah\n</div>\n')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded font-bold text-[10px] text-slate-800"
                        title="Rata Tengah"
                      >
                        ↔ Tengah
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAnnText('\n<div align="right">\nTeks Rata Kanan\n</div>\n')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded font-bold text-[10px] text-slate-800"
                        title="Rata Kanan"
                      >
                        ➡️ Kanan
                      </button>

                      <div className="w-px h-4 bg-slate-300 mx-1 self-center" />

                      <button
                        type="button"
                        onClick={() => insertAnnText('\n| Judul 1 | Judul 2 |\n|---|---|\n| Baris 1 | Data 1 |\n')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded font-bold text-[10px] text-indigo-700"
                        title="Sisipkan Tabel"
                      >
                        📊 Tabel
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAnnText(' $\\frac{a}{b}$ ')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded font-bold text-[10px] text-purple-700"
                        title="Rumus Pecahan"
                      >
                        𝝅 Pecahan
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAnnText(' $\\sqrt{x}$ ')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded font-bold text-[10px] text-purple-700"
                        title="Rumus Akar"
                      >
                        √ Akar
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAnnText('\n![Gambar](https://url-gambar.com/foto.jpg)\n')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded font-bold text-[10px] text-emerald-700"
                        title="Sisipkan Gambar"
                      >
                        🖼️ Gambar
                      </button>
                    </div>
                  </div>

                  {/* AREA PENULISAN & LIVE PREVIEW DUAL VIEW */}
                  {annViewMode === 'edit' && (
                    <textarea
                      rows={6}
                      required
                      placeholder="Tuliskan isi pengumuman lengkap di sini..."
                      value={annContent}
                      onChange={(e) => setAnnContent(e.target.value)}
                      className="w-full p-3 border border-slate-300 rounded-xl font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 shadow-inner"
                    />
                  )}

                  {annViewMode === 'preview' && (
                    <div className="p-4 bg-white border border-slate-300 rounded-xl min-h-[140px] text-slate-900">
                      <span className="text-[10px] font-bold text-indigo-600 uppercase block border-b pb-1 mb-2">
                        👁️ Live Preview Tampilan Siswa:
                      </span>
                      <MathRenderer content={annContent || '*Belum ada isi pengumuman...*'} />
                    </div>
                  )}

                  {annViewMode === 'split' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <textarea
                        rows={6}
                        required
                        placeholder="Tuliskan isi pengumuman lengkap di sini..."
                        value={annContent}
                        onChange={(e) => setAnnContent(e.target.value)}
                        className="w-full p-3 border border-slate-300 rounded-xl font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 shadow-inner"
                      />
                      <div className="p-3 bg-white border border-slate-300 rounded-xl min-h-[140px] max-h-[180px] overflow-y-auto text-slate-900">
                        <span className="text-[10px] font-bold text-indigo-600 uppercase block border-b pb-1 mb-2">
                          👁️ Live Preview Tampilan Siswa:
                        </span>
                        <MathRenderer content={annContent || '*Belum ada isi pengumuman...*'} />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    className={`w-full py-2.5 text-white font-bold rounded-xl transition-colors shadow-sm ${
                      editingAnnId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-indigo-700'
                    }`}
                  >
                    {editingAnnId ? '💾 Perbarui Pengumuman' : '+ Simpan Pengumuman'}
                  </button>
                </form>

                {/* DAFTAR PENGUMUMAN DENGAN TOMBOL EDIT & HAPUS */}
                <div className="space-y-2 pt-2 border-t">
                  <span className="font-bold text-slate-500 uppercase text-[10px] block">
                    Daftar Pengumuman Sekolah ({announcements.length}):
                  </span>

                  {announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className={`p-3 rounded-xl border flex justify-between items-start gap-3 transition-colors ${
                        editingAnnId === ann.id ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-400' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center space-x-2">
                          <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 text-[9px] font-bold rounded uppercase">
                            📌 {ann.category || 'Penting'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {new Date(ann.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                          </span>
                        </div>
                        <h4 className="font-bold text-slate-800 text-xs">{ann.title}</h4>
                        <div className="text-[11px] text-slate-600 line-clamp-2">
                          <MathRenderer content={ann.content} />
                        </div>
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditAnnClick(ann)}
                          className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] rounded transition-colors"
                        >
                          ✏️ Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnouncement(ann.id)}
                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] rounded transition-colors"
                        >
                          🗑️ Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* KONTEN TAB 2: MATERI */}
            {cmsTab === 'material' && (
              <div className="space-y-4 overflow-y-auto pr-1 flex-1">
                {/* FORM INPUT / EDIT MATERI DENGAN DUAL VIEW */}
                <form onSubmit={handleSaveMaterial} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b pb-2">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-indigo-900 uppercase text-xs">
                        {editingMatId ? '✏️ Edit Link Materi' : '➕ Tambah Link Materi Baru'}
                      </span>
                      {editingMatId && (
                        <button
                          type="button"
                          onClick={resetMatForm}
                          className="text-[10px] bg-rose-100 text-rose-700 px-2 py-0.5 rounded font-bold hover:bg-rose-200"
                        >
                          ✕ Batal Edit
                        </button>
                      )}
                    </div>

                    {/* SWITCHER VIEW MODE */}
                    <div className="flex items-center space-x-1 bg-white p-0.5 rounded-lg border">
                      <button
                        type="button"
                        onClick={() => setMatViewMode('edit')}
                        className={`px-2.5 py-1 text-[10px] font-bold rounded ${
                          matViewMode === 'edit' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        ✏️ Editor
                      </button>
                      <button
                        type="button"
                        onClick={() => setMatViewMode('split')}
                        className={`px-2.5 py-1 text-[10px] font-bold rounded ${
                          matViewMode === 'split' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        🌓 Dual View
                      </button>
                      <button
                        type="button"
                        onClick={() => setMatViewMode('preview')}
                        className={`px-2.5 py-1 text-[10px] font-bold rounded ${
                          matViewMode === 'preview' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        👁️ Live Preview
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">JUDUL MATERI / MODUL</label>
                      <input
                        type="text"
                        required
                        placeholder="Misal: Modul Belajar Matematika Sesi 1 (PDF)..."
                        value={matTitle}
                        onChange={(e) => setMatTitle(e.target.value)}
                        className="w-full p-2.5 border border-slate-300 rounded-xl font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">SUBJEK / TOPIK</label>
                      <input
                        type="text"
                        placeholder="Misal: Matematika"
                        value={matSubject}
                        onChange={(e) => setMatSubject(e.target.value)}
                        className="w-full p-2.5 border border-slate-300 rounded-xl font-bold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      NAMA PENULIS TAMPILAN (ALIAS)
                    </label>
                    <input
                      type="text"
                      placeholder="Kosongkan untuk menggunakan nama lengkap akun"
                      value={matAuthorDisplayName}
                      onChange={(e) => setMatAuthorDisplayName(e.target.value)}
                      className="w-full p-2.5 border border-slate-300 rounded-xl font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    <p className="text-xs text-slate-500 mt-1">
                      Contoh: Hasan Askari, Tim Penyusun, atau Guru Kelas 2.
                      Jika kosong, nama lengkap akun akan digunakan.
                    </p>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">URL / LINK MATERI (GOOGLE DRIVE / PDF / YOUTUBE)</label>
                    <input
                      type="text"
                      required
                      placeholder="https://drive.google.com/file/d/..."
                      value={matUrl}
                      onChange={(e) => setMatUrl(e.target.value)}
                      className="w-full p-2.5 border border-slate-300 rounded-xl font-mono text-xs bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  {/* TOOLBAR FORMATTING DESKRIPSI MATERI */}
                  <div className="space-y-1">
                    <label className="block font-bold text-slate-700">DESKRIPSI RINGKAS MATERI</label>
                    <div className="flex flex-wrap gap-1 p-1.5 bg-slate-200/80 rounded-xl border border-slate-300">
                      <button
                        type="button"
                        onClick={() => insertMatText('**Teks Tebal**')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded font-bold text-[10px] text-slate-800"
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onClick={() => insertMatText('*Teks Miring*')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded italic font-bold text-[10px] text-slate-800"
                      >
                        I
                      </button>
                      <button
                        type="button"
                        onClick={() => insertMatText(' $\\frac{a}{b}$ ')}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 border rounded font-bold text-[10px] text-purple-700"
                      >
                        𝝅 Pecahan
                      </button>
                    </div>
                  </div>

                  {/* AREA PENULISAN & LIVE PREVIEW DUAL VIEW */}
                  {matViewMode === 'edit' && (
                    <textarea
                      rows={3}
                      placeholder="Tuliskan deskripsi materi untuk siswa..."
                      value={matDesc}
                      onChange={(e) => setMatDesc(e.target.value)}
                      className="w-full p-3 border border-slate-300 rounded-xl font-medium bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 shadow-inner"
                    />
                  )}

                  {matViewMode === 'preview' && (
                    <div className="p-3 bg-white border border-slate-300 rounded-xl min-h-[80px] text-slate-900">
                      <span className="text-[10px] font-bold text-indigo-600 uppercase block border-b pb-1 mb-1">
                        👁️ Live Preview Deskripsi:
                      </span>
                      <MathRenderer content={matDesc || '*Belum ada deskripsi...*'} />
                    </div>
                  )}

                  {matViewMode === 'split' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <textarea
                        rows={3}
                        placeholder="Tuliskan deskripsi materi untuk siswa..."
                        value={matDesc}
                        onChange={(e) => setMatDesc(e.target.value)}
                        className="w-full p-3 border border-slate-300 rounded-xl font-medium bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 shadow-inner"
                      />
                      <div className="p-3 bg-white border border-slate-300 rounded-xl min-h-[80px] max-h-[120px] overflow-y-auto text-slate-900">
                        <span className="text-[10px] font-bold text-indigo-600 uppercase block border-b pb-1 mb-1">
                          👁️ Live Preview Deskripsi:
                        </span>
                        <MathRenderer content={matDesc || '*Belum ada deskripsi...*'} />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    className={`w-full py-2.5 text-white font-bold rounded-xl transition-colors shadow-sm ${
                      editingMatId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-indigo-700'
                    }`}
                  >
                    {editingMatId ? '💾 Perbarui Modul Materi' : '+ Simpan Link Materi'}
                  </button>
                </form>

                {/* DAFTAR MATERI DENGAN TOMBOL EDIT & HAPUS */}
                <div className="space-y-2 pt-2 border-t">
                  <span className="font-bold text-slate-500 uppercase text-[10px] block">
                    Daftar Materi & Modul Belajar ({materials.length}):
                  </span>

                  {materials.map((mat) => (
                    <div
                      key={mat.id}
                      className={`p-3 rounded-xl border flex justify-between items-start gap-3 transition-colors ${
                        editingMatId === mat.id ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-400' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="space-y-1 flex-1">
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-bold rounded uppercase inline-block">
                          📖 {mat.subject || 'Umum'}
                        </span>
                        <h4 className="font-bold text-slate-800 text-xs">{mat.title}</h4>
                        <p className="text-[10px] text-slate-400 font-mono truncate max-w-xs">{mat.file_url}</p>
                        <div className="text-[11px] text-slate-600 line-clamp-1">
                          <MathRenderer content={mat.description || '-'} />
                        </div>
                        {editingAuthorMatId === mat.id && (
                          <div className="mt-2 p-2 rounded-lg bg-indigo-50 border border-indigo-200 space-y-2">
                            <label className="block text-[10px] font-bold text-indigo-800">
                              UBAH NAMA PENULIS
                            </label>
                        
                            <input
                              type="text"
                              value={quickAuthorName}
                              onChange={(e) => setQuickAuthorName(e.target.value)}
                              placeholder="Masukkan nama penulis..."
                              className="w-full p-2 border border-indigo-200 rounded-lg text-xs text-slate-900 bg-white"
                            />
                        
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleQuickAuthorSave(mat.id)}
                                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold rounded-lg"
                              >
                                💾 Simpan
                              </button>
                        
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAuthorMatId(null)
                                  setQuickAuthorName('')
                                }}
                                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-bold rounded-lg"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditMatClick(mat)}
                          className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] rounded transition-colors"
                        >
                          ✏️ Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAuthorMatId(mat.id)
                            setQuickAuthorName(mat.author_display_name || mat.author?.full_name || '')
                          }}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] rounded transition-colors"
                        >
                          ✍️ Edit Penulis
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMaterial(mat.id)}
                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] rounded transition-colors"
                        >
                          🗑️ Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 border-t text-right">
              <button
                type="button"
                onClick={() => {
                  setIsCMSModalOpen(false)
                  resetAnnForm()
                  resetMatForm()
                }}
                className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl transition-colors"
                suppressHydrationWarning
              >
                Tutup Modal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PENGATURAN URUTAN JENIS SOAL CBT GLOBAL */}
      {isQuestionTypeOrderModalOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-800">↕️ Atur Urutan Jenis Soal</h3>
                <p className="mt-1 text-xs text-slate-500">Urutan ini berlaku untuk semua paket CBT. Jenis yang belum tersedia akan ditambahkan otomatis di bagian bawah.</p>
              </div>
              <button type="button" onClick={() => setIsQuestionTypeOrderModalOpen(false)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>

            {loadingQuestionTypeOrder ? (
              <p className="py-8 text-center text-sm text-slate-500">Memuat jenis soal…</p>
            ) : questionTypeOrderDraft.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">Belum ada jenis soal CBT yang dapat diatur.</p>
            ) : (
              <div className="max-h-[55vh] overflow-y-auto space-y-2">
                {questionTypeOrderDraft.map((type, index) => (
                  <div key={type} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <span className="w-7 text-center text-sm font-bold text-slate-500">{index + 1}.</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800">{getQuestionTypeLabel(type)}</p>
                      <p className="text-[10px] text-slate-400 font-mono">{type}</p>
                    </div>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => moveQuestionTypeDraft(index, 'up')} disabled={index === 0} title="Naik" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 disabled:opacity-30">↑</button>
                      <button type="button" onClick={() => moveQuestionTypeDraft(index, 'down')} disabled={index === questionTypeOrderDraft.length - 1} title="Turun" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 disabled:opacity-30">↓</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 border-t pt-3">
              <button type="button" onClick={() => setIsQuestionTypeOrderModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600">Batal</button>
              <button type="button" onClick={saveQuestionTypeOrder} disabled={loadingQuestionTypeOrder || savingQuestionTypeOrder || questionTypeOrderDraft.length === 0} className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50">{savingQuestionTypeOrder ? 'Menyimpan…' : 'Simpan Urutan'}</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KELOLA MASTER SUBTES */}
      {isSubtestModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 font-sans text-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-base font-bold text-slate-800">
                ⚙️ Kelola Pilihan Dropdown Subtes
              </h3>
              <button
                onClick={() => setIsSubtestModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-sm"
                suppressHydrationWarning
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddSubtest} className="flex space-x-2">
              <input
                type="text"
                required
                placeholder="Nama Subtes Baru (cth: BIOLOGI)"
                value={newSubtestName}
                onChange={(e) => setNewSubtestName(e.target.value)}
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs uppercase font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                suppressHydrationWarning
              />
              <button
                type="submit"
                className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors shrink-0"
                suppressHydrationWarning
              >
                + Tambah
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {subtests.map((st) => (
                <div
                  key={st.id}
                  className="flex justify-between items-center p-2.5 bg-slate-50 border rounded-lg text-xs"
                >
                  {editingSubtestId === st.id ? (
                    <div className="flex items-center space-x-1 flex-1 mr-2">
                      <input
                        type="text"
                        value={editingSubtestName}
                        onChange={(e) => setEditingSubtestName(e.target.value)}
                        className="px-2 py-1 border rounded text-xs uppercase font-bold flex-1 bg-white text-slate-900"
                        suppressHydrationWarning
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateSubtest(st.id)}
                        className="px-2 py-1 bg-emerald-600 text-white font-bold rounded"
                        suppressHydrationWarning
                      >
                        ✓
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSubtestId(null)}
                        className="px-2 py-1 bg-slate-200 text-slate-700 font-bold rounded"
                        suppressHydrationWarning
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="font-bold text-slate-800">{st.name}</span>
                      <div className="flex space-x-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubtestId(st.id)
                            setEditingSubtestName(st.name)
                          }}
                          className="px-2 py-1 bg-amber-50 text-amber-700 border border-amber-200 font-bold rounded"
                          suppressHydrationWarning
                        >
                          ✏️ Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubtest(st.id, st.name)}
                          className="px-2 py-1 bg-red-50 text-red-600 font-bold rounded"
                          suppressHydrationWarning
                        >
                          Hapus
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2 border-t text-right">
              <button
                type="button"
                onClick={() => setIsSubtestModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
                suppressHydrationWarning
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function BankSoalManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans">
          <p className="text-slate-600 font-medium">Memuat dashboard admin...</p>
        </div>
      }
    >
      <BankSoalManagementContent />
    </Suspense>
  )
}
