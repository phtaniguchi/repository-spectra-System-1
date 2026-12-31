// Estilos de carrossel, no Mac: qual estilo vale, o que o Designer recebe e se a lista, as páginas e os textos dos agentes batem.
// Não toca a internet, a produção nem a cota. Rode: node scripts/teste-estilo-carrossel.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { avisoDoEstilo, estiloDaEntrega, estiloDoPedido, ESTILOS } from "../especialistas/verificador/estilos-carrossel.mjs";

const raiz = new URL("..", import.meta.url), ler = (p) => readFileSync(new URL(p, raiz), "utf8");
const D = (entrada, x = {}) => ({ tipo: "criar_arte", agente_id: "designer", ...x, entrada: { post: { formato: "Carrossel", canal: "Feed" }, ...entrada } });

// qual vale
assert.equal(estiloDoPedido(D({})), null);
assert.equal(estiloDoPedido(D({ material: { estilo: "cartaz" } })).nome, "Cartaz");
assert.equal(estiloDoPedido(D({ material: { estilo: "cartaz" }, estilo: "revista" })).id, "revista"); // o ajuste vale mais
assert.equal(estiloDoPedido(D({ material: { estilo: "../../segredo" } })), null);
assert.equal(estiloDoPedido(D({ material: { estilo: "cartaz" }, post: { formato: "Estático", canal: "Feed" } })), null);
assert.equal(estiloDoPedido(D({ material: { estilo: "cartaz" }, post: { formato: "Carrossel", canal: "Stories" } })), null);
assert.equal(estiloDoPedido({ tipo: "criar_logo" }), null);

// o que o Designer lê
assert.match(avisoDoEstilo(D({ material: { estilo: "caminho" } })), /escolheu o estilo "Caminho".*caminho\.html/s);
assert.match(avisoDoEstilo(D({ estilo: "revista", ajuste_pedido: "x" })), /refaça a montagem inteira/);
assert.doesNotMatch(avisoDoEstilo(D({ material: { estilo: "revista" }, ajuste_pedido: "x" })), /refaça a montagem inteira/);
assert.match(avisoDoEstilo(D({})), /deixou o estilo deste carrossel com você/);
assert.equal(avisoDoEstilo(D({}, { modelos: [{ id: "m" }] })), ""); assert.equal(avisoDoEstilo(D({ ajuste_pedido: "x" })), ""); assert.equal(avisoDoEstilo({ tipo: "criar_logo" }), "");

// o que volta
assert.deepEqual(estiloDaEntrega(D({}), "recortes"), { id: "recortes", nome: "Recortes" });
assert.equal(estiloDaEntrega(D({ material: { estilo: "cartaz" } }), "recortes").id, "cartaz");
assert.equal(estiloDaEntrega(D({}), { id: "x" }), null); assert.equal(estiloDaEntrega(D({}, { modelos: [{}] }), "recortes"), null);

// lista, páginas, miniaturas e habilidades dizem a mesma coisa
const pasta = "especialistas/agentes/designer/.claude/skills/estilos-de-carrossel/", skill = ler(pasta + "SKILL.md"), redator = ler("especialistas/agentes/redator/.claude/skills/direcao-de-arte/SKILL.md");
assert.deepEqual(readdirSync(new URL(pasta, raiz)).filter((f) => f.endsWith(".html")).sort(), ESTILOS.map((e) => `${e.id}.html`).sort());
for (const e of ESTILOS) {
  assert.ok(existsSync(new URL(`public/estilos-carrossel/${e.id}.jpg`, raiz)), e.id);
  assert.ok(skill.includes(`\`${e.id}.html\``) && skill.includes(`**${e.nome}:**`) && redator.includes(`${e.nome} (`), e.id);
  const h = ler(`${pasta}${e.id}.html`);
  assert.ok((h.match(/class="tela/g) ?? []).length >= 3 && !/<script|<iframe/i.test(h), e.id);
  for (const u of h.match(/https?:\/\/[^"')\s]+/g) ?? []) assert.match(u, /^https:\/\/fonts\.googleapis\.com\//);
}
assert.ok(ler("especialistas/instalar.sh").includes("estilos-carrossel.mjs") && ler("especialistas/instalar.sh").includes("estilos-carrossel.json"));
console.log("Estilos de carrossel (Mac): tudo certo");
