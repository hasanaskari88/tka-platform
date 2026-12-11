
'use client'

import { useEffect, useRef, useState, Suspense } from 'react'
import confetti from 'canvas-confetti'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import MathRenderer from '@/components/MathRenderer'
import Link from 'next/link'
import MazeGameEngine from '@/components/games/MazeGameEngine'
import MazeGameV2Engine from '@/components/games/MazeGameV2Engine'
import { getMazeV2LevelNumber } from '@/lib/games/maze-v2-levels'
import FlashcardEngine from '@/components/games/FlashcardEngine'

function normalizeKey(value: any): string {
  return String(value ?? '').trim().toUpperCase()
}

function normalizeTruth(value: any): string | null {
  const normalized = String(value ?? '').trim().toLowerCase()

  if (['benar', 'true', '1', 'b'].includes(normalized)) return 'benar'
  if (['salah', 'false', '0', 's'].includes(normalized)) return 'salah'

  return null
}

function parseComplexAnswer(value: any): string[] {
  let parsed = value

  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed)
    } catch {
      parsed = parsed.split(',')
    }
  }

  if (!Array.isArray(parsed)) return []

  return [...new Set(parsed.map(normalizeKey).filter(Boolean))].sort()
}

function parseMatrixAnswer(value: any): Record<string, string> {
  let parsed = value

  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed)
    } catch {
      return {}
    }
  }

  const result: Record<string, string> = {}

  if (Array.isArray(parsed)) {
    parsed.forEach((item, index) => {
      const normalized = normalizeTruth(item)
      if (normalized) result[String(index)] = normalized
    })
    return result
  }

  if (parsed && typeof parsed === 'object') {
    Object.entries(parsed).forEach(([key, item]) => {
      const normalized = normalizeTruth(item)
      if (normalized) result[String(key)] = normalized
    })
  }

  return result
}

function getMatrixOptionKey(item: any, index: number): string {
  if (
    item &&
    typeof item === 'object' &&
    item.id !== undefined &&
    item.id !== null
  ) {
    return String(item.id)
  }

  return String(item?._practiceKey ?? index)
}

function shuffleArray<T>(items: T[]): T[] {
  const shuffled = [...items]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

function PracticeContent() {
  const params = useParams()
  const examId = params?.id as string
  const router = useRouter()

  const [exam, setExam] = useState<any>(null)
  const [questions, setQuestions] = useState<any[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [skippedQuestionIds, setSkippedQuestionIds] = useState<string[]>([])
  const [isReviewingSkipped, setIsReviewingSkipped] = useState(false)
  const [reviewIndex, setReviewIndex] = useState(0)

  const [userAnswer, setUserAnswer] = useState<any>(null)
  const [isAnswered, setIsAnswered] = useState(false)
  const [isChecking, setIsChecking] = useState(false)
  const [isCorrect, setIsCorrect] = useState(false)

  const [totalXpEarned, setTotalXpEarned] = useState(0)
  const [streakCount, setStreakCount] = useState(0)
  const [answeredCount, setAnsweredCount] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)

  const [loading, setLoading] = useState(true)
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [isFinishing, setIsFinishing] = useState(false)
  const [finishSummary, setFinishSummary] = useState<any>(null)
  const [configurationError, setConfigurationError] = useState('')
  const [fontSize, setFontSize] = useState<'small' | 'normal' | 'large'>('normal')
  const [autoNextQuestion, setAutoNextQuestion] = useState(false)
  const [isSavingAndExit, setIsSavingAndExit] = useState(false)

  const finishStartedRef = useRef(false)
  const answeredQuestionIdsRef = useRef<Set<string>>(new Set())
  const answerSyncQueueRef = useRef<Promise<void>>(Promise.resolve())
  const answerSyncErrorRef = useRef(false)
  const startAttemptPromiseRef = useRef<{
  examId: string;
  promise: Promise<{
    attemptId: string | null;
    error: unknown;
  }>;
} | null>(null);

  const checkAndUnlockBadges = async (
    currentXp: number,
    currentStreak: number
  ) => {
    const supabase = createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) return

    const { data: profile } = await supabase
      .from('profiles')
      .select('badges')
      .eq('id', user.id)
      .single()

    const userBadges: string[] = Array.isArray(profile?.badges)
      ? profile.badges
      : []

    const newlyUnlocked: string[] = []

    if (!userBadges.includes('Langkah Pertama') && currentXp >= 10) {
      newlyUnlocked.push('Langkah Pertama')
    }

    if (!userBadges.includes('Raja Combo') && currentStreak >= 3) {
      newlyUnlocked.push('Raja Combo')
    }

    if (!userBadges.includes('Bintang Getasan') && currentXp >= 100) {
      newlyUnlocked.push('Bintang Getasan')
    }

    if (newlyUnlocked.length > 0) {
      await supabase
        .from('profiles')
        .update({ badges: [...userBadges, ...newlyUnlocked] })
        .eq('id', user.id)

      alert(`🎉 Kamu membuka lencana: ${newlyUnlocked.join(', ')}!`)
    }
  }

  useEffect(() => {
    let active = true

    async function loadQuestions() {
      if (!examId) return

      const supabase = createClient()

      const { data: examData, error: examError } = await supabase
        .from('exams')
        .select('*')
        .eq('id', examId)
        .single()

      if (examError || !examData) {
        alert('Modul latihan tidak ditemukan!')
        router.push('/practice')
        return
      }

      if (examData.show_results === false || examData.target_mode === 'EXAM_ONLY') {
        alert('Paket ini khusus untuk Ujian CBT dan tidak tersedia di halaman Latihan.')
        router.replace('/practice')
        return
      }

      let questionData: any[] | null = null
      let learningPayload: any = null
      let questionError: Error | null = null

      try {
        // Soal dan kunci Latihan dimuat sekali di awal agar pemeriksaan jawaban lokal instan.
        const response = await fetch('/api/practice/learning-content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          cache: 'no-store',
          body: JSON.stringify({
            examId,
            attemptId: new URLSearchParams(window.location.search).get('attemptId') || undefined,
          }),
        })
        const payload = await response.json().catch(() => ({}))
        learningPayload = payload
        if (!response.ok) {
          questionError = new Error(payload.error || 'Gagal memuat materi latihan.')
        } else {
          questionData = Array.isArray(payload.questions) ? payload.questions : []
        }
      } catch (error) {
        questionError = error instanceof Error ? error : new Error('Gagal memuat materi latihan.')
      }

      if (questionError) {
        console.error('Gagal memuat soal latihan:', questionError)
        alert('Gagal memuat soal latihan.')
        router.push('/practice')
        return
      }

      const rawQuestions = questionData || []
      const loadedQuestions =
        examData.activity_type === 'MAZE_GAME_V2'
          ? [...rawQuestions].sort((a: any, b: any) =>
              getMazeV2LevelNumber(a) - getMazeV2LevelNumber(b)
            )
          : examData.activity_type === 'MAZE_GAME' || examData.activity_type === 'FLASHCARD'
            ? [...rawQuestions].sort((a: any, b: any) =>
                Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || String(a.created_at || '').localeCompare(String(b.created_at || ''))
              )
          : (() => {
              const typeOrder = ['multiple_choice', 'complex_multiple_choice', 'true_false_matrix']
              return typeOrder.flatMap((type) => {
                const group = rawQuestions
                  .filter((question: any) => (question.question_type || 'multiple_choice') === type)
                  .map((question: any) => {
                    if (type === 'true_false_matrix') {
                      const rows = Array.isArray(question.options) ? question.options : []
                      return {
                        ...question,
                        options: shuffleArray(rows.map((item: any, index: number) =>
                          item && typeof item === 'object'
                            ? { ...item, _practiceKey: String(item.id ?? index) }
                            : { text: String(item ?? ''), _practiceKey: String(index) }
                        )),
                      }
                    }

                    const options = Array.isArray(question.options) ? question.options : []
                    return {
                      ...question,
                      options: shuffleArray(options.map((option: any, index: number) => {
                        const originalKey = String(option?.key ?? String.fromCharCode(65 + index))
                        return typeof option === 'string'
                          ? { key: originalKey, text: option }
                          : { ...option, key: originalKey }
                      })),
                    }
                  })
                return shuffleArray(group)
              })
            })()

      if (!active) return

      setExam(examData)
      setQuestions(loadedQuestions)

      if (
        examData.activity_type !== 'MAZE_GAME' &&
        examData.activity_type !== 'MAZE_GAME_V2' &&
        examData.activity_type !== 'FLASHCARD'
      ) {
        if (loadedQuestions.length === 0) {
          setConfigurationError('Modul ini belum memiliki soal PG, PG Kompleks, atau Matriks Benar/Salah untuk latihan otomatis.')
          setLoading(false)
          return
        }

        const savedAttempt = learningPayload?.attempt
        const savedAnswers: any[] = Array.isArray(learningPayload?.answers)
          ? learningPayload.answers
          : []

        if (savedAttempt?.id) {
          const answeredRows = savedAnswers.filter((row) => row.is_correct !== null)
          const skippedRows = savedAnswers.filter((row) => row.is_correct === null)
          const answeredIds = new Set(answeredRows.map((row) => String(row.question_id)))
          const skippedIds = skippedRows.map((row) => String(row.question_id))
          const latestRow = savedAnswers[savedAnswers.length - 1]

          setAttemptId(savedAttempt.id)
          answeredQuestionIdsRef.current = answeredIds
          setAnsweredCount(answeredRows.length)
          setCorrectCount(answeredRows.filter((row) => row.is_correct === true).length)
          setTotalXpEarned(answeredRows.reduce((total, row) => total + Number(row.xp_earned || 0), 0))
          setStreakCount(Number(latestRow?.streak_count || 0))
          setSkippedQuestionIds(skippedIds)

          const nextUnvisitedIndex = loadedQuestions.findIndex((question) =>
            !answeredIds.has(String(question.id)) && !skippedIds.includes(String(question.id))
          )

          if (nextUnvisitedIndex >= 0) {
            setCurrentIndex(nextUnvisitedIndex)
          } else if (skippedIds.length > 0) {
            setIsReviewingSkipped(true)
            setReviewIndex(0)
          } else if (answeredRows.length > 0) {
            const lastAnswered = answeredRows[answeredRows.length - 1]
            const lastIndex = loadedQuestions.findIndex((question) => String(question.id) === String(lastAnswered.question_id))
            setCurrentIndex(Math.max(0, lastIndex))
            setUserAnswer(lastAnswered.user_answer)
            setIsAnswered(true)
            setIsCorrect(lastAnswered.is_correct === true)
          }
        } else {
          if (
            !startAttemptPromiseRef.current ||
            startAttemptPromiseRef.current.examId !== examId
          ) {
            const promise = Promise.resolve(
              supabase.rpc('start_practice_attempt', { p_exam_id: examId })
            )
              .then(({ data, error }) => ({
                attemptId: typeof data === 'string' ? data : data?.attempt_id ?? data?.id ?? null,
                error,
              }))
              .catch((error: unknown) => ({ attemptId: null, error }))

            startAttemptPromiseRef.current = { examId, promise }
          }

          const startResult = await startAttemptPromiseRef.current.promise
          if (startResult.error || !startResult.attemptId) {
            console.error('Gagal memulai practice attempt:', startResult.error)
            if (active) {
              setConfigurationError('Sesi latihan gagal dimulai. Silakan muat ulang halaman.')
              setLoading(false)
            }
            return
          }
          if (active) setAttemptId(startResult.attemptId)
        }
}
      if (active) setLoading(false)
    }

    loadQuestions()

    return () => {
      active = false
    }
  }, [examId, router])

  const currentQuestion = isReviewingSkipped
  ? questions.find((question) => question.id === skippedQuestionIds[reviewIndex])
  : questions[currentIndex]

const qType = currentQuestion?.question_type || 'multiple_choice'
  const questionPalettes = [
    { card: 'border-sky-200 bg-sky-100/80', option: 'border-sky-200 bg-sky-50/85 hover:border-sky-400 hover:bg-sky-100', accent: 'from-sky-400 to-blue-500' },
    { card: 'border-violet-200 bg-violet-100/80', option: 'border-violet-200 bg-violet-50/85 hover:border-violet-400 hover:bg-violet-100', accent: 'from-violet-400 to-fuchsia-500' },
    { card: 'border-amber-200 bg-amber-100/80', option: 'border-amber-200 bg-amber-50/85 hover:border-amber-400 hover:bg-amber-100', accent: 'from-amber-400 to-orange-500' },
    { card: 'border-emerald-200 bg-emerald-100/80', option: 'border-emerald-200 bg-emerald-50/85 hover:border-emerald-400 hover:bg-emerald-100', accent: 'from-emerald-400 to-teal-500' },
  ]
  const activePalette = questionPalettes[currentIndex % questionPalettes.length]
  const practiceFontSize = fontSize === 'small' ? 14 : fontSize === 'large' ? 19 : 16
  // Pilihan PG hanya dibuat dua kolom jika setiap opsi benar-benar singkat.
  // Opsi panjang tetap satu kolom agar mudah dibaca tanpa menyempitkan teks.
  const plainTextLength = (value: any) =>
    String(value ?? '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\\[a-zA-Z]+/g, ' ')
      .replace(/[\${}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim().length

  const multipleChoiceOptions = Array.isArray(currentQuestion?.options)
    ? currentQuestion.options
    : []

  const useCompactOptionGrid =
    qType === 'multiple_choice' &&
    multipleChoiceOptions.length >= 3 &&
    multipleChoiceOptions.length <= 4 &&
    multipleChoiceOptions.every((option: any) => {
      const value = typeof option === 'string'
        ? option
        : option?.text ?? option?.title ?? ''
      return plainTextLength(value) <= 85
    })

  const evaluatePracticeAnswer = (question: any, answer: any): boolean => {
    const type = question?.question_type || 'multiple_choice'

    if (type === 'multiple_choice') {
      const expected = normalizeKey(question.correct_option ?? question.correct_answer)
      return Boolean(expected) && normalizeKey(answer) === expected
    }

    if (type === 'complex_multiple_choice') {
      const expected = parseComplexAnswer(question.correct_answers ?? question.correct_option ?? question.correct_answer)
      const actual = parseComplexAnswer(answer)
      return expected.length > 0 &&
        expected.length === actual.length &&
        expected.every((key, index) => key === actual[index])
    }

    if (type === 'true_false_matrix') {
      const expected = parseMatrixAnswer(question.correct_answers ?? question.correct_answer)
      const actual = parseMatrixAnswer(answer)
      const optionCount = Array.isArray(question.options) ? question.options.length : 0
      const expectedKeys = Object.keys(expected)
      return optionCount > 0 &&
        expectedKeys.length === optionCount &&
        expectedKeys.every((key) => actual[key] === expected[key])
    }

    return false
  }

  const submitPracticeAnswer = (answer: any) => {
    const question = currentQuestion
    const currentAttemptId = attemptId
    if (
      isAnswered ||
      isChecking ||
      !question?.id ||
      !currentAttemptId ||
      answeredQuestionIdsRef.current.has(question.id)
    ) return

    const isUserRight = evaluatePracticeAnswer(question, answer)
    const type = question.question_type || 'multiple_choice'
    const nextStreak = isUserRight ? streakCount + 1 : 0
    const streakBonus = isUserRight
      ? nextStreak >= 10 ? 10 : nextStreak >= 6 ? 8 : nextStreak >= 4 ? 5 : nextStreak >= 2 ? 2 : 0
      : 0
    const earnedXp = isUserRight ? (type === 'multiple_choice' ? 10 : 15) + streakBonus : 0

    // Kunci sudah tersedia di memori; tampilkan hasil tanpa menunggu jaringan.
    answeredQuestionIdsRef.current.add(question.id)
    setUserAnswer(answer)
    setIsAnswered(true)
    setIsChecking(false)
    setIsCorrect(isUserRight)
    setAnsweredCount((value) => value + 1)
    setCorrectCount((value) => value + (isUserRight ? 1 : 0))
    setStreakCount(nextStreak)
    setTotalXpEarned((value) => value + earnedXp)
    setConfigurationError('')

    if (isUserRight) {
      confetti({
        particleCount: 90,
        spread: 78,
        startVelocity: 34,
        origin: { y: 0.62 },
        disableForReducedMotion: true,
      })
      confetti({
        particleCount: 35,
        angle: 60,
        spread: 55,
        origin: { x: 0, y: 0.68 },
        disableForReducedMotion: true,
      })
      confetti({
        particleCount: 35,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.68 },
        disableForReducedMotion: true,
      })
      checkAndUnlockBadges(totalXpEarned + earnedXp, nextStreak)
    }

    // Penyimpanan server tetap berjalan berurutan di belakang layar.
    answerSyncQueueRef.current = answerSyncQueueRef.current.then(async () => {
      const response = await fetch('/api/practice/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          attemptId: currentAttemptId,
          questionId: question.id,
          answer,
          action: 'answer',
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Jawaban belum berhasil disimpan.')

      // Sinkronkan angka kumulatif dari server tanpa mengubah feedback soal yang sedang tampil.
      setAnsweredCount(Number(payload.answered_count ?? 0))
      setCorrectCount(Number(payload.correct_count ?? 0))
      setTotalXpEarned(Number(payload.total_xp ?? 0))
    }).catch((error) => {
      console.error('Gagal menyinkronkan jawaban latihan:', error)
      answerSyncErrorRef.current = true
      setConfigurationError('Jawaban sudah dinilai. Penyimpanan sedang bermasalah; periksa koneksi sebelum mengakhiri latihan.')
    })
  }

  const handleSingleChoiceSelect = (selectedOptKey: string) => {
    void submitPracticeAnswer(selectedOptKey)
  }

  const handleToggleComplexChoice = (optKey: string) => {
    if (isAnswered || isChecking) return

    const currentList: string[] = Array.isArray(userAnswer)
      ? userAnswer
      : []

    if (currentList.includes(optKey)) {
      setUserAnswer(currentList.filter((key: string) => key !== optKey))
    } else {
      setUserAnswer([...currentList, optKey])
    }
  }

  const handleCheckComplexAnswer = () => {
    void submitPracticeAnswer(Array.isArray(userAnswer) ? userAnswer : [])
  }

  const handleSelectMatrixRow = (optionKey: string, value: string) => {
  if (isAnswered || isChecking) return

  const currentMatrix =
    userAnswer && typeof userAnswer === 'object'
      ? { ...userAnswer }
      : {}

  currentMatrix[optionKey] = value
  setUserAnswer(currentMatrix)
}

const handleCheckMatrixAnswer = () => {
  void submitPracticeAnswer(
    userAnswer && typeof userAnswer === 'object' ? userAnswer : {}
  )
}

  const handleNextQuestion = () => {
    if (isReviewingSkipped) {
      if (!currentQuestion?.id) return
      setSkippedQuestionIds((previous) => previous.filter((id) => id !== currentQuestion.id))
      setReviewIndex(0)
    } else {
      const skippedSet = new Set(skippedQuestionIds)
      const isPending = (question: any) =>
        !answeredQuestionIdsRef.current.has(String(question.id)) && !skippedSet.has(String(question.id))
      const nextIndex = questions.findIndex((question, index) => index > currentIndex && isPending(question))
      const wrappedIndex = nextIndex < 0
        ? questions.findIndex((question, index) => index <= currentIndex && isPending(question))
        : -1

      if (nextIndex >= 0) setCurrentIndex(nextIndex)
      else if (wrappedIndex >= 0) setCurrentIndex(wrappedIndex)
      else if (skippedQuestionIds.length > 0) {
        setIsReviewingSkipped(true)
        setReviewIndex(0)
      } else return
    }

    setIsAnswered(false)
    setIsChecking(false)
    setUserAnswer(null)
    setIsCorrect(false)
    setConfigurationError('')
  }

  useEffect(() => {
    if (!autoNextQuestion || !isAnswered) return

    const skippedSet = new Set(skippedQuestionIds)
    const hasUnvisitedQuestion = questions.some((question) =>
      !answeredQuestionIdsRef.current.has(String(question.id)) && !skippedSet.has(String(question.id))
    )
    const hasNextQuestion = isReviewingSkipped
      ? skippedQuestionIds.length > 1
      : hasUnvisitedQuestion || skippedQuestionIds.length > 0

    if (!hasNextQuestion) return

    // Beri waktu singkat agar reaksi benar/salah dan XP terlihat sebelum soal berikutnya.
    const timer = window.setTimeout(() => handleNextQuestion(), 900)
    return () => window.clearTimeout(timer)
    // handleNextQuestion memakai state terbaru yang tercantum di dependency berikut.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoNextQuestion, isAnswered, isReviewingSkipped, skippedQuestionIds.length, currentIndex, questions.length])

  const handleSkipQuestion = async () => {
    if (isAnswered || isChecking || !currentQuestion?.id || !attemptId) return

    setIsChecking(true)
    setConfigurationError('')
    try {
      // Pastikan jawaban sebelumnya tersimpan lebih dahulu agar urutan combo tetap sama.
      await answerSyncQueueRef.current
      if (answerSyncErrorRef.current) throw new Error('Jawaban sebelumnya belum tersimpan. Periksa koneksi lalu muat ulang latihan.')
      const response = await fetch('/api/practice/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          attemptId,
          questionId: currentQuestion.id,
          action: 'skip',
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Soal belum berhasil dilewati.')
    } catch (error) {
      console.error('Gagal mencatat soal tertunda:', error)
      setConfigurationError(
        error instanceof Error ? error.message : 'Soal belum berhasil dilewati. Coba lagi.'
      )
      setIsChecking(false)
      return
    }
    setIsChecking(false)

    setStreakCount(0)
    setUserAnswer(null)
    setIsCorrect(false)

    if (!isReviewingSkipped) {
      const nextSkippedIds = [
        ...new Set([...skippedQuestionIds, currentQuestion.id]),
      ]
      setSkippedQuestionIds(nextSkippedIds)

      const skippedSet = new Set(nextSkippedIds)
      const isPending = (question: any) =>
        !answeredQuestionIdsRef.current.has(String(question.id)) && !skippedSet.has(String(question.id))
      const nextIndex = questions.findIndex((question, index) => index > currentIndex && isPending(question))
      const wrappedIndex = nextIndex < 0
        ? questions.findIndex((question, index) => index <= currentIndex && isPending(question))
        : -1

      if (nextIndex >= 0) setCurrentIndex(nextIndex)
      else if (wrappedIndex >= 0) setCurrentIndex(wrappedIndex)
      else {
        setIsReviewingSkipped(true)
        setReviewIndex(0)
      }
      return
    }

    if (skippedQuestionIds.length > 1) {
      setSkippedQuestionIds((previous) => [
        ...previous.filter((id) => id !== currentQuestion.id),
        currentQuestion.id,
      ])
      setReviewIndex(0)
    } else {
      setConfigurationError(
        'Soal ini masih tertunda. Kamu bisa mencoba menjawabnya atau memilih Selesai & Ambil XP.'
      )
    }
  }

  const handleSaveAndExit = async () => {
    if (!attemptId || isSavingAndExit || isFinishing || isChecking) return

    const hasUnsubmittedChoice =
      (Array.isArray(userAnswer) && userAnswer.length > 0) ||
      (userAnswer && typeof userAnswer === 'object' && Object.keys(userAnswer).length > 0)

    if (!isAnswered && hasUnsubmittedChoice) {
      const shouldExit = window.confirm('Pilihan pada soal ini belum diperiksa sehingga belum tersimpan. Jawaban yang sudah diperiksa tetap tersimpan. Tetap keluar?')
      if (!shouldExit) return
    }

    setIsSavingAndExit(true)
    await answerSyncQueueRef.current
    if (answerSyncErrorRef.current) {
      alert('Ada jawaban yang belum tersimpan karena koneksi bermasalah. Periksa koneksi lalu coba Simpan & Keluar lagi.')
      setIsSavingAndExit(false)
      return
    }

    router.push('/practice')
  }

  const handleFinishQuiz = async () => {
    if (!attemptId || finishStartedRef.current || isFinishing || isChecking) return

    if (answeredCount < questions.length) {
      const shouldFinish = window.confirm(`Kamu baru menjawab ${answeredCount} dari ${questions.length} soal.\n\nSoal yang belum dijawab tidak mendapat XP. Akhiri dan kumpulkan sekarang?`)
      if (!shouldFinish) return
    }

    finishStartedRef.current = true
    setIsFinishing(true)

    // Tunggu semua jawaban yang dinilai instan selesai disimpan sebelum menghitung nilai akhir.
    await answerSyncQueueRef.current
    if (answerSyncErrorRef.current) {
      alert('Ada jawaban yang belum tersimpan. Periksa koneksi lalu muat ulang latihan sebelum menyelesaikan sesi.')
      finishStartedRef.current = false
      setIsFinishing(false)
      return
    }

    const supabase = createClient()

    const { data, error } = await supabase.rpc(
      'finish_practice_quiz_attempt',
      { p_attempt_id: attemptId }
    )

    if (error) {
      console.error('Gagal menyimpan hasil:', error)
      alert('Hasil belum berhasil disimpan. Silakan coba lagi.')
      finishStartedRef.current = false
      setIsFinishing(false)
      return
    }

    setFinishSummary(data)
    setIsFinishing(false)
  }

  const comboMessages: Record<number, string> = {
    2: 'Mantap! Teruskan! 🔥',
    3: 'Hebat! Kamu mulai panas! ⚡',
    4: 'Luar biasa! Pertahankan! 🚀',
    5: 'Amazing! Kamu hebat sekali! 🌟',
    6: 'Super! Konsentrasimu luar biasa! 💪',
    7: 'Fantastis! Jangan berhenti! 🏆',
    8: 'Wow! Kamu sedang bersinar! ✨',
    9: 'Hampir sempurna! Ayo lanjut! 🔥',
    10: 'LEGENDARIS! 10 COMBO! 👑',
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center">
        <p className="font-semibold text-sm">Memuat latihan...</p>
      </div>
    )
  }

  if (exam?.activity_type === 'MAZE_GAME_V2') {
    return <MazeGameV2Engine exam={exam} questions={questions} />
  }

  if (exam?.activity_type === 'MAZE_GAME') {
    return <MazeGameEngine exam={exam} questions={questions} />
  }

  if (exam?.activity_type === 'FLASHCARD') {
    return <FlashcardEngine exam={exam} questions={questions} />
  }

  if (configurationError && !currentQuestion) {
    return <div className="p-8">{configurationError}</div>
  }

  if (!currentQuestion) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>{configurationError || 'Soal tidak tersedia.'}</p>
      </div>
    )
  }

  return (
    <div className="relative min-h-[100dvh] bg-[radial-gradient(ellipse_at_top_left,_rgba(56,189,248,0.25),_transparent_38%),radial-gradient(ellipse_at_bottom_right,_rgba(251,191,36,0.20),_transparent_38%),linear-gradient(135deg,#101b4b_0%,#31206b_48%,#123d69_100%)] flex flex-col font-sans">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-40 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 top-80 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-3xl" />
      <header className="sticky top-0 z-20 border-b border-white/15 bg-gradient-to-r from-indigo-950/95 via-violet-900/95 to-blue-900/95 px-2 py-1.5 text-white shadow-lg backdrop-blur-xl sm:px-4">
        <div className="mx-auto flex w-full max-w-6xl min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handleSaveAndExit}
            disabled={!attemptId || isSavingAndExit || isFinishing || isChecking}
            aria-label="Simpan dan keluar dari latihan"
            className="shrink-0 rounded-lg border border-emerald-200/40 bg-emerald-400/20 px-2 py-1.5 text-[10px] font-extrabold text-white shadow-inner transition hover:bg-emerald-400/30 disabled:opacity-50 sm:px-3 sm:text-xs"
          >
            {isSavingAndExit ? 'Menyimpan...' : 'Simpan & Keluar'}
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xs font-extrabold leading-tight sm:text-sm">{exam?.title}</h1>
          </div>

          {streakCount >= 2 && (
            <div className="flex min-w-0 shrink items-center gap-1 overflow-hidden text-amber-200">
              <span className="shrink-0 text-[11px] font-black sm:text-xs">🔥 x{streakCount}</span>
              <span className="max-w-[76px] truncate text-[9px] font-semibold sm:max-w-[190px] sm:text-[10px]">
                {comboMessages[streakCount] ||
                  (streakCount > 10 ? 'GILA KEREN! COMBO TERUS! 🎉' : '')}
              </span>
            </div>
          )}

          <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-200/25 bg-amber-300/10 px-2 py-1 text-[11px] font-black text-amber-300 shadow-inner sm:px-3 sm:text-sm">
            ⭐ +{totalXpEarned} XP
          </div>
        </div>
      </header>

      <main className="relative z-10 w-full flex-1 px-2 py-3 pb-24 sm:px-4 sm:py-4 sm:pb-28 lg:px-6 xl:px-8">
        <div className="rounded-2xl border border-white/25 bg-white/85 p-3 shadow-xl shadow-black/20 backdrop-blur-xl sm:rounded-3xl sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/80 bg-gradient-to-r from-white/90 via-sky-50/90 to-violet-50/90 px-3 py-2.5 shadow-inner backdrop-blur-md">
            <div>
              <span className="font-bold text-slate-800 text-xs">
              {isReviewingSkipped
                ? `Soal Tertunda ${reviewIndex + 1} dari ${skippedQuestionIds.length}`
                : `Soal ${currentIndex + 1} dari ${questions.length}`}              
              </span>
              <span className="ml-2 rounded-full bg-violet-100 px-3 py-1 text-[11px] font-extrabold text-violet-800">
                {qType === 'multiple_choice' ? 'PILIHAN GANDA' : qType === 'complex_multiple_choice' ? 'PG KOMPLEKS' : 'BENAR / SALAH'}
              </span>
            </div>

            <span className="text-xs font-bold text-slate-600">
              Benar: {correctCount} · Dijawab: {answeredCount}/{questions.length}
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1" aria-label="Ukuran teks soal">
              <span className="mr-1 text-[10px] font-bold text-slate-500">Teks</span>
              <button type="button" onClick={() => setFontSize("small")} aria-pressed={fontSize === "small"} className={`rounded-md px-2 py-1 text-xs font-black ${fontSize === "small" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>A−</button>
              <button type="button" onClick={() => setFontSize("normal")} aria-pressed={fontSize === "normal"} className={`rounded-md px-2 py-1 text-xs font-black ${fontSize === "normal" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>A</button>
              <button type="button" onClick={() => setFontSize("large")} aria-pressed={fontSize === "large"} className={`rounded-md px-2 py-1 text-sm font-black ${fontSize === "large" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>A+</button>
            </div>
            <button
              onClick={handleFinishQuiz}
              disabled={isFinishing || isChecking || !attemptId}
              className="min-h-9 shrink-0 rounded-lg bg-gradient-to-r from-emerald-500 to-green-600 px-3 py-2 text-[11px] font-extrabold text-white shadow-sm transition hover:from-emerald-600 hover:to-green-700 disabled:cursor-not-allowed disabled:opacity-50 sm:text-xs"
            >
              {isFinishing ? 'Menyimpan...' : '🏆 Akhiri & Kumpulkan XP'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={autoNextQuestion}
                onChange={(event) => setAutoNextQuestion(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Langsung muat soal berikutnya
            </label>
            <span className="text-[10px] font-medium text-slate-500">Default: mati · jeda reaksi 0,9 detik</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>🚀 Perjalanan latihan</span>
              <span>{Math.round((answeredCount / Math.max(questions.length, 1)) * 100)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200">
              <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 transition-all duration-500" style={{ width: `${Math.min(100, (answeredCount / Math.max(questions.length, 1)) * 100)}%` }} />
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-semibold text-slate-500">
              <span>⭐ PG benar: +10 XP</span><span>💎 PG Kompleks/Matriks benar: +15 XP</span>
            </div>
          </div>

          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
            <section className="mx-auto w-full max-w-[76ch] rounded-2xl">
          <div className={`relative overflow-hidden rounded-2xl border-2 p-3.5 font-extrabold leading-relaxed text-slate-900 shadow-md shadow-indigo-950/5 backdrop-blur-md sm:p-5 ${activePalette.card}`}
            style={{ fontSize: practiceFontSize + 1 }}>
            <div aria-hidden="true" className={`absolute -right-5 -top-7 h-28 w-28 rounded-full bg-gradient-to-br ${activePalette.accent} opacity-15 blur-xl`} />
            <div className="relative z-10 mb-2 flex items-center justify-between gap-2">
              <span className="rounded-full bg-white/70 px-3 py-1 text-[10px] font-black tracking-widest text-slate-600 shadow-sm">⚡ TANTANGAN {currentIndex + 1}</span>
              <span className="text-xl drop-shadow-sm">✨</span>
            </div>
            <div className="relative z-10">
            <MathRenderer content={currentQuestion.question_text || ''} />
            </div>
          </div>

          {currentQuestion.image_url && (
            <img
              src={currentQuestion.image_url}
              alt="Gambar soal"
              className="mx-auto max-h-56 w-auto rounded-xl border-2 border-white object-contain shadow-md sm:max-h-64"
            />
          )}

            </section>

            <section className="mx-auto w-full max-w-[76ch] rounded-2xl">
          {qType === 'multiple_choice' &&
            Array.isArray(currentQuestion.options) && (
              <div className={useCompactOptionGrid ? 'grid grid-cols-1 gap-2 lg:grid-cols-2' : 'flex flex-col gap-2'}>
                {currentQuestion.options.map((opt: any, index: number) => {
                  const key = String(
                    opt?.key || String.fromCharCode(65 + index)
                  )
                  const correctKey = normalizeKey(
                    currentQuestion.correct_option ??
                    currentQuestion.correct_answer
                  )

                  const selected = userAnswer === key
                  const correct = normalizeKey(key) === correctKey

                  let style =
                    `${questionPalettes[index % questionPalettes.length].option} text-slate-800 shadow-sm`

                  if (isAnswered && correct) {
                    style =
                      'border-emerald-500 bg-emerald-50 text-emerald-900'
                  } else if (isAnswered && selected && !correct) {
                    style =
                      'border-rose-500 bg-rose-50 text-rose-900'
                  } else if (isChecking && selected) {
                    style =
                      'border-indigo-500 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-300 shadow-lg'
                  }

                  return (
                    <button
                      key={key}
                      disabled={isAnswered || isChecking}
                      onClick={() => handleSingleChoiceSelect(key)}
                      className={`w-full rounded-xl border-2 px-3 py-2.5 text-left leading-relaxed transition-all duration-150 sm:px-4 sm:py-3 ${style} hover:shadow-md`}
                      style={{ fontSize: practiceFontSize }}
                    >
                      <MathRenderer
                        content={
                          typeof opt === 'string'
                            ? opt
                            : opt.text || opt.title || ''
                        }
                      />
                    </button>
                  )
                })}
              </div>
            )}

          {qType === 'complex_multiple_choice' &&
            Array.isArray(currentQuestion.options) && (
              <div className="space-y-3">
                {currentQuestion.options.map((opt: any, index: number) => {
                  const key = String(
                    opt?.key || String.fromCharCode(65 + index)
                  )
                  const checked =
                    Array.isArray(userAnswer) && userAnswer.includes(key)

                  return (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 px-3 py-2.5 leading-relaxed text-slate-800 shadow-sm transition hover:shadow-md sm:px-4 sm:py-3 ${questionPalettes[index % questionPalettes.length].option}`}
                      style={{ fontSize: practiceFontSize }}
                    >
                      <input
                        type="checkbox"
                        disabled={isAnswered}
                        checked={checked}
                        onChange={() => handleToggleComplexChoice(key)}
                      />
                      <span className="font-semibold leading-relaxed">
                        <MathRenderer
                          content={
                            typeof opt === 'string'
                              ? opt
                              : opt.text || opt.title || ''
                          }
                        />
                      </span>
                    </label>
                  )
                })}

              </div>
            )}

          {qType === 'true_false_matrix' &&
  Array.isArray(currentQuestion.options) && (
    <div className="overflow-hidden rounded-2xl border-2 border-white/80 bg-white/80 shadow-lg backdrop-blur-md">
      <table className="w-full text-xs sm:text-sm" style={{ fontSize: practiceFontSize - 1 }}>
        <thead className="bg-indigo-100 text-indigo-950">
          <tr>
            <th className="p-2 text-left sm:p-3">Pernyataan</th>
            <th className="p-2 sm:p-3">Benar</th>
            <th className="p-2 sm:p-3">Salah</th>
          </tr>
        </thead>

        <tbody>
          {currentQuestion.options.map((item: any, index: number) => {
            const optionKey = getMatrixOptionKey(item, index)

            const text =
              typeof item === 'string'
                ? item
                : item.text ||
                  item.statement ||
                  `Pernyataan ${index + 1}`

            const selected = userAnswer?.[optionKey]

            return (
              <tr key={optionKey} className={`border-t-2 border-white ${questionPalettes[index % questionPalettes.length].option.split(' ')[1]}`}>
                <td className="px-2.5 py-2.5 leading-relaxed sm:px-3 sm:py-3">
                  <MathRenderer content={text} />
                </td>

                <td className="p-2 text-center sm:p-3">
                  <button
                    disabled={isAnswered}
                    onClick={() =>
                      handleSelectMatrixRow(optionKey, 'Benar')
                    }
                    className={`rounded-lg sm:rounded-xl border-2 px-2.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-bold transition ${
                      selected === 'Benar'
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    Benar
                  </button>
                </td>

                <td className="p-3 text-center">
                  <button
                    disabled={isAnswered}
                    onClick={() =>
                      handleSelectMatrixRow(optionKey, 'Salah')
                    }
                    className={`rounded-xl border-2 px-4 py-2.5 text-sm font-bold transition ${
                      selected === 'Salah'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-rose-50'
                    }`}
                  >
                    Salah
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

    </div>
  )}

              <div className="mb-3 flex flex-nowrap items-center justify-end gap-2 border-b border-slate-200 bg-white/95 px-1 py-2">
                {!isAnswered && qType === 'complex_multiple_choice' && (
                  <button type="button" onClick={handleCheckComplexAnswer} disabled={isChecking || !Array.isArray(userAnswer) || userAnswer.length === 0} className="min-h-10 shrink-0 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-extrabold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm">
                    {isChecking ? 'Memeriksa...' : '☑ Periksa'}
                  </button>
                )}
                {!isAnswered && qType === 'true_false_matrix' && (
                  <button type="button" onClick={handleCheckMatrixAnswer} disabled={isChecking || !userAnswer || Object.keys(userAnswer).length === 0} className="min-h-10 shrink-0 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-extrabold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm">
                    {isChecking ? 'Memeriksa...' : '📊 Periksa'}
                  </button>
                )}
                {!isAnswered && (
                  <button onClick={handleSkipQuestion} disabled={isChecking} className="min-h-10 shrink-0 rounded-lg border-2 border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 sm:text-sm">
                    {isReviewingSkipped ? 'Lewati Kembali' : '⏭ Lewati'}
                  </button>
                )}
                {isAnswered && !isReviewingSkipped && currentIndex < questions.length - 1 && (
                  <button onClick={handleNextQuestion} className="min-h-10 shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-700 sm:text-sm">
                    Selanjutnya →
                  </button>
                )}
                {isAnswered && !isReviewingSkipped && currentIndex === questions.length - 1 && skippedQuestionIds.length > 0 && (
                  <button onClick={handleNextQuestion} className="min-h-10 shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-700 sm:text-sm">
                    Soal Tertunda →
                  </button>
                )}
                {isAnswered && isReviewingSkipped && skippedQuestionIds.length > 1 && (
                  <button onClick={handleNextQuestion} className="min-h-10 shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-700 sm:text-sm">
                    Berikutnya →
                  </button>
                )}
              </div>
            </section>
          </div>



          {configurationError && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold leading-6 text-amber-900">
              {configurationError}
            </div>
          )}

          {isAnswered && (
            <div
              className={`rounded-xl border-2 p-3.5 text-sm leading-relaxed shadow-md space-y-2 ${
                isCorrect
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <strong>
                {isCorrect ? '🎉 Jawaban benar!' : '❌ Jawaban belum tepat.'}
              </strong>

              <div className="border-t border-current/15 pt-2">
                <strong>Kunci jawaban:</strong>
                <div className="mt-1 font-semibold">
                  {qType === "multiple_choice" ? (() => {
                    const key = normalizeKey(currentQuestion.correct_option ?? currentQuestion.correct_answer)
                    const option = (Array.isArray(currentQuestion.options) ? currentQuestion.options : []).find((item: any, index: number) => normalizeKey(item?.key ?? String.fromCharCode(65 + index)) === key)
                    return `${key}. ${typeof option === "string" ? option : option?.text ?? option?.title ?? key}`
                  })() : qType === "complex_multiple_choice" ? parseComplexAnswer(currentQuestion.correct_answers ?? currentQuestion.correct_option).join(", ") : (() => {
                    const map = parseMatrixAnswer(currentQuestion.correct_answers ?? currentQuestion.correct_answer)
                    return (Array.isArray(currentQuestion.options) ? currentQuestion.options : []).map((item: any, index: number) => {
                      const key = getMatrixOptionKey(item, index)
                      const label = typeof item === "string" ? item : item.text ?? item.statement ?? `Pernyataan ${index + 1}`
                      return `${index + 1}. ${label}: ${map[key] === "benar" ? "Benar" : "Salah"}`
                    }).join(" · ")
                  })()}
                </div>
              </div>

              {(currentQuestion.explanation ||
                currentQuestion.pembahasan) && (
                <div className="pt-2 border-t">
                  <strong>Pembahasan:</strong>
                  <MathRenderer
                    content={
                      currentQuestion.explanation ||
                      currentQuestion.pembahasan
                    }
                  />
                </div>
              )}
            </div>
          )}


        </div>
      </main>

      {finishSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border-4 border-white bg-gradient-to-br from-white to-amber-50 p-7 text-center text-slate-900 shadow-2xl">
            <div className="text-4xl">🏆</div>
            <h2 className="mt-3 text-xl font-extrabold">Latihan Selesai!</h2>

            <p className="mt-4 text-4xl font-black text-indigo-600">
              {finishSummary.score ?? 0}
            </p>
            <p className="text-xs font-bold text-slate-500">NILAI AKHIR</p>

            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-slate-100 p-3">
                <p className="text-slate-500">Jawaban benar</p>
                <p className="text-xl font-extrabold">
                  {finishSummary.correct_count ?? correctCount}
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3">
                <p className="text-amber-700">Total XP</p>
                <p className="text-xl font-extrabold text-amber-600">
                  +{finishSummary.total_xp ?? 0}
                </p>
              </div>
            </div>

            <button
              onClick={() => router.push('/practice')}
              className="mt-6 w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white"
            >
              Kembali ke Latihan
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function InteractivePracticePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center">
          Memuat Lembar Latihan Interaktif...
        </div>
      }
    >
      <PracticeContent />
    </Suspense>
  )
}