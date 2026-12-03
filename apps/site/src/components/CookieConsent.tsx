import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  ACCEPT_ALL,
  type ConsentChoices,
  OPEN_PREFERENCES_ATTR,
  readConsent,
  REJECT_ALL,
  saveConsent,
} from "@/lib/consent";
import { choiceButton } from "@/components/cookieButtons";

// A janela das preferências só abre com um clique: o código dela só se carrega nessa altura.
const CookiePreferencesModal = lazy(() => import("./CookiePreferencesModal"));

export interface CookieConsentProps {
  /** A escolha lida pelo servidor no cookie; null se ainda não escolheu (mostra o aviso). */
  initial: (ConsentChoices & { date: string }) | null;
  /** Há estatísticas de visitas (POSTHOG_KEY definido); sem elas a categoria não aparece. */
  analytics: boolean;
  /** A PostHog usa os servidores da União Europeia. */
  analyticsInEU: boolean;
}

/**
 * Aviso de cookies (RGPD): aparece até a pessoa escolher, não bloqueia o site e
 * aceitar ou rejeitar custa o mesmo clique. Os botões com OPEN_PREFERENCES_ATTR (no
 * rodapé) reabrem as preferências, para mudar ou retirar a autorização a qualquer momento.
 */
export function CookieConsent({ initial, analytics, analyticsInEU }: CookieConsentProps) {
  const [consent, setConsent] = useState(initial);
  const [open, setOpen] = useState(false);
  // Quem abriu as preferências recebe o foco quando fecham. Guarda-se antes de abrir: o
  // botão «Escolher» fica escondido com a janela aberta e o browser tira-lhe o foco.
  const openerRef = useRef<HTMLElement | null>(null);
  const openPreferences = useCallback(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpen(true);
  }, []);
  useEffect(() => {
    if (open) return;
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener?.isConnected && opener.getClientRects().length > 0) opener.focus();
  }, [open]);

  // A página pode vir de uma cache do browser (botão de recuar) com uma escolha mais antiga.
  useEffect(() => {
    const current = readConsent();
    if (current) setConsent(current);
  }, []);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element) || !event.target.closest(`[${OPEN_PREFERENCES_ATTR}]`)) return;
      event.preventDefault();
      openPreferences();
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [openPreferences]);

  // Sem estatísticas no site, «aceitar» não autoriza uma categoria que a pessoa não viu.
  const choose = useCallback(
    (choices: ConsentChoices) => {
      setConsent(saveConsent({ ...choices, analytics: analytics && choices.analytics }));
      setOpen(false);
    },
    [analytics]
  );
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      {consent ? null : (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="cookies-aviso-titulo"
          aria-describedby="cookies-aviso-texto"
          // Escondido (e não removido) enquanto as preferências estão abertas: ao fechá-las
          // sem escolher, o foco volta ao botão «Escolher».
          hidden={open}
          className="fixed inset-x-3 bottom-3 z-[70] rounded-[24px] bg-white p-5 text-[#0A1D56] shadow-[0_18px_60px_rgba(10,29,86,0.24)] ring-1 ring-[#DCE5F8] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[26rem]"
        >
          <h2 id="cookies-aviso-titulo" className="font-editorial text-lg leading-snug font-extrabold">
            Privacidade e cookies
          </h2>
          <p id="cookies-aviso-texto" className="mt-1.5 text-sm leading-relaxed text-[#4C5D85]">
            {analytics
              ? "Com a tua autorização, lembramos as leis que já viste e contamos as visitas de forma anónima. Não há publicidade."
              : "Com a tua autorização, lembramos as leis que já viste, para a próxima visita abrir numa lei nova. Não há publicidade."}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className={choiceButton} onClick={() => choose(REJECT_ALL)}>
              Rejeitar
            </button>
            <button type="button" className={choiceButton} onClick={() => choose(ACCEPT_ALL)}>
              Aceitar
            </button>
          </div>
          <button
            type="button"
            onClick={openPreferences}
            className="mx-auto mt-2 flex cursor-pointer rounded-full px-3 py-1 text-sm font-semibold text-[#135BFF] hover:underline focus-visible:outline-2 focus-visible:outline-[#135BFF]"
          >
            Escolher o que aceito
          </button>
        </div>
      )}
      {open ? (
        <Suspense fallback={null}>
          <CookiePreferencesModal
            consent={consent}
            analytics={analytics}
            analyticsInEU={analyticsInEU}
            onChoose={choose}
            onClose={close}
          />
        </Suspense>
      ) : null}
    </>
  );
}
