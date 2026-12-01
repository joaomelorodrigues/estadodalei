/**
 * Partido com o seu símbolo: o mesmo chip em todo o site (escolha de partidos, tabelas,
 * sentido de voto, autores). Sem símbolo, mostra a cor do partido.
 */
import { PartyIcon, PARTY_ICONS } from "@/components/PartyIcon";
import { partyMeta } from "@/data/groups";

/** Só o símbolo, num fundo branco. `className` define o tamanho, a forma e a margem interior. */
export function PartyLogo({ code, className = "size-7 rounded-full p-1" }: { code: string; className?: string }) {
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center overflow-hidden bg-white ${className}`}>
      {PARTY_ICONS.has(code) ? (
        <PartyIcon code={code} />
      ) : (
        <span className="size-[45%] rounded-full" style={{ backgroundColor: partyMeta(code).color }} />
      )}
    </span>
  );
}

const SIZES = {
  md: { chip: "gap-2 py-1 pl-1 pr-3.5 text-sm", vertical: "gap-1.5 px-1 pt-2.5 pb-1 text-sm", logo: "size-7 p-1" },
  sm: { chip: "gap-1.5 py-0.5 pl-0.5 pr-2 text-[11px]", vertical: "gap-1 px-0.5 pt-1.5 pb-0.5 text-[11px]", logo: "size-5 p-[3px]" },
  xs: { chip: "gap-1 py-px pl-px pr-1.5 text-[10px]", vertical: "gap-1 px-px pt-1.5 pb-px text-[10px]", logo: "size-[18px] p-[2px]" },
} as const;

/** Cores do chip: normal, escolhido, ou outras passadas por quem o usa (ex.: sentido de voto). */
export const PARTY_CHIP_COLORS = {
  normal: "bg-white text-[#0A1D56] ring-1 ring-[#E4ECFC]",
  selected: "bg-[#135BFF] text-white",
} as const;

interface PartyChipProps {
  code: string;
  size?: keyof typeof SIZES;
  colors?: string;
  /** Na vertical (cabeçalhos de colunas estreitas): o nome de baixo para cima e o símbolo em baixo. */
  vertical?: boolean;
  className?: string;
}

export function PartyChip({ code, size = "md", colors = PARTY_CHIP_COLORS.normal, vertical = false, className = "" }: PartyChipProps) {
  const s = SIZES[size];
  const logo = <PartyLogo code={code} className={`rounded-full ${s.logo}`} />;
  return (
    <span
      title={partyMeta(code).name}
      className={`inline-flex shrink-0 items-center rounded-full font-extrabold leading-none whitespace-nowrap transition-colors ${
        vertical ? `flex-col ${s.vertical}` : s.chip
      } ${colors} ${className}`}
    >
      {vertical ? (
        <>
          <span className="rotate-180 [writing-mode:vertical-rl]">{code}</span>
          {logo}
        </>
      ) : (
        <>
          {logo}
          {code}
        </>
      )}
    </span>
  );
}
