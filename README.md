# Urenteller

Web-app (PWA) voor Rinaldo van Wijngaarde: uren boeken, maal het uurloon, en zien hoeveel er van het hoofdbedrag nog openstaat.

- **Gebruiker**: boekt gewerkte uren, ziet verdiend, nog open, voortgang per week en een verwachte einddatum.
- **Beheerder**: stelt per persoon uurloon, hoofdbedrag (schuld), startsaldo en pincode in, en haalt de spaarpot weg als de schuld is afgelost.
- **Installeren**: link openen in Chrome (Android) of Safari (iPhone) en "Toevoegen aan startscherm". Geen app store. De app toont zelf geen installatie-uitleg (keuze Nathan).
- **Testversie**: `config.js` leeg = voorbeeldpersonen, alles blijft op het toestel (pincode 1234).
- **Echte versie**: de Google-koppeling (Code.gs, staat niet in deze repo) in een Google Sheet zetten en de `/exec`-URL in `config.js` zetten.

Lokaal testen: `python3 -m http.server` en open http://localhost:8000.
