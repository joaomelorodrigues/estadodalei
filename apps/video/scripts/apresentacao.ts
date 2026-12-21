/**
 * Vídeo de apresentação do Estado da Lei: o que é o site e o código, para o primeiro post.
 *
 *   pnpm video:apresentacao       → out/apresentacao.mp4, apresentacao-capa.jpg e apresentacao.txt
 *
 * Opções:
 *   --api <url>    de onde vêm os números (por omissão https://estadodalei.pt)
 *   --site <url>   site a capturar (por omissão https://estadodalei.pt)
 *   --no-render    só as capturas, a voz e os dados (para ver no Studio, composição "Apresentacao")
 *
 * Os números vêm da API e as imagens são capturas do site publicado, ambos no momento em que
 * corre: o vídeo mostra sempre o estado atual. O texto está aqui em baixo, em SCENES.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { InitiativeStatus } from "@estadodalei/shared";
import { longDate } from "../src/format";
import type { Draft, SiteShot } from "../src/types";
import { captureSite, type Capture } from "./capturas";
import { bundleProject, getJson, narrateVideo, render, ROOT, writeCaption } from "./pipeline";

const ID = "apresentacao";
const COMPOSITION = "Apresentacao";
const VOICE = "pt-PT-RaquelNeural";
const RATE = "+0%";
const REPO = "github.com/joaomelorodrigues/estadodalei";

const { values: opts } = parseArgs({
  options: {
    api: { type: "string", default: process.env.ESTADODALEI_API ?? "https://estadodalei.pt" },
    site: { type: "string", default: "https://estadodalei.pt" },
    "no-render": { type: "boolean", default: false },
  },
});

/** Zonas do site que aparecem no vídeo (ver capturas.ts). */
const CAPTURES: Capture[] = [
  {
    // O hemiciclo com a votação de uma lei (o destaque do topo da página inicial).
    name: "site-votos",
    path: "/",
    region: `(() => {
      const title = document.querySelector("#hero-titulo").getBoundingClientRect();
      const more = [...document.querySelectorAll("a, button")].find((b) => b.textContent.trim() === "saber mais").getBoundingClientRect();
      return { x: title.left, y: title.top + scrollY, width: title.width, height: more.top - title.top - 36 };
    })()`,
  },
  {
    // "Como votam os partidos": os partidos e a primeira lei da lista.
    name: "site-partidos",
    path: "/",
    region: `(async () => {
      const section = document.querySelector('section[aria-label="Leis por partido"]');
      scrollTo(0, section.getBoundingClientRect().top + scrollY - 80);
      await new Promise((r) => setTimeout(r, 1200));
      const r = section.getBoundingClientRect();
      return { x: r.left, y: r.top + scrollY, width: r.width, height: Math.min(560, innerHeight - r.top - 8) };
    })()`,
  },
  {
    // "O que muda para mim": a escolha das áreas.
    name: "site-para-mim",
    path: "/para-mim",
    region: `(() => {
      const h1 = document.querySelector("h1");
      h1.previousElementSibling?.remove(); // o título pequeno em maiúsculas por cima
      const top = h1.getBoundingClientRect().top + scrollY - 26;
      return { x: 0, y: top, width: innerWidth, height: 560 };
    })()`,
  },
];

type Stats = Record<InitiativeStatus, number>;

/** As cenas: o texto do vídeo, com os números do momento. */
function scenes(stats: Stats, shots: Record<string, SiteShot>): Draft[] {
  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  const approved = stats.aprovada + stats.publicada;
  const rejected = stats.rejeitada;
  const ongoing = stats["em-curso"];

  return [
    {
      kind: "hook",
      headline: "Em que estado está **cada lei**?",
      punch: "Agora já podes saber.",
      punchAt: "Agora",
      say: "Sabes em que estado está cada lei que passa pelo Parlamento? Agora já podes saber.",
    },
    {
      kind: "numbers",
      total,
      label: "leis propostas no Parlamento nesta legislatura",
      rows: [
        { value: approved, label: "aprovadas", color: "green", at: String(approved) },
        { value: rejected, label: "chumbadas", color: "red", at: String(rejected) },
        { value: ongoing, label: "em curso", color: "white", at: String(ongoing) },
      ],
      say: `Nesta legislatura, já foram propostas ${total} leis no Parlamento. ${approved} foram aprovadas, ${rejected} chumbadas, e ${ongoing} ainda estão em curso.`,
    },
    {
      kind: "journey",
      headline: "Do Parlamento ao **Diário da República**",
      from: "passo",
      to: "Diário",
      say: "No Estado da Lei, segues cada uma, passo a passo, desde que entra no Parlamento até ser publicada no Diário da República.",
    },
    {
      kind: "site",
      headline: "Como votou **cada partido**",
      shots: [shots["site-votos"]!, { ...shots["site-partidos"]!, at: "para" }],
      say: "Vês como votou cada partido em cada lei. E, para cada partido, as leis que votou a favor e contra, e com quem costuma votar.",
    },
    {
      kind: "site",
      headline: "O que muda **para mim**?",
      shots: [shots["site-para-mim"]!],
      say: "E escolhes as áreas da tua vida, como o trabalho, a casa ou a saúde, para veres as leis que te dizem respeito.",
    },
    {
      kind: "list",
      headline: "Só **dados oficiais**",
      items: [
        { text: "Assembleia da República", at: "Assembleia" },
        { text: "Diário da República", at: "Diário" },
        { text: "Atualizados de 3 em 3 horas", at: "atualizados" },
        { text: "Sem ligação a nenhum partido", at: "Sem" },
      ],
      say: "Tudo vem dos dados oficiais da Assembleia da República e do Diário da República, atualizados de três em três horas. Sem ligação a nenhum partido.",
    },
    {
      kind: "repo",
      headline: "Código **aberto**",
      url: REPO,
      text: "Qualquer pessoa pode ver como os dados são recolhidos e contados, e ajudar a melhorar.",
      typeAt: "GitHub",
      textAt: "Qualquer",
      say: "E o código é aberto, no GitHub. Qualquer pessoa pode ver como os dados são recolhidos e contados, e ajudar a melhorar.",
    },
    {
      kind: "cta",
      tagline: "Aqui, uma lei de cada vez, explicada em português simples.",
      action: "Segue para não perderes nenhuma →",
      footer: "Dados oficiais e código aberto",
      say: "Aqui no Instagram, vamos explicar uma lei de cada vez, em português simples. Segue o Estado da Lei para não perderes nenhuma.",
    },
  ];
}

function caption(stats: Stats): string {
  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  const today = longDate(new Date().toISOString());
  return [
    "Em que estado está cada lei? Agora já podes saber.",
    "",
    "O Estado da Lei acompanha as leis propostas na Assembleia da República, desde que entram no Parlamento até serem publicadas no Diário da República: em que fase estão, como votou cada partido e o que muda em cada área da tua vida.",
    "",
    `Nesta legislatura: ${total} leis propostas, ${stats.aprovada + stats.publicada} aprovadas, ${stats.rejeitada} chumbadas e ${stats["em-curso"]} em curso (dados de ${today}).`,
    "",
    `Só dados oficiais, atualizados de 3 em 3 horas, sem ligação a nenhum partido. O código é aberto: ${REPO}`,
    "",
    "Aqui vamos explicar uma lei de cada vez, em português simples.",
    "",
    "estadodalei.pt",
    "",
    "#estadodalei #leis #parlamento #assembleiadarepublica #portugal",
  ].join("\n");
}

async function main() {
  console.log(`▸ ${ID}`);
  const { stats } = await getJson<{ stats: Stats }>(`${opts.api}/api/today`);

  console.log(`  capturas de ${opts.site}`);
  const dir = path.join(ROOT, "public", "leis", ID);
  mkdirSync(dir, { recursive: true });
  const sizes = await captureSite(opts.site, dir, CAPTURES);
  const shots: Record<string, SiteShot> = Object.fromEntries(
    Object.entries(sizes).map(([name, size]) => [name, { image: `leis/${ID}/${name}.png`, ...size, at: null }]),
  );

  const drafts = scenes(stats, shots);
  const data = await narrateVideo(ID, drafts, {
    voice: VOICE,
    rate: RATE,
    meta: { code: "", title: "Estado da Lei: o que é", source: "" },
    keep: CAPTURES.map((c) => `${c.name}.png`),
  });
  writeCaption(ID, caption(stats));
  if (opts["no-render"]) return;

  console.log("A preparar o render…");
  await render(await bundleProject(), COMPOSITION, data);
}

main().catch((error) => {
  console.error(`  ✗ ${(error as Error).message}`);
  process.exit(1);
});
