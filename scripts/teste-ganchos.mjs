// Três começos do Reels: as opções conferidas no Mac e o começo certo no alto do roteiro. Rode: node scripts/teste-ganchos.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blocoDoGancho, montarGanchos } from "../especialistas/verificador/ganchos.mjs";
import { juntarTextos } from "../especialistas/verificador/verificar.mjs";

const G = [{ jeito: "Pergunta", fala: "Seu café esfria?", cena: "Xícara parada", tela: "Café frio?" }, { jeito: "Erro", fala: "Pare de ferver a água." }, { fala: "Olha esta espuma.", tela: "Espuma" }];
const p = { formato: "Reels", titulo: "T", roteiro: "Cena 2 — a\n\nCena 3 — b", ganchos: G };
let r = montarGanchos(p);
assert.equal(r.roteiro, "GANCHO (0–3 s)\nO que aparece: Xícara parada\nO que é dito: Seu café esfria?\nTexto na tela: Café frio?\n\nCena 2 — a\n\nCena 3 — b");
assert.deepEqual(r.ganchos, G);
assert.deepEqual(montarGanchos(r), r); // passar duas vezes não repete o bloco
// ajuste: a escolha da equipe continua, venha o roteiro com o bloco ou sem ele
const segundo = r.roteiro.replace(blocoDoGancho(G[0]), blocoDoGancho(G[1])), atual = { formato: "Reels", etapas: { roteiro: { texto: segundo } } };
assert.match(montarGanchos({ ...p, formato: undefined }, atual).roteiro, /^GANCHO \(0–3 s\)\nO que é dito: Pare de ferver a água\.\n\nCena 2/);
assert.equal(montarGanchos({ ...p, roteiro: segundo }, atual).roteiro, segundo);
// começos novos: o bloco velho sai
r = montarGanchos({ ...p, roteiro: segundo, ganchos: [{ fala: "Novo um" }, { fala: "Novo dois" }] }, atual);
assert.ok(r.roteiro.startsWith("GANCHO (0–3 s)\nO que é dito: Novo um\n\nCena 2") && !r.roteiro.includes("ferver"));
// resposta torta: repetidos, vazios, mais de três, quebra de linha, outro formato, sem opções
r = montarGanchos({ ...p, ganchos: [{ fala: " A\n\nb " }, { fala: "a b" }, null, { fala: "" }, { fala: "c" }, { fala: "d" }, { fala: "e" }] });
assert.deepEqual(r.ganchos.map((g) => g.fala), ["A b", "c", "d"]);
assert.deepEqual(montarGanchos({ ...p, formato: "Carrossel" }), { formato: "Carrossel", titulo: "T", roteiro: p.roteiro });
r = montarGanchos({ ...p, ganchos: [{ fala: "só um" }] }); assert.ok(!r.ganchos && r.roteiro.startsWith("GANCHO"));
assert.deepEqual(montarGanchos({ ...p, ganchos: "x" }), { formato: "Reels", titulo: "T", roteiro: p.roteiro });
const sem = { formato: "Reels", roteiro: "x" }; assert.equal(montarGanchos(sem), sem); assert.equal(montarGanchos(null), null);
// calendário: os começos acompanham o roteiro do Redator, nunca um roteiro que já existia
assert.deepEqual(juntarTextos([{ titulo: "A" }, { titulo: "B", roteiro: "meu" }], [{ numero: 1, roteiro: "r", ganchos: G }, { numero: 2, roteiro: "z", ganchos: G }]).map((x) => !!x.ganchos), [true, false]);
// a tela lê o mesmo bloco
const tela = readFileSync(new URL("../src/lib/ganchos.ts", import.meta.url), "utf8"), mac = readFileSync(new URL("../especialistas/verificador/ganchos.mjs", import.meta.url), "utf8");
const re = (t) => /const BLOCO = (.+);/.exec(t)[1], junta = (t) => /\["GANCHO.+?\.join\("\\n"\)/.exec(t)[0];
assert.equal(re(tela), re(mac)); assert.equal(junta(tela), junta(mac));
console.log("Três começos: tudo certo");
