const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')

const page = readFileSync('app/admin/dokumen/page.tsx', 'utf8')
const service = readFileSync('lib/publications/service.ts', 'utf8')

assert.match(page, /useState\(formatLocalDateInputValue\(new Date\(\)\)\)/)
assert.match(page, /issue_date\|\|formatLocalDateInputValue\(new Date\(\)\)/)
assert.doesNotMatch(page, /new Date\(\)\.toISOString\(\)\.slice\(0,10\)/)

assert.equal((service.match(/\.select\('id'\)/g) || []).length >= 5, true)
assert.match(service, /requirePublicationInsert\(data, insertRows\.length\)/)
assert.match(service, /requirePublicationMutation\(data, 'diperbarui'\)/)
assert.match(service, /requirePublicationMutation\(data, 'ditarik'\)/)
assert.match(service, /requirePublicationMutation\(data, 'dihapus'\)/)
assert.match(service, /requirePublicationBulkMutation\(data, ids\.length, 'ditarik'\)/)
assert.match(service, /requirePublicationBulkMutation\(data, ids\.length, 'dihapus'\)/)

assert.ok(page.includes("catch(e:any){setSelectedDocumentIds([]);await load().catch(()=>undefined);setMessage(e?.message||'Gagal menarik dokumen terpilih.')}"))
assert.ok(page.includes("catch(e:any){setSelectedDocumentIds([]);await load().catch(()=>undefined);setMessage(e?.message||'Gagal menghapus dokumen terpilih.')}"))

console.log('Publication mutation and local-date source contract: PASS')

const pagination = readFileSync('lib/publications/pagination.ts', 'utf8')
assert.match(page, /getSafePublicationPage\(page,nextTotal,PAGE_SIZE\)/)
assert.match(page, /if\(safePage!==page\)\{setPage\(safePage\);setItems\(\[\]\)\}/)
assert.match(pagination, /Math\.ceil\(validTotal \/ validPageSize\)/)

const studentHistory = readFileSync('components/history/StudentPublications.tsx', 'utf8')
assert.match(studentHistory, /getSafePublicationPage\(page,nextTotal,PAGE_SIZE\)/)
assert.match(studentHistory, /if\(safePage!==page\)\{pageAdjusted=true;setPage\(safePage\);setItems\(\[\]\)\}/)
assert.match(studentHistory, /window\.addEventListener\('focus',onFocus\)/)
assert.match(studentHistory, /finally\{\s*if\(request===loadRequest\.current&&!pageAdjusted\)setLoading\(false\)/)

const adminPage = page
const loadStart = adminPage.indexOf('const load=useCallback(async()=>{')
const loadEnd = adminPage.indexOf('const filtered=items', loadStart)
assert.ok(loadStart >= 0 && loadEnd > loadStart)
const loadBlock = adminPage.slice(loadStart, loadEnd)
assert.match(loadBlock, /catch \(error: unknown\)/)
assert.match(loadBlock, /finally\s*\{\s*if\(request===loadRequest\.current\)setLoading\(false\)\s*\}/)

assert.match(loadBlock, /if\(pub\.error\)\{setMessage\(pub\.error\.message\);setItems\(\[\]\);setTotalCount\(0\);setSelectedDocumentIds\(\[\]\)\}/)

const notification = readFileSync('components/history/PublicationNotifications.tsx', 'utf8')
assert.match(notification, /try\{const db=createClient\(\)/)
assert.match(notification, /if\(queryError\)\{setCount\(0\);return\}/)
assert.match(notification, /catch\{if\(request===refreshRequest\.current\)setCount\(0\)\}/)
assert.match(studentHistory, /if\(list\.error\)\{setMessage\(list\.error\.message\);setItems\(\[\]\);setTotal\(0\);setSelected\(null\)\}/)
assert.match(studentHistory, /setItems\(\[\]\);setTotal\(0\);setUnread\(0\);setSelected\(null\)/)

assert.match(studentHistory, /const loadRequest=useRef\(0\)/)
assert.match(studentHistory, /if\(request!==loadRequest\.current\)return/)
assert.match(studentHistory, /request===loadRequest\.current&&!pageAdjusted/)
assert.match(notification, /const refreshRequest=useRef\(0\)/)
assert.match(notification, /if\(request!==refreshRequest\.current\)return/)
assert.match(notification, /if\(request===refreshRequest\.current\)setCount\(0\)/)

assert.match(studentHistory, /const readRequests=useRef\(new Set<string>\(\)\)/)
assert.match(studentHistory, /readRequests\.current\.has\(x\.id\)\)return/)
assert.match(studentHistory, /readRequests\.current\.add\(x\.id\)/)
assert.match(studentHistory, /finally\{readRequests\.current\.delete\(x\.id\)\}/)

assert.match(adminPage, /const loadRequest=useRef\(0\)/)
assert.match(loadBlock, /const request=\+\+loadRequest\.current/)
assert.match(loadBlock, /if\(request!==loadRequest\.current\)return/)
assert.match(loadBlock, /if\(request===loadRequest\.current\)setLoading\(false\)/)
assert.ok(adminPage.includes("useEffect(()=>{void load();return()=>{loadRequest.current+=1}},[load])"))

assert.ok(studentHistory.includes("return()=>{window.clearTimeout(initialRefresh);window.removeEventListener('focus',onFocus);loadRequest.current+=1}"))
