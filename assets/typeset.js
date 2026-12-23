/* 中文斷行：避免最後一行只剩一兩個字，也避免把一個詞拆成兩行。
   瀏覽器各自的斷行結果不同（iPhone 的 Safari 尤其容易把標題切成「底／子。」），所以由這裡標出不能拆開的字：
   - 標題：依標點分成一段一段（tw-p），整段放不下才換行；段內的詞（tw-w）不拆開。
   - 內文：最後幾個字綁在一起（tw-w），要換行就一起換。
   只處理中文頁面；後台與頁面編輯模式（?edit=1）不處理。cloud.js 讀寫頁面文字時認得這些標記。 */
(() => {
  'use strict';
  if (document.documentElement.dataset.lang === 'en' || document.body.dataset.page === 'admin') return;
  if (new URLSearchParams(location.search).get('edit') === '1') return;

  const CJK = /[\u3400-\u9fff]/, SKIP = 'script,style,noscript,textarea,select,input,svg,tw-p,tw-w,[data-no-typeset]';
  const CLOSE = /^[，。、；：！？」』）》〉】・．,.!?:;)\]…—～%]+$/, OPEN = /[「『（《〈【(\[]$/;
  const HEADS = 'h1,h2,h3,summary,.catalog-name,.order-note span,.order-cancel small', HEAD_TAIL = 4, BODY_TAIL = 6;
  const segmenter = window.Intl?.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
  const size = s => s.replace(/[\s，。、；：！？「」『』（）《》〈〉【】・．,.!?:;()…—～]/g, '').length;

  // 拆成詞；標點跟著前一個詞，左括號與左引號跟著後一個詞
  function words(text) {
    // 用間隔號或空格分開的短名稱（例如「耶加雪菲」）整個不拆；其餘交給瀏覽器內建的斷詞
    const parts = text.match(/[^・\s]+[・\s]*|[・\s]+/g) || [], named = /[・\s]/.test(text.trim()), out = [];
    const raw = parts.flatMap(p => named && size(p) <= 6 || !segmenter ? (size(p) <= 6 ? [p] : Array.from(p)) : Array.from(segmenter.segment(p), s => s.segment));
    for (const w of raw) {
      const last = out.length - 1;
      if (last >= 0 && !/\s$/.test(out[last]) && (CLOSE.test(w) || OPEN.test(out[last]))) out[last] += w;
      else out.push(w);
    }
    return out;
  }
  // 從結尾往前併，直到最後一組至少有 min 個字
  function joinTail(list, min) {
    const out = list.slice();
    while (out.length > 1 && size(out[out.length - 1]) < min) { const last = out.pop(); out[out.length - 1] += last; }
    return out;
  }
  const make = (tag, content) => { const n = document.createElement(tag); n.append(content); return n };

  function wordNodes(text, min) {
    const frag = document.createDocumentFragment();
    joinTail(words(text), Math.min(min, Math.ceil(size(text) / 2))).forEach((w, i) => {
      if (!w.trim()) { frag.append(w); return }
      if (i) frag.append(document.createElement('wbr'));
      frag.append(w.trim().length > 1 ? make('tw-w', w) : w);
    });
    return frag;
  }
  // 彈性排版（flex／grid）的容器會把每個標記當成獨立一欄，所以先包成一塊
  const place = (node, frag) => node.replaceWith(/flex|grid/.test(getComputedStyle(node.parentElement).display) ? make('tw-p', frag) : frag);
  function heading(node) {
    const text = node.data, lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0], body = text.trim();
    const phrases = body.match(/[^，。；！？：]+[，。；！？：]*[」』）]*|[，。；！？：]+/g) || [body];
    const frag = document.createDocumentFragment();
    if (lead) frag.append(lead);
    if (phrases.length < 2) frag.append(wordNodes(body, HEAD_TAIL));
    else phrases.forEach(p => frag.append(make('tw-p', wordNodes(p, HEAD_TAIL))));
    if (trail) frag.append(trail);
    place(node, frag);
  }
  function paragraph(node) {
    const text = node.data, trail = text.match(/\s*$/)[0], body = text.slice(0, text.length - trail.length);
    const list = joinTail(words(body), Math.min(BODY_TAIL, Math.ceil(size(body) / 3))), tail = list.pop();
    if (!list.length || tail.trim().length < 2 || tail.length > 14) return;
    const gap = tail.match(/^\s*/)[0], frag = document.createDocumentFragment();
    frag.append(list.join('') + gap, document.createElement('wbr'), make('tw-w', tail.slice(gap.length)));
    if (trail) frag.append(trail);
    place(node, frag);
  }

  // 這段文字後面（同一個區塊內）沒有其他字了，才是一行的結尾
  function endsLine(node, block) {
    for (let n = node; n !== block; n = n.parentNode) {
      for (let s = n.nextSibling; s; s = s.nextSibling) {
        if (s.nodeName === 'BR') return true;
        if (size(s.textContent)) return s.nodeType === 1 && !/^inline/.test(getComputedStyle(s).display);
      }
    }
    return true;
  }
  function typeset(root) {
    if (!root.isConnected) return;
    const nodes = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (CJK.test(walker.currentNode.data)) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const parent = node.parentElement;
      if (!parent || parent.closest(SKIP) || size(node.data) < 2) continue;
      if (parent.closest('button') && !parent.closest('.catalog-name')) continue;
      if (parent.closest(HEADS)) { if (size(node.data) > 4) heading(node); continue }
      let block = parent;
      while (block.parentElement && getComputedStyle(block).display === 'inline') block = block.parentElement;
      if (!endsLine(node, block)) continue;
      if (size(node.data) > 5) paragraph(node);
      else if (size(block.textContent) > size(node.data)) place(node, make('tw-w', node.data));
    }
  }

  const areas = () => document.querySelectorAll('main,.site-footer,footer');
  const observer = new MutationObserver(records => {
    const changed = new Set();
    for (const r of records) {
      const el = r.type === 'characterData' ? r.target.parentElement : r.target;
      if (el && el.closest?.('main,.site-footer,footer') && !el.closest('tw-p,tw-w')) changed.add(el);
    }
    changed.forEach(el => { if (![...changed].some(o => o !== el && o.contains(el))) typeset(el) });
    observer.takeRecords();
  });
  areas().forEach(typeset);
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
})();
