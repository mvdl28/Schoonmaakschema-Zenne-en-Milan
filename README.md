# Schoonmaakschema

Een webapp (PWA) waarmee twee personen de wekelijkse schoonmaaktaken eerlijk verdelen, afvinken en bijhouden. De interface is volledig Nederlandstalig en mobile-first.

## Installeren en starten

Vereist: Node.js 20 of hoger.

```bash
npm install
```

```bash
npm run dev
```

Open daarna het adres dat in de terminal staat (meestal http://localhost:5173). Om de app op je telefoon in hetzelfde wifi-netwerk te openen, start je met `npm run dev -- --host` en open je het getoonde netwerkadres.

Overige commando's:

```bash
npm test
```

```bash
npm run build
```

```bash
npm run preview
```

`npm run build` zet een statische site in `dist/`. Die kun je op elke statische host zetten (Netlify, GitHub Pages, Cloudflare Pages, een NAS). Alle paden zijn relatief, dus een submap werkt ook.

### Installeren als app (PWA)
Open de gehoste versie op je telefoon. **Android/Chrome**: menu → *App installeren*. **iPhone/Safari**: deelknop → *Zet op beginscherm*. De app werkt daarna ook offline.

> Installeren als PWA vereist HTTPS (of `localhost`). Via `--host` op een lokaal IP-adres werkt de app wel, maar is hij niet installeerbaar.

## Gegevens

- Alles wordt bewaard in de browser (`localStorage`) op het apparaat zelf. Na herladen is alles er nog.
- Delen tussen twee telefoons: kies op het ene apparaat **Instellingen → Alles exporteren** en op het andere **Alles importeren**. Een import vervangt alle gegevens, na bevestiging.
- Alle opslag loopt via één adapter: `src/storage/adapter.ts` (interface) en `src/storage/index.ts` (keuze). Voor een gedeelde database (bijv. Supabase of een eigen Node/SQLite-server) schrijf je een nieuwe implementatie van `StorageAdapter` (`load`, `save`, `clear`, optioneel `subscribe` voor live-updates) en verwijs je daar in `src/storage/index.ts` naar. De rest van de code hoeft niet te veranderen.

## Subtaken toevoegen (later)

Ga naar **Taken** in het menu (pagina *Taken beheren*). Er zijn twee manieren.

**1. Met de hand**, per hoofdtaak: typ de naam, vink eventueel *basis* aan (hoort bij een snelle beurt) en kies *Toevoegen*. Hernoemen doe je door op de naam te klikken. Volgorde wijzigen kan met de pijltjes of door te slepen. Verwijderen gaat met ×.

**2. In één keer als JSON**: plak een lijst in het vak onder aan de pagina en kies *Importeren* (of kies een bestand):

```json
{
  "badkamer": [
    { "naam": "Wastafel en kraan", "basis": true },
    { "naam": "Toilet", "basis": true },
    { "naam": "Voegen schrobben", "basis": false }
  ],
  "keuken": [
    { "naam": "Aanrecht afnemen", "basis": true }
  ]
}
```

- Sleutels voor de standaardtaken: `woonkamer`, `keuken`, `badkamer`, `ramen`. De importsleutel van elke taak staat ook op de pagina. De naam van de taak werkt ook (hoofdletters en accenten maken niet uit).
- *Vervangen* (standaard) vervangt de lijst van de genoemde hoofdtaken. *Toevoegen* zet de nieuwe subtaken achter de bestaande.
- Ontbreekt `basis`, dan geldt `false`.
- Met *Exporteren* of *Kopiëren* krijg je de huidige lijst in hetzelfde formaat.

Heeft een hoofdtaak subtaken, dan volgt de status uit de afgevinkte subtaken en kun je hem niet meer met de hand instellen. Dat geldt ook voor de lopende week: een met de hand ingestelde status van deze week wordt dan vervangen door de afgeleide status. Verstreken weken blijven ongewijzigd (zie hieronder).

## Hoe het rooster werkt

- **Pakketten**: de wekelijkse taken worden verdeeld over twee pakketten met een zo klein mogelijk verschil in uren. Bij maximaal 20 taken worden alle verdelingen doorgerekend; daarboven gebruikt de app een greedy-benadering. Pakket 1 is het pakket met de taak uit de instelling *"In de startweek doet … de …"* (standaard de badkamer). Bij een gelijkspel kiest de app vast de verdeling met het meest gelijke aantal taken. Het rooster is daardoor deterministisch.
- **Wissel**: in de startweek heeft de gekozen persoon pakket 1; daarna wisselen de pakketten elke week.
- **Periodieke taken** (ramen, standaard 1× per 13 weken vanaf de startweek) gaan om en om. De eerste beurt gaat naar wie in die week het lichtste pakket heeft. Bij een oneven interval valt de beurt daardoor steeds samen met het lichtste pakket. Bij een even interval waarschuwt de app dat dat niet meer zo is.
- **Ruilen** geldt alleen voor die ene week (per taak of *Ruil alle taken deze week*) en kan ook in toekomstige weken.
- **Geen terugwerkende kracht**: wijzig je taken, subtaken of de pakketverdeling, dan legt de app eerst het rooster van alle verstreken weken vast (`snapshot`). De geschiedenis verandert dan niet. Een wijziging van de *startweek* zelf herdefinieert het rooster wel.
- **Snel-regel** (per persoon of per taak, in te stellen): 'Snel' telt alleen als de status niet "Nog niet gedaan" is. Een wijziging die twee keer 'Snel' achter elkaar zou opleveren wordt geblokkeerd, met een melding. Dat geldt voor het kiezen van Snel, een wijziging achteraf, een statuswijziging en een ruil. Andere weken worden nooit ongemerkt aangepast. Bij de variant per taak is de "vorige/volgende uitvoering" de dichtstbijzijnde week waarin de taak op het rooster stond en niet "Nog niet gedaan" was.
- **Afvinken** kan in de huidige en eerdere weken (vanaf de startweek); toekomstige weken zijn alleen-lezen.

## Projectstructuur

```
src/
  core/        Pure logica zonder UI of opslag (getest met Vitest)
    weeks.ts       ISO-weken, weekindex t.o.v. de startweek
    schedule.ts    pakketverdeling, wissel, periodieke taken, ruilen
    status.ts      statusafleiding uit subtaken (Grondig/Snel, basis)
    quickRule.ts   snel-regel (per persoon/per taak) en blokkade achteraf
    operations.ts  alle wijzigingen als pure functies → { ok, data } | { ok: false, error }
    core.test.ts   tests
  storage/     opslagadapter (localStorage)
  ui/          React-pagina's en componenten
public/        iconen (PWA); `node scripts/make-icons.mjs` maakt de PNG's opnieuw uit icon.svg
```

Techniek: Vite, React, TypeScript, Tailwind CSS v4, date-fns (`nl`), lucide-react (plus eigen SVG-iconen voor stofzuiger, spons en raamtrekker), vite-plugin-pwa en het lettertype Nunito (lokaal meegeleverd).
