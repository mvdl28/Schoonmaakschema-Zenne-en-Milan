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

Deze repository publiceert automatisch: bij elke push naar `main` draait de workflow `.github/workflows/deploy.yml` de tests, bouwt de app en zet hem op https://mvdl28.github.io/Schoonmaakschema-Zenne-en-Milan/.

### Installeren als app (PWA)
Open de gehoste versie op je telefoon. **Android/Chrome**: menu → *App installeren*. **iPhone/Safari**: deelknop → *Zet op beginscherm*. De app werkt daarna ook offline.

> Installeren als PWA vereist HTTPS (of `localhost`). Via `--host` op een lokaal IP-adres werkt de app wel, maar is hij niet installeerbaar.

## Gegevens delen (Supabase)

De app bewaart de gegevens in een gedeelde online database (Supabase, gratis laag). Wat de een afvinkt, ziet de ander binnen enkele seconden. Iedereen logt in met een eigen e-mailadres en wachtwoord; alleen de e-mailadressen in de tabel `toegang` kunnen de gegevens lezen of wijzigen.

- **Offline**: elke telefoon houdt een lokale kopie bij. Zonder verbinding werk je gewoon door; de wijzigingen worden opgeslagen zodra er weer verbinding is. De status staat rechtsboven ("Gedeeld · bijgewerkt", "Offline", …).
- **Tegelijk wijzigen**: elke opslag heeft een versienummer. Heeft de ander intussen iets opgeslagen, dan voegt de app beide wijzigingen samen (`src/storage/merge.ts`). Alleen als jullie precies hetzelfde onderdeel tegelijk wijzigen, wint de laatste.
- **Bestaande lokale gegevens** worden de eerste keer automatisch naar de database overgezet.
- **Reservekopie**: *Instellingen → Alles exporteren*.

### Supabase eenmalig inrichten
1. **SQL**: open in Supabase *SQL Editor → New query*, plak de inhoud van `supabase/schema.sql`, vervang de twee voorbeeld-e-mailadressen in stap 2 en klik op *Run*.
2. **Aanmelden uitzetten**: *Authentication → Sign In / Providers → Email*: laat *Email* aan, zet **Allow new users to sign up** uit en zet **Confirm email** uit. Klik op *Save*.
3. **Gebruikers aanmaken**: *Authentication → Users → Add user → Create new user*, met e-mailadres en wachtwoord en **Auto Confirm User** aan. Doe dit voor allebei. Het wachtwoord kun je later in de app wijzigen (*Instellingen → Account*).
4. **Toegang erbij of eraf**: voeg een e-mailadres toe aan of verwijder het uit de tabel `toegang` (*Table Editor*), en maak of verwijder de bijbehorende gebruiker.

De verbinding staat in `src/storage/config.ts`. De "publishable key" mag openbaar zijn; de beveiliging zit in het inloggen en de toegangsregels (Row Level Security). Plaats nooit de *secret/service_role key* in de code. Maak `SUPABASE_URL` leeg om de app alleen lokaal te gebruiken (dan werkt delen via export/import).

Gratis Supabase-projecten worden gepauzeerd na een week zonder enig gebruik; in het dashboard zet je ze met één klik weer aan. De gegevens blijven bewaard.

### Andere opslag
Alle opslag loopt via één adapter: `src/storage/adapter.ts` (interface) en `src/storage/index.ts` (keuze). De synchronisatie (`syncAdapter.ts`) werkt met elke server die het kleine `RemoteStore`-contract implementeert (ophalen, aanmaken, bijwerken met versiecontrole, live-updates); `supabaseRemote.ts` is de Supabase-versie.

## Subtaken toevoegen (later)

Ga naar **Taken** in het menu (pagina *Taken beheren*). Er zijn twee manieren.

**1. Met de hand**, per hoofdtaak: typ de naam, vink eventueel *basis* aan (hoort bij een snelle beurt) en kies *Toevoegen*. Hernoemen doe je door op de naam te klikken. Volgorde wijzigen kan met de pijltjes of door te slepen. Verwijderen gaat met ×.

**2. In één keer als JSON**: plak een lijst in het vak onder aan de pagina en kies *Importeren* (of kies een bestand). De knop **Onze vaste lijst laden** laadt de lijst uit `src/core/defaultSubtasks.json`.

```json
{
  "badkamer": [
    { "naam": "Douche", "subtaken": [
      { "naam": "Douchewanden" },
      { "naam": "Doucheputje", "basis": true }
    ] },
    { "naam": "WC", "basis": true },
    { "naam": "Douchegordijn uitwassen", "frequentie": "maandelijks" }
  ]
}
```

- Sleutels voor de standaardtaken: `woonkamer`, `keuken`, `badkamer`, `ramen` (de naam van de taak werkt ook).
- `subtaken`: onderdelen van een subtaak (één niveau diep). Afvinken gebeurt per onderdeel; het vakje van de groep vinkt alle onderdelen in één keer af.
- `basis`: hoort bij een snelle beurt. Op een groep geldt het voor alle onderdelen.
- `frequentie`: `"maandelijks"` (in de eerste week van de maand, de week met de eerste maandag) of `"elke 2 weken"` (vanaf de startweek). Zonder frequentie hoort de subtaak bij elke beurt.
- *Vervangen* (standaard) vervangt de lijst van de genoemde hoofdtaken; *Toevoegen* zet de nieuwe subtaken achter de bestaande. Met *Exporteren* of *Kopiëren* krijg je de huidige lijst in hetzelfde formaat.
- Verstreken weken veranderen niet mee: daar blijven de subtaken van toen staan.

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
  storage/     opslag: lokale adapter, sync-adapter met samenvoegen, Supabase-koppeling (getest met een nagebootste server)
  ui/          React-pagina's en componenten
supabase/      schema.sql: tabel en toegangsregels voor Supabase
public/        iconen (PWA); `node scripts/make-icons.mjs` maakt de PNG's opnieuw uit icon.svg
```

Techniek: Vite, React, TypeScript, Tailwind CSS v4, date-fns (`nl`), lucide-react (plus eigen SVG-iconen voor stofzuiger, spons en raamtrekker), vite-plugin-pwa en het lettertype Nunito (lokaal meegeleverd).
