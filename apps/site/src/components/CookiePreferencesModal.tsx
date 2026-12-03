import { useEffect, useId, useRef, useState } from "react";
import type React from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { ACCEPT_ALL, type Consent, type ConsentChoices, REJECT_ALL } from "@/lib/consent";
import { choiceButton, pillButton } from "@/components/cookieButtons";

interface CookiePreferencesModalProps {
  consent: Consent | null;
  analytics: boolean;
  analyticsInEU: boolean;
  onChoose: (choices: ConsentChoices) => void;
  onClose: () => void;
}

interface Category {
  key: keyof ConsentChoices | "necessary";
  title: string;
  text: string;
  /** O que fica guardado no browser, por quanto tempo e quem o lê. */
  storage: string;
}

/**
 * Preferências por categoria, com o que cada uma guarda e por quanto tempo, para a
 * escolha ser informada (art. 13.º do RGPD). Nada vem marcado de origem: as categorias
 * opcionais começam como a pessoa as deixou ou, na primeira vez, desligadas.
 */
const CookiePreferencesModal: React.FC<CookiePreferencesModalProps> = ({
  consent,
  analytics,
  analyticsInEU,
  onChoose,
  onClose,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<ConsentChoices>({
    personalization: consent?.personalization ?? false,
    analytics: consent?.analytics ?? false,
  });

  const categories: Category[] = [
    {
      key: "necessary",
      title: "Necessários",
      text: "Guardam a tua escolha sobre cookies, para não voltarmos a perguntar em cada página.",
      storage: "cookie «consentimento» · 6 meses · só este site",
    },
    {
      key: "personalization",
      title: "Personalização",
      text: "Lembram as leis que já viste no destaque da página inicial, para a próxima visita abrir numa lei que ainda não viste. Guardam só os números das leis.",
      storage: "cookie «leis-vistas» · 6 meses · só este site",
    },
    ...(analytics
      ? [
          {
            key: "analytics" as const,
            title: "Estatísticas",
            text: `Contamos as visitas e os cliques com a PostHog${
              analyticsInEU ? ", com servidores na União Europeia" : ""
            }, para saber o que é útil. Não guarda nada no teu browser: cada visitante é contado por um código anónimo calculado nos servidores da PostHog.`,
            storage: "sem cookies · dados enviados à PostHog",
          },
        ]
      : []),
  ];

  // Foco dentro da janela enquanto está aberta (Tab dá a volta) e Escape fecha. Ao fechar,
  // o CookieConsent devolve o foco a quem a abriu.
  useEffect(() => {
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const items = dialogRef.current.querySelectorAll<HTMLElement>(
        "button:not([disabled]):not([tabindex='-1']), input:not([disabled]), a[href]"
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const savedOn = consent?.date ? consent.date.split("-").reverse().join("/") : null;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Fechar"
        tabIndex={-1}
        className="absolute inset-0 cursor-pointer bg-[#0A1D56]/45"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[min(90vh,44rem)] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] bg-white text-[#0A1D56] shadow-[0_24px_80px_rgba(10,29,86,0.28)] sm:rounded-[28px]"
      >
        <div className="flex items-start gap-3 border-b border-[#E4ECFC] px-5 py-4">
          <h2 id={titleId} className="min-w-0 flex-1 font-editorial text-xl leading-snug font-extrabold">
            Preferências de cookies
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#0A1D56] hover:bg-[#F1F5FF]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <p className="text-sm leading-relaxed text-[#4C5D85]">
            Escolhe o que podemos guardar no teu browser e medir. O site funciona da mesma forma seja qual for a escolha,
            e podes mudá-la quando quiseres em «Preferências de cookies», no fim de cada página. Não há publicidade nem
            dados vendidos a ninguém.
          </p>

          <ul className="space-y-2.5">
            {categories.map((category) => {
              const fixed = category.key === "necessary";
              const checked = fixed || draft[category.key as keyof ConsentChoices];
              const id = `${titleId}-${category.key}`;
              return (
                <li key={category.key}>
                  <label
                    className={`flex gap-3 rounded-[18px] px-4 py-3 ring-1 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#135BFF] ${
                      fixed
                        ? "cursor-default bg-[#F4F7FE] ring-[#DCE5F8]"
                        : checked
                          ? "cursor-pointer bg-[#E8F0FF] ring-[#135BFF]"
                          : "cursor-pointer bg-white ring-[#C9D4EA] hover:ring-[#135BFF]/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={checked}
                      disabled={fixed}
                      aria-labelledby={`${id}-titulo`}
                      aria-describedby={`${id}-texto ${id}-dados`}
                      onChange={(event) =>
                        setDraft((current) => ({ ...current, [category.key]: event.target.checked }))
                      }
                    />
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[5px] border-2 border-[#5C6F96] bg-white text-transparent peer-checked:border-[#135BFF] peer-checked:bg-[#135BFF] peer-checked:text-white ${
                        fixed ? "opacity-60" : ""
                      }`}
                    >
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span id={`${id}-titulo`} className="text-sm font-bold">
                          {category.title}
                        </span>
                        {fixed ? <span className="text-xs font-medium text-[#4C5D85]">sempre ativos</span> : null}
                      </span>
                      <span id={`${id}-texto`} className="mt-0.5 block text-sm leading-relaxed text-[#4C5D85]">
                        {category.text}
                      </span>
                      <span id={`${id}-dados`} className="mt-1 block font-mono text-[11px] text-[#4C5D85]">
                        {category.storage}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          {savedOn ? <p className="text-xs text-[#4C5D85]">Escolha guardada a {savedOn}.</p> : null}
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-[#E4ECFC] px-5 py-4 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onChoose(draft)}
            className={`${pillButton} col-span-2 bg-white text-[#135BFF] ring-1 ring-[#135BFF] hover:bg-[#F1F5FF] sm:col-span-1`}
          >
            Guardar escolha
          </button>
          <button type="button" className={choiceButton} onClick={() => onChoose(REJECT_ALL)}>
            Rejeitar tudo
          </button>
          <button type="button" className={choiceButton} onClick={() => onChoose(ACCEPT_ALL)}>
            Aceitar tudo
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CookiePreferencesModal;
