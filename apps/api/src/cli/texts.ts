/**
 * Lê o artigo 1.º ("Objeto") dos textos das leis que ainda não foram lidos.
 *   pnpm texts          → um lote (o mesmo que a sincronização agendada faz)
 *   pnpm texts --all    → todos os que faltam (ex.: na primeira vez)
 */
import { connectDb, disconnectDb } from "../db.js";
import { loadLegislature } from "../legislature.js";
import { logger } from "../logger.js";
import { syncTexts } from "../sync/index.js";

const log = logger("cli");

const started = Date.now();
try {
  await connectDb();
  await loadLegislature();
  await syncTexts(process.argv.includes("--all") ? Number.POSITIVE_INFINITY : undefined);
  log.info(`concluído em ${((Date.now() - started) / 1000).toFixed(1)}s`);
  process.exitCode = 0;
} catch (err) {
  log.error("leitura dos textos falhou", err);
  process.exitCode = 1;
} finally {
  await disconnectDb();
}
