/**
 * Consentimento de cookies (RGPD e diretiva ePrivacy), adaptado do cyango-platform
 * (packages/platform/src/consent).
 *
 * A escolha fica num cookie e não no localStorage: o servidor lê-o e só manda o aviso a
 * quem ainda não escolheu (sem o aviso aparecer e desaparecer depois de a página abrir).
 * Este cookie é estritamente necessário: só guarda a escolha, por isso não pede autorização.
 *
 * Categorias, todas desligadas até a pessoa aceitar:
 * - personalização: o cookie das leis vistas no hero (lib/seenLaws.ts);
 * - estatísticas: as visitas contadas pela PostHog (components/Analytics.astro).
 * O site não tem publicidade, por isso essa categoria não existe.
 */
import { SEEN_LAWS_COOKIE } from "@/lib/seenLaws";

export const CONSENT_COOKIE = "consentimento";

/**
 * Sobe quando as categorias ou o que fazem mudarem: as escolhas antigas deixam de valer
 * e o aviso volta a aparecer.
 */
const CONSENT_VERSION = "1";

/** A escolha vale 6 meses (o que a CNIL recomenda); depois o aviso volta a aparecer. */
export const CONSENT_MAX_AGE_S = 182 * 24 * 60 * 60;

export interface ConsentChoices {
  personalization: boolean;
  analytics: boolean;
}

export interface Consent extends ConsentChoices {
  /** Dia da escolha (AAAA-MM-DD), para se poder mostrar quando foi dada. */
  date: string;
}

export const ACCEPT_ALL: ConsentChoices = { personalization: true, analytics: true };
export const REJECT_ALL: ConsentChoices = { personalization: false, analytics: false };

/** Evento lançado no window quando a escolha muda (detail: Consent). */
const CHANGE_EVENT = "consentimento-alterado";

/** Qualquer elemento com este atributo abre as preferências (ex.: o botão do rodapé). */
export const OPEN_PREFERENCES_ATTR = "data-preferencias-cookies";

/** Lê o valor do cookie (ex.: "v=1&p=1&a=0&d=2026-12-03"). Sem escolha válida devolve null. */
export function parseConsent(value: string | undefined | null): Consent | null {
  if (!value) return null;
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(decodeURIComponent(value));
  } catch {
    return null;
  }
  if (params.get("v") !== CONSENT_VERSION) return null;
  const date = params.get("d") ?? "";
  return {
    personalization: params.get("p") === "1",
    analytics: params.get("a") === "1",
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
  };
}

function serializeConsent(consent: Consent): string {
  return new URLSearchParams({
    v: CONSENT_VERSION,
    p: consent.personalization ? "1" : "0",
    a: consent.analytics ? "1" : "0",
    d: consent.date,
  }).toString();
}

function readCookie(name: string): string | undefined {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match?.[1];
}

/** A escolha guardada neste browser, ou null se ainda não escolheu. */
export function readConsent(): Consent | null {
  if (typeof document === "undefined") return null;
  return parseConsent(readCookie(CONSENT_COOKIE));
}

/** Atalhos para quem só precisa de saber se uma categoria está autorizada. */
export const allowsPersonalization = () => readConsent()?.personalization === true;
export const allowsAnalytics = () => readConsent()?.analytics === true;

/** Guarda a escolha, apaga o que deixou de estar autorizado e avisa o resto da página. */
export function saveConsent(choices: ConsentChoices): Consent {
  const consent: Consent = {
    personalization: choices.personalization === true,
    analytics: choices.analytics === true,
    date: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date()),
  };
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(serializeConsent(consent))}; Max-Age=${CONSENT_MAX_AGE_S}; Path=/; SameSite=Lax${secure}`;
  clearDisallowed(consent);
  window.dispatchEvent(new CustomEvent<Consent>(CHANGE_EVENT, { detail: consent }));
  return consent;
}

/** Chama `listener` sempre que a escolha mudar. Devolve a função que deixa de ouvir. */
export function onConsentChange(listener: (consent: Consent) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<Consent>).detail);
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}

/** Apaga um cookie no caminho "/" e, se for o caso, nos domínios acima deste (ex.: .estadodalei.pt). */
function expireCookie(name: string) {
  const host = location.hostname;
  const parts = host.split(".");
  const domains = [""];
  for (let i = 0; i < parts.length - 1; i += 1) domains.push(`; Domain=${parts.slice(i).join(".")}`);
  for (const domain of domains) {
    document.cookie = `${encodeURIComponent(name)}=; Max-Age=0; Path=/${domain}; SameSite=Lax`;
  }
}

/**
 * Retirar a autorização tem de apagar o que já foi guardado (art. 7.º, n.º 3, do RGPD:
 * retirar tem de ser tão fácil como dar).
 * A PostHog corre sem cookies (cookieless_mode), mas apagam-se também restos de versões
 * antigas ou de outras configurações (ph_*, __ph_*), por precaução.
 */
function clearDisallowed(consent: ConsentChoices) {
  if (!consent.personalization) expireCookie(SEEN_LAWS_COOKIE);
  if (!consent.analytics) {
    const isPostHog = (name: string) => name.startsWith("ph_") || name.startsWith("__ph_");
    for (const cookie of document.cookie.split(";")) {
      const name = decodeURIComponent(cookie.split("=")[0]?.trim() ?? "");
      if (name && isPostHog(name)) expireCookie(name);
    }
    for (const storage of [localStorage, sessionStorage]) {
      try {
        for (const key of Object.keys(storage)) if (isPostHog(key)) storage.removeItem(key);
      } catch {
        // O armazenamento pode estar bloqueado (modo privado, definições do browser).
      }
    }
  }
}
