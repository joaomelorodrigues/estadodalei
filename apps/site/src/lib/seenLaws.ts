/**
 * Leis que a pessoa já viu no hero da página inicial, para cada visita abrir na lei seguinte.
 *
 * Fica num cookie (e não no localStorage) porque o servidor precisa de o ler: a página já
 * chega com a ordem certa, sem a lei trocar depois de aparecer. O cookie só tem os ids das
 * leis, da mais antiga para a mais recentemente vista, e nunca sai deste site.
 *
 * É um cookie de personalização: só se escreve e só se lê com autorização no aviso de
 * cookies (lib/consent.ts), que o apaga quando a autorização é retirada.
 */
export const SEEN_LAWS_COOKIE = "leis-vistas";

const MAX_AGE_S = 180 * 24 * 60 * 60;
const ID = /^[\w-]{1,32}$/;
const MAX_IDS = 64;

/** Ids do cookie, do visto há mais tempo para o mais recente. */
export function parseSeenLaws(value: string | undefined | null): string[] {
  if (!value) return [];
  return value
    .split(".")
    .filter((id) => ID.test(id))
    .slice(-MAX_IDS);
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
 * Regista a lei como vista agora (no browser). Guarda só as leis que o hero ainda mostra
 * (`current`), para o cookie não crescer com leis antigas.
 */
export function markLawSeen(id: string, current: ReadonlySet<string>) {
  if (typeof document === "undefined" || !ID.test(id)) return;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${SEEN_LAWS_COOKIE}=([^;]*)`));
  const seen = parseSeenLaws(match?.[1]).filter((other) => other !== id && current.has(other));
  seen.push(id);
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SEEN_LAWS_COOKIE}=${seen.join(".")}; Max-Age=${MAX_AGE_S}; Path=/; SameSite=Lax${secure}`;
}
