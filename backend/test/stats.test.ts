import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateStreakDetails } from "../src/utils/stats";

// Mittwoch, 16.12.2026, 18 Uhr – Woche beginnt Montag, 14.12.
const now = new Date(2026, 11, 16, 18, 0, 0);
const day = (offset: number) => new Date(2026, 11, 16 + offset, 12, 0, 0);

describe("Streak mit Joker", () => {
  it("zählt Tage in Folge und bricht nicht, wenn heute noch nichts erledigt ist", () => {
    assert.equal(
      calculateStreakDetails([day(0), day(-1), day(-2)], now).streak,
      3,
    );
    assert.equal(calculateStreakDetails([day(-1), day(-2)], now).streak, 2);
    assert.equal(calculateStreakDetails([], now).streak, 0);
  });

  it("rettet einen einzelnen ausgelassenen Tag pro Woche", () => {
    // Heute + vorgestern erledigt, gestern ausgelassen → Joker.
    const details = calculateStreakDetails([day(0), day(-2), day(-3)], now);
    assert.equal(details.streak, 3);
    assert.equal(details.protectedDays.length, 1);
    assert.equal(details.protectedDays[0].getDate(), 15);
    assert.equal(
      details.jokerAvailable,
      false,
      "Joker dieser Woche ist verbraucht",
    );
  });

  it("rettet keine zwei Lücken in derselben Woche und keine zwei Tage am Stück", () => {
    // Mi erledigt, Di fehlt (Joker), Mo erledigt, So fehlt → So liegt in der Vorwoche: eigener Joker.
    assert.equal(
      calculateStreakDetails([day(0), day(-2), day(-4)], now).streak,
      3,
    );
    // Zwei Tage am Stück ausgelassen → Serie neu.
    assert.equal(calculateStreakDetails([day(0), day(-3)], now).streak, 1);
    // Zwei Lücken in derselben Woche (Mo–Mi): nur eine wird gerettet.
    const sameWeek = new Date(2026, 11, 20, 18, 0, 0); // Sonntag
    const d = (date: number) => new Date(2026, 11, date, 12);
    assert.equal(
      calculateStreakDetails([d(20), d(18), d(16)], sameWeek).streak,
      2,
    );
  });

  it("meldet den Joker als verfügbar, wenn diese Woche keiner gebraucht wurde", () => {
    assert.equal(
      calculateStreakDetails([day(0), day(-1)], now).jokerAvailable,
      true,
    );
  });
});

describe("Wachsende Pflanze", () => {
  it("wächst in Stufen und zeigt den Weg zur nächsten", async () => {
    const { plantFor } = await import("../src/utils/plant");
    assert.equal(plantFor(0).stageName, "Samen");
    assert.equal(plantFor(0).stepsToNext, 1);
    assert.equal(plantFor(1).stageName, "Keimling");
    const mid = plantFor(8);
    assert.equal(mid.stageName, "Sprössling");
    assert.equal(mid.stepsToNext, 4);
    assert.ok(mid.growth > 0 && mid.growth < 1);
    const top = plantFor(500, "  Gustav ");
    assert.equal(top.stageName, "Blütenmeer");
    assert.equal(top.nextStageName, null);
    assert.equal(top.growth, 1);
    assert.equal(top.name, "Gustav");
    assert.equal(plantFor(3, "").name, "Fleur");
  });
});
