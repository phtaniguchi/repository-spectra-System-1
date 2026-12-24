// Regras da estruturação do perfil no verificador: limites do Instagram, busca de fotos sem dado do cliente. Não toca a internet nem o banco.
import assert from "node:assert/strict";
import { limparTextosPerfil, prepararArtes, termosDeFoto } from "../especialistas/verificador/verificar.mjs";

const ok = { bio: "Café especial em Socorro\n\n  Aberto   às 6h ", destaques: ["Cardápio", "Horários", "Dúvidas"].map((nome) => ({ nome })), posts: [...Array(6)].map((_, i) => ({ titulo: `Post ${i}`, formato: "Outro" })) };
const { textos } = limparTextosPerfil(ok);
assert.equal(textos.bio, "Café especial em Socorro\nAberto às 6h"); assert.equal(textos.posts[0].formato, "Estático");
assert.match(limparTextosPerfil({ ...ok, bio: "a".repeat(151) }).erro, /151 caracteres/);
assert.match(limparTextosPerfil({ ...ok, destaques: [...ok.destaques, { nome: "Nome comprido demais" }] }).erro, /passa de 15/);
assert.match(limparTextosPerfil({ ...ok, posts: ok.posts.slice(1) }).erro, /6 posts/); assert.ok(limparTextosPerfil({ ...ok, destaques: [] }).erro); assert.ok(limparTextosPerfil(null).erro);

const cli = { nome: "Dra Ana Souza", handle: "@draanasouza", cidade: "Socorro" };
assert.deepEqual(termosDeFoto(["Medical Office", "ana clinic", "socorro city", "doctor; drop", "stethoscope", "medical office", "a b c d", 5, "desk", "plant"], cli), ["medical office", "stethoscope", "desk"]);

// foto de banco que não existe, endereço de fora e arte demais são recusados antes de abrir o navegador
const arte = (x) => ({ formato: "4:5", html: `<!DOCTYPE html><html><body><img src="${x}"><p>texto de teste da arte</p></body></html>` });
assert.match((await prepararArtes("x", [arte("{{banco-9}}")], false, { banco: { "banco-1": "data:," } })).erro, /não permitido/);
assert.match((await prepararArtes("x", [arte("https://cdn.stocksnap.io/a.jpg")])).erro, /não permitido/);
assert.match((await prepararArtes("x", Array(11).fill(arte("#")))).erro, /Mais de 10/);
console.log("Perfil (verificador): tudo certo");
