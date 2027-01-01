# Vídeos por lei (Reels, TikTok, Shorts)

Vídeos verticais de cerca de um minuto (1080×1920, 30 fps) que explicam uma lei: o que propunha, o que muda, como votaram os partidos e em que estado está. São feitos com [Remotion](https://www.remotion.dev) (React), com voz em português de Portugal e legendas palavra a palavra.

```sh
pnpm video:novo 377440                     # cria apps/video/roteiros/377440.json a partir do modelo
pnpm video 356420                          # → apps/video/out/356420.mp4, 356420-capa.jpg e 356420.txt
pnpm video 356420 377440                   # várias leis
pnpm video --all                           # todos os roteiros de apps/video/roteiros
pnpm video --explained                     # todas as leis com explicação revista no site
pnpm video 356420 --no-render              # só a voz e os dados
pnpm video:publicacoes                     # o que já saiu, o que está por publicar e as leis aprovadas sem vídeo
pnpm video:publicacoes --marcar 356420 https://www.instagram.com/reel/…/   # depois de publicar
pnpm video:apresentacao                    # vídeo de apresentação do site → apps/video/out/apresentacao.mp4
pnpm --filter @estadodalei/video studio    # pré-visualizar e afinar no Remotion Studio
```

Abre o Studio com o comando acima e não com `npx remotion studio`: antes de arrancar, ele copia as fontes e os símbolos dos partidos para `public/`, de onde o vídeo os carrega.

Requisitos: os do repositório e o [uv](https://docs.astral.sh/uv/), que corre o gerador de voz. Os dados vêm de `https://estadodalei.pt`; `--api http://localhost:4000` usa a API local.

Para cada lei saem três ficheiros em `out/`: o vídeo (som a -14 LUFS, o nível habitual nas redes), a capa (`-capa.jpg`, sem legendas) e o texto do post (`.txt`, com os factos e a ligação para a fonte oficial).

## De onde vem cada coisa

| Parte | Origem |
|---|---|
| Votação, estado, datas, autores, número da iniciativa | API, ou seja, os dados oficiais. O roteiro não os pode alterar. |
| Texto explicativo | `roteiros/<id>.json`; sem roteiro, a explicação revista da iniciativa (`explanation`: `plainTitle`, `shortHook`, `beforeAfter`) |
| Voz | [edge-tts](https://github.com/rany2/edge-tts), voz `pt-PT-RaquelNeural` (ou `pt-PT-DuarteNeural`), ou a [API de voz da xAI](https://docs.x.ai) com `"voice": "xai:<voz>"`; em ambos há o tempo de cada palavra para as legendas e as animações |
| Símbolos dos partidos, cores e fontes | Os mesmos do site (`apps/site/public/parties`, Figtree e Red Hat Display), copiados para `public/` por `scripts/assets.ts` |

## Um vídeo novo (o template)

1. `pnpm video:novo <id>` cria `roteiros/<id>.json` com a estrutura do vídeo, uma dica em cada cena e, em `official`, os factos e as ligações para o texto inicial e o aprovado.
2. Escreve os textos a partir do texto aprovado (ou do inicial, se ainda não houver). Enquanto faltar algum, `pnpm video <id>` diz quais.
3. `pnpm video <id>` gera o vídeo.

O texto de `say` é o que a voz lê e o que aparece nas legendas; os outros campos são o que aparece no ecrã. Os campos estão definidos em [scripts/roteiro.ts](scripts/roteiro.ts).

Os roteiros, o registo das publicações e os vídeos são locais: `roteiros/` e `out/` não entram no repositório.

| Cena | Campos | O quê |
|---|---|---|
| `hook` | `headline` (`**assim**` leva marca-texto), `punch`, `punchAt`, `say` | Abertura. `punch` entra quando a voz diz `punchAt`. |
| `proposal` | `text`, `twist`, `twistAt`, `say`, `title` (opcional) | O que os autores propuseram ("O que o PAN propôs"). Com `twist`, o texto proposto é riscado quando a voz diz `twistAt`. |
| `point` | `title`, `text`, `ref`, `say` | Uma mudança concreta, com o artigo em `ref`. |
| `compare` | `topic`, `before`, `after` | Antes e depois. |
| `vote` | (nenhum) | A votação decisiva, dita e mostrada a partir dos dados. Cada símbolo aparece quando a voz diz o partido. |
| `status` | `note`, `sayAfter`, `promulgated` (opcional) | As fases da lei e o passo atual; o roteiro só acrescenta uma nota. A API do Parlamento não mostra a promulgação: `promulgated` leva a data e a ligação da nota em presidencia.pt, e só conta enquanto a lei não estiver publicada. |
| `cta` | `tagline`, `say` | Fecho, com o endereço do site e o convite para seguir. |

`voice` e `rate` (por omissão `+0%`, o ritmo natural da voz) mudam a voz e o ritmo. A narração fica em cache em `public/leis/<id>/`: só as frases alteradas voltam a ser geradas.

## O que já foi publicado

Cada roteiro diz se já saiu, no campo `published` (data e ligação do Reel); sem ele, o vídeo está por publicar. `pnpm video:publicacoes` mostra a lista e as leis aprovadas que ainda não têm vídeo, por isso não é preciso ir ver ao Instagram. Logo a seguir a publicar, usa `--marcar <id> <ligação>` (e `--data AAAA-MM-DD`, se não foi hoje).

## Vídeo de apresentação

`pnpm video:apresentacao` faz o vídeo que apresenta o site e o código (para o primeiro post). O texto está em [scripts/apresentacao.ts](scripts/apresentacao.ts); os números (leis propostas, aprovadas, chumbadas e em curso) vêm da API e as imagens são capturas do site publicado, feitas no momento com o Chrome do Remotion ([scripts/capturas.ts](scripts/capturas.ts)). Voltar a correr atualiza os números e as imagens. No Studio é a composição `Apresentacao`.

Usa as mesmas peças dos vídeos das leis e mais cinco cenas:

| Cena | O quê |
|---|---|
| `numbers` | Um número grande a contar e linhas que entram quando a voz as diz. |
| `journey` | As fases de uma lei a acenderem-se uma a uma, entre duas palavras da narração. |
| `site` | Capturas do site num cartão, com scroll lento; cada uma entra quando a voz diz `at`. |
| `list` | Título e frases curtas, uma a uma. |
| `repo` | O endereço do código escrito letra a letra, e uma frase. |

**Voz da xAI:** `"voice": "xai:celeste"` (ou `xai:ursa`, `xai:ara`, `xai:perseus`, `xai:castor`…) usa a API `POST https://api.x.ai/v1/tts` em `pt-PT`, com a chave na variável de ambiente `XAI_API_KEY`. O `rate` (`+15%`) passa a velocidade `1.15`. A xAI devolve o tempo de cada carácter, que se junta em palavras (`scripts/tts-xai.ts`). Tenta de novo nos erros passageiros e, se falhar, o vídeo usa o edge-tts (Raquel, ou Duarte nas vozes masculinas). Custa 15 $ por milhão de caracteres (um vídeo de 45 s tem cerca de 700 caracteres, ou seja, uns 0,01 $). Para experimentar sem mexer no roteiro: `pnpm video 377454 --voice xai:celeste --suffix xai` escreve `out/377454-xai.mp4` sem tocar em `out/377454.mp4`.

## Design

Só tipografia (Red Hat Display e Figtree), cartões de texto brancos e o marca-texto azul como único destaque, também nas legendas. **Não se usam** chips nem etiquetas, ícones dentro de cartões, títulos pequenos em maiúsculas nem a referência da iniciativa no ecrã. Os partidos aparecem pelo símbolo num círculo branco, como no site. As peças estão em [src/components/ui.tsx](src/components/ui.tsx).

## Notas

- **Voz:** o edge-tts usa o serviço de leitura em voz alta do Microsoft Edge. É gratuito, mas não é uma API oficial e falha de vez em quando (o script tenta de novo e guarda as frases já feitas). Para produzir em quantidade, as mesmas vozes estão no Azure AI Speech, com API oficial e paga.
- **Música:** o vídeo sai só com voz. A música junta-se na app do Instagram, que tem uma biblioteca com licença.
- **Instagram (web):** ao publicar um Reel em `instagram.com`, o passo "Crop" abre em `1:1`. Se ficar assim, o Instagram corta e amplia o vídeo 1080×1920 e a capa `-capa.jpg`, e o texto das margens fica cortado no vídeo e na miniatura da grelha do perfil. Antes de avançar, clica no ícone de proporção ("Select crop"), no canto inferior esquerdo da pré-visualização, e escolhe `9:16` (ou `Original`). A capa carrega-se a seguir com "Select from computer".
- **Licença do Remotion:** gratuito para particulares, organizações sem fins lucrativos e empresas até 3 pessoas; acima disso é preciso uma [licença](https://www.remotion.dev/license).
