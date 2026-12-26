const fs = require('node:fs')
const assert = require('node:assert/strict')

const server = fs.readFileSync('lib/homepage-pins/server.ts', 'utf8')
const home = fs.readFileSync('app/page.tsx', 'utf8')
const admin = fs.readFileSync('app/admin/pengaturan-beranda/page.tsx', 'utf8')

const cbtEligibility = server.match(/if \(surface === 'cbt'\) \{([\s\S]*?)\n  \}/)?.[1] || ''
const practiceEligibility = server.match(/if \(surface === 'practice'\) \{([\s\S]*?)\n  \}/)?.[1] || ''

assert.match(cbtEligibility, /item\.target_mode === 'CBT_ONLY'/, 'CBT_ONLY must remain eligible for the CBT surface')
assert.doesNotMatch(practiceEligibility, /item\.target_mode === 'CBT_ONLY'/, 'CBT_ONLY must not become eligible for Practice')
assert.match(home, /public:home:pinned-items:/, 'pinned item supplements must use a separate bounded cache')
assert.match(home, /\.from\('exams'\)[\s\S]*?\.eq\('is_published', true\)/, 'supplemental CBT rows must remain published-only')
assert.match(home, /\.from\('study_materials'\)[\s\S]*?\.eq\('status', 'published'\)/, 'supplemental materials must remain published-only')
assert.match(home, /\.from\('announcements'\)[\s\S]*?\.eq\('is_active', true\)/, 'supplemental announcements must remain active-only')
assert.match(home, /row\.target_mode !== 'PRACTICE_ONLY'/, 'Practice-only exams must not enter the CBT supplement')
assert.match(home, /function mergeUniqueRows/, 'base and supplemental rows must be merged without duplicates')
assert.match(home, /setExams\(current => mergeUniqueRows/, 'exam state must preserve concurrent supplemental rows')
assert.match(home, /setMaterials\(current => mergeUniqueRows/, 'material state must preserve concurrent supplemental rows')
assert.match(home, /setAnnouncements\(current => mergeUniqueRows/, 'announcement state must preserve concurrent supplemental rows')
assert.match(admin, /<fieldset disabled=\{saving\} aria-busy=\{saving\} className="m-0 min-w-0 w-full border-0 p-0">/, 'all editor controls must lock while saving')
assert.match(admin, /<\/fieldset>/, 'saving lock fieldset must be closed')

console.log('Homepage pins regression: 13 assertions passed.')
