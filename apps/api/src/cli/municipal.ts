/**
 * Regulamentos e planos das câmaras municipais (DR, 2.ª série, Parte H).
 *   pnpm municipal              → o mesmo que a sincronização agendada faz
 *   pnpm municipal --days 365   → ler outra vez os últimos 365 dias (histórico)
 *   pnpm municipal --all        → ler todos os textos que faltam, sem limite por execução
 */
import { connectDb, disconnectDb } from "../db.js";
import { logger } from "../logger.js";
import { syncMunicipal } from "../sync/index.js";

const log = logger("cli");

const daysArg = process.argv.indexOf("--days");
const days = daysArg > 0 ? Number(process.argv[daysArg + 1]) : undefined;
if (days !== undefined && !(Number.isInteger(days) && days > 0)) {
  console.error("--days precisa de um número inteiro positivo");
  process.exit(1);
}

const started = Date.now();
try {
  await connectDb();
  await syncMunicipal({ days, detailsLimit: process.argv.includes("--all") ? Number.MAX_SAFE_INTEGER : undefined });
  log.info(`concluído em ${((Date.now() - started) / 1000).toFixed(1)}s`);
  process.exitCode = 0;
} catch (err) {
  log.error("autarquias: sincronização falhou", err);
  process.exitCode = 1;
} finally {
  await disconnectDb();
}
