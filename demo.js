/* Testversie: doet hetzelfde als de Google-koppeling, maar bewaart alles op dit toestel.
   Alleen verzonnen voorbeeldpersonen, geen echte gegevens. */
(function () {
  'use strict';
  const OPSLAG = 'ut_demo_v6';

  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dagenTerug(n) { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); }
  function rond(x) { return Math.round(Number((x * 100).toFixed(4))) / 100; }

  function start() {
    const personen = [
      { id: 'p1', naam: 'Rinaldo van Wijngaarde', pin: '1234', beheerder: true, uurloon: 0, hoofdbedrag: 0, startsaldo: 0, actief: true },
      { id: 'p2', naam: 'Medewerker 1', pin: '1234', beheerder: false, uurloon: 20, hoofdbedrag: 5000, startsaldo: 500, actief: true },
    ];
    const boekingen = [];
    let n = 1;
    const plan = { p2: [8, 6, 0, 7.5, 8, 4, 0, 8, 8, 6, 0, 0, 5, 8, 7, 8, 0, 0, 6, 8, 8, 4, 8, 0, 0, 7, 8, 6, 8, 5, 0, 0, 8, 6, 7.5]  };
    Object.keys(plan).forEach((pid) => {
      const p = personen.find((x) => x.id === pid);
      plan[pid].forEach((u, i) => {
        if (!u) return;
        boekingen.push({ id: 'b' + (n++), persoon: pid, datum: dagenTerug(plan[pid].length - i), uren: u, uurloon: p.uurloon, bedrag: rond(u * p.uurloon), notitie: '', status: 'ok' });
      });
    });
    return { personen, boekingen };
  }
  function laad() { try { const d = JSON.parse(localStorage.getItem(OPSLAG)); if (d && d.personen) return d; } catch (e) { /* niets */ } const d = start(); bewaar(d); return d; }
  function bewaar(d) { try { localStorage.setItem(OPSLAG, JSON.stringify(d)); } catch (e) { /* niets */ } }

  function overzicht(db, p) {
    return {
      ok: true, naam: p.naam, beheerder: !!p.beheerder,
      persoon: { uurloon: p.uurloon, hoofdbedrag: p.hoofdbedrag, startsaldo: p.startsaldo, spaarpot: p.spaarpot !== false },
      boekingen: db.boekingen.filter((b) => b.persoon === p.id && b.status === 'ok').map((b) => ({ id: b.id, datum: b.datum, uren: b.uren, uurloon: b.uurloon, bedrag: b.bedrag, notitie: b.notitie })),
      bijgewerkt: new Date().toISOString(),
    };
  }

  window.demoApi = function (req) {
    const db = laad();
    const wacht = (x) => new Promise((r) => setTimeout(() => r(x), 250));
    if (req.actie === 'login') {
      const p = db.personen.find((x) => x.actief && x.naam.toLowerCase() === String(req.naam || '').trim().toLowerCase());
      if (!p || p.pin !== String(req.pin || '')) return wacht({ ok: false, fout: 'Naam of pincode klopt niet.' });
      return wacht({ ok: true, naam: p.naam, sleutel: 'demo:' + p.id });
    }
    const id = String(req.sleutel || '').replace(/^demo:/, '');
    const wie = db.personen.find((x) => x.id === id && x.actief);
    if (!wie) return wacht({ ok: false, fout: 'Log opnieuw in.' });

    switch (req.actie) {
      case 'overzicht': return wacht(overzicht(db, wie));
      case 'boekMeer': {
        const regels = Array.isArray(req.regels) ? req.regels : [];
        if (!regels.length || regels.length > 14) return wacht({ ok: false, fout: 'Vul uren in.' });
        for (const x of regels) {
          if (!(Number(x.uren) > 0 && Number(x.uren) <= 24)) return wacht({ ok: false, fout: 'Vul per dag een aantal uren tussen 0 en 24 in.' });
          if (!/^\d{4}-\d\d-\d\d$/.test(x.datum || '')) return wacht({ ok: false, fout: 'Kies een datum.' });
          if (x.datum > iso(new Date())) return wacht({ ok: false, fout: 'Je kunt geen uren in de toekomst boeken.' });
          const alDag = db.boekingen.filter((b) => b.persoon === wie.id && b.status === 'ok' && b.datum === x.datum).reduce((s, b) => s + b.uren, 0);
          if (alDag + Number(x.uren) > 24) return wacht({ ok: false, fout: 'Op ' + x.datum.split('-').reverse().join('-') + ' komen er dan meer dan 24 uur te staan.' });
        }
        regels.forEach((x, i) => db.boekingen.push({ id: 'b' + Date.now() + i, persoon: wie.id, datum: x.datum, uren: Number(x.uren), uurloon: wie.uurloon, bedrag: rond(Number(x.uren) * wie.uurloon), notitie: String(req.notitie || '').slice(0, 120), status: 'ok' }));
        bewaar(db); return wacht(overzicht(db, wie));
      }
      case 'verwijder': {
        const b = db.boekingen.find((x) => x.id === req.id && x.persoon === wie.id);
        if (b) b.status = 'verwijderd';
        bewaar(db); return wacht(overzicht(db, wie));
      }
      case 'personen': {
        if (!wie.beheerder) return wacht({ ok: false, fout: 'Alleen voor de beheerder.' });
        return wacht({ ok: true, personen: db.personen.map((p) => {
          const mijn = db.boekingen.filter((b) => b.persoon === p.id && b.status === 'ok');
          return { id: p.id, naam: p.naam, beheerder: p.beheerder, actief: p.actief, spaarpot: p.spaarpot !== false, uurloon: p.uurloon, hoofdbedrag: p.hoofdbedrag, startsaldo: p.startsaldo,
            verdiend: rond(mijn.reduce((s, b) => s + b.bedrag, 0)), uren: rond(mijn.reduce((s, b) => s + b.uren, 0)) };
        }) });
      }
      case 'persoonOpslaan': {
        if (!wie.beheerder) return wacht({ ok: false, fout: 'Alleen voor de beheerder.' });
        const q = req.persoon || {};
        if (db.personen.some((x) => x.id !== q.id && x.naam.toLowerCase() === String(q.naam).toLowerCase())) return wacht({ ok: false, fout: 'Deze naam bestaat al.' });
        if (q.id === wie.id && !q.beheerder) return wacht({ ok: false, fout: 'Je kunt je eigen beheerdersrol niet uitzetten.' });
        if (q.id === wie.id && q.actief === false) return wacht({ ok: false, fout: 'Je kunt jezelf niet op inactief zetten.' });
        let p = q.id ? db.personen.find((x) => x.id === q.id) : null;
        if (!p) { if (!q.pin) return wacht({ ok: false, fout: 'Geef een nieuwe persoon een pincode.' }); p = { id: 'p' + Date.now() }; db.personen.push(p); }
        p.naam = q.naam; p.uurloon = q.uurloon; p.hoofdbedrag = q.hoofdbedrag; p.startsaldo = q.startsaldo; p.beheerder = !!q.beheerder; p.actief = q.actief !== false; p.spaarpot = q.spaarpot !== false;
        if (q.pin) p.pin = q.pin;
        bewaar(db); return wacht({ ok: true });
      }
    }
    return wacht({ ok: false, fout: 'Onbekende actie.' });
  };
  window.demoNamen = function () { return laad().personen.filter((p) => p.actief).map((p) => p.naam); };
})();
