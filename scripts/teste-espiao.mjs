// Regras do Espião no verificador: fonte vista, limites e campos conhecidos. Não toca a internet nem o banco.
import assert from "node:assert/strict";
import { conferidor, lerSaida, limparAchados, limparEstrategia, limparEstudo, limparSugestoes, usuarioInstagram } from "../especialistas/verificador/verificar.mjs";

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
assert.equal(limparEstudo({}, [{ nome: "A" }], visto), null);
assert.equal(limparEstrategia({ promessas: [{ texto: "1" }] }).promessas, undefined);
assert.equal(limparEstrategia({ oferta: { descricao: "x" }, promessas: [{ texto: "1" }, { texto: "2" }, { texto: "3" }] }).promessas.length, 3);
console.log("Regras do Espião: tudo certo");
