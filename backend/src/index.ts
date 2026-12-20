import "dotenv/config";
import app from "./app";
import { AppDataSource } from "./data-source";
import { backfillCompletions } from "./seeds/backfillCompletions";
import { ensureDemoUser } from "./seeds/demoUser";

const PORT = Number(process.env.PORT ?? 4000);

async function bootstrap() {
  try {
    await AppDataSource.initialize();
    console.log(`📦 Datenbank verbunden (${AppDataSource.options.type})`);

    await backfillCompletions();

    if (process.env.NODE_ENV !== "production") {
      await ensureDemoUser();
    }

    app.listen(PORT, () => {
      console.log(`🚀 Server läuft auf http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("DB-Verbindung fehlgeschlagen", error);
    process.exit(1);
  }
}

void bootstrap();
