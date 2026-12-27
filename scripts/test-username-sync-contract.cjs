const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')

const route = readFileSync('app/api/profile/username/route.ts', 'utf8')
const page = readFileSync('app/profile/page.tsx', 'utf8')

assert.match(route, /supabase\.auth\.getUser\(\)/)
assert.match(route, /updateUserById\(user\.id/)
assert.match(route, /email_confirm:\s*true/)
assert.match(route, /\.eq\('id', user\.id\)/)
assert.match(route, /\.eq\('username', username\)/)
assert.match(route, /\.neq\('id', user\.id\)/)
assert.match(route, /stage === 'profile_partial'/)
assert.match(page, /fetch\('\/api\/profile\/username'/)
assert.doesNotMatch(page, /\.update\(\{[\s\S]{0,180}username:\s*cleanUsername/)
assert.match(page, /usernameResponse\.ok/)

console.log('Profile username/Auth synchronization source contract: PASS')
