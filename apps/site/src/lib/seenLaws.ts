/**
 * Leis que a pessoa já viu no hero da página inicial, para cada visita abrir na lei seguinte.
 *
 * Fica no localStorage deste browser: não é um cookie e nunca vai para o servidor. A página
 * chega na ordem habitual e o hero reordena-se quando arranca (ParliamentHero). Guarda só os
 * ids das leis, da vista há mais tempo para a mais recente.
 */
const STORAGE_KEY = "estadodalei_leis_vistas_v1";
const ID = /^[\w-]{1,32}$/;
const MAX_IDS = 64;

/** Ids guardados, do visto há mais tempo para o mais recente. */
export function readSeenLaws(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((id): id is string => typeof id === "string" && ID.test(id)).slice(-MAX_IDS);
  } catch {
    // Armazenamento bloqueado (modo privado, definições do browser) ou valor estragado.
    return [];
  }
}

/**
 * Primeiro as leis por ver, na ordem original; depois as já vistas, da vista há mais tempo
 * para a mais recente. Quando já viu todas, cada visita mostra a que viu há mais tempo.
 */
export function orderBySeen<T extends { id: string }>(list: T[], seen: string[]): T[] {
  if (!seen.length) return list;
  const when = new Map(seen.map((id, i) => [id, i]));
  const unseen = list.filter((item) => !when.has(item.id));
  const viewed = list.filter((item) => when.has(item.id)).sort((a, b) => when.get(a.id)! - when.get(b.id)!);
  return [...unseen, ...viewed];
}

/**
 * Regista a lei como vista agora. Guarda só as leis que o hero ainda mostra (`current`),
 * para a lista não crescer com leis antigas.
 */
export function markLawSeen(id: string, current: ReadonlySet<string>) {
  const seen = readSeenLaws().filter((other) => other !== id && current.has(other));
  seen.push(id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seen));
  } catch {
    // Sem armazenamento: o hero abre sempre na primeira lei, como antes.
  }
}
