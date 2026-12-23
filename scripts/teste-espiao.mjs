// Regras do Espião no verificador: fonte vista, limites e campos conhecidos. Não toca a internet nem o banco.
import assert from "node:assert/strict";
import { conferidor, extrairJson, lerSaida, limparAchados, limparEstrategia, limparEstudo, limparSugestoes, melhoresPosts, postsDosConcorrentes, usuarioInstagram } from "../especialistas/verificador/verificar.mjs";

const linhas = [
  { type: "assistant", message: { content: [{ type: "tool_use", id: "a", name: "WebFetch", input: { url: "https://padaria.com.br/sobre/" } }, { type: "tool_use", id: "b", name: "WebFetch", input: { url: "https://falhou.com/x" } }] } },
  { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "a", content: "Pães. Veja https://jornal.com/materia." }, { type: "tool_result", tool_use_id: "b", is_error: true, content: "404" }] } },
  { type: "result", result: "{}" }].map((x) => JSON.stringify(x)).join("\n");
const { r, visto } = lerSaida(linhas, true);
assert.equal(r.result, "{}");
const fonte = conferidor(visto);
assert.ok(fonte("https://www.padaria.com.br/sobre")); assert.ok(fonte("https://jornal.com/materia"));
for (const ruim of ["https://falhou.com/x", "https://inventado.com", "javascript:alert(1)"]) assert.equal(fonte(ruim), undefined);
const ads = conferidor('{"link":"https:\\/\\/www.facebook.com\\/ads\\/library\\/?id=12"}');
assert.ok(ads("https://www.facebook.com/ads/library/?id=12")); assert.equal(ads("https://www.facebook.com/ads/library/?id=99"), undefined);

assert.equal(usuarioInstagram("https://www.instagram.com/Padaria.X/?hl=pt"), "padaria.x"); assert.equal(usuarioInstagram("não tem perfil"), undefined);
const sug = limparSugestoes({ concorrentes: [{ nome: "Citado", citado: true }, { nome: "Com fonte", instagram: "@cf", fonte: "https://jornal.com/materia" }, { nome: "Sem fonte" }, { nome: "citado", citado: true }] }, visto);
assert.deepEqual(sug.map((x) => x.nome), ["Citado", "Com fonte"]);

const ach = (instagram, visto, nome = "Creatio") => limparAchados({ perfis: [{ nome, instagram }] }, ["Creatio"], visto).length;
assert.equal(ach("@creatio.assessoria", "https://linktr.ee/creatio.assessoria"), 1); assert.equal(ach("@creatio", "https://instagram.com/creatio.assessoria"), 0);
assert.equal(ach("@inventado", "https://instagram.com/outro"), 0); assert.equal(ach("@x.y", "siga @x.y.", "Outra empresa"), 0); assert.equal(ach("@x.y", "siga @x.y."), 1);

const est = limparEstudo({ resumo: "r", concorrentes: [{ nome: "a", promete: [{ texto: "Pão quente", fonte: "https://jornal.com/materia" }, { texto: "Inventado", fonte: "https://inventado.com" }] }],
  espaco_livre: [{ texto: "Livre", fontes: ["https://jornal.com/materia", "https://inventado.com"] }, { texto: "Sem base", fontes: [] }] }, [{ nome: "A" }, { nome: "B" }], visto);
assert.equal(est.concorrentes[0].promete.length, 1); assert.equal(est.concorrentes[1].nao_encontrado.length, 1);
assert.equal(est.espaco_livre.length, 1); assert.equal(est.espaco_livre[0].fontes.length, 1);
// melhores do nicho: compara cada post com o normal do próprio perfil, e os números não vêm da IA
const P = (i, curtidas, data = "2026-11-10") => ({ link: `https://www.instagram.com/p/${i}/`, data, tipo: "REELS", legenda: "l", curtidas, comentarios: 0 });
const grande = { usuario: "grande", encontrado: true, posts: [...Array(8)].map((_, i) => P(`g${i}`, 10000)) }, pequeno = { usuario: "pequeno", encontrado: true, posts: [...[...Array(7)].map((_, i) => P(`p${i}`, 100)), P("topo", 420), P("ontem", 9000, "2026-12-22"), P("velho", 9000, "2024-01-01"), { ...P("oculto", null) }] };
const top = melhoresPosts([grande, pequeno, { usuario: "x", encontrado: false }, { usuario: "novo", encontrado: true, posts: [P("n1", 900)] }], "2026-12-23");
assert.deepEqual(top.map((x) => [x.perfil, x.vezes]), [["@pequeno", 4.2]]);
const cont = limparEstudo({ concorrentes: [{ nome: "A", promete: [{ texto: "t", fonte: "https://jornal.com/materia" }] }], conteudos: [{ link: "https://instagram.com/p/topo", tema: "T", curtidas: 999999, vezes: 50 }, { link: "https://www.instagram.com/p/topo/", tema: "repetido" }, { link: "https://jornal.com/materia", tema: "Da busca", curtidas: 5 }, { link: "https://inventado.com", tema: "Não" }] }, [{ nome: "A" }], visto, top).conteudos;
assert.equal(cont.length, 2); assert.equal(cont[0].curtidas, 420); assert.equal(cont[0].vezes, 4.2); assert.equal(cont[1].curtidas, undefined); assert.equal(cont[0].legenda, undefined);
// posts dos concorrentes: sempre os melhores de cada um, com os números da consulta
const confs = [{ nome: "Pequeno", instagram: "@pequeno" }, { nome: "Parado", instagram: "@parado" }, { nome: "Sem perfil" }];
const parado = { usuario: "parado", encontrado: true, posts: [...Array(8)].map((_, i) => P(`z${i}`, i === 3 ? 5 : 3)) };
const pc = postsDosConcorrentes(confs, [pequeno, parado], "2026-12-23");
assert.deepEqual(Object.keys(pc), ["Pequeno", "Parado"]); assert.equal(pc.Pequeno.melhores.length, 5); assert.ok(pc.Pequeno.melhores[0].link.includes("ontem")); assert.equal(pc.Pequeno.melhores[1].vezes, 4.2);
assert.equal(pc.Parado.normal, 3); assert.equal(pc.Parado.melhores[0].curtidas, 5); assert.equal(pc.Parado.melhores[0].vezes, undefined);
const ep = limparEstudo({ mercado: [{ texto: "M", fonte: "https://jornal.com/materia" }, { texto: "Sem", fonte: "https://inventado.com" }], concorrentes: [{ nome: "Pequeno", promete: [{ texto: "t", fonte: "https://jornal.com/materia" }], posts: [{ link: "https://instagram.com/p/topo", tema: "T", curtidas: 1 }, { link: "https://inventado.com", tema: "Não" }] }] }, confs, visto, [], pc);
assert.equal(ep.mercado.length, 1); assert.deepEqual(ep.tendencias, []); assert.equal(ep.concorrentes[0].posts.length, 5); assert.equal(ep.concorrentes[0].posts[1].tema, "T"); assert.equal(ep.concorrentes[0].posts[1].curtidas, 420);
assert.equal(ep.concorrentes[0].posts[2].tema, "l"); assert.equal(ep.concorrentes[0].posts[2].legenda, undefined); assert.equal(ep.concorrentes[2].posts, undefined);
// resposta com ``` dentro de um texto do JSON (derrubava a análise)
const cerca = "```";
assert.equal(extrairJson(`${cerca}json\n${JSON.stringify({ a: 1, texto: `veja ${cerca}json\n{"x":1}\n${cerca} fim` })}\n${cerca}`).a, 1); assert.equal(extrairJson(`Use {isto}:\n${cerca}json\n{"a":2}\n${cerca}`).a, 2); assert.throws(() => extrairJson("nada"));
assert.equal(limparEstudo({}, [{ nome: "A" }], visto), null);
assert.equal(limparEstrategia({ promessas: [{ texto: "1" }] }).promessas, undefined);
assert.equal(limparEstrategia({ oferta: { descricao: "x" }, promessas: [{ texto: "1" }, { texto: "2" }, { texto: "3" }] }).promessas.length, 3);
console.log("Regras do Espião: tudo certo");
