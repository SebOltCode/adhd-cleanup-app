# REST-API Übersicht

Alle Endpunkte sind unter `http://<HOST>:<PORT>/api` erreichbar. Antworten sind JSON-kodiert.

## Authentifizierung

| Methode | Pfad             | Beschreibung                                                                                                      |
| ------- | ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| POST    | `/auth/guest`    | Ein-Klick-Start ohne E-Mail (Gast-Account + Seed-Daten, optional `displayName` und `rooms: ["kueche", "bad", …]`) |
| POST    | `/auth/upgrade`  | Gast-Fortschritt sichern: `email`, `password` (+20 XP Bonus, `409` wenn E-Mail vergeben oder schon gesichert)     |
| POST    | `/auth/register` | Erstellt einen Account + Seed-Daten                                                                               |
| POST    | `/auth/login`    | Liefert JWT für vorhandenen Account (nicht für Gäste)                                                             |

Alle `user`-Objekte enthalten `isGuest`; bei Gästen ist `email` `null`.

### POST `/auth/register`

```json
{
  "email": "mara@example.com",
  "password": "geheim123",
  "displayName": "Mara"
}
```

Antwort:

```json
{
  "token": "<jwt>",
  "user": {
    "id": "...",
    "email": "mara@example.com",
    "displayName": "Mara",
    "level": 1,
    "experience": 0,
    "streak": 0
  }
}
```

### POST `/auth/login`

```json
{
  "email": "mara@example.com",
  "password": "geheim123"
}
```

Antwort identisch zu `/auth/register`.

## Räume

Alle folgenden Routen erfordern den Header `Authorization: Bearer <token>`.

| Methode | Pfad               | Beschreibung                            |
| ------- | ------------------ | --------------------------------------- |
| GET     | `/rooms`           | Listet Räume inkl. Items & Tasks        |
| GET     | `/rooms/templates` | Liefert Default-Raumvorlagen            |
| POST    | `/rooms`           | Legt neuen Raum mit optionalen Tasks an |

Beispiel `POST /rooms`:

```json
{
  "name": "Büro",
  "emoji": "💻",
  "configuration": { "windows": 1, "devices": 2 },
  "items": [
    {
      "name": "Schreibtisch",
      "icon": "🪑",
      "frequencyDays": 2,
      "taskGroups": [
        {
          "title": "Quick Reset",
          "tasks": [
            {
              "description": "Papierstapel sortieren",
              "expectedDurationMinutes": 3,
              "rewardPoints": 12
            },
            {
              "description": "Oberfläche abwischen",
              "expectedDurationMinutes": 2,
              "rewardPoints": 8
            }
          ]
        }
      ]
    }
  ]
}
```

## Tasks

| Methode | Pfad                      | Beschreibung                                                                                                                                            |
| ------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET     | `/tasks/next`             | Liefert nächsten offenen Task (optional `?exclude=<taskId>` für „andere Aufgabe“)                                                                       |
| POST    | `/tasks/:taskId/complete` | Markiert Task als erledigt, aktualisiert XP (doppeltes Abhaken gibt `reward: 0`); Body optional `{ "focusBonus": true }` für +5 XP nach dem Fokus-Timer |
| POST    | `/tasks/:taskId/defer`    | Stellt Task für heute zurück (`409`, wenn bereits erledigt)                                                                                             |
| POST    | `/tasks/breakdown`        | `{ "text": "Schreibtisch ist Chaos" }` → Vorschlag `{ title, emoji, steps[{description, minutes}], source: "ai" \| "template" }` (nichts gespeichert)   |
| POST    | `/tasks/custom`           | Eigene Aufgabe speichern: `title`, `emoji?`, `roomId?` (sonst Raum „Eigene Aufgaben“), `repeatDays` (`null` = einmalig), `steps`                        |

**Energie-Level:** `GET /tasks/next`, `POST /complete` und `POST /defer` akzeptieren `?maxMinutes=2|5|…`. Dann kommen nur
Schritte bis zu dieser Dauer; `tooLongCount` sagt, wie viele heute machbare Schritte dafür zu lang sind.
Eigene Aufgaben kommen vor den Raum-Aufgaben dran; einmalige verschwinden nach dem Abhaken (`nextDueAt: null`).

**KI-Zerlegung:** Mit `ANTHROPIC_API_KEY` zerlegt Claude (`claude-opus-5-5`, über `ANTHROPIC_MODEL` änderbar) per
Structured Output. Ohne Schlüssel, bei Fehlern oder Ablehnung greifen Stichwort-Vorlagen (Wäsche, Geschirr, Papier, Kühlschrank, Müll).

**Wiederkehrende Aufgaben:** Nach dem Abhaken ist ein Schritt ab Tagesbeginn + `frequencyDays` des Bereichs wieder
fällig. Reihenfolge: angefangene Bereiche zuerst, dann der Raum mit dem schlechtesten Zustand, innerhalb eines Bereichs
Schritt für Schritt. Zurückgestellte Aufgaben erscheinen ab dem nächsten Tag wieder. Ist für heute nichts mehr übrig, kommt `task: null` mit dem echten `pendingCount`
(Anzahl zurückgestellter Schritte).

`GET /tasks/next` Beispiel:

```json
{
  "task": {
    "id": "...",
    "description": "Sichtbaren Müll einsammeln",
    "expectedDurationMinutes": 3,
    "rewardPoints": 10,
    "sequence": 1,
    "group": {
      "title": "Reset",
      "item": {
        "name": "Boden",
        "room": { "name": "Wohnzimmer", "emoji": "🛋️" }
      }
    }
  },
  "pendingCount": 12
}
```

`POST /tasks/:taskId/complete` Antwort:

```json
{
  "message": "Aufgabe abgeschlossen",
  "reward": 15,
  "focusBonus": 5,
  "user": { "level": 1, "experience": 15, "streak": 1 },
  "room": { "name": "Bad", "emoji": "🛁", "healthBefore": 40, "healthAfter": 52 },
  "nextDueAt": "2026-12-26T00:00:00.000Z",
  "nextTask": { ... },
  "pendingCount": 11
}
```

## Raum-Zustand

| Methode | Pfad                   | Beschreibung                                                                           |
| ------- | ---------------------- | -------------------------------------------------------------------------------------- |
| GET     | `/rooms/overview`      | Zustand je Raum (`health` 0–100, `dueCount`, `taskCount`), schlechtester Raum zuerst   |
| GET     | `/rooms/templates`     | Raum-Vorlagen `{ key, name, emoji, isDefault, taskCount }` (ohne Login)                |
| POST    | `/rooms/from-template` | `{ "key": "flur" }` legt einen Raum aus einer Vorlage an (`409`, wenn schon vorhanden) |
| DELETE  | `/rooms/:roomId`       | Raum samt Aufgaben entfernen; XP, Level und Erledigt-Protokoll bleiben                 |

Frische eines Schritts: 100 % direkt nach dem Abhaken, 50 % wenn er wieder fällig wird, 0 % nach doppeltem Intervall;
nie erledigte Schritte zählen 40 %. Der Raum-Zustand ist der Durchschnitt. `GET /users/me` liefert zusätzlich
`stats.homeHealth` (Durchschnitt aller Räume). Statistik und Streak basieren auf dem Erledigt-Protokoll (`TaskCompletion`).

## Benutzer & Statistiken

| Methode | Pfad        | Beschreibung                                   |
| ------- | ----------- | ---------------------------------------------- |
| GET     | `/users/me` | Profil & Statistik (Räume, Fortschritt, Woche) |

Antwortauszug:

```json
{
  "user": {
    "displayName": "Mara",
    "level": 2,
    "experience": 140,
    "streak": 3
  },
  "stats": {
    "roomsCount": 3,
    "pendingCount": 14,
    "totalCompleted": 21,
    "completedThisWeek": 6,
    "weekOverview": [
      { "day": "2024-01-01T00:00:00.000Z", "count": 2 },
      { "day": "2024-01-02T00:00:00.000Z", "count": 1 }
    ]
  }
}
```

## Fehlercodes

- `400`: Validierungsfehler (z. B. fehlende Felder)
- `401`: Token fehlt oder ist ungültig
- `404`: Ressource existiert nicht oder gehört nicht zum User
- `500`: Unerwarteter Serverfehler

## Phase 3: Abzeichen, Streak-Joker, Belohnungen

| Methode | Pfad                        | Beschreibung                                                                                               |
| ------- | --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET     | `/users/achievements`       | Alle Abzeichen mit `unlocked`, `unlockedAt`, `progress { current, target }` und `unlockedCount`            |
| GET     | `/rewards`                  | Eigene Belohnungen (`xpEarned`, `xpNeeded`, `xpLeft`, `reached`, `redeemedAt`), offene zuerst              |
| POST    | `/rewards`                  | `{ "title": "Kinoabend", "emoji": "🍿", "xp": 100 }` – Ziel = aktuelle XP + `xp` (10–5000, max. 10 offene) |
| POST    | `/rewards/:rewardId/redeem` | Einlösen, sobald erreicht (`409` vorher oder doppelt). XP werden **nicht** abgezogen                       |
| DELETE  | `/rewards/:rewardId`        | Belohnung löschen                                                                                          |

`POST /tasks/:taskId/complete` liefert zusätzlich `achievements` (neu freigeschaltet), `rewardsReached` (mit diesem Schritt
erreicht) und `savedByJoker`. `/users/me` enthält `stats.streakJoker { available, lastUsedFor }`.

**Streak-Joker:** Pro Kalenderwoche (ab Montag) darf ein einzelner Tag fehlen, ohne dass die Serie reißt. Zwei Tage am Stück
brechen sie. Heute noch nichts erledigt zählt nicht als Lücke.

## Wachsende Pflanze

| Methode | Pfad              | Beschreibung                                           |
| ------- | ----------------- | ------------------------------------------------------ |
| PATCH   | `/users/me/plant` | `{ "name": "Gustav" }` (1–24 Zeichen) – Pflanze taufen |

`/users/me` enthält `stats.plant { name, steps, stage, maxStage, stageName, emoji, growth, nextStageName, stepsToNext }`.
`POST /tasks/:taskId/complete` liefert `plant` und `plantGrew` (gesetzt, wenn eine neue Stufe erreicht wurde).
Stufen nach erledigten Schritten: Samen (0), Keimling (1), Sprössling (5), Pflänzchen (12), Busch (25), Knospen (45),
Blüte (75), Blütenmeer (120). Die Pflanze welkt nie.

## Phase 4: Gemeinsam aufräumen (Body Doubling)

| Methode | Pfad                | Beschreibung                                                                                               |
| ------- | ------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET     | `/together/current` | Aktuelle Runde (`session` oder `null`) und `needsName` (Gäste heißen „du“); aktualisiert „zuletzt gesehen“ |
| POST    | `/together`         | Runde starten: `{ "minutes": 15 \| 30 \| 45 \| 60, "displayName"? }` → `201` mit 6-stelligem `code`        |
| POST    | `/together/join`    | `{ "code": "K7P2QX", "displayName"? }` (`404` unbekannt/abgelaufen, `409` voll, max. 8)                    |
| POST    | `/together/leave`   | Runde verlassen; die letzte Person beendet sie                                                             |

Eine Runde zeigt je Person nur `displayName`, `active` (in den letzten 45 s dabei) und `stepsDone` seit dem Beitritt,
dazu `totalSteps` und `minutesLeft`.

Sanfte Erinnerungen und Vorher-/Nachher-Fotos laufen nur auf dem Gerät (keine API): Erinnerungen werden mit
`expo-notifications` lokal geplant und entfallen an Tagen mit erledigtem Schritt; Fotos liegen im Dokumente-Ordner der App
(im Browser verkleinert im `localStorage`).
