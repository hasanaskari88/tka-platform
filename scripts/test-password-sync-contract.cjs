const fs = require('node:fs')
const assert = require('node:assert/strict')

const selfRoute = fs.readFileSync('app/api/profile/password/route.ts', 'utf8')
const adminRoute = fs.readFileSync('app/api/admin/users/route.ts', 'utf8')
const profilePage = fs.readFileSync('app/profile/page.tsx', 'utf8')

const selfAuthLookup = selfRoute.indexOf('supabase.auth.getUser()')
const selfAuthUpdate = selfRoute.indexOf('supabase.auth.updateUser({')
const selfCredentialWrite = selfRoute.indexOf(".update({ plain_password: password })")

assert.notEqual(selfAuthLookup, -1, 'Self-service route must verify the signed-in user')
assert.notEqual(selfAuthUpdate, -1, 'Self-service route must update Supabase Auth')
assert.notEqual(selfCredentialWrite, -1, 'Self-service route must sync plain_password')
assert.ok(selfAuthLookup < selfAuthUpdate, 'Session identity must be verified before Auth mutation')
assert.ok(selfAuthUpdate < selfCredentialWrite, 'Auth password must succeed before card credential sync')
assert.doesNotMatch(selfRoute, /body\.userId|body\.id/, 'Self-service route must not accept a target user ID')
assert.match(selfRoute, /rejectCrossOriginMutation/, 'Self-service route must validate request origin')
assert.match(selfRoute, /partial:\s*true/, 'Partial credential sync failure must be reported explicitly')
assert.doesNotMatch(selfRoute, /console\.(?:log|error)\(\s*(?:password|newPassword)/i, 'Password values must never be logged')

const adminAuthUpdate = adminRoute.indexOf('auth.admin.updateUserById')
const adminCredentialWrite = adminRoute.indexOf('.update({ plain_password: normalizedPassword })')
assert.notEqual(adminAuthUpdate, -1, 'Admin route must retain Auth password update')
assert.notEqual(adminCredentialWrite, -1, 'Admin route must sync student-card password')
assert.ok(adminAuthUpdate < adminCredentialWrite, 'Admin Auth update must happen before plain_password update')
assert.match(adminRoute, /partial:\s*true/, 'Admin route must report partial sync failure')
assert.doesNotMatch(adminRoute, /role\s*:/, 'Batch 24 role edit protection must remain intact')

assert.match(profilePage, /fetch\('\/api\/profile\/password'/, 'Profile form must use the session-bound password endpoint')
assert.doesNotMatch(profilePage, /supabase\.auth\.updateUser/, 'Profile form must not bypass server-side credential sync')

console.log('Batch 25 password synchronization contract: PASS')
