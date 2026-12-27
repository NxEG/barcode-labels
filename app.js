/* ملصقات باركود — مولّد ملصقات أسعار عربى، بدون إنترنت وبدون حساب.
   الأساس: ZelkeyZZ/barcode-label-generator (MIT) — التفاصيل فى NOTICE وlicenses.html */
(function () {
  'use strict';

  var KEY = 'barcode-labels-v1';
  var AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  var HI = '٠١٢٣٤٥٦٧٨٩';
  var FA = '۰۱۲۳۴۵۶۷۸۹';

  function toAr(s) {
    return String(s == null ? '' : s).replace(/[0-9]/g, function (d) { return AR[+d]; });
  }
  function toLatin(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String(HI.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String(FA.indexOf(d)); });
  }
  function num(v) {
    var f = parseFloat(toLatin(v).replace(/[^\d.\-]/g, ''));
    return isFinite(f) ? f : 0;
  }
  function money(n) {
    var r = Math.round(n * 100) / 100;
    return (r % 1 === 0 ? String(r) : r.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ── مقاسات ── */
  var SIZES = { '50x30': [50, 30], '40x25': [40, 25], '58x40': [58, 40], '70x36': [70, 36] };
  var PAGE_W = 198, PAGE_H = 285;      // A4 ناقص هوامش ٦مم

  var state = { items: [], size: '50x30', next: 200000000001, guides: true };

  /* ── باركود ── */
  function eanCheck(digits) {
    var sum = 0, n = digits.length;
    for (var i = 0; i < n; i++) {
      var d = +digits[n - 1 - i];
      sum += d * (i % 2 === 0 ? 3 : 1);
    }
    return (10 - (sum % 10)) % 10;
  }
  function eanOk(code) {
    var body = code.slice(0, -1), chk = +code.slice(-1);
    return eanCheck(body) === chk;
  }
  function genEan(len) {
    var body = String(state.next++).slice(0, len - 1);
    while (body.length < len - 1) body = '0' + body;
    return body + eanCheck(body);
  }
  function genCode(type) {
    if (type === 'EAN8') return genEan(8);
    if (type === 'CODE128') return 'SKU' + String(state.next++).slice(-8);
    return genEan(13);
  }
  // يرجع {code} أو {error}
  function normalizeBarcode(raw, type) {
    var v = toLatin(raw).trim();
    if (type === 'CODE128') {
      var ascii = v.replace(/[^\x20-\x7E]/g, '');
      if (!ascii) return { error: 'باركود CODE128 لازم يكون حروف أو أرقام لاتينية.' };
      return { code: ascii };
    }
    var digits = v.replace(/\D/g, '');
    var want = type === 'EAN8' ? 8 : 13;
    if (!digits) return { error: 'اكتب الباركود أو دوس «توليد باركود جديد».' };
    if (digits.length === want - 1) {
      digits = digits + eanCheck(digits);
      return { code: digits, fixed: true };
    }
    if (digits.length !== want) {
      return { error: 'باركود ' + (type === 'EAN8' ? 'EAN-8' : 'EAN-13') + ' لازم ' + toAr(want) + ' رقم (أو ' + toAr(want - 1) + ' وبنحسب آخر رقم).' };
    }
    if (!eanOk(digits)) {
      return { error: 'آخر رقم (check digit) مش مطابق للرقم — راجع الباركود أو خليه ' + toAr(want - 1) + ' رقم وإحنا نحسبه.' };
    }
    return { code: digits };
  }

  /* ── تخزين ── */
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* تجاهل */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s && Array.isArray(s.items)) state = { items: s.items, size: SIZES[s.size] ? s.size : '50x30', next: s.next || state.next, guides: s.guides !== false };
    } catch (e) { /* تجاهل */ }
  }

  /* ── الصفحات ── */
  function grid() {
    var s = SIZES[state.size];
    var cols = Math.max(1, Math.floor(PAGE_W / s[0]));
    var rows = Math.max(1, Math.floor(PAGE_H / s[1]));
    return { w: s[0], h: s[1], cols: cols, rows: rows, per: cols * rows };
  }
  function expand() {
    var out = [];
    state.items.forEach(function (it) {
      for (var i = 0; i < it.qty; i++) out.push(it);
    });
    return out;
  }

  function labelNode(it) {
    var box = el('div', 'label');
    box.appendChild(el('div', 'lb-name', it.name || '—'));
    var bc = el('div', 'lb-bc');
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('direction', 'ltr');
    svg.style.direction = 'ltr';
    svg.style.unicodeBidi = 'isolate';
    bc.appendChild(svg);
    box.appendChild(bc);
    var foot = el('div', 'lb-foot');
    var v = [it.size, it.color].filter(Boolean).join(' · ');
    foot.appendChild(el('span', 'lb-var', v));
    foot.appendChild(el('span', 'lb-price', it.price === '' ? '' : money(num(it.price)) + ' ج.م'));
    box.appendChild(foot);
    box._svg = svg;
    box._it = it;
    return box;
  }

  function drawBarcode(svg, it) {
    try {
      JsBarcode(svg, it.barcode, {
        format: it.type, width: 2, height: 46, displayValue: true,
        fontSize: 15, textMargin: 0, margin: 0, background: '#ffffff', lineColor: '#000000'
      });
      var w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
      if (w > 0 && h > 0) {
        svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        svg.removeAttribute('width'); svg.removeAttribute('height');
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      }
    } catch (e) {
      svg.parentNode.appendChild(el('span', 'lb-var', 'باركود غير صالح'));
    }
  }

  function render() {
    var stage = $('stage');
    stage.innerHTML = '';
    var labels = expand();
    $('count').textContent = toAr(labels.length) + ' ملصق';
    $('printHint').style.display = labels.length ? 'none' : 'block';
    $('printBtn').disabled = labels.length === 0;

    if (!labels.length) {
      var holder0 = el('div', 'empty', 'مفيش ملصقات لسه. اكتب منتج واضغط «أضف الملصقات»، أو استورد ملف CSV.');
      stage.appendChild(holder0);
      $('perPageHint').textContent = 'الصفحة الواحدة تشيل ' + toAr(grid().per) + ' ملصق بمقاس ' + toAr(SIZES[state.size][0]) + '×' + toAr(SIZES[state.size][1]) + ' مم.';
      return;
    }

    var g = grid();
    var inner = el('div', 'stage-inner');
    var pages = Math.ceil(labels.length / g.per);
    var idx = 0;
    for (var p = 0; p < pages; p++) {
      var page = el('div', 'page');
      page.setAttribute('data-size', state.size);
      page.style.width = (PAGE_W + 12) + 'mm';
      page.style.height = (PAGE_H + 12) + 'mm';
      page.style.gridTemplateColumns = 'repeat(' + g.cols + ', ' + g.w + 'mm)';
      page.style.gridAutoRows = g.h + 'mm';
      page.style.justifyContent = 'center';
      for (var c = 0; c < g.per && idx < labels.length; c++, idx++) {
        page.appendChild(labelNode(labels[idx]));
      }
      inner.appendChild(page);
    }
    stage.appendChild(inner);

    // ارسم الباركود بعد الإدراج
    Array.prototype.forEach.call(inner.querySelectorAll('.label'), function (node) {
      drawBarcode(node._svg, node._it);
    });

    fit(inner);
    $('perPageHint').textContent = 'الصفحة الواحدة تشيل ' + toAr(g.per) + ' ملصق (' + toAr(g.cols) + '×' + toAr(g.rows) + ') بمقاس ' + toAr(g.w) + '×' + toAr(g.h) + ' مم — إجمالى ' + toAr(pages) + ' صفحة.';
  }

  function renderList() {
    var box = $('itemList');
    box.innerHTML = '';
    state.items.forEach(function (it, i) {
      var row = el('div', 'itm');
      row.appendChild(el('span', 'nm', it.name));
      var meta = [];
      if (it.price !== '') meta.push(money(num(it.price)) + ' ج.م');
      meta.push('× ' + toAr(it.qty));
      row.appendChild(el('span', 'meta', meta.join(' · ')));
      var del = el('button', 'del', '×');
      del.type = 'button';
      del.setAttribute('aria-label', 'حذف ' + it.name);
      del.addEventListener('click', function () {
        state.items.splice(i, 1); save(); renderList(); render();
      });
      row.appendChild(del);
      box.appendChild(row);
    });
  }

  function fit(inner) {
    var pagePx = PAGE_W * 96 / 25.4;
    var avail = $('stage').clientWidth - 20;
    var scale = Math.min(1, avail / pagePx);
    inner.style.transform = 'scale(' + scale + ')';
    // نخلّى الارتفاع المحسوب يطابق المصغّر عشان مفيش فراغ
    var h = inner.firstChild ? inner.firstChild.getBoundingClientRect().height : 0;
    $('stage').style.height = '';
    if (scale < 1) {
      var total = inner.scrollHeight * scale;
      $('stage').style.height = Math.ceil(total) + 'px';
    }
  }

  /* ── إضافة ── */
  function hint(msg, warn) {
    var h = $('hint');
    h.textContent = msg;
    h.className = 'hint' + (warn ? ' warn' : '');
  }

  function addFromForm() {
    var name = $('pName').value.trim();
    var type = $('pType').value;
    var rawCode = $('pBarcode').value;
    if (!name) { hint('اكتب اسم المنتج الأول.', true); $('pName').focus(); return; }
    var bc = normalizeBarcode(rawCode, type);
    if (bc.error) { hint(bc.error, true); $('pBarcode').focus(); return; }
    var qty = Math.max(1, Math.min(200, Math.round(num($('pQty').value) || 1)));
    var item = {
      name: name, barcode: bc.code, type: type,
      price: $('pPrice').value.trim(), qty: qty,
      size: $('pSize').value.trim(), color: $('pColor').value.trim()
    };
    state.items.push(item);
    save(); renderList(); render();
    hint('اتضاف «' + name + '» × ' + toAr(qty) + ' ملصق.' + (bc.fixed ? ' وكمّلت رقم التحقق فى الباركود.' : ''), false);
    $('pName').value = ''; $('pPrice').value = ''; $('pSize').value = ''; $('pColor').value = '';
    $('pBarcode').value = genCode(type);
    $('pQty').value = '١';
    save();
    $('pName').focus();
  }

  /* ── CSV ── */
  var ALIAS = {
    name: ['name', 'product', 'product name', 'الاسم', 'اسم المنتج', 'المنتج', 'الصنف', 'اسم'],
    barcode: ['barcode', 'code', 'sku', 'الباركود', 'باركود', 'الكود', 'كود'],
    price: ['price', 'السعر', 'سعر'],
    qty: ['qty', 'quantity', 'count', 'العدد', 'عدد', 'الكمية', 'كمية'],
    size: ['size', 'المقاس', 'مقاس'],
    color: ['color', 'colour', 'اللون', 'لون'],
    type: ['type', 'النوع', 'نوع']
  };
  function pick(row, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (row[keys[i]] != null && String(row[keys[i]]).trim() !== '') return String(row[keys[i]]).trim();
    }
    return '';
  }
  function importCsv(file) {
    Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete: function (res) {
        var rows = res.data || [];
        if (!rows.length) { hint('الملف فاضى أو مش CSV مفهوم.', true); return; }
        var heads = Object.keys(rows[0]).map(function (h) { return h.replace(/^\uFEFF/, '').trim(); });
        var lower = {};
        heads.forEach(function (h) { lower[h.toLowerCase()] = h; });
        var map = {}, found = 0;
        Object.keys(ALIAS).forEach(function (field) {
          for (var i = 0; i < ALIAS[field].length; i++) {
            var k = ALIAS[field][i].toLowerCase();
            if (lower[k]) { map[field] = lower[k]; found++; break; }
          }
        });
        if (!map.name) { hint('الملف لازم يكون فيه عمود للاسم (name أو الاسم).', true); return; }
        var added = 0, labels = 0, bad = [];
        rows.forEach(function (row, i) {
          var name = pick(row, [map.name]);
          if (!name) { bad.push('صف ' + toAr(i + 2) + ' (اسم فاضى)'); return; }
          var type = (pick(row, [map.type]) || 'EAN13').toUpperCase();
          if (type.indexOf('128') > -1) type = 'CODE128';
          else if (type.indexOf('8') > -1) type = 'EAN8';
          else type = 'EAN13';
          var raw = pick(row, [map.barcode]);
          if (!raw) raw = genCode(type);
          var bc = normalizeBarcode(raw, type);
          if (bc.error) { bad.push('صف ' + toAr(i + 2) + ' (' + raw + ')'); return; }
          var qty = Math.max(1, Math.min(200, Math.round(num(pick(row, [map.qty])) || 1)));
          state.items.push({
            name: name, barcode: bc.code, type: type,
            price: pick(row, [map.price]), qty: qty,
            size: pick(row, [map.size]), color: pick(row, [map.color])
          });
          added++; labels += qty;
        });
        save(); renderList(); render();
        $('csvFileName');
        if (added) {
          hint('اتضاف ' + toAr(added) + ' منتج (' + toAr(labels) + ' ملصق) من «' + file.name + '».' +
            (bad.length ? ' و' + toAr(bad.length) + ' صف اتخطى: ' + bad.slice(0, 5).join(' · ') + (bad.length > 5 ? ' …' : '') : ''), bad.length > 0);
        } else {
          hint('مفيش صف اتضاف — راجع أعمدة الملف والباركود.', true);
        }
      },
      error: function () { hint('مش قادر أقرا الملف. جرّب CSV بسيط (فاصلة بين الأعمدة).', true); }
    });
  }

  /* ── ربط ── */
  function bind() {
    $('addBtn').addEventListener('click', addFromForm);
    $('genBtn').addEventListener('click', function () {
      $('pBarcode').value = genCode($('pType').value);
      save();
    });
    $('pType').addEventListener('change', function () {
      var t = $('pType').value;
      $('pBarcode').placeholder = t === 'EAN13' ? '٢٠١٧٨٢٠٢٠١٧٨' : (t === 'EAN8' ? '٢٠١٧٨٢٠٢' : 'SKU-0001');
    });
    $('labelSize').addEventListener('change', function () {
      state.size = $('labelSize').value; save(); renderList(); render();
    });
    $('csvBtn').addEventListener('click', function () { $('csvFile').click(); });
    $('csvFile').addEventListener('change', function () {
      if (this.files && this.files[0]) importCsv(this.files[0]);
      this.value = '';
    });
    $('clearBtn').addEventListener('click', function () {
      if (!state.items.length) { hint('مفيش حاجة تتمسح.'); return; }
      if (!window.confirm('تمسح كل الملصقات (' + toAr(expand().length) + ')؟')) return;
      state.items = []; save(); renderList(); render(); hint('اتمسح كل حاجة.');
    });
    $('printBtn').addEventListener('click', function () { window.print(); });
    $('guidesChk').addEventListener('change', function () {
      document.body.classList.toggle('no-guides', !this.checked);
      state.guides = this.checked; save();
    });
    window.addEventListener('resize', function () {
      var inner = document.querySelector('.stage-inner');
      if (inner) fit(inner);
    });
  }

  /* ── بدء ── */
  load();
  bind();
  $('labelSize').value = state.size;
  if (state.guides === false) { $('guidesChk').checked = false; document.body.classList.add('no-guides'); }
  $('pBarcode').value = genCode($('pType').value);
  renderList();
  render();
  if (state.items.length) hint('رجّعت ' + toAr(state.items.length) + ' منتج من آخر مرة (محفوظة على جهازك).');
})();
