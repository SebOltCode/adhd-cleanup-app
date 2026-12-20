# ADHS Cleanup Companion

Eine Expo/React-Native-App plus Node.js/Express-Backend, die ADHS-Betroffenen beim Aufräumen unterstützt. Die App zerlegt Haushalts-
und Organisationsaufgaben in motivierende Mikro-Schritte, verfolgt Fortschritt und belohnt erledigte Tasks mit Dopamin-Triggern.

## ✅ Aktueller Stand (Prototyp lauffähig)

Funktioniert und ist getestet:

- Ein-Klick-Start ohne Account (Gast); Fortschritt später mit E-Mail + Passwort sichern (+20 XP), Login für gesicherte Accounts, Test-Account im Dev-Modus
- Wohnungs-Templates inkl. initialer Aufgaben (Wohnzimmer, Küche, Bad)
- Fokus-Ansicht mit jeweils einer Aufgabe; Reihenfolge bleibt innerhalb eines Bereichs
- Gamification: Level, XP-Balken, Streak, Tagesziel (3 Schritte), „Schritt x von y“
- Jubel-Animation beim Abhaken (Konfetti, XP, Tagesziel- und Level-up-Feier, Haptik auf dem Handy)
- „Heute überspringen“ (Aufgabe kommt morgen wieder) und „Andere Aufgabe anzeigen“
- Wiederkehrende Aufgaben (Intervall je Bereich) und Raum-Zustand 🟢🟡🔴 im Tab „Zuhause“; der vernachlässigtste Raum kommt zuerst
- Fokus-Timer mit Countdown-Ring, Pause und +5 XP Fokus-Bonus
- Onboarding mit Raum-Kacheln (Wohnzimmer, Küche, Bad, Schlafzimmer, Flur, Arbeitsplatz); Räume später im Tab „Zuhause“ ergänzen oder entfernen
- „Wie viel Energie hast du heute?“ (🪫 2 Min / 🔋 5 Min / ⚡ alles) filtert die Vorschläge
- „Was nervt dich gerade?“: eigene Aufgaben, von Claude in Mini-Schritte zerlegt (optional `ANTHROPIC_API_KEY` in `backend/.env`, sonst eingebaute Vorlagen), einmalig oder wiederkehrend
- Tab „Erfolge“: 14 Abzeichen mit Fortschritt (z. B. „Küchen-Held:in“, „Erste Woche“, „Comeback“), neue erscheinen in der Jubel-Animation
- Streak-Joker: ein ausgelassener Tag pro Woche bricht die Serie nicht
- Wachsende Pflanze im Tab „Zuhause“: wächst mit jedem Schritt in 8 Stufen vom Samen zum Blütenmeer, lässt sich taufen und welkt nie
- Sanfte Erinnerungen zu selbst gewählten Zeiten (max. 3 am Tag), still an Tagen mit erledigtem Schritt
- „Gemeinsam aufräumen“: Runde per 6-stelligem Code, man sieht, wer gerade mit aufräumt („Mara räumt auch gerade 💪“)
- Vorher-/Nachher-Fotos je Raum, nur auf dem Gerät gespeichert
- Selbstgewählte Belohnungen („Bei 100 XP gönne ich mir einen Kinoabend“) mit Fortschritt auf der Fokus-Seite
- Statistikansicht: Level, XP, Streak, Wochenübersicht

Noch nicht ausgebaut:

- Push-Reminder (`expo-notifications` ist bewusst nicht eingebunden – Expo Go unterstützt Push auf Android nicht mehr)
- Räume/Aufgaben in der App anlegen (API `POST /api/rooms` existiert, UI fehlt)
- Migrations-/Prod-Deploy-Strecke

## 🖥️ Am Desktop testen (Browser, ein Befehl)

```bash
npm install
npm run dev:desktop
```

Startet Backend (Port 4000) und die App als Web-Version. Dann im Browser `http://localhost:8081` öffnen
(Chrome: `F12` → `Strg+Shift+M` für die Handy-Ansicht, danach `F5`). Zum schnellen Testen gibt es im
Dev-Modus den Button **„Mit Test-Account einloggen“** (`admin@test.de` / `admin123`, wird vom Backend automatisch angelegt).
Beenden mit `Strg+C`. Die Web-Version eignet sich für Abläufe und Logik; Optik und Bedienung bitte zusätzlich auf
einem echten Gerät prüfen (siehe unten).

## 🚀 Quickstart Handy (ohne Docker, ca. 5 Minuten)

Voraussetzung: Node.js ≥ 20 und auf dem Handy die aktuelle **Expo Go**-App (Projekt nutzt Expo SDK 57).

```bash
npm install            # installiert Backend + Mobile (npm workspaces)
npm run dev:backend    # Terminal 1: Backend auf Port 4000 (SQLite, keine DB-Einrichtung nötig)
npm run dev:mobile     # Terminal 2: Expo / Metro
```

Dann:

1. QR-Code aus Terminal 2 mit Expo Go scannen (Handy und Rechner im selben WLAN).
2. Die App verbindet sich automatisch mit dem Backend auf dem Rechner, auf dem Metro läuft (`http://<LAN-IP>:4000`).
3. Account anlegen → erster Task erscheint → abhaken → Overlay → Stats-Tab öffnen.

Alternativen:

- **Tunnel** (wenn der QR-Code im WLAN nicht lädt): `EXPO_PUBLIC_API_URL=http://<LAN-IP>:4000 npm run dev:mobile:tunnel`.
- **Android-Emulator**: Emulator in Android Studio starten, im Metro-Terminal `a` drücken.

> ⚠️ Bitte **kein** `npm audit fix --force` ausführen – das installiert inkompatible Expo-/React-Native-Versionen.
> Neue Expo-Pakete immer mit `npx expo install <paket>` im Ordner `mobile/` hinzufügen. `npx expo-doctor` prüft die Versionen.

### Backend-Schnellcheck

```bash
curl http://localhost:4000/health
```

Erwartung: `{"status":"ok"}`.

### Wichtig unter Windows

- Beim ersten Start die Windows-Firewall-Abfrage für Node.js für **private Netzwerke** erlauben, sonst erreicht das Handy das Backend nicht.
- Bei Portkonflikten `PORT` in `backend/.env` ändern und die App mit passender `EXPO_PUBLIC_API_URL` starten.

## 🔧 Backend-Konfiguration

Optional: `backend/.env.example` nach `backend/.env` kopieren und anpassen.

- Ohne Konfiguration nutzt das Backend **SQLite** (`backend/adhd-cleanup.sqlite`).
- Für **Postgres**: `USE_SQLITE=false` und `DATABASE_URL` setzen, Datenbank per Docker starten:

```bash
cd database
docker compose up -d
```

```env
USE_SQLITE=false
DATABASE_URL=postgres://adhd_admin:adhd_secret@localhost:5432/adhd_cleanup
JWT_SECRET=super_secret_key
TYPEORM_SYNC=true
```

Nach dem Start synchronisiert TypeORM automatisch das Schema. Bei der Registrierung werden Default-Räume, Items und Tasks angelegt.

## 📱 Mobile-Konfiguration

- Die Server-Adresse ist bewusst **keine Einstellung in der App** (hürdenfreier Einstieg).
- Feste Backend-URL über `EXPO_PUBLIC_API_URL` (z. B. `EXPO_PUBLIC_API_URL=http://192.168.0.42:4000 npm run dev:mobile`); ohne Angabe wird der Rechner verwendet, auf dem Metro läuft.

## 🧪 Tests & Linting

```bash
npm test                             # Backend-API-Tests (eigene Temp-SQLite, kein Server nötig)
npm run lint                         # Backend- und Mobile-Linting
npm run build -w backend             # TypeScript-Build des Backends
npm run typecheck -w mobile          # TypeScript-Check der App
cd mobile && npx expo-doctor         # Expo-Abhängigkeiten prüfen
```

## 📦 Projektstruktur

```
backend/          Express + TypeORM Backend
mobile/           Expo/React Native App
cicd/             EAS- & GitHub-Actions-Vorbereitung (Platzhalter)
database/         Docker Compose + Init-SQL
docs/             Architektur- & API-Übersicht
```

## 📚 Weitere Dokumentation

- [docs/API.md](docs/API.md) – REST-Endpunkte & Beispielpayloads
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – Überblick über Frontend/Backend und Datenmodell
- [docs/UX-Guidelines.md](docs/UX-Guidelines.md) – ADHS-gerechte UX-Prinzipien & Design Tokens

## 🧯 PR-Fehler: „Binärdaten werden nicht unterstützt"

Wenn beim Erstellen eines Pull Requests diese Meldung erscheint, sind meist **binäre Dateien** (z. B. `*.apk`, `*.aab`, `*.db`, ZIPs, Screenshots) im Commit oder im Staging enthalten.

```bash
git status
git diff --name-only --cached
git restore --staged <datei>
```

Falls sie nicht ins Repo sollen, zusätzlich in `.gitignore` aufnehmen.

## 📦 Deployment / Builds

- **Backend**: `npm run build -w backend` und `npm start -w backend` auf einem Node.js-Host, oder via Docker-Compose.
- **Mobile**: `eas build -p android` bzw. `eas build -p ios` (EAS-Project-ID in `mobile/app.config.ts` anpassen).
