import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";

/**
 * Zerlegt eine überfordernde Aufgabe („Schreibtisch ist Chaos“) in 2–6 Mini-Schritte à 1–5 Minuten.
 * Mit ANTHROPIC_API_KEY (oder `ant auth login`) übernimmt Claude, sonst eine einfache Vorlage,
 * damit die Funktion auch ohne Schlüssel nutzbar bleibt.
 */

export type BreakdownStep = { description: string; minutes: number };
export type Breakdown = {
  title: string;
  emoji: string;
  steps: BreakdownStep[];
  source: "ai" | "template";
};

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

const BreakdownSchema = z.object({
  title: z
    .string()
    .describe("Kurzer Name der Aufgabe, max. 4 Wörter, z. B. „Schreibtisch“"),
  emoji: z.string().describe("Ein einzelnes passendes Emoji"),
  steps: z
    .array(
      z.object({
        description: z
          .string()
          .describe(
            "Konkreter, sofort machbarer Mini-Schritt, max. 8 Wörter, Imperativ",
          ),
        minutes: z.number().int().describe("Geschätzte Minuten, 1 bis 5"),
      }),
    )
    .describe("2 bis 6 Schritte in sinnvoller Reihenfolge"),
});

const SYSTEM_PROMPT = `Du hilfst Menschen mit ADHS beim Aufräumen. Sie nennen dir etwas, das sie überfordert.
Zerlege es in 2 bis 6 winzige, konkrete Schritte, die jeweils 1 bis 5 Minuten dauern.
- Der erste Schritt ist extrem leicht (z. B. „Müllbeutel holen“), damit der Start gelingt.
- Jeder Schritt ist eine sichtbare Handlung, kein Ratschlag. Keine Bewertungen, kein Druck.
- Sprich die Person mit „du“ an, schreibe auf Deutsch im Imperativ.
Wenn die Eingabe nichts mit Haushalt, Ordnung oder Alltag zu tun hat, mache trotzdem kleine, harmlose Schritte daraus.`;

let client: Anthropic | null | undefined;
const getClient = () => {
  if (client === undefined) {
    // Nur mit expliziter Konfiguration aktivieren, damit Tests und Offline-Betrieb ohne Netz laufen.
    const configured =
      Boolean(
        process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN,
      ) && process.env.AI_BREAKDOWN !== "off";
    client = configured
      ? new Anthropic({ timeout: 30_000, maxRetries: 1 })
      : null;
  }
  return client;
};

export const isAiBreakdownAvailable = () => getClient() !== null;

const clampSteps = (steps: BreakdownStep[]) =>
  steps
    .map((step) => ({
      description: step.description.trim().slice(0, 120),
      minutes: Math.min(5, Math.max(1, Math.round(step.minutes || 2))),
    }))
    .filter((step) => step.description.length > 0)
    .slice(0, 6);

// Ohne KI: passende Vorlage anhand von Stichwörtern, sonst eine allgemeine Aufräum-Runde.
const KEYWORD_TEMPLATES: {
  pattern: RegExp;
  emoji: string;
  steps: BreakdownStep[];
}[] = [
  {
    pattern: /wäsche|klamotten|kleidung|anziehsachen/i,
    emoji: "👕",
    steps: [
      { description: "Wäschekorb neben den Berg stellen", minutes: 1 },
      { description: "Schmutzige Teile in den Korb werfen", minutes: 3 },
      { description: "Saubere Teile aufs Bett legen", minutes: 3 },
      { description: "Fünf Teile zusammenlegen", minutes: 3 },
      { description: "Gefaltetes in den Schrank legen", minutes: 3 },
    ],
  },
  {
    pattern: /geschirr|spüle|abwasch|spülmaschine/i,
    emoji: "🍽️",
    steps: [
      { description: "Spülmaschine öffnen oder Spüle freimachen", minutes: 1 },
      { description: "Essensreste in den Müll kratzen", minutes: 3 },
      { description: "Gläser und Tassen einräumen", minutes: 3 },
      { description: "Teller und Besteck einräumen", minutes: 3 },
      { description: "Spüle kurz ausspülen", minutes: 2 },
    ],
  },
  {
    pattern: /papier|post|briefe|unterlagen|schreibtisch/i,
    emoji: "🗂️",
    steps: [
      { description: "Müllbeutel holen", minutes: 1 },
      { description: "Werbung und Müll wegwerfen", minutes: 3 },
      { description: "Papiere auf einen Stapel legen", minutes: 3 },
      {
        description: "Drei Papiere sortieren: weg, ablegen, erledigen",
        minutes: 5,
      },
      { description: "Tischfläche abwischen", minutes: 2 },
    ],
  },
  {
    pattern: /kühlschrank/i,
    emoji: "🧊",
    steps: [
      { description: "Müllbeutel neben den Kühlschrank stellen", minutes: 1 },
      { description: "Abgelaufenes aus der Tür wegwerfen", minutes: 3 },
      { description: "Ein Fach ausräumen und abwischen", minutes: 4 },
      { description: "Sachen zurück ins Fach stellen", minutes: 2 },
    ],
  },
  {
    pattern: /müll|abfall|flaschen|pfand/i,
    emoji: "🗑️",
    steps: [
      { description: "Müllbeutel und Tasche für Pfand holen", minutes: 1 },
      { description: "Flaschen in die Tasche sammeln", minutes: 3 },
      { description: "Restmüll einsammeln", minutes: 3 },
      { description: "Beutel zubinden und an die Tür stellen", minutes: 1 },
    ],
  },
];

const GENERIC_STEPS: BreakdownStep[] = [
  { description: "Müllbeutel und Korb holen", minutes: 1 },
  { description: "Offensichtlichen Müll wegwerfen", minutes: 3 },
  { description: "Alles, was woanders hingehört, in den Korb", minutes: 3 },
  { description: "Fläche kurz abwischen", minutes: 2 },
  { description: "Korb-Inhalt an seinen Platz bringen", minutes: 5 },
];

const templateBreakdown = (text: string): Breakdown => {
  const subject = text.trim().replace(/[.!?]+$/, "");
  const title =
    subject.length > 30 ? `${subject.slice(0, 28).trim()}…` : subject;
  const match = KEYWORD_TEMPLATES.find((template) =>
    template.pattern.test(subject),
  );
  return {
    title: title || "Eigene Aufgabe",
    emoji: match?.emoji ?? "✨",
    source: "template",
    steps: match?.steps ?? GENERIC_STEPS,
  };
};

export const breakDownTask = async (text: string): Promise<Breakdown> => {
  const anthropic = getClient();
  if (!anthropic) {
    return templateBreakdown(text);
  }

  try {
    const response = await anthropic.beta.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      // Einfache Aufgabe → wenig Denkaufwand, schnelle Antwort.
      output_config: {
        effort: "low",
        format: betaZodOutputFormat(BreakdownSchema),
      },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: text }],
    });

    const parsed =
      response.stop_reason === "refusal" ? null : response.parsed_output;
    const steps = parsed ? clampSteps(parsed.steps) : [];
    if (!parsed || steps.length < 2) {
      return templateBreakdown(text);
    }
    return {
      title: parsed.title.trim().slice(0, 40),
      emoji: parsed.emoji.trim().slice(0, 4) || "✨",
      steps,
      source: "ai",
    };
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      console.warn(
        `KI-Zerlegung fehlgeschlagen (${error.status}), nutze Vorlage`,
        error.message,
      );
    } else {
      console.warn("KI-Zerlegung fehlgeschlagen, nutze Vorlage", error);
    }
    return templateBreakdown(text);
  }
};
