(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var S = window.SITE || {};
  var $ = function (id) { return doc.getElementById(id); };
  var qa = function (sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); };
  var NB = ' ';
  // typographie française pour les textes construits ici
  var T = function (s) { return String(s).replace(/ ([:;?!»])/g, NB + '$1').replace(/« /g, '«' + NB); };
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var reduce = function () { return !!mqReduce.matches; };

  /* ---------- Réglages du site (site-config.js) ---------- */
  if (S.product) {
    qa('[data-site="product"]').forEach(function (n) { n.textContent = S.product; });
    doc.title = T(S.product + ' : pointage, congés et messages pour toutes les équipes');
  }
  var coords = $('coords');
  function copyBtn(text) {
    var b = doc.createElement('button');
    b.type = 'button'; b.className = 'copy'; b.textContent = 'Copier';
    b.addEventListener('click', function () {
      var done = function () { b.textContent = 'Copié'; setTimeout(function () { b.textContent = 'Copier'; }, 1800); };
      var fallback = function () {
        var t = doc.createElement('textarea');
        t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0';
        doc.body.appendChild(t); t.select();
        try { doc.execCommand('copy'); done(); } catch (e) { /* rien à faire */ }
        t.remove();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
    });
    return b;
  }
  if (coords && (S.email || S.phone)) {
    var none = $('coords-none'); if (none) none.remove();
    [['mailto:' + S.email, S.email], ['tel:' + String(S.phone || '').replace(/\s+/g, ''), S.phone]].forEach(function (c) {
      if (!c[1]) return;
      var row = doc.createElement('div'); row.className = 'row';
      var a = doc.createElement('a'); a.href = c[0]; a.textContent = c[1];
      row.appendChild(a); row.appendChild(copyBtn(c[1])); coords.appendChild(row);
    });
  }

  /* ---------- Données des métiers ---------- */
  var DATA = JSON.parse($('sectors-data').textContent);
  var SEC = DATA.sectors, BY = {};
  SEC.forEach(function (s) { BY[s.k] = s; });
  function svg(name) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + DATA.icons[name] + '</svg>'; }
  var PHRASE = { 'Matin': 'du matin', 'Midi': 'du midi', 'Soir': 'du soir', 'Après-midi': 'de l’après-midi' };
  var SHIFT_ICON = { 'Matin': 'sun', 'Midi': 'sun', 'Soir': 'moon', 'Après-midi': 'sunset' };
  var TEAM = [['Tom Garnier', 'TG', 12], ['Hugo Perrin', 'HP', 5], ['Mathis Roche', 'MR', 22], ['Léa Fontaine', 'LF', null], ['Yasmine Lopez', 'YL', null]];

  function mins(t) { var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }
  function hhmm(m) { m = ((m % 1440) + 1440) % 1440; var h = Math.floor(m / 60), n = m % 60; return (h < 10 ? '0' : '') + h + ':' + (n < 10 ? '0' : '') + n; }
  function dur(a, b) { var d = mins(b) - mins(a); if (d < 0) d += 1440; return Math.floor(d / 60) + 'h' + ('0' + (d % 60)).slice(-2); }
  function dateStr() {
    try {
      var s = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
      return s.charAt(0).toUpperCase() + s.slice(1);
    } catch (e) { return 'Aujourd’hui'; }
  }
  function setText(id, txt) { var n = $(id); if (n) n.textContent = T(txt); }

  /* ---------- Démo : l'employé pointe, le responsable le voit ---------- */
  var heroEl = $('demo');
  var cur = BY.restauration, phase = 'idle', touched = false;
  var clockAnim = 0, toastTimer = 0, autoTimer = 0, floodRef = null, liveTimer = 0;

  var rowsEl = $('b-rows');
  TEAM.forEach(function (m) {
    var r = doc.createElement('div');
    r.className = 'b-row';
    r.innerHTML = '<span class="b-av">' + m[1] + '</span><div class="b-who"><b>' + m[0] + '</b><small></small></div><span class="chip"></span>';
    rowsEl.appendChild(r);
  });
  var rows = qa('.b-row', rowsEl);

  function say(msg) {
    var l = $('live'); if (!l) return;
    l.textContent = '';
    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () { l.textContent = T(msg); }, 60);
  }
  function bump(el) {
    if (!el) return;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
  function toast(title, sub) {
    var el = $('toast'); if (!el) return;
    setText('t-title', title); setText('t-sub', sub);
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 4600);
  }
  function hideToast() { clearTimeout(toastTimer); var el = $('toast'); if (el) el.classList.remove('on'); }

  function animateClock(from, to, ms) {
    cancelAnimationFrame(clockAnim);
    var el = $('p-clock'), t0 = null;
    if (!ms) { el.textContent = hhmm(to); return; }
    function step(ts) {
      if (t0 === null) t0 = ts;
      var k = Math.min(1, (ts - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = hhmm(Math.round(from + (to - from) * e));
      if (k < 1) clockAnim = requestAnimationFrame(step);
    }
    clockAnim = requestAnimationFrame(step);
  }

  function render() {
    var sh = cur.shifts[cur.si], t = cur.t, t2 = cur.t2, d = dur(t, t2);
    var hero = $('p-hero'), punch = $('punch');
    // téléphone
    hero.className = 'p-hero' + (phase === 'in' ? ' run' : '');
    $('p-ic').innerHTML = svg(SHIFT_ICON[sh]);
    setText('p-svc', phase === 'idle' ? 'Service ' + PHRASE[sh] + ' détecté' : phase === 'in' ? 'Service ' + PHRASE[sh] : 'Service ' + PHRASE[sh] + ' terminé');
    $('p-chip').hidden = phase !== 'in';
    if (phase !== 'out') $('p-clock').textContent = t;
    setText('p-sub', phase === 'idle' ? 'Heure actuelle · vous pouvez pointer votre arrivée' : phase === 'in' ? 'Commencé à ' + t : 'Commencé à ' + t + ' · ' + d);
    punch.className = 'p-punch' + (phase === 'in' ? ' out' : phase === 'out' ? ' ghost' : (touched ? '' : ' pulse'));
    $('punch-l').textContent = phase === 'idle' ? 'Pointer mon arrivée' : phase === 'in' ? 'Pointer mon départ' : 'Rejouer la démonstration';
    $('p-hint').hidden = phase !== 'in';
    var y = cur.y, day = phase === 'out' ? 'Aujourd’hui' : 'Hier';
    var iShift = phase === 'out' ? sh : y[0], a = phase === 'out' ? t : y[1], b = phase === 'out' ? t2 : y[2], dd = phase === 'out' ? d : y[3];
    setText('p-day', day);
    $('p-item').innerHTML = '<span class="pi-ic">' + svg(SHIFT_ICON[iShift]) + '</span><div class="pi-tx"><b>' + T(iShift + ' · ' + a + ' → ' + b) + '</b><small>' + T(dd + ' · enregistré') + '</small></div><span class="chip ok">Validé</span>';
    setText('p-date', dateStr());
    // tableau du responsable
    setText('b-sub', dateStr() + ' · voici la situation de votre équipe.');
    setText('b-time', phase === 'out' ? t2 : t);
    var n = phase === 'in' ? 4 : 3;
    var cnt = $('b-in');
    if (cnt.textContent !== String(n)) { cnt.textContent = n; bump(cnt.parentNode); }
    TEAM.forEach(function (m, i) {
      var small = rows[i].querySelector('small'), chip = rows[i].querySelector('.chip');
      if (m[2] !== null) {
        chip.className = 'chip ok'; chip.textContent = 'En service';
        small.textContent = T(sh + ' · depuis ' + hhmm(mins(t) - m[2]));
      } else if (i === 3 && phase === 'in') {
        chip.className = 'chip ok'; chip.textContent = 'En service';
        small.textContent = T(sh + ' · depuis ' + t);
      } else if (i === 3 && phase === 'out') {
        chip.className = 'chip'; chip.textContent = 'Terminé';
        small.textContent = T(sh + ' · ' + t + ' → ' + t2);
      } else {
        chip.className = 'chip'; chip.textContent = 'Pas pointé';
        small.textContent = 'Aucun pointage aujourd’hui';
      }
    });
    // version mobile (sans tableau)
    setText('mm-text', phase === 'in' ? 'Côté responsable : Léa vient de pointer, 4 personnes en service.'
      : phase === 'out' ? 'Côté responsable : Léa a terminé son service, 3 personnes en service.'
      : 'Côté responsable : 3 personnes en service.');
  }

  function go(next) {
    var prev = phase;
    phase = next;
    var sh = cur.shifts[cur.si], t = cur.t, t2 = cur.t2, d = dur(t, t2);
    render();
    if (next === 'in') {
      rows[3].classList.remove('flash'); void rows[3].offsetWidth; rows[3].classList.add('flash');
      bump($('mgr-mini'));
      toast('Léa Fontaine a pointé', t + ' · Service ' + PHRASE[sh]);
      say('Léa a pointé à ' + t + '. Le responsable la voit aussitôt en service : 4 personnes en service.');
    } else if (next === 'out') {
      if (prev === 'in') {
        $('p-clock').textContent = t;
        animateClock(mins(t), mins(t2), reduce() ? 0 : 900);
      }
      rows[3].classList.remove('flash'); void rows[3].offsetWidth; rows[3].classList.add('flash');
      bump($('mgr-mini'));
      toast('Léa Fontaine a terminé', t2 + ' · ' + d);
      say('Léa a pointé son départ à ' + t2 + ', après ' + d + '. Le responsable voit 3 personnes en service.');
    } else {
      cancelAnimationFrame(clockAnim);
      hideToast();
      say('Démonstration remise au début.');
    }
  }

  var punch = $('punch');
  punch.addEventListener('click', function () {
    touched = true; cancelAuto();
    if (phase === 'idle') go('in'); else if (phase === 'in') go('out'); else go('idle');
  });
  function cancelAuto() { clearTimeout(autoTimer); autoTimer = 0; }

  /* ---------- Choix de l'activité : l'application prend les couleurs ---------- */
  var picks = qa('.pick'), pickBy = {};
  picks.forEach(function (b) { pickBy[b.getAttribute('data-k')] = b; });

  function setTheme(s) {
    var st = root.style;
    st.setProperty('--base', s.base); st.setProperty('--accent', s.accent); st.setProperty('--on-accent', s.on_accent);
    st.setProperty('--accent-soft', s.soft); st.setProperty('--accent-ink', s.ink);
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', s.base);
  }

  function flood(from, base, delay) {
    var bg = heroEl.querySelector('.hero-bg');
    if (floodRef) { try { floodRef.finish(); } catch (e) { /* déjà terminée */ } }
    if (reduce() || !bg || !bg.animate) { root.style.setProperty('--hero', base); return; }
    var hr = heroEl.getBoundingClientRect(), x = hr.width / 2, y = hr.height / 2;
    if (from) {
      var r = from.getBoundingClientRect();
      x = r.left + r.width / 2 - hr.left; y = r.top + r.height / 2 - hr.top;
    }
    var R = Math.ceil(Math.hypot(Math.max(x, hr.width - x), Math.max(y, hr.height - y)));
    var f = doc.createElement('div');
    f.className = 'flood'; f.style.background = base;
    f.style.clipPath = 'circle(0px at ' + x + 'px ' + y + 'px)';
    bg.insertBefore(f, bg.firstChild);
    var a = f.animate(
      [{ clipPath: 'circle(0px at ' + x + 'px ' + y + 'px)' }, { clipPath: 'circle(' + R + 'px at ' + x + 'px ' + y + 'px)' }],
      { duration: 760, delay: delay || 0, easing: 'cubic-bezier(.22,.7,.18,1)', fill: 'both' });
    floodRef = a;
    a.onfinish = function () {
      root.style.setProperty('--hero', base);
      f.remove();
      if (floodRef === a) floodRef = null;
    };
  }

  function applySector(k, o) {
    o = o || {};
    var s = BY[k]; if (!s) return;
    var same = (s === cur);
    cur = s;
    picks.forEach(function (b) {
      var on = b.getAttribute('data-k') === k;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    setTheme(s);
    if (!same) flood(o.from || pickBy[k], s.base, o.delay);
    qa('.lt').forEach(function (n) { n.textContent = s.letters; });
    setText('p-org', s.org);
    setText('sector-line', s.line);
    phase = 'idle';
    cancelAnimationFrame(clockAnim);
    hideToast();
    render();
    if (o.announce) say('Activité choisie : ' + s.label + '. Les couleurs de la démonstration changent.');
  }

  var group = doc.querySelector('.picks');
  group.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.pick') : null;
    if (!b) return;
    touched = true; cancelAuto();
    applySector(b.getAttribute('data-k'), { from: b, announce: true });
  });
  group.addEventListener('keydown', function (e) {
    var i = picks.indexOf(doc.activeElement); if (i < 0) return;
    var n = picks.length, to = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % n;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + n) % n;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = n - 1;
    if (to < 0) return;
    e.preventDefault();
    touched = true; cancelAuto();
    picks[to].focus();
    applySector(picks[to].getAttribute('data-k'), { from: picks[to], announce: true });
  });

  // les mots de la bande « pour qui » et les tuiles ramènent à la démo, dans le métier choisi
  qa('.sw, .tile').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      var k = el.getAttribute('data-k');
      touched = true; cancelAuto();
      heroEl.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
      applySector(k, { from: pickBy[k], delay: reduce() ? 0 : 420, announce: true });
      setTimeout(function () { try { pickBy[k].focus({ preventScroll: true }); } catch (e) { /* ancien navigateur */ } }, reduce() ? 0 : 600);
    });
  });

  /* ---------- Mise à l'échelle des maquettes (tableau, téléphone) ---------- */
  function fit() {
    qa('.fit').forEach(function (f) {
      var ui = f.firstElementChild;
      if (!ui || !f.clientWidth) return;
      ui.style.transform = 'scale(' + (f.clientWidth / ui.offsetWidth) + ')';
      f.classList.add('ok');
    });
  }
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(fit);
    qa('.fit').forEach(function (f) { ro.observe(f); });
  }
  window.addEventListener('resize', fit);

  /* ---------- Visionneuse des écrans du responsable ---------- */
  var tabs = qa('#feat [role="tab"]'), panels = qa('#feat [role="tabpanel"]');
  function selectTab(i, focus, animate) {
    tabs.forEach(function (t, j) { t.setAttribute('aria-selected', i === j ? 'true' : 'false'); t.tabIndex = i === j ? 0 : -1; });
    panels.forEach(function (p, j) {
      p.classList.toggle('off', i !== j);
      p.setAttribute('aria-hidden', i !== j ? 'true' : 'false');
      p.classList.remove('show');
      if (i === j && animate && !reduce()) { void p.offsetWidth; p.classList.add('show'); }
    });
    if (focus) tabs[i].focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { selectTab(i, false, true); });
    t.addEventListener('keydown', function (e) {
      var n = tabs.length, to = -1;
      if (e.key === 'ArrowRight') to = (i + 1) % n;
      else if (e.key === 'ArrowLeft') to = (i - 1 + n) % n;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = n - 1;
      if (to < 0) return;
      e.preventDefault(); selectTab(to, true, true);
    });
  });
  if (tabs.length) selectTab(0, false, false);

  /* ---------- Démarrage ---------- */
  applySector('restauration');
  fit();
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fit);
  // la démonstration joue une fois toute seule, tant que le visiteur n'a rien touché
  if (!reduce()) {
    autoTimer = setTimeout(function () {
      autoTimer = 0;
      if (touched || phase !== 'idle') return;
      var r = heroEl.getBoundingClientRect();
      if (r.bottom < 160 || r.top > (window.innerHeight || 800)) return;
      go('in');
    }, 2000);
  }
})();
