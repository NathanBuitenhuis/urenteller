/* Urenteller – app */
(function () {
  'use strict';

  const CFG = window.URENTELLER_CONFIG || {};
  const DEMO = !CFG.endpoint;
  const OPSLAG_LOGIN = 'ut_login';
  const OPSLAG_DATA = 'ut_data';
  const DAGEN = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
  const MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  const RUSTIG = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const $ = (id) => document.getElementById(id);
  let data = null;
  let uren = 8;

  /* ---------- hulpjes ---------- */
  function lees(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function schrijf(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* niets */ } }
  function wis(k) { try { localStorage.removeItem(k); } catch (e) { /* niets */ } }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function euro(x, cent) {
    const n = Number(x) || 0;
    return '€ ' + n.toLocaleString('nl-NL', { minimumFractionDigits: cent ? 2 : 0, maximumFractionDigits: cent ? 2 : 0 });
  }
  function euroSlim(x) { return euro(x, Math.round(x) !== Math.round(x * 100) / 100); }
  function rond(x) { return Math.round(Number((x * 100).toFixed(4))) / 100; }
  function urenTekst(u) { return String(Math.round(u * 100) / 100).replace('.', ','); }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function datum(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function maandag(d) { const m = new Date(d); const w = (m.getDay() + 6) % 7; m.setDate(m.getDate() - w); m.setHours(0, 0, 0, 0); return m; }
  function weekNr(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dag = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - dag);
    return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
  }
  function kortDatum(s) { const d = datum(s); return ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'][d.getDay()] + ' ' + d.getDate() + ' ' + MND[d.getMonth()]; }

  /* ---------- verbinding ---------- */
  async function api(req) {
    if (DEMO) return window.demoApi(req);
    // Geen antwoord binnen 45 seconden telt als geen verbinding, anders blijft de knop op "Opslaan…" staan.
    const stop = new AbortController(); const klok = setTimeout(() => stop.abort(), 45000);
    const r = await fetch(CFG.endpoint, {
      signal: stop.signal, method: 'POST', body: JSON.stringify(req), redirect: 'follow', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    }).then((a) => { if (!a.ok) throw new Error('netwerk'); return a.json(); }).finally(() => clearTimeout(klok));
    return r;
  }
  async function apiMetSleutel(req) {
    const login = lees(OPSLAG_LOGIN);
    req.sleutel = login && login.sleutel;
    const res = await api(req);
    const nu = lees(OPSLAG_LOGIN);
    // Intussen uitgelogd (of iemand anders ingelogd)? Dan dit antwoord niet meer gebruiken.
    if (!nu || nu.sleutel !== req.sleutel) return { ok: false, fout: '' };
    if (res.ok && res.sleutel) schrijf(OPSLAG_LOGIN, { naam: res.naam, sleutel: res.sleutel });
    if (!res.ok && /opnieuw in/i.test(res.fout || '')) { uitloggen(res.fout); }
    return res;
  }
  window.UT = { api: apiMetSleutel, $, esc, euro, euroSlim, urenTekst, rond, toast, toonScherm, open: openBlad, dicht: sluitBlad, vonken, iso, datum, maandag, weekNr, MND, isBeheerder: () => !!(data && data.beheerder) };

  /* ---------- openingsanimatie ---------- */
  function intro() {
    const el = $('intro');
    setTimeout(() => { el.classList.add('weg'); setTimeout(() => el.remove(), 800); }, RUSTIG ? 50 : 2600);
  }

  /* ---------- schermen ---------- */
  function toonScherm(id) {
    ['schermLogin', 'schermOverzicht', 'schermBeheer'].forEach((s) => { $(s).hidden = s !== id; });
    const binnen = id !== 'schermLogin';
    $('nav').hidden = !binnen;
    $('knopUit').hidden = !binnen;
    document.querySelectorAll('.onder button[data-scherm]').forEach((b) => b.classList.toggle('actief', b.dataset.scherm === id));
    window.scrollTo(0, 0);
    if (id === 'schermBeheer' && window.UT.beheer) window.UT.beheer();
    if (id === 'schermOverzicht' && data) renderOverzicht(true);
  }
  document.querySelectorAll('.onder button[data-scherm]').forEach((b) => b.addEventListener('click', () => toonScherm(b.dataset.scherm)));

  function zetStatus(t) { $('status').textContent = t; }

  /* ---------- inloggen ---------- */
  function toonLogin(fout) {
    toonScherm('schermLogin');
    $('loginFout').hidden = !fout; $('loginFout').textContent = fout || '';
    $('demoTip').hidden = !DEMO; $('demoNamen').hidden = !DEMO;
    if (DEMO) {
      $('demoNamen').innerHTML = window.demoNamen().map((n) => '<button data-naam="' + esc(n) + '">' + esc(n) + '</button>').join('');
    }
    zetStatus('');
  }
  $('demoNamen').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-naam]'); if (!b) return;
    $('inNaam').value = b.dataset.naam; $('inPin').value = '1234'; $('inPin').focus();
  });
  async function login() {
    const naam = $('inNaam').value.trim(); const pin = $('inPin').value.trim();
    if (!naam || !pin) { $('loginFout').hidden = false; $('loginFout').textContent = 'Vul je naam en pincode in.'; return; }
    $('knopLogin').disabled = true; $('knopLogin').textContent = 'Even geduld…';
    try {
      const res = await api({ actie: 'login', naam, pin });
      if (!res.ok) { $('loginFout').hidden = false; $('loginFout').textContent = res.fout; return; }
      schrijf(OPSLAG_LOGIN, { naam: res.naam, sleutel: res.sleutel });
      $('inPin').value = '';
      await vernieuw();
    } catch (e) {
      $('loginFout').hidden = false; $('loginFout').textContent = 'Geen verbinding. Probeer het zo opnieuw.';
    } finally { $('knopLogin').disabled = false; $('knopLogin').textContent = 'Inloggen'; }
  }
  $('knopLogin').addEventListener('click', login);
  $('inPin').addEventListener('keydown', (e) => { if (e.key === 'Enter') login(); });
  function uitloggen(fout) { wis(OPSLAG_LOGIN); wis(OPSLAG_DATA); data = null; verzoek = null; $('kopWie').textContent = 'Rinaldo van Wijngaarde'; ['blad', 'bladPersoon'].forEach(sluitBlad); toonLogin(fout); }
  $('knopUit').addEventListener('click', () => uitloggen());

  async function vernieuw() {
    const login = lees(OPSLAG_LOGIN);
    if (!login || !login.sleutel) return toonLogin();
    const bezig = $('knopOpslaan').disabled;
    try {
      const res = await apiMetSleutel({ actie: 'overzicht' });
      if (!res.ok) { if (res.fout && lees(OPSLAG_LOGIN)) zetStatus(res.fout); return; }
      if (!bezig && !$('knopOpslaan').disabled) verzoek = null; // je ziet nu wat er echt is opgeslagen
      zetData(res);
      if (!$('schermLogin').hidden) toonScherm(beginScherm(res));
    } catch (e) {
      if (data) zetStatus('Geen verbinding. Je ziet de gegevens van eerder.');
      else zetStatus('Geen verbinding. Probeer het later opnieuw.');
    }
  }
  function beginScherm(d) { return d.beheerder && !d.persoon.hoofdbedrag ? 'schermBeheer' : 'schermOverzicht'; }
  function zetData(res) {
    data = res; schrijf(OPSLAG_DATA, res);
    $('navBeheer').hidden = !res.beheerder;
    $('kopWie').textContent = res.naam;
    zetStatus('');
    renderOverzicht(false);
  }

  /* ---------- rekenen ---------- */
  function totalen() {
    const p = data.persoon;
    const verdiend = rond(data.boekingen.reduce((s, b) => s + Number(b.bedrag), 0));
    const afgewerkt = rond(Number(p.startsaldo || 0) + verdiend);
    const hoofd = Number(p.hoofdbedrag || 0);
    const open = Math.max(0, rond(hoofd - afgewerkt));
    const pct = hoofd > 0 ? Math.min(1, afgewerkt / hoofd) : 0;
    return { verdiend, afgewerkt, hoofd, open, pct };
  }
  function perWeek() {
    const w = {};
    data.boekingen.forEach((b) => {
      const m = iso(maandag(datum(b.datum)));
      (w[m] = w[m] || { maandag: m, uren: 0, bedrag: 0, items: [] });
      w[m].uren += Number(b.uren); w[m].bedrag += Number(b.bedrag); w[m].items.push(b);
    });
    return Object.values(w).sort((a, b) => (a.maandag < b.maandag ? 1 : -1));
  }

  /* ---------- overzicht tekenen ---------- */
  const telWaarden = {};
  function tel(id, naar, opmaak) {
    const el = $(id); const van = telWaarden[id] || 0; telWaarden[id] = naar;
    if (RUSTIG || van === naar) { el.textContent = opmaak(naar); return; }
    const t0 = performance.now(); const duur = 1300;
    function stap(t) {
      const x = Math.min(1, (t - t0) / duur); const e = 1 - Math.pow(1 - x, 3);
      el.textContent = opmaak(van + (naar - van) * e);
      if (x < 1) requestAnimationFrame(stap);
    }
    requestAnimationFrame(stap);
  }

  function renderOverzicht(opnieuw) {
    if (!data) return;
    const t = totalen(); const p = data.persoon;
    $('groet').textContent = 'Hoi ' + (/\d/.test(data.naam) ? data.naam : data.naam.split(' ')[0]) + '!';
    const metDoel = t.hoofd > 0 && p.spaarpot !== false;
    $('pot').hidden = !metDoel;
    const niveau = (x) => 'translateY(' + (232 - x * 178).toFixed(1) + 'px)';
    const geld = $('geld');
    if (opnieuw) {
      geld.style.transition = 'none'; geld.style.transform = niveau(0); $('balkPct').style.transition = 'none'; $('balkPct').style.width = '0';
      geld.getBoundingClientRect(); geld.style.transition = ''; $('balkPct').style.transition = '';
      Object.keys(telWaarden).forEach((k) => { telWaarden[k] = 0; });
    }
    const pct = metDoel ? t.pct : 0;
    requestAnimationFrame(() => { geld.style.transform = niveau(metDoel ? pct : Math.min(1, t.verdiend / 2000)); $('balkPct').style.width = (pct * 100) + '%'; });

    $('potLabel').textContent = metDoel ? (t.open > 0 ? 'nog te gaan' : 'helemaal vol!') : 'verdiend';
    tel('bedragOpen', metDoel ? t.open : t.verdiend, (x) => (x === t.open && x > 0 && x < 1 ? euro(x, true) : euro(x)));
    $('balkPct').parentNode.hidden = !metDoel;
    $('procent').textContent = metDoel ? Math.floor(rond(pct * 100)) + '% in de pot' : t.hoofd > 0 ? (t.open <= 0 ? 'helemaal afgelost' : '') : 'geen hoofdbedrag ingesteld';
    tel('bedragVerdiend', metDoel ? t.afgewerkt : t.verdiend, (x) => euro(x));
    const totUren = rond(data.boekingen.reduce((s, b) => s + Number(b.uren), 0));
    tel('totaalUren', totUren, (x) => urenTekst(x === totUren ? x : Math.round(x * 2) / 2) + ' uur');
    $('bedragHoofd').textContent = metDoel ? euro(t.hoofd) : '–';
    $('bedragUurloon').textContent = euroSlim(p.uurloon || 0);
    $('knopBoek').hidden = !(p.uurloon > 0);
    $('navBoek').hidden = !(p.uurloon > 0);
    document.querySelector('.hero').classList.toggle('klaar', metDoel && t.open <= 0);

    // voorspelling: gemiddelde van de laatste 4 weken (of korter, als de eerste uren pas net geboekt zijn)
    const eerste = data.boekingen.reduce((s, b) => (!s || b.datum < s ? b.datum : s), '');
    const sindsEerste = eerste ? Math.ceil((datum(iso(new Date())) - datum(eerste)) / 86400000 / 7) : 1;
    const vier = new Date(); vier.setDate(vier.getDate() - 28);
    const recent = data.boekingen.filter((b) => datum(b.datum) >= vier).reduce((s, b) => s + Number(b.bedrag), 0) / Math.min(4, Math.max(1, sindsEerste));
    let v = '';
    if (metDoel && t.open <= 0) v = 'Het hele bedrag is afgewerkt. Top gedaan!';
    else if (metDoel && recent > 0) {
      const weken = Math.ceil(t.open / recent);
      const eind = new Date(); eind.setDate(eind.getDate() + weken * 7);
      v = 'In dit tempo (' + euro(recent) + ' per week) ben je rond <b>' + eind.getDate() + ' ' + MND[eind.getMonth()] + ' ' + eind.getFullYear() + '</b> klaar.';
    } else if (metDoel && startsaldoTekst(p)) v = startsaldoTekst(p);
    $('voorspelling').innerHTML = v;

    // deze week
    const ma = maandag(new Date());
    $('weekLabel').textContent = 'week ' + weekNr(ma);
    const perDag = [0, 0, 0, 0, 0, 0, 0];
    let wU = 0, wB = 0;
    data.boekingen.forEach((b) => {
      const d = datum(b.datum); const i = Math.round((d - ma) / 86400000);
      if (i >= 0 && i < 7) { perDag[i] += Number(b.uren); wU += Number(b.uren); wB += Number(b.bedrag); }
    });
    $('weekUren').textContent = urenTekst(wU);
    $('weekBedrag').textContent = euroSlim(wB);
    const max = Math.max(8, ...perDag);
    const vandaag = (new Date().getDay() + 6) % 7;
    $('balken').innerHTML = perDag.map((u, i) =>
      '<div class="balk' + (u ? '' : ' leeg') + (i === vandaag ? ' vandaag' : '') + '"><em>' + (u ? urenTekst(u) : '') + '</em><i data-h="' + Math.round((u / max) * 100) + '"></i><span>' + DAGEN[i] + '</span></div>').join('');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelectorAll('.balk i').forEach((el, i) => { el.style.transitionDelay = (i * 60) + 'ms'; el.style.height = Math.round(el.dataset.h * 0.8) + 'px'; });
    }));

    // per week
    const weken = perWeek().slice(0, 12);
    $('weekLijst').innerHTML = weken.length ? weken.map((w, i) => {
      const m = datum(w.maandag); const z = new Date(m); z.setDate(z.getDate() + 6);
      const items = w.items.sort((a, b) => (a.datum < b.datum ? 1 : -1)).map((b) =>
        '<div class="regel"><div>' + esc(kortDatum(b.datum)) + ' · ' + urenTekst(b.uren) + ' uur<small>' + euroSlim(b.bedrag) + (b.notitie ? ' · ' + esc(b.notitie) : '') + '</small></div>' +
        '<button data-weg="' + esc(b.id) + '" aria-label="Verwijderen">×</button></div>').join('');
      return '<details' + (i === 0 ? ' open' : '') + '><summary><div>Week ' + weekNr(m) + '<small>' + m.getDate() + ' ' + MND[m.getMonth()] + ' – ' + z.getDate() + ' ' + MND[z.getMonth()] + '</small></div>' +
        '<div style="text-align:right"><b>' + euroSlim(w.bedrag) + '</b><small>' + urenTekst(w.uren) + ' uur</small></div></summary>' + items + '</details>';
    }).join('') : '<p class="leeg">Nog geen uren geboekt.</p>';
  }
  function startsaldoTekst(p) { return p.startsaldo > 0 ? 'Startsaldo van ' + euro(p.startsaldo) + ' is al meegeteld.' : ''; }

  // verwijderen: eerst bevestigen in de knop zelf (geen pop-up)
  $('weekLijst').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-weg]'); if (!b) return;
    e.preventDefault();
    if (!b.classList.contains('zeker')) {
      b.classList.add('zeker'); b.textContent = 'Wissen?'; b.style.color = 'var(--rood)'; b.style.fontSize = '13px';
      setTimeout(() => { if (b.isConnected) { b.classList.remove('zeker'); b.textContent = '×'; b.style.color = ''; b.style.fontSize = ''; } }, 3000);
      return;
    }
    try {
      const res = await apiMetSleutel({ actie: 'verwijder', id: b.dataset.weg });
      if (res.ok) { zetData(res); toast('Verwijderd'); } else toast(res.fout);
    } catch (er) { toast('Geen verbinding'); }
  });

  /* ---------- onderbladen ---------- */
  function openBlad(id) { $(id).hidden = false; document.body.style.overflow = 'hidden'; }
  function sluitBlad(id) { $(id).hidden = true; document.body.style.overflow = ''; }
  document.querySelectorAll('.blad').forEach((bl) => bl.addEventListener('click', (e) => { if (e.target.closest('[data-dicht]')) sluitBlad(bl.id); }));

  /* ---------- uren boeken ---------- */
  function zetUren(u) {
    uren = Math.max(0.5, Math.min(24, Math.round(u * 2) / 2));
    const b = $('urenWaarde'); b.textContent = urenTekst(uren);
    b.classList.add('tik'); setTimeout(() => b.classList.remove('tik'), 150);
    const loon = (data && data.persoon.uurloon) || 0;
    $('somUitleg').textContent = urenTekst(uren) + ' × ' + euroSlim(loon);
    $('somBedrag').textContent = euroSlim(rond(uren * loon));
    document.querySelectorAll('.snel button').forEach((x) => x.classList.toggle('actief', Number(x.dataset.uren) === uren));
  }
  let verzoek = null; // kenmerk van de boeking die onderweg is; zo telt opnieuw opslaan nooit dubbel
  let modus = 'dag';
  let boekWeek = maandag(new Date());
  function zetModus(m) {
    modus = m;
    document.querySelectorAll('#boekTabs button').forEach((b) => b.classList.toggle('actief', b.dataset.modus === m));
    $('modusDag').hidden = m !== 'dag'; $('modusWeek').hidden = m !== 'week';
    if (m === 'week') tekenWeekInvoer(); else zetUren(uren);
  }
  document.querySelectorAll('#boekTabs button').forEach((b) => b.addEventListener('click', () => zetModus(b.dataset.modus)));
  function getal(s) { const n = Number(String(s || '').trim().replace(',', '.')); return isFinite(n) ? n : NaN; }
  function tekenWeekInvoer() {
    const zo = new Date(boekWeek); zo.setDate(zo.getDate() + 6);
    $('bwTitel').textContent = 'Week ' + weekNr(boekWeek);
    $('bwDatums').textContent = boekWeek.getDate() + ' ' + MND[boekWeek.getMonth()] + ' – ' + zo.getDate() + ' ' + MND[zo.getMonth()];
    $('bwVerder').disabled = boekWeek >= maandag(new Date());
    const vandaag = iso(new Date());
    let html = '';
    for (let i = 0; i < 7; i++) {
      const d = new Date(boekWeek); d.setDate(d.getDate() + i); const ds = iso(d);
      const al = data.boekingen.filter((b) => b.datum === ds).reduce((s, b) => s + Number(b.uren), 0);
      const toekomst = ds > vandaag;
      html += '<label class="weekrij' + (toekomst ? ' later' : '') + '"><span><b>' + ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'][i] + '</b> ' + d.getDate() + ' ' + MND[d.getMonth()] +
        (al ? '<small>al ' + urenTekst(al) + ' uur geboekt</small>' : '') + '</span>' +
        '<input data-dag="' + ds + '" inputmode="decimal" placeholder="0"' + (toekomst ? ' disabled' : '') + '> <i>uur</i></label>';
    }
    $('bwDagen').innerHTML = html;
    weekSom();
  }
  function weekSom() {
    const loon = (data && data.persoon.uurloon) || 0;
    let tot = 0, som = 0;
    document.querySelectorAll('#bwDagen input').forEach((x) => { const n = getal(x.value); if (n > 0) { tot += n; som += rond(n * loon); } x.classList.toggle('fout-veld', x.value.trim() !== '' && !(n >= 0 && n <= 24)); });
    $('somUitleg').textContent = urenTekst(tot) + ' uur × ' + euroSlim(loon);
    $('somBedrag').textContent = euroSlim(rond(som));
  }
  $('bwDagen').addEventListener('input', weekSom);
  $('bwTerug').addEventListener('click', () => { boekWeek.setDate(boekWeek.getDate() - 7); tekenWeekInvoer(); });
  $('bwVerder').addEventListener('click', () => { boekWeek.setDate(boekWeek.getDate() + 7); tekenWeekInvoer(); });

  function openBoek() {
    boekWeek = maandag(new Date());
    $('inDatum').value = iso(new Date()); $('inDatum').max = iso(new Date());
    $('inNotitie').value = ''; $('boekFout').hidden = true;
    zetModus(modus); openBlad('blad');
  }
  $('knopBoek').addEventListener('click', openBoek);
  $('navBoek').addEventListener('click', () => { if ($('schermOverzicht').hidden) toonScherm('schermOverzicht'); openBoek(); });
  document.querySelectorAll('.stepper button').forEach((b) => b.addEventListener('click', () => zetUren(uren + Number(b.dataset.stap))));
  document.querySelectorAll('.snel button').forEach((b) => b.addEventListener('click', () => zetUren(Number(b.dataset.uren))));
  $('knopOpslaan').addEventListener('click', async () => {
    const knop = $('knopOpslaan'); knop.disabled = true; knop.textContent = 'Opslaan…';
    try {
      let regels;
      if (modus === 'week') {
        regels = Array.from(document.querySelectorAll('#bwDagen input')).filter((x) => x.value.trim() !== '').map((x) => ({ datum: x.dataset.dag, uren: getal(x.value) }));
        if (regels.some((x) => !(x.uren >= 0 && x.uren <= 24))) { $('boekFout').hidden = false; $('boekFout').textContent = 'Vul per dag een aantal uren tussen 0 en 24 in.'; return; }
        regels = regels.filter((x) => x.uren > 0);
        if (!regels.length) { $('boekFout').hidden = false; $('boekFout').textContent = 'Vul bij minstens één dag uren in.'; return; }
      } else regels = [{ datum: $('inDatum').value, uren }];
      if (regels.some((x) => x.datum > iso(new Date()))) { $('boekFout').hidden = false; $('boekFout').textContent = 'Je kunt geen uren in de toekomst boeken.'; return; }
      const notitie = $('inNotitie').value.trim(); const inhoud = JSON.stringify([regels, notitie]);
      if (!verzoek || verzoek.inhoud !== inhoud) verzoek = { inhoud, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 12) + 'x' };
      const res = await apiMetSleutel({ actie: 'boekMeer', regels, notitie, verzoek: verzoek.id });
      if (!lees(OPSLAG_LOGIN)) return;
      if (!res.ok) { $('boekFout').hidden = false; $('boekFout').textContent = res.fout; return; }
      verzoek = null;
      const bedrag = rond(regels.reduce((s, x) => s + rond(x.uren * data.persoon.uurloon), 0));
      const metPot = !$('pot').hidden; const sleutel = lees(OPSLAG_LOGIN).sleutel;
      sluitBlad('blad');
      window.scrollTo({ top: 0, behavior: 'auto' });
      toast('+' + euroSlim(bedrag) + (metPot ? ' gaat in de pot' : ' geboekt'));
      if (RUSTIG || !metPot) { zetData(res); return; }
      munten();
      setTimeout(() => {
        const nu = lees(OPSLAG_LOGIN); if (!nu || nu.sleutel !== sleutel) return;
        zetData(res);
        if (totalen().open <= 0 && totalen().hoofd > 0) setTimeout(() => vonken(120), 900);
      }, 1100);
    } catch (e) {
      $('boekFout').hidden = false; $('boekFout').textContent = 'Geen verbinding. Probeer het zo opnieuw.';
    } finally { knop.disabled = false; knop.textContent = 'Opslaan'; }
  });

  /* ---------- feestelijke effecten ---------- */
  function toast(t) {
    if (!t) return;
    const el = $('toast'); el.hidden = true; el.textContent = t;
    void el.offsetWidth; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2700);
  }
  function munten() {
    if (RUSTIG) return;
    const doel = $('gleuf').getBoundingClientRect();
    const dx = doel.left + doel.width / 2, dy = doel.top + doel.height / 2;
    const pot = $('pot');
    for (let i = 0; i < 6; i++) {
      const m = document.createElement('div'); m.className = 'munt'; m.textContent = '€';
      const sx = dx + (Math.random() - .5) * 160, sy = Math.max(10, dy - 260 - Math.random() * 60);
      m.style.left = sx - 17 + 'px'; m.style.top = sy - 17 + 'px';
      $('vonken').appendChild(m);
      m.animate([
        { transform: 'translate(0,0) rotateY(0) scale(.6)', opacity: 0 },
        { transform: 'translate(0,0) rotateY(180deg) scale(1)', opacity: 1, offset: .2 },
        { transform: 'translate(' + (dx - sx) + 'px,' + (dy - sy - 18) + 'px) rotateY(540deg) scale(1)', opacity: 1, offset: .85 },
        { transform: 'translate(' + (dx - sx) + 'px,' + (dy - sy + 6) + 'px) rotateY(600deg) scaleX(.15)', opacity: 0 },
      ], { duration: 1000, delay: 250 + i * 160, easing: 'cubic-bezier(.45,0,.75,.6)', fill: 'backwards' }).onfinish = () => {
        m.remove(); pot.classList.remove('wiebel'); void pot.offsetWidth; pot.classList.add('wiebel');
      };
    }
    setTimeout(() => vonken(24, dx, dy), 1250 + 5 * 160);
  }
  function vonken(aantal, x, y) {
    if (RUSTIG) return;
    const kleuren = ['#f7c948', '#e5a11a', '#9aa3b2', '#14161b', '#ffd970'];
    x = x || window.innerWidth / 2; y = y || window.innerHeight / 3;
    for (let i = 0; i < aantal; i++) {
      const v = document.createElement('div'); v.className = 'vonk';
      v.style.left = x + 'px'; v.style.top = y + 'px'; v.style.background = kleuren[i % kleuren.length];
      $('vonken').appendChild(v);
      const hoek = Math.random() * Math.PI * 2, kracht = 60 + Math.random() * (aantal > 50 ? 260 : 120);
      v.animate([
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
        { transform: 'translate(' + Math.cos(hoek) * kracht + 'px,' + (Math.sin(hoek) * kracht + 160) + 'px) rotate(' + (Math.random() * 720) + 'deg)', opacity: 0 },
      ], { duration: 900 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => v.remove();
    }
  }

  /* ---------- start ---------- */
  intro();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  // Nog ingelogd uit de testversie? Dat telt niet in de echte versie.
  const vorige = lees(OPSLAG_LOGIN);
  if (vorige && (DEMO !== /^demo:/.test(vorige.sleutel || ''))) { wis(OPSLAG_LOGIN); wis(OPSLAG_DATA); }
  const bewaard = lees(OPSLAG_DATA);
  if (lees(OPSLAG_LOGIN) && bewaard) { zetData(bewaard); toonScherm(beginScherm(bewaard)); }
  vernieuw();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && data) vernieuw(); });
})();
