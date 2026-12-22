/* Urenteller – beheer (alleen voor de beheerder; de server controleert dat ook) */
(function () {
  'use strict';
  const U = window.UT; const $ = U.$;
  let personen = [];
  let bewerk = null;

  function getal(s) { const n = Number(String(s || '').replace(/\s|€/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')); return isFinite(n) ? n : NaN; }
  function veldTekst(n) { return n ? String(n).replace('.', ',') : ''; }

  function miniRing(pct) {
    const o = 2 * Math.PI * 22;
    return '<svg class="mini" viewBox="0 0 54 54" style="transform:rotate(-90deg)"><circle cx="27" cy="27" r="22" stroke="#eceef2"/>' +
      '<circle cx="27" cy="27" r="22" stroke="' + (pct >= 1 ? '#1f9d6b' : '#e5a11a') + '" stroke-linecap="round" stroke-dasharray="' + o + '" stroke-dashoffset="' + o * (1 - pct) + '"/></svg>';
  }

  async function laad() {
    $('personenLijst').innerHTML = '<p class="leeg">Even laden…</p>';
    try {
      const res = await U.api({ actie: 'personen' });
      if (!res.ok) { $('personenLijst').innerHTML = '<p class="fout">' + U.esc(res.fout) + '</p>'; return; }
      personen = res.personen;
      teken();
    } catch (e) { $('personenLijst').innerHTML = '<p class="fout">Geen verbinding.</p>'; }
  }
  function teken() {
    $('personenLijst').innerHTML = personen.map((p) => {
      const afgewerkt = U.rond((p.startsaldo || 0) + p.verdiend);
      const pct = p.hoofdbedrag > 0 ? Math.min(1, afgewerkt / p.hoofdbedrag) : 0;
      const open = Math.max(0, U.rond(p.hoofdbedrag - afgewerkt));
      const afgelost = p.hoofdbedrag > 0 && open <= 0;
      const regel = p.spaarpot === false ? 'Spaarpot weggehaald' : afgelost ? 'Helemaal afgelost!' : p.hoofdbedrag > 0
        ? 'Nog open ' + U.euro(open) + ' van ' + U.euro(p.hoofdbedrag)
        : (p.uurloon > 0 ? 'Geen hoofdbedrag ingesteld' : 'Geen uurloon ingesteld');
      return '<section class="kaart persoon' + (p.actief ? '' : ' uit') + '" data-id="' + U.esc(p.id) + '">' + miniRing(pct) +
        '<div class="info"><b>' + U.esc(p.naam) + (p.beheerder ? '<span class="label">beheerder</span>' : '') + (p.actief ? '' : '<span class="label">inactief</span>') + (afgelost && p.spaarpot !== false ? '<span class="label groen">afgelost</span>' : '') + '</b>' +
        '<small>' + regel + '</small><small>' + U.euroSlim(p.uurloon) + ' per uur · ' + U.urenTekst(p.uren) + ' uur · ' + U.euro(p.verdiend) + ' verdiend</small></div>' +
        '<button class="kleinknop" data-bewerk="' + U.esc(p.id) + '">Wijzig</button>' +
        (afgelost && p.spaarpot !== false ? '<button class="kleinknop donker breed" data-weghalen="' + U.esc(p.id) + '">Spaarpot weghalen</button>' : '') + '</section>';
    }).join('') || '<p class="leeg">Nog niemand toegevoegd.</p>';
  }

  function open(p) {
    bewerk = p || null;
    $('persoonTitel').textContent = p ? p.naam : 'Nieuwe persoon';
    $('pNaam').value = p ? p.naam : '';
    $('pPin').value = ''; $('pPin').placeholder = p ? 'Leeg laten = niet wijzigen' : 'Bijvoorbeeld 4 cijfers';
    $('pUurloon').value = p ? veldTekst(p.uurloon) : '';
    $('pHoofd').value = p ? veldTekst(p.hoofdbedrag) : '';
    $('pStart').value = p ? veldTekst(p.startsaldo) : '';
    $('pBeheer').checked = !!(p && p.beheerder);
    $('pActief').checked = !p || p.actief;
    $('pSpaarpot').checked = !p || p.spaarpot !== false;
    $('persoonFout').hidden = true;
    U.open('bladPersoon');
  }
  $('personenLijst').addEventListener('click', async (e) => {
    const w = e.target.closest('[data-weghalen]');
    if (w) {
      if (!w.classList.contains('zeker')) { w.classList.add('zeker'); w.textContent = 'Zeker weten?'; setTimeout(() => { if (w.isConnected) { w.classList.remove('zeker'); w.textContent = 'Spaarpot weghalen'; } }, 3000); return; }
      const p = personen.find((x) => x.id === w.dataset.weghalen);
      try {
        const res = await U.api({ actie: 'persoonOpslaan', persoon: { id: p.id, naam: p.naam, uurloon: p.uurloon, hoofdbedrag: p.hoofdbedrag, startsaldo: p.startsaldo, beheerder: p.beheerder, actief: p.actief, spaarpot: false } });
        if (res.ok) { U.toast('Spaarpot weggehaald'); laad(); } else U.toast(res.fout);
      } catch (er) { U.toast('Geen verbinding'); }
      return;
    }
    const b = e.target.closest('[data-bewerk]'); if (!b) return;
    open(personen.find((p) => p.id === b.dataset.bewerk));
  });
  $('knopNieuw').addEventListener('click', () => open(null));

  $('knopPersoonOpslaan').addEventListener('click', async () => {
    const fout = (t) => { $('persoonFout').hidden = false; $('persoonFout').textContent = t; };
    const naam = $('pNaam').value.trim().replace(/\s+/g, ' ');
    const pin = $('pPin').value.trim();
    const uurloon = $('pUurloon').value.trim() ? getal($('pUurloon').value) : 0;
    const hoofd = $('pHoofd').value.trim() ? getal($('pHoofd').value) : 0;
    const start = $('pStart').value.trim() ? getal($('pStart').value) : 0;
    if (naam.length < 2) return fout('Vul een naam in.');
    if (pin && !/^\d{4,8}$/.test(pin)) return fout('Pincode moet 4 tot 8 cijfers zijn.');
    if (!bewerk && !pin) return fout('Geef een nieuwe persoon een pincode.');
    if ([uurloon, hoofd, start].some((n) => isNaN(n) || n < 0)) return fout('Vul bij de bedragen alleen getallen in.');
    const knop = $('knopPersoonOpslaan'); knop.disabled = true; knop.textContent = 'Opslaan…';
    try {
      const res = await U.api({ actie: 'persoonOpslaan', persoon: { id: bewerk && bewerk.id, naam, pin, uurloon, hoofdbedrag: hoofd, startsaldo: start, beheerder: $('pBeheer').checked, actief: $('pActief').checked, spaarpot: $('pSpaarpot').checked } });
      if (!res.ok) return fout(res.fout);
      U.dicht('bladPersoon'); U.toast('Opgeslagen'); laad();
    } catch (e) { fout('Geen verbinding.'); } finally { knop.disabled = false; knop.textContent = 'Opslaan'; }
  });

  U.beheer = laad;
})();
