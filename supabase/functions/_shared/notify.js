// 付款完成通知：LINE 推播給店家、Email 確認信給顧客。尚未設定的服務會自動略過。
import { lineSpec, deliveryLabel, droppedOff } from './core.js';

const money = n => 'NT$ ' + Number(n).toLocaleString('en-US');
const escapeHTML = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function ownerMessage(o, paymentLabel) {
  return [
    '☕ 一遇・新訂單已付款',
    `訂單 ${o.id}`,
    `金額 ${money(o.total)}（${paymentLabel}）`,
    `配送 ${deliveryLabel(o.delivery)}：${o.customer.address}`,
    `顧客 ${o.customer.name}・${o.customer.phone}`,
    '品項：',
    ...o.items.map(i => `・${lineSpec(i)} × ${i.quantity}`),
    ...(o.frozenShipping !== undefined ? ['❄ 含冷凍甜點：標 ❄ 的品項需另裝一箱冷凍寄出'] : []),
    ...(o.customerNote ? [`備註：${o.customerNote}`] : [])
  ].join('\n').slice(0, 4900);
}

// 訂單進度頁（帶查詢碼，只有收到信的人看得到）
export const orderLink = (site, id, token) => `${String(site).replace(/\/$/, '')}/checkout.html?order=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`;
const button = (href, label) => `<p style="margin:24px 0 8px"><a href="${escapeHTML(href)}" style="display:block;background:#292d29;color:#fff;text-decoration:none;text-align:center;padding:14px 22px;font-size:16px">${label}</a></p>`;

// 通知信共用的版面：手機一行約 20 個字，一句一行；規格放在品名下面，金額不換行
const MUTED = '#6b6458', LINE_COLOR = '#e6dfd2';
const lines = list => `<p style="margin:0 0 20px;font-size:16px;line-height:1.9">${list.map(escapeHTML).join('<br>')}</p>`;
const facts = rows => `<table role="presentation" style="width:100%;border-collapse:collapse;margin:20px 0;border-top:1px solid ${LINE_COLOR}">${rows.filter(r => r[1]).map(([k, v]) => `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid ${LINE_COLOR};color:${MUTED};font-size:14px;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:10px 0;border-bottom:1px solid ${LINE_COLOR};font-size:15px;text-align:right;word-break:break-word">${escapeHTML(v)}</td></tr>`).join('')}</table>`;
const letter = (title, body, site) => `<div style="background:#f8f4ec;padding:24px 12px"><div style="font-family:'Noto Serif TC','PMingLiU',serif;color:#292d29;max-width:520px;margin:auto;padding:32px 22px;background:#fffdf9;line-height:1.8">
<h1 style="margin:0 0 16px;font-size:22px;font-weight:400;line-height:1.6">${title}</h1>
${body}
<p style="margin:28px 0 0;padding-top:18px;border-top:1px solid ${LINE_COLOR};color:${MUTED};font-size:14px;line-height:1.9">有問題，請來信 <a href="mailto:encountercoffee2025@gmail.com" style="color:#8a5a2b">encountercoffee2025@gmail.com</a>。<br><a href="${escapeHTML(site)}" style="color:#8a5a2b">一遇 Encounter Coffee</a></p></div></div>`;
const small = text => `<p style="margin:0 0 20px;color:${MUTED};font-size:14px">${text}</p>`;

export function customerEmail(o, site, link) {
  const toRoast = o.items.some(i => i.kind !== 'treat' && i.price > 0);
  const cell = (left, right, strong) => `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid ${LINE_COLOR};font-size:${strong ? 16 : 15}px;vertical-align:top">${left}</td><td style="padding:10px 0;border-bottom:1px solid ${LINE_COLOR};font-size:${strong ? 20 : 15}px;text-align:right;white-space:nowrap;vertical-align:top">${right}</td></tr>`;
  const item = i => { const [name, ...rest] = lineSpec(i).split('｜'), spec = rest.join('｜').split(' · ').filter(Boolean); return cell(`${escapeHTML(name)} × ${i.quantity}${spec.map(s => `<br><span style="color:${MUTED};font-size:14px">${escapeHTML(s)}</span>`).join('')}`, money(i.price * i.quantity)) };
  const roomFee = o.shipping - (o.frozenShipping || 0);
  const table = `<table role="presentation" style="width:100%;border-collapse:collapse;margin:20px 0;border-top:1px solid ${LINE_COLOR}">${o.items.map(item).join('')}${roomFee || !o.frozenShipping ? cell(`運費（${escapeHTML(deliveryLabel(o.delivery))}）`, money(roomFee)) : ''}${o.frozenShipping ? cell('冷凍運費', money(o.frozenShipping)) : ''}${o.discount ? cell(`折價券 ${escapeHTML(o.coupon?.code || '')}`, '−' + money(o.discount)) : ''}${cell('總額', money(o.total), true)}</table>`;
  const body = lines(['付款也完成了，謝謝您。', ...(toRoast ? ['需要現烘的咖啡，會照您選的焙度烘。'] : []), '約 3–7 個工作天出貨。', ...(o.frozenShipping !== undefined ? ['冷凍點心會另外裝一箱，用冷凍寄出。'] : [])])
    + (link ? button(link, '查看訂單進度') + small('出貨後，會再寄信通知您。') : '')
    + `<p style="margin:28px 0 0;color:${MUTED};font-size:14px">訂單編號：${escapeHTML(o.id)}</p>` + table
    + facts([['收件人', o.customer.name], ['手機', o.customer.phone ? '末三碼 ' + String(o.customer.phone).slice(-3) : ''], [o.store ? '取貨門市' : '配送地址', o.customer.address], ['冷凍取貨門市', o.frozenStore ? `${o.frozenStore.name}（店號 ${o.frozenStore.id}）${o.frozenStore.address}` : ''], ['冷凍配送地址', o.frozenAddress], ['備註', o.customerNote]]);
  return { subject: `一遇 訂單確認｜${o.id}`, html: letter(`${escapeHTML(o.customer.name)}，收到您的訂單了。`, body, site) };
}

export async function notifyOwner(text, env) {
  if (!env.LINE_CHANNEL_ACCESS_TOKEN || !env.LINE_OWNER_USER_ID) return [];
  try {
    const res = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: env.LINE_OWNER_USER_ID, messages: [{ type: 'text', text: String(text).slice(0, 4900) }] })
    });
    return [res.ok ? '已傳送 LINE 通知給店家' : `LINE 通知失敗（${res.status}）`];
  } catch (err) { return ['LINE 通知失敗：' + err.message] }
}

export async function notifyPaid(o, paymentLabel, env, token) {
  const results = [];
  if (env.LINE_CHANNEL_ACCESS_TOKEN && env.LINE_OWNER_USER_ID) {
    try {
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: env.LINE_OWNER_USER_ID, messages: [{ type: 'text', text: ownerMessage(o, paymentLabel) }] })
      });
      results.push(res.ok ? '已傳送 LINE 通知給店家' : `LINE 通知失敗（${res.status}）`);
    } catch (err) { results.push('LINE 通知失敗：' + err.message) }
  }
  if (env.RESEND_API_KEY) {
    try {
      const site = env.SITE_URL || 'https://encountercoffee2025.com', { subject, html } = customerEmail(o, site, token ? orderLink(site, o.id, token) : '');
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM || '一遇 Encounter Coffee <order@encountercoffee2025.com>', to: [o.customer.email], ...(env.OWNER_EMAIL ? { bcc: [env.OWNER_EMAIL] } : {}), ...(env.REPLY_TO || env.OWNER_EMAIL ? { reply_to: env.REPLY_TO || env.OWNER_EMAIL } : {}), subject, html })
      });
      results.push(res.ok ? '已寄出訂單確認信' : `確認信寄送失敗（${res.status}）`);
    } catch (err) { results.push('確認信寄送失敗：' + err.message) }
  }
  return results;
}

// 出貨通知信：寄件代碼／物流單號與進度連結
export function shippedEmail(o, site, link) {
  const s = o.shipment, pickup = Boolean(s || o.store);
  const code = s ? s.paymentNo + (s.validationNo || '') : o.tracking;
  const twoBoxes = o.frozenShipping !== undefined && o.items.some(i => !i.frozen);
  const body = lines(pickup ? ['寄出後約 2–3 天到取貨門市。', '想知道到了沒，按下面的按鈕看。', '到店後 7 天內，請帶證件領取。', '證件姓名要和收件人相同。'] : ['約 1–2 天送達。', '這幾天請留意收件。'])
    + (twoBoxes ? lines(['冷凍點心是另外一箱，兩箱不一定同一天到。']) : '')
    + facts([['取貨門市', pickup ? o.customer.address : ''], [s ? '包裹編號' : '物流單號', code], ['訂單編號', o.id]])
    + (link ? button(link, '查看包裹進度') : '');
  return { subject: `一遇｜包裹在路上了 ${o.id}`, html: letter(`${escapeHTML(o.customer.name)}，包裹在路上了。`, body, site) };
}

export async function notifyShipped(o, env, token) {
  if (!env.RESEND_API_KEY || !o.customer?.email) return [];
  try {
    const site = env.SITE_URL || 'https://encountercoffee2025.com', { subject, html } = shippedEmail(o, site, token ? orderLink(site, o.id, token) : '');
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM || '一遇 Encounter Coffee <order@encountercoffee2025.com>', to: [o.customer.email], ...(env.REPLY_TO || env.OWNER_EMAIL ? { reply_to: env.REPLY_TO || env.OWNER_EMAIL } : {}), subject, html })
    });
    return [res.ok ? '已寄出出貨通知信' : `出貨通知信寄送失敗（${res.status}）`];
  } catch (err) { return ['出貨通知信寄送失敗：' + err.message] }
}

// 「查詢訂單」寄給顧客的訂單清單：每筆附進度連結
export function orderProgressLabel(o) {
  if (o.payment === 'refunded') return '已退款';
  if (o.status === 'cancelled') return o.payment === 'refund_pending' ? '已取消・退款處理中' : '已取消';
  if (o.payment === 'unpaid') return '還沒付款';
  if (droppedOff(o)) return '已出貨';
  return { new: '已付款', confirmed: '已付款', packing: '備貨中', shipped: '已出貨', completed: '已完成' }[o.status] || '處理中';
}
export function orderListEmail(rows, site) {
  const date = iso => new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  const items = rows.map(r => `<tr><td style="padding:14px 12px 14px 0;border-bottom:1px solid ${LINE_COLOR};font-size:15px">${escapeHTML(r.data.id)}<br><span style="color:${MUTED};font-size:14px">${escapeHTML(date(r.data.createdAt || r.created_at))}・${money(r.data.total)}<br>${escapeHTML(orderProgressLabel(r.data))}</span></td><td style="padding:14px 0;border-bottom:1px solid ${LINE_COLOR};text-align:right;white-space:nowrap;font-size:15px"><a href="${escapeHTML(orderLink(site, r.data.id, r.token))}" style="color:#8a5a2b">查看進度</a></td></tr>`).join('');
  const body = lines(['這是您要查的訂單。', '點「查看進度」，就會打開那一筆。']) + `<table role="presentation" style="width:100%;border-collapse:collapse;margin:20px 0;border-top:1px solid ${LINE_COLOR}">${items}</table>` + small('如果不是您查的，可以不用理這封信。<br>連結請不要轉寄，打開就看得到訂單。');
  return { subject: '一遇 訂單查詢｜您的訂單連結', html: letter('您在一遇的訂單', body, site) };
}
export async function notifyOrderList(email, rows, env) {
  if (!env.RESEND_API_KEY) return false;
  const site = env.SITE_URL || 'https://encountercoffee2025.com', { subject, html } = orderListEmail(rows, site);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM || '一遇 Encounter Coffee <order@encountercoffee2025.com>', to: [email], ...(env.REPLY_TO || env.OWNER_EMAIL ? { reply_to: env.REPLY_TO || env.OWNER_EMAIL } : {}), subject, html })
  }).catch(() => null);
  return Boolean(res?.ok);
}
