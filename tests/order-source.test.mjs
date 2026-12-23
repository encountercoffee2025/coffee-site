import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { cleanSource, publicOrder } from '../supabase/functions/_shared/core.js';
for (const v of ['threads', 'threads/chuyu', 'LINE', '脆/初遇', 'google']) assert.equal(cleanSource(v), v.toLowerCase());
for (const v of ['', null, undefined, 5, {}, '<b>x</b>', 'a/b/c', 'a b', 'x@y.com', 'a'.repeat(31), '=1+1']) assert.equal(cleanSource(v), '');
console.log('PASS order source: only plain platform and campaign codes are stored');
assert.equal('source' in publicOrder({ id: 'A', items: [], customer: {}, history: [], source: 'line' }), false);
console.log('PASS order source is not shown on the buyer page');
// 前台：把 cloud.js 裡的來源程式取出來，模擬不同的網址和上一頁
const code = fs.readFileSync(new URL('../assets/cloud.js', import.meta.url), 'utf8');
const part = code.slice(code.indexOf("  const SOURCE_KEY"), code.indexOf("  if (!admin) rememberSource();"));
const store = new Map();
function visit(search, referrer, now = Date.now()) {
  const c = { URL, URLSearchParams, JSON, String, location: { search }, document: { referrer }, Date: { now: () => now }, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } };
  return vm.runInNewContext('(()=>{' + part + ';rememberSource();return orderSource()})()', c);
}
assert.equal(visit('', ''), '');
assert.equal(visit('?from=threads&act=chuyu', ''), 'threads/chuyu');
assert.equal(visit('', 'https://payment.ecpay.com.tw/x'), 'threads/chuyu');
assert.equal(visit('', 'https://encountercoffee2025.com/shop.html'), 'threads/chuyu');
assert.equal(visit('', 'https://l.facebook.com/l.php'), 'facebook');
assert.equal(visit('', 'https://notfacebook.com/'), 'facebook');
assert.equal(visit('?utm_source=IG&utm_campaign=a%3Cb%3E', ''), 'ig/ab');
assert.equal(visit('', '', Date.now() + 31 * 864e5), '');
console.log('PASS order source: link codes win, payment pages never overwrite, expires after 30 days');
