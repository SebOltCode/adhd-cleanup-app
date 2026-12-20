import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { AddressInfo } from "node:net";
import { Server } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Eigene SQLite-Datei pro Testlauf – muss vor dem Import von data-source gesetzt sein.
const tempDir = mkdtempSync(path.join(tmpdir(), "adhd-cleanup-test-"));
process.env.USE_SQLITE = "true";
process.env.SQLITE_PATH = path.join(tempDir, "test.sqlite");
// Tests rufen nie die echte KI auf.
process.env.AI_BREAKDOWN = "off";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AppDataSource } =
  require("../src/data-source") as typeof import("../src/data-source");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const app = (require("../src/app") as typeof import("../src/app")).default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { TaskProgress } =
  require("../src/models/TaskProgress") as typeof import("../src/models/TaskProgress");

type Json = Record<string, any>;

let server: Server;
let baseUrl: string;

const call = async (
  method: string,
  urlPath: string,
  body?: unknown,
  token?: string,
) => {
  const res = await fetch(baseUrl + urlPath, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => null)) as Json;
  return { status: res.status, json };
};

const registerUser = async (email: string) => {
  const res = await call("POST", "/api/auth/register", {
    email,
    password: "Passwort123",
    displayName: "Test",
  });
  assert.equal(res.status, 201);
  return res.json.token as string;
};

before(async () => {
  await AppDataSource.initialize();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await AppDataSource.destroy();
  rmSync(tempDir, { recursive: true, force: true });
});

describe("auth", () => {
  it("liefert health", async () => {
    const res = await call("GET", "/health");
    assert.deepEqual(res.json, { status: "ok" });
  });

  it("registriert mit normalisierter E-Mail und verhindert Duplikate", async () => {
    const res = await call("POST", "/api/auth/register", {
      email: " Mixed@Example.COM ",
      password: "Passwort123",
      displayName: "Mixed",
    });
    assert.equal(res.status, 201);
    assert.equal(res.json.user.email, "mixed@example.com");

    const duplicate = await call("POST", "/api/auth/register", {
      email: "mixed@example.com",
      password: "Passwort123",
      displayName: "Mixed",
    });
    assert.equal(duplicate.status, 409);
  });

  it("loggt case-insensitiv ein und lehnt falsche Passwörter ab", async () => {
    await registerUser("login@example.com");
    const ok = await call("POST", "/api/auth/login", {
      email: "LOGIN@example.com",
      password: "Passwort123",
    });
    assert.equal(ok.status, 200);
    assert.ok(ok.json.token);

    const wrong = await call("POST", "/api/auth/login", {
      email: "login@example.com",
      password: "falsch",
    });
    assert.equal(wrong.status, 401);
  });

  it("schützt Endpunkte per Token", async () => {
    assert.equal((await call("GET", "/api/tasks/next")).status, 401);
    assert.equal(
      (await call("GET", "/api/tasks/next", undefined, "kaputt")).status,
      401,
    );
  });
});

describe("tasks", () => {
  let token: string;
  let total: number;

  before(async () => {
    token = await registerUser("tasks@example.com");
  });

  it("legt Default-Räume an", async () => {
    const res = await call("GET", "/api/rooms", undefined, token);
    assert.equal(res.json.rooms.length, 3);
  });

  it("liefert Schritte eines Bereichs nacheinander", async () => {
    const res = await call("GET", "/api/tasks/next", undefined, token);
    total = res.json.pendingCount;
    assert.ok(res.json.task);
    assert.equal(res.json.task.sequence, 1);
    assert.ok(res.json.task.stepsInGroup >= 1);
    assert.ok(res.json.task.group.item.room.name);

    const done = await call(
      "POST",
      `/api/tasks/${res.json.task.id}/complete`,
      undefined,
      token,
    );
    assert.equal(done.json.nextTask.group.item.id, res.json.task.group.item.id);
    assert.equal(done.json.nextTask.sequence, 2);
  });

  it("vergibt XP beim Abhaken genau einmal", async () => {
    const next = await call("GET", "/api/tasks/next", undefined, token);
    const task = next.json.task;

    const first = await call(
      "POST",
      `/api/tasks/${task.id}/complete`,
      undefined,
      token,
    );
    assert.equal(first.status, 200);
    assert.equal(first.json.reward, task.rewardPoints);
    assert.equal(first.json.user.streak, 1);

    const second = await call(
      "POST",
      `/api/tasks/${task.id}/complete`,
      undefined,
      token,
    );
    assert.equal(second.json.reward, 0);
    assert.equal(second.json.user.experience, first.json.user.experience);
  });

  it("zeigt auf Wunsch eine andere Aufgabe", async () => {
    const next = await call("GET", "/api/tasks/next", undefined, token);
    const other = await call(
      "GET",
      `/api/tasks/next?exclude=${next.json.task.id}`,
      undefined,
      token,
    );
    assert.notEqual(other.json.task.id, next.json.task.id);
  });

  it("stellt Aufgaben für heute zurück", async () => {
    const next = await call("GET", "/api/tasks/next", undefined, token);
    const deferred = await call(
      "POST",
      `/api/tasks/${next.json.task.id}/defer`,
      undefined,
      token,
    );
    assert.equal(deferred.status, 200);
    assert.notEqual(deferred.json.nextTask.id, next.json.task.id);

    const after = await call("GET", "/api/tasks/next", undefined, token);
    assert.notEqual(after.json.task.id, next.json.task.id);
    assert.equal(after.json.pendingCount, total - 2);
  });

  it("meldet nach dem Zurückstellen aller Aufgaben die offenen Schritte", async () => {
    let next = (await call("GET", "/api/tasks/next", undefined, token)).json;
    for (let guard = 0; next.task && guard < 50; guard += 1) {
      const res = (
        await call("POST", `/api/tasks/${next.task.id}/defer`, undefined, token)
      ).json;
      next = { task: res.nextTask, pendingCount: res.pendingCount };
    }
    assert.equal(next.task, null);
    assert.equal(next.pendingCount, total - 2);
  });

  it("validiert Task-IDs", async () => {
    assert.equal(
      (await call("POST", "/api/tasks/keine-uuid/complete", undefined, token))
        .status,
      400,
    );
    assert.equal(
      (
        await call(
          "POST",
          "/api/tasks/00000000-0000-4000-8000-000000000000/complete",
          undefined,
          token,
        )
      ).status,
      404,
    );
  });

  it("liefert Statistiken", async () => {
    const res = await call("GET", "/api/users/me", undefined, token);
    assert.equal(res.json.stats.totalCompleted, 2);
    assert.equal(res.json.stats.completedThisWeek, 2);
    assert.equal(res.json.stats.weekOverview.length, 7);
    assert.equal(res.json.stats.weekOverview[6].count, 2);
    assert.ok(res.json.user.experience > 0);
    assert.equal(res.json.user.streak, 1);
  });

  it("legt eigene Räume an", async () => {
    const res = await call(
      "POST",
      "/api/rooms",
      {
        name: "Flur",
        emoji: "🚪",
        items: [
          {
            name: "Schuhregal",
            taskGroups: [
              { title: "Reset", tasks: [{ description: "Schuhe sortieren" }] },
            ],
          },
        ],
      },
      token,
    );
    assert.equal(res.status, 201);
    assert.equal(res.json.room.items[0].taskGroups[0].tasks.length, 1);
  });
});

describe("wiederkehrende Aufgaben & Raum-Zustand", () => {
  let token: string;

  before(async () => {
    token = await registerUser("recurring@example.com");
  });

  it("verbessert den Raum-Zustand beim Abhaken und vergibt den Fokus-Bonus", async () => {
    const overviewBefore = await call(
      "GET",
      "/api/rooms/overview",
      undefined,
      token,
    );
    assert.equal(overviewBefore.json.rooms.length, 3);
    assert.ok(
      overviewBefore.json.rooms.every((room: Json) => room.health === 40),
    );

    const next = await call("GET", "/api/tasks/next", undefined, token);
    const done = await call(
      "POST",
      `/api/tasks/${next.json.task.id}/complete`,
      { focusBonus: true },
      token,
    );
    assert.equal(done.json.focusBonus, 5);
    assert.equal(done.json.reward, next.json.task.rewardPoints + 5);
    assert.equal(done.json.room.healthBefore, 40);
    assert.ok(done.json.room.healthAfter > done.json.room.healthBefore);
    assert.ok(new Date(done.json.nextDueAt) > new Date());
  });

  it("macht erledigte Aufgaben nach Ablauf des Intervalls wieder fällig", async () => {
    const next = await call("GET", "/api/tasks/next", undefined, token);
    const taskId = next.json.task.id;
    await call("POST", `/api/tasks/${taskId}/complete`, undefined, token);
    const pendingAfterComplete = (
      await call("GET", "/api/tasks/next", undefined, token)
    ).json.pendingCount;

    // Zeit vorspulen: Fälligkeit und Erledigungszeit in die Vergangenheit legen.
    const progressRepository = AppDataSource.getRepository(TaskProgress);
    const progress = await progressRepository.findOneOrFail({
      where: { task: { id: taskId }, user: { email: "recurring@example.com" } },
    });
    progress.dueAt = new Date(Date.now() - 60_000);
    progress.completedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    progress.lastAttemptedAt = progress.completedAt;
    await progressRepository.save(progress);

    const after = await call("GET", "/api/tasks/next", undefined, token);
    assert.equal(after.json.pendingCount, pendingAfterComplete + 1);

    const again = await call(
      "POST",
      `/api/tasks/${taskId}/complete`,
      undefined,
      token,
    );
    assert.ok(again.json.reward > 0, "erneut fällige Aufgabe bringt wieder XP");

    const stats = await call("GET", "/api/users/me", undefined, token);
    assert.equal(stats.json.stats.totalCompleted, 3);
    assert.ok(stats.json.stats.homeHealth > 40);
  });
});

describe("Gast-Start", () => {
  it("startet ohne Daten, sichert den Fortschritt später und gibt Bonus-XP", async () => {
    const guest = await call("POST", "/api/auth/guest", {
      displayName: "Mara",
    });
    assert.equal(guest.status, 201);
    assert.equal(guest.json.user.isGuest, true);
    assert.equal(guest.json.user.email, null);
    assert.equal(guest.json.user.displayName, "Mara");
    const token = guest.json.token as string;

    const next = await call("GET", "/api/tasks/next", undefined, token);
    const done = await call(
      "POST",
      `/api/tasks/${next.json.task.id}/complete`,
      undefined,
      token,
    );
    const xpBefore = done.json.user.experience;

    const taken = await call(
      "POST",
      "/api/auth/upgrade",
      { email: "login@example.com", password: "Passwort123" },
      token,
    );
    assert.equal(taken.status, 409);

    const upgraded = await call(
      "POST",
      "/api/auth/upgrade",
      { email: "Mara@Example.com", password: "Passwort123" },
      token,
    );
    assert.equal(upgraded.status, 200);
    assert.equal(upgraded.json.user.isGuest, false);
    assert.equal(upgraded.json.user.email, "mara@example.com");
    assert.equal(upgraded.json.user.experience, xpBefore + upgraded.json.bonus);

    const login = await call("POST", "/api/auth/login", {
      email: "mara@example.com",
      password: "Passwort123",
    });
    assert.equal(login.status, 200);
    const stats = await call(
      "GET",
      "/api/users/me",
      undefined,
      login.json.token,
    );
    assert.equal(stats.json.stats.totalCompleted, 1);
  });

  it("nimmt einen Standardnamen ohne Eingabe", async () => {
    const guest = await call("POST", "/api/auth/guest");
    assert.equal(guest.status, 201);
    assert.equal(guest.json.user.displayName, "du");
  });
});

describe("Phase 2: Räume wählen, Energie, eigene Aufgaben", () => {
  it("legt beim Gast-Start nur die gewählten Räume an und lehnt unbekannte ab", async () => {
    const bad = await call("POST", "/api/auth/guest", { rooms: ["keller"] });
    assert.equal(bad.status, 400);

    const guest = await call("POST", "/api/auth/guest", {
      rooms: ["schlafzimmer", "arbeitsplatz"],
    });
    assert.equal(guest.status, 201);
    const overview = await call(
      "GET",
      "/api/rooms/overview",
      undefined,
      guest.json.token,
    );
    assert.deepEqual(
      overview.json.rooms.map((room: Json) => room.name).sort(),
      ["Arbeitsplatz", "Schlafzimmer"],
    );
  });

  it("listet Vorlagen, fügt Räume hinzu und entfernt sie ohne Statistikverlust", async () => {
    const templates = await call("GET", "/api/rooms/templates");
    assert.ok(templates.json.templates.length >= 6);
    assert.ok(
      templates.json.templates.every(
        (entry: Json) => entry.key && entry.taskCount > 0,
      ),
    );

    const token = (await call("POST", "/api/auth/guest", { rooms: ["bad"] }))
      .json.token as string;
    const added = await call(
      "POST",
      "/api/rooms/from-template",
      { key: "flur" },
      token,
    );
    assert.equal(added.status, 201);
    const duplicate = await call(
      "POST",
      "/api/rooms/from-template",
      { key: "flur" },
      token,
    );
    assert.equal(duplicate.status, 409);

    const next = await call("GET", "/api/tasks/next", undefined, token);
    await call(
      "POST",
      `/api/tasks/${next.json.task.id}/complete`,
      undefined,
      token,
    );
    const roomId = next.json.task.group.item.room.id;

    const removed = await call(
      "DELETE",
      `/api/rooms/${roomId}`,
      undefined,
      token,
    );
    assert.equal(removed.status, 204);
    const stats = await call("GET", "/api/users/me", undefined, token);
    assert.equal(stats.json.stats.roomsCount, 1);
    assert.equal(
      stats.json.stats.totalCompleted,
      1,
      "Statistik bleibt nach dem Löschen erhalten",
    );
    assert.ok(stats.json.user.experience > 0);

    const foreign = await call(
      "DELETE",
      `/api/rooms/${added.json.room.id}`,
      undefined,
      await registerUser("foreign@example.com"),
    );
    assert.equal(foreign.status, 404);
  });

  it("schlägt bei wenig Energie nur kurze Aufgaben vor", async () => {
    const token = (await call("POST", "/api/auth/guest")).json.token as string;
    const low = await call(
      "GET",
      "/api/tasks/next?maxMinutes=2",
      undefined,
      token,
    );
    assert.ok(low.json.task.expectedDurationMinutes <= 2);
    assert.ok(low.json.tooLongCount > 0);

    const tiny = await call(
      "GET",
      "/api/tasks/next?maxMinutes=1",
      undefined,
      token,
    );
    assert.ok(
      tiny.json.task === null || tiny.json.task.expectedDurationMinutes <= 1,
    );
    assert.ok(tiny.json.tooLongCount > low.json.tooLongCount);

    const done = await call(
      "POST",
      `/api/tasks/${low.json.task.id}/complete?maxMinutes=2`,
      undefined,
      token,
    );
    assert.ok(
      done.json.nextTask === null ||
        done.json.nextTask.expectedDurationMinutes <= 2,
    );

    const invalid = await call(
      "GET",
      "/api/tasks/next?maxMinutes=0",
      undefined,
      token,
    );
    assert.equal(invalid.status, 400);
  });

  it("zerlegt eigene Aufgaben (Vorlage ohne KI) und speichert sie einmalig oder wiederkehrend", async () => {
    const token = (await call("POST", "/api/auth/guest")).json.token as string;
    const tooShort = await call(
      "POST",
      "/api/tasks/breakdown",
      { text: "x" },
      token,
    );
    assert.equal(tooShort.status, 400);

    const breakdown = await call(
      "POST",
      "/api/tasks/breakdown",
      { text: "Schreibtisch ist voll Chaos" },
      token,
    );
    assert.equal(breakdown.status, 200);
    assert.equal(breakdown.json.aiAvailable, false);
    assert.equal(breakdown.json.breakdown.source, "template");
    assert.ok(breakdown.json.breakdown.steps.length >= 2);
    assert.equal(
      breakdown.json.breakdown.emoji,
      "🗂️",
      "Stichwort-Vorlage für Schreibtisch/Papier",
    );
    const generic = await call(
      "POST",
      "/api/tasks/breakdown",
      { text: "Irgendwas Unbekanntes" },
      token,
    );
    assert.equal(generic.json.breakdown.emoji, "✨");

    const created = await call(
      "POST",
      "/api/tasks/custom",
      {
        title: "Schreibtisch",
        emoji: "🖥️",
        steps: [
          { description: "Müll wegwerfen", minutes: 2 },
          { description: "Tisch abwischen", minutes: 2 },
        ],
      },
      token,
    );
    assert.equal(created.status, 201);
    assert.equal(created.json.item.roomName, "Eigene Aufgaben");

    // Eigene Aufgaben kommen zuerst dran.
    const first = await call("GET", "/api/tasks/next", undefined, token);
    assert.equal(first.json.task.description, "Müll wegwerfen");
    const pendingBefore = first.json.pendingCount;
    const doneFirst = await call(
      "POST",
      `/api/tasks/${first.json.task.id}/complete`,
      undefined,
      token,
    );
    assert.equal(
      doneFirst.json.nextDueAt,
      null,
      "einmalige Aufgaben werden nicht wieder fällig",
    );
    assert.equal(doneFirst.json.nextTask.description, "Tisch abwischen");
    assert.equal(doneFirst.json.pendingCount, pendingBefore - 1);

    const recurring = await call(
      "POST",
      "/api/tasks/custom",
      {
        title: "Pflanzen",
        repeatDays: 3,
        roomId: created.json.item.roomId,
        steps: [{ description: "Pflanzen gießen", minutes: 3 }],
      },
      token,
    );
    assert.equal(recurring.status, 201);
    // Erst den angefangenen Bereich fertig machen, dann kommt die neue eigene Aufgabe.
    await call(
      "POST",
      `/api/tasks/${doneFirst.json.nextTask.id}/complete`,
      undefined,
      token,
    );
    const next = await call("GET", "/api/tasks/next", undefined, token);
    assert.equal(next.json.task.description, "Pflanzen gießen");
    const doneRecurring = await call(
      "POST",
      `/api/tasks/${next.json.task.id}/complete`,
      undefined,
      token,
    );
    assert.ok(
      doneRecurring.json.nextDueAt,
      "wiederkehrende eigene Aufgaben bekommen ein Fälligkeitsdatum",
    );

    const wrongRoom = await call(
      "POST",
      "/api/tasks/custom",
      {
        title: "Test",
        roomId: "00000000-0000-4000-8000-000000000000",
        steps: [{ description: "Etwas tun", minutes: 2 }],
      },
      token,
    );
    assert.equal(wrongRoom.status, 404);
  });
});

describe("Phase 3: Abzeichen & Belohnungen", () => {
  it("schaltet Abzeichen beim Abhaken frei und meldet sie einmal", async () => {
    const token = (await call("POST", "/api/auth/guest")).json.token as string;
    const before = await call(
      "GET",
      "/api/users/achievements",
      undefined,
      token,
    );
    assert.equal(before.json.unlockedCount, 0);
    assert.ok(before.json.achievements.length >= 10);
    assert.ok(
      before.json.achievements.every(
        (entry: Json) => entry.progress.target > 0,
      ),
    );

    const next = await call("GET", "/api/tasks/next", undefined, token);
    const first = await call(
      "POST",
      `/api/tasks/${next.json.task.id}/complete`,
      { focusBonus: true },
      token,
    );
    assert.ok(
      first.json.achievements.some((entry: Json) => entry.key === "first_step"),
    );
    assert.equal(first.json.savedByJoker, false);

    const second = await call(
      "POST",
      `/api/tasks/${first.json.nextTask.id}/complete`,
      undefined,
      token,
    );
    assert.ok(
      !second.json.achievements.some(
        (entry: Json) => entry.key === "first_step",
      ),
      "nur einmal gemeldet",
    );
    const third = await call(
      "POST",
      `/api/tasks/${second.json.nextTask.id}/complete`,
      undefined,
      token,
    );
    assert.ok(
      third.json.achievements.some((entry: Json) => entry.key === "daily_goal"),
    );

    const after = await call(
      "GET",
      "/api/users/achievements",
      undefined,
      token,
    );
    const focus = after.json.achievements.find(
      (entry: Json) => entry.key === "focus_5",
    );
    assert.deepEqual(focus.progress, { current: 1, target: 5 });
    assert.ok(after.json.unlockedCount >= 2);

    const me = await call("GET", "/api/users/me", undefined, token);
    assert.equal(me.json.stats.streakJoker.available, true);
  });

  it("verwaltet Belohnungen: anlegen, erreichen, einlösen", async () => {
    const token = (await call("POST", "/api/auth/guest")).json.token as string;
    const invalid = await call(
      "POST",
      "/api/rewards",
      { title: "Kino", xp: 5 },
      token,
    );
    assert.equal(invalid.status, 400);

    const created = await call(
      "POST",
      "/api/rewards",
      { title: "Kinoabend", emoji: "🍿", xp: 15 },
      token,
    );
    assert.equal(created.status, 201);
    assert.equal(created.json.reward.xpLeft, 15);
    const rewardId = created.json.reward.id;

    const early = await call(
      "POST",
      `/api/rewards/${rewardId}/redeem`,
      undefined,
      token,
    );
    assert.equal(early.status, 409);

    let reached: Json[] = [];
    let next = (await call("GET", "/api/tasks/next", undefined, token)).json
      .task;
    for (let i = 0; i < 3 && reached.length === 0; i += 1) {
      const done = await call(
        "POST",
        `/api/tasks/${next.id}/complete`,
        undefined,
        token,
      );
      reached = done.json.rewardsReached;
      next = done.json.nextTask;
    }
    assert.equal(
      reached.length,
      1,
      "Belohnung wird beim Überschreiten der XP gemeldet",
    );
    assert.equal(reached[0].title, "Kinoabend");

    const redeemed = await call(
      "POST",
      `/api/rewards/${rewardId}/redeem`,
      undefined,
      token,
    );
    assert.equal(redeemed.status, 200);
    assert.ok(redeemed.json.reward.redeemedAt);
    const twice = await call(
      "POST",
      `/api/rewards/${rewardId}/redeem`,
      undefined,
      token,
    );
    assert.equal(twice.status, 409);

    const list = await call("GET", "/api/rewards", undefined, token);
    assert.equal(list.json.rewards.length, 1);

    const foreignToken = (await call("POST", "/api/auth/guest")).json
      .token as string;
    const foreign = await call(
      "DELETE",
      `/api/rewards/${rewardId}`,
      undefined,
      foreignToken,
    );
    assert.equal(foreign.status, 404);
    const removed = await call(
      "DELETE",
      `/api/rewards/${rewardId}`,
      undefined,
      token,
    );
    assert.equal(removed.status, 204);
  });
});

describe("Wachsende Pflanze (API)", () => {
  it("wächst beim Abhaken und lässt sich taufen", async () => {
    const token = (await call("POST", "/api/auth/guest")).json.token as string;
    const me = await call("GET", "/api/users/me", undefined, token);
    assert.equal(me.json.stats.plant.stageName, "Samen");

    const next = await call("GET", "/api/tasks/next", undefined, token);
    const done = await call(
      "POST",
      `/api/tasks/${next.json.task.id}/complete`,
      undefined,
      token,
    );
    assert.equal(
      done.json.plantGrew?.stageName,
      "Keimling",
      "erster Schritt lässt den Samen keimen",
    );
    const again = await call(
      "POST",
      `/api/tasks/${done.json.nextTask.id}/complete`,
      undefined,
      token,
    );
    assert.equal(again.json.plantGrew, null);
    assert.equal(again.json.plant.steps, 2);

    const invalid = await call(
      "PATCH",
      "/api/users/me/plant",
      { name: "" },
      token,
    );
    assert.equal(invalid.status, 400);
    const named = await call(
      "PATCH",
      "/api/users/me/plant",
      { name: "Gustav" },
      token,
    );
    assert.equal(named.json.plant.name, "Gustav");
    const after = await call("GET", "/api/users/me", undefined, token);
    assert.equal(after.json.stats.plant.name, "Gustav");
  });
});

describe("Phase 4: Gemeinsam aufräumen", () => {
  it("startet eine Runde, lässt andere per Code beitreten und zählt Schritte", async () => {
    const hostToken = (await call("POST", "/api/auth/guest")).json
      .token as string;
    const friendToken = (await call("POST", "/api/auth/guest")).json
      .token as string;

    const empty = await call(
      "GET",
      "/api/together/current",
      undefined,
      hostToken,
    );
    assert.equal(empty.json.session, null);
    assert.equal(
      empty.json.needsName,
      true,
      "Gäste heißen „du“ und brauchen einen Namen",
    );

    const noName = await call(
      "POST",
      "/api/together",
      { minutes: 30 },
      hostToken,
    );
    assert.equal(noName.status, 400);
    const badMinutes = await call(
      "POST",
      "/api/together",
      { minutes: 7, displayName: "Mara" },
      hostToken,
    );
    assert.equal(badMinutes.status, 400);

    const started = await call(
      "POST",
      "/api/together",
      { minutes: 30, displayName: "Mara" },
      hostToken,
    );
    assert.equal(started.status, 201);
    const code = started.json.session.code as string;
    assert.match(code, /^[A-Z2-9]{6}$/);
    assert.equal(started.json.session.isHost, true);

    const wrong = await call(
      "POST",
      "/api/together/join",
      { code: "ZZZZZZ", displayName: "Jo" },
      friendToken,
    );
    assert.equal(wrong.status, 404);
    const joined = await call(
      "POST",
      "/api/together/join",
      { code: code.toLowerCase(), displayName: "Jo" },
      friendToken,
    );
    assert.equal(joined.status, 200);
    assert.deepEqual(
      joined.json.session.members.map((member: Json) => member.displayName),
      ["Mara", "Jo"],
    );

    const next = await call("GET", "/api/tasks/next", undefined, friendToken);
    await call(
      "POST",
      `/api/tasks/${next.json.task.id}/complete`,
      undefined,
      friendToken,
    );

    const hostView = await call(
      "GET",
      "/api/together/current",
      undefined,
      hostToken,
    );
    const jo = hostView.json.session.members.find(
      (member: Json) => member.displayName === "Jo",
    );
    assert.equal(jo.stepsDone, 1);
    assert.equal(jo.isYou, false);
    assert.equal(jo.active, true);
    assert.equal(hostView.json.session.totalSteps, 1);
    assert.ok(hostView.json.session.minutesLeft > 25);

    const left = await call(
      "POST",
      "/api/together/leave",
      undefined,
      friendToken,
    );
    assert.equal(left.status, 204);
    const afterLeave = await call(
      "GET",
      "/api/together/current",
      undefined,
      hostToken,
    );
    assert.equal(afterLeave.json.session.members.length, 1);
    const friendNow = await call(
      "GET",
      "/api/together/current",
      undefined,
      friendToken,
    );
    assert.equal(friendNow.json.session, null);

    await call("POST", "/api/together/leave", undefined, hostToken);
    const closed = await call(
      "POST",
      "/api/together/join",
      { code },
      friendToken,
    );
    assert.equal(closed.status, 404, "leere Runde ist beendet");
  });
});
