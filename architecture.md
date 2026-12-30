# Architektur — Metal Chor App

## 1. Überblick & Architekturprinzipien

Die **Metal Chor App** ist eine für Smartphones optimierte, rein statische Web-App (Single-Page-Application) zum Hosten auf **GitHub Pages** (`branding93/chor`, Branch `main`).

### Zentrale Leitprinzipien
- **Kein Build-Schritt, keine Frameworks:** Reines HTML5, CSS3 und natives ES-Module-JavaScript (`type="module"`). Jede Änderung ist nach einem Push auf `main` sofort auf GitHub Pages lauffähig.
- **Mobile-First & iOS Home-Screen-fähig:** Optimiert für schmale Smartphone-Displays (z. B. `390×844` iPhone), inklusive `manifest.webmanifest`, `apple-touch-icon` und Rockgitarren-Icons für „Zum Home-Bildschirm“.
- **Offline-fähig & Local-First:** Alle Arbeitsstände (Tages-Entwürfe, Anmerkungen, Liedtexte, Statusänderungen, Historie) werden unmittelbar im `localStorage` gesichert.
- **Optionale zentrale Synchronisation via GitHub:** Über `data/history.json` und `data/repertoire.json` können mehrere Geräte automatisch denselben zentralen Stand lesen; Geräte mit lokal hinterlegtem GitHub Fine-Grained Token synchronisieren Änderungen automatisch per GitHub Contents API zurück ins Repository.
- **Monochromes Rock-Design:** Reduziertes Schwarz-Weiß-Interface (`#09090B` / `#FAFAFA`) mit `Oswald` (Headlines), `Inter` (UI/Fließtext) und `JetBrains Mono` (Nummern, Zähler, Datums-/Status-Tags).

---

## 2. Systemübersicht

```mermaid
flowchart LR
  subgraph Client["Smartphone / Browser (PWA)"]
    UI["index.html + css/style.css"]
    APP["js/app.js<br/>(State, Rendering, Events)"]
    STORE["js/storage.js<br/>(localStorage, Datum, Export)"]
    SYNC["js/github-sync.js<br/>(GitHub Contents API Client)"]
    LS[("Browser localStorage<br/>Entwürfe, Historie, Notizen,<br/>Texte, Status, lokaler Token")]
  end

  subgraph GitHub["GitHub (branding93/chor · Branch main)"]
    PAGES["GitHub Pages<br/>Statische Auslieferung"]
    DATA["data/*.json<br/>repertoire.json · notes.json<br/>lyrics.json · history.json"]
    API["GitHub REST Contents API<br/>(GET / PUT mit Fine-Grained PAT)"]
  end

  UI <--> APP
  APP --> STORE
  STORE <--> LS
  APP --> SYNC
  PAGES --> UI
  PAGES --> DATA
  SYNC -- "Lesen (mit/ohne Token)<br/>Schreiben (nur mit Token)" --> API
  API <--> DATA
  SYNC -. "Offline- / Localhost-Fallback" .-> DATA
```

---

## 3. Verzeichnis- & Dateistruktur

```text
.
├── index.html                  # Semantische App-Shell, 3 Tabs & 3 Bottom-Sheet-Modals
├── manifest.webmanifest        # Web-App-Manifest (Standalone-Modus, Theme, Icons)
├── architecture.md             # Diese Architekturdokumentation
├── assets/
│   ├── apple-touch-icon.png    # 180×180 iOS Home-Screen-Icon (Rockgitarre)
│   ├── favicon-32.png          # 32×32 Browser-Favicon
│   ├── icon-192.png            # 192×192 PWA-Icon & Header-Emblem
│   └── icon-512.png            # 512×512 PWA-Icon (maskable)
├── css/
│   └── style.css               # Design-Tokens, Layout, Komponenten, Modals, Responsive Rules
├── data/
│   ├── repertoire.json         # Zentrale Liedliste (27 Lieder inkl. Status aktiv/inaktiv/gelöscht)
│   ├── notes.json              # Statische Standard-Anmerkungen pro Lied
│   ├── lyrics.json             # Bearbeitbare Liedtext-Vorlage (Platzhalter, keine urheberrechtl. Texte)
│   └── history.json            # Zentral synchronisierte Proben-/Konzert-Historie
└── js/
    ├── storage.js              # STORAGE_KEYS, Datumsfunktionen, localStorage-, Clipboard- & Download-Helfer
    ├── github-sync.js          # UTF-8 Base64, Fetch/Push für data/history.json & data/repertoire.json
    └── app.js                  # Zentrale Anwendungslogik, State-Verwaltung, Rendering & Event-Handling
```

---

## 4. Module & Zuständigkeiten

### `index.html`
- Definiert das Grundgerüst:
  - **Header (`.app-header`)**: Branding, Zähler-Pill („Gewählt“), flexible Datumssteuerung (`‹`, nativer Date-Picker, `›`, „Zu Heute“-Banner) und Anlass-Umschalter (`Probe` / `Konzert`). Im Tab **Historie** werden Datums- und Anlass-Leiste ausgeblendet.
  - **Main-Panels (`.app-main`)**: `#panel-repertoire`, `#panel-setlist`, `#panel-history`.
  - **Bottom Navigation (`.bottom-nav`)**: Tab-Leiste mit Live-Badges für Tagesliste und Historie.
  - **Bottom-Sheet-Modals**:
    1. `#note-sheet-backdrop`: Lied-Anmerkung bearbeiten + Statusaktionen (`Archivieren` bzw. `Reaktivieren` & `Löschen`).
    2. `#lyrics-sheet-backdrop`: Liedtext-Lesemodus (inkl. `A−` / `A+` Schriftgröße) und Editor.
    3. `#day-note-sheet-backdrop`: Tagesbezogene Anmerkung zu einem einzelnen Lied (aus Tagesliste oder Historie).
    4. `#add-song-sheet-backdrop`: Neues Lied zum Repertoire hinzufügen (Pflichtfelder Titel & Band/Interpret, optionale Anmerkung, Duplikat-Prüfung).

### `js/storage.js`
- Zentrale `STORAGE_KEYS`-Registry für `localStorage`.
- ISO-Datums- und deutsche Formatierungshelfer (`getTodayISO`, `shiftISODate`, `formatDateNumeric`, `formatDateShort`, `formatDateLong`).
- Fehlertolerante JSON-Persistenz (`loadJSON`, `saveJSON`).
- Browser-Helfer für Zwischenablage (`copyTextToClipboard` inkl. Fallback) und Datei-Downloads (`downloadFile`).

### `js/github-sync.js`
- Konfigurationsverwaltung (`loadSyncConfig`, `saveSyncConfig`) mit Default-Ziel `branding93/chor` (`main`).
- UTF-8-sichere Base64-Kodierung/-Dekodierung (`utf8ToBase64`, `base64ToUtf8`) über `TextEncoder`/`TextDecoder` (wichtig für deutsche Umlaute und Sonderzeichen).
- **Lesezugriff (`fetchRemoteHistory`, `fetchRemoteRepertoire`)**:
  - Ruft auf GitHub Pages (oder mit Token) zuerst die GitHub Contents API mit `cache: 'no-store'` ab, um GitHub-Pages-Build-Verzögerungen zu vermeiden.
  - Fällt bei Offline-Betrieb, Rate-Limit oder lokalem Preview ohne Token nahtlos auf die relative Datei `./data/history.json` bzw. `./data/repertoire.json` zurück.
- **Schreibzugriff (`pushRemoteHistory`, `pushRemoteRepertoire`, `pushRemoteNotes`)**:
  - Liest vor jedem `PUT` die aktuelle Datei-`sha` per `GET`, formatiert das JSON deterministisch und committet direkt auf Branch `main` (inkl. automatischem 1× Retry bei HTTP `409`).
  - Differenzierte Fehlerbehandlung für `401` (Token ungültig), `403` (fehlende Schreibrechte), `409` (Konflikt) und Offline-Zustände.
- **Verbindungstest (`testGitHubConnection`)**: Prüft Repository-Zugriff und `permissions.push` ohne Test-Commits zu erzeugen.

### `js/app.js`
- Hält den zentralen Client-`state` im Speicher und synchronisiert Änderungen mit `localStorage` sowie optional mit GitHub.
- Trennt strikt zwischen **Arbeitsentwurf (`state.drafts`)** für den aktuell bearbeiteten Tag und **dauerhaft gespeicherter Historie (`state.history`)** — Einträge landen erst per Klick auf **„In Historie speichern“** in der Historie.
- Rendert die drei Tabs deklarativ über klar getrennte Renderfunktionen (`renderHeaderAndNav`, `renderRepertoire`, `renderSetlist`, `renderHistory`, `renderHistoryStats`, `renderSyncCard`).

---

## 5. Funktionale Bereiche & Statusmodell

### 5.1 Repertoire, Neuanlage & Statusmodell (`aktiv`, `inaktiv`, `gelöscht`)

Jedes Lied besitzt einen definierten Lebenszyklus-Status:

```mermaid
stateDiagram-v2
  [*] --> aktiv : Standard / Neues Lied hinzufügen
  aktiv --> inaktiv : Aktion "Archivieren"
  inaktiv --> aktiv : Aktion "Reaktivieren"
  inaktiv --> gelöscht : Aktion "Löschen" (Soft Delete, mit Bestätigung)
```

| Status | Darstellung im Repertoire | Auswahl für Tagesliste | Sichtbarkeit in Statistik & Historie |
| :--- | :--- | :--- | :--- |
| **`aktiv`** | Oben im auf-/zuklappbaren Bereich **Aktiv** (Standard: aufgeklappt) | Ja (Checkbox) | Voll sichtbar |
| **`inaktiv`** | Separat unten im auf-/zuklappbaren Bereich **Archiviert** | Nein | Statistik sichtbar; in Historie erhalten |
| **`gelöscht`** | Vollständig im Frontend ausgeblendet (Soft Delete) | Nein | Aus Statistik ausgeblendet; in bereits gespeicherten Historien-Tagen weiterhin per `songById` auflösbar; im Datenbestand (`data/repertoire.json`) erhalten |

- **Neues Lied hinzufügen:** Über den Button **„Neues Lied hinzufügen“** öffnet sich `#add-song-sheet-backdrop` mit automatischer fortlaufender Nummer (`#28`, …), eindeutigem ID-Slug, Pflichtfeld-Validierung (`Titel`, `Band / Interpret`, jeweils max. 100 Zeichen), Duplikat-Prüfung gegen aktive/archivierte Lieder sowie optionaler Start-Anmerkung. Das neue Lied wird mit Status `aktiv` angelegt und bei vorhandenem Token direkt in `data/repertoire.json` (und bei gesetzter Anmerkung zusätzlich in `data/notes.json`) nach GitHub synchronisiert.
- **Details pro Lied:** Anmerkungen und Liedtext sind standardmäßig eingeklappt und öffnen sich erst beim Tippen auf das Lied.
- **Statusaktionen:**
  - Bei aktiven Liedern steht **Archivieren** sowohl im aufgeklappten Detailbereich als auch im Lied-Pop-up (`#note-sheet-backdrop`) bereit.
  - Bei archivierten Liedern stehen **Reaktivieren** und **Löschen** sowohl im aufgeklappten Detailbereich als auch im Lied-Pop-up bereit.

### 5.2 Tagesliste / Setlist
- **Datumsauswahl:** Schlägt immer das heutige Datum vor, erlaubt aber beliebige vergangene oder zukünftige Daten.
- **Anlass & Notizen:** Umschaltung zwischen `Probe` und `Konzert`, optionaler Ort/Anlass, generelle Tages-Anmerkung (`dayNote`) sowie pro Lied eine eigene Tages-Anmerkung (`songNotes[songId]`).
- **Speichern & Export:** Explizites Speichern in die Historie (`saveCurrentSetlistToHistory`), Reihenfolge anpassen (`↑`/`↓`), strukturierte Textvorschau, Kopieren in die Zwischenablage sowie `.TXT`-Download.

### 5.3 Historie, Statistik & Datenaustausch
- **Filter & Sortierung:** Filter nach Anlass (`Alle`, `Proben`, `Konzerte`), **Jahr** und **Monat** (Standard beim Start: aktuelles Jahr & aktueller Monat) sowie Sortierung (`Neueste zuerst`, `Älteste zuerst`, `Meiste Lieder`) mit Monatsüberschriften.
- **Tages-Anmerkungen:** Generelle Tages-Anmerkungen und Lied-Tagesnotizen werden direkt in den Historieneinträgen angezeigt und können dort unmittelbar bearbeitet werden.
- **Statistik (auf-/zuklappbar):** Wertet immer **alle** vergangenen und heutigen gespeicherten Tage über sämtliche Jahre hinweg aus (unabhängig vom Jahr/Monat-Filter der Liste), mit eigenem Anlass-Filter (`Alle`, `Proben`, `Konzerte`) und Sortierung (`Häufigste` / `Selten / 0×`).
- **Export & Import:** Dedizierter Export für `notes.json`, `lyrics.json`, vollständiges JSON-Backup (`schemaVersion: 5`, inkl. `repertoire` & `songStatuses`, ohne GitHub-Token) sowie JSON-Import.

---

## 6. Datenmodelle & Persistenz

### 6.1 Statische / Synchronisierte JSON-Dateien (`data/`)

#### `data/repertoire.json`
```json
[
  {
    "nr": 1,
    "id": "symphony-of-destruction",
    "title": "Symphony of Destruction",
    "artist": "Megadeth",
    "status": "aktiv"
  }
]
```

#### `data/notes.json`
```json
{
  "description": "...",
  "songs": [
    { "nr": 1, "id": "symphony-of-destruction", "title": "Symphony of Destruction", "note": "..." }
  ]
}
```

#### `data/lyrics.json`
```json
{
  "app": "Metal Chor Liedtexte",
  "schemaVersion": 1,
  "description": "...",
  "songs": [
    { "nr": 1, "id": "symphony-of-destruction", "title": "Symphony of Destruction", "artist": "Megadeth", "lyrics": "..." }
  ]
}
```

#### `data/history.json`
```json
{
  "app": "Metal Chor Historie",
  "schemaVersion": 1,
  "updatedAt": "2026-12-30T12:00:00.000Z",
  "history": {
    "2026-12-30": {
      "date": "2026-12-30",
      "type": "probe",
      "label": "Proberaum",
      "dayNote": "Generelle Tages-Anmerkung",
      "songIds": ["symphony-of-destruction", "enter-sandman"],
      "songNotes": {
        "symphony-of-destruction": "Übergang zum Refrain 2× geprobt"
      },
      "savedAt": "2026-12-30T12:00:00.000Z"
    }
  }
}
```

### 6.2 `localStorage`-Schlüssel (`js/storage.js`)

| Schlüssel | Inhalt |
| :--- | :--- |
| `metalChor_history_v1` | Gespeicherte Proben-/Konzert-Tage (Map nach `YYYY-MM-DD`) |
| `metalChor_drafts_v1` | Ungespeicherte Tageslisten-Entwürfe pro Datum |
| `metalChor_customNotes_v1` | Lokale Abweichungen gegenüber `data/notes.json` |
| `metalChor_lyrics_v1` | Lokal bearbeitete Liedtexte gegenüber `data/lyrics.json` |
| `metalChor_songStatuses_v1` | Lokale Statusänderungen (`aktiv`, `inaktiv`, `gelöscht`) |
| `metalChor_customSongs_v1` | Lokal neu angelegte Lieder (bis zur Bestätigung durch GitHub-Sync) |
| `metalChor_prefs_v1` | UI-Präferenzen (`lastType`, `sort`, `lyricsFontSize`) |
| `metalChor_githubSync_v1` | Sync-Konfiguration inkl. lokalem GitHub-Token, `lastSyncAt`, `pendingSync` |

---

## 7. GitHub-Sync & Sicherheitskonzept

- **Lesemodus (Standard, ohne Token):** Jedes Gerät lädt beim Start automatisch die zentralen Dateien `data/history.json` und `data/repertoire.json`.
- **Schreibmodus (mit Fine-Grained Personal Access Token):**
  - Benötigt einen GitHub Fine-Grained Token, der **ausschließlich** auf `branding93/chor` mit der Berechtigung **`Contents: Read and write`** beschränkt ist.
  - Der Token wird **ausschließlich** im `localStorage` des jeweiligen Geräts gespeichert (`metalChor_githubSync_v1`), erscheint niemals im Quellcode und wird beim JSON-Backup-Export bewusst **nicht** mitexportiert.
- **Auto-Sync-Auslöser:**
  - `data/history.json`: Speichern einer Tagesliste, Bearbeiten/Entfernen einer Lied-Tagesnotiz an einem gespeicherten Tag, Löschen eines Historieneintrags, Historien-Import.
  - `data/repertoire.json`: **Neues Lied hinzufügen**, Archivieren, Reaktivieren oder Soft-Löschen eines Liedes sowie Import von Repertoire/Status.
  - `data/notes.json`: Optional automatisch aktualisiert, wenn ein neu angelegtes Lied direkt mit einer Start-Anmerkung gespeichert wird.
  - **Initiales Verbinden & manueller Push:** Beim erstmaligen Hinterlegen eines Tokens werden sowohl lokale Historieneinträge als auch lokal angelegte Lieder und Statusänderungen mit dem zentralen Stand zusammengeführt und hochgeladen; **„Jetzt pushen“** überträgt stets beide Dateien (`data/history.json` & `data/repertoire.json`).
- **Konflikt- & Offline-Resilienz:** Alle GitHub-Schreibvorgänge laufen sequenziell über eine Push-Queue (`enqueueGitHubPush`) und wiederholen bei HTTP `409` einmalig automatisch mit frischer Datei-`sha`. Schlägt ein Push offline fehl, bleiben Änderungen im `localStorage` erhalten und `pendingHistorySync` bzw. `pendingRepertoireSync` wird gesetzt, sodass später über **„Jetzt pushen“** nachsynchronisiert werden kann.

---

## 8. Lokale Entwicklung & Deployment

### Lokal testen
Da die App ES-Module und `fetch('./data/*.json')` nutzt, muss sie über einen lokalen HTTP-Server geöffnet werden (nicht direkt über `file://`):

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Anschließend im Browser `http://localhost:8765/index.html` öffnen.

### Deployment (GitHub Pages)
- Branch `main` im Repository `branding93/chor` wird direkt als statische GitHub-Pages-Seite ausgeliefert (kein CI-Build erforderlich).
- Ein `git push origin main` veröffentlicht alle Änderungen automatisch innerhalb weniger Sekunden.
