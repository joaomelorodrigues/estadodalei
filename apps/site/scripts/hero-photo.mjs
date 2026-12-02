#!/usr/bin/env node
/**
 * Gera a foto de fundo do hero da página inicial (src/assets/hero-plenario.{avif,webp}).
 *
 * Foto original: a Sala das Sessões na 1.ª sessão plenária da XVI Legislatura (26/03/2024),
 * de Esquerda.net, licença CC BY-SA 2.0 —
 * https://commons.wikimedia.org/wiki/File:AR_1%C2%AA_Sess%C3%A3o_Plen%C3%A1ria_XVI_Elei%C3%A7%C3%A3o_PAR_015_PCC_(53624564192).jpg
 * O site usa-a com autorização, sem crédito na página. A versão do site está recortada,
 * reduzida e a preto e branco.
 *
 * A cor vem do CSS (.hero-photo, em global.css): a foto mistura-se com o azul do hero.
 * Por isso basta uma imagem em tons de cinzento, que ocupa menos.
 *
 * Uso (na pasta apps/site):  node scripts/hero-photo.mjs
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SOURCE =
  "https://upload.wikimedia.org/wikipedia/commons/b/b9/AR_1%C2%AA_Sess%C3%A3o_Plen%C3%A1ria_XVI_Elei%C3%A7%C3%A3o_PAR_015_PCC_%2853624564192%29.jpg";
const SHA1 = "5d768581f5d1b73164318320e5c1101860e7f39c";

const here = dirname(fileURLToPath(import.meta.url));
const out = (ext) => join(here, "..", "src", "assets", `hero-plenario.${ext}`);

const res = await fetch(SOURCE, { headers: { "User-Agent": "estadodalei-site-build/1.0" } });
if (!res.ok) throw new Error(`Download falhou: ${res.status} ${res.statusText}`);
const original = Buffer.from(await res.arrayBuffer());
const sha1 = createHash("sha1").update(original).digest("hex");
if (sha1 !== SHA1) throw new Error(`A foto no Commons mudou (sha1 ${sha1}); confirmar autor e licença antes de usar.`);

// 4200×2794, o plenário inteiro visto da galeria. Sai a balaustrada da galeria, em baixo.
const base = sharp(original)
  .extract({ left: 0, top: 0, width: 4200, height: 2560 })
  .resize({ width: 1600 })
  .greyscale();

const avif = await base.clone().avif({ quality: 30, effort: 9, chromaSubsampling: "4:2:0" }).toBuffer();
const webp = await base.clone().webp({ quality: 45, effort: 6 }).toBuffer();
writeFileSync(out("avif"), avif);
writeFileSync(out("webp"), webp);
console.log(`avif ${(avif.length / 1024).toFixed(1)} KB · webp ${(webp.length / 1024).toFixed(1)} KB`);
