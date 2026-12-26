// O Mac continua "ligado" durante um trabalho longo: o verificador renova o sinal enquanto o especialista trabalha.
// Servidor e Claude falsos, nada toca a produção. Rode: node scripts/teste-sinal.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const casa = mkdtempSync(join(tmpdir(), "sinal-")), VERIFICADOR = join(dirname(fileURLToPath(import.meta.url)), "../especialistas/verificador/verificar.mjs");
for (const a of ["redator", "revisor"]) { mkdirSync(join(casa, "agentes", a), { recursive: true }); writeFileSync(join(casa, "agentes", a, "CLAUDE.md"), "x"); }
const falso = join(casa, "claude"); // demora 1,5 s e falha: aqui só interessa o tempo de trabalho
writeFileSync(falso, "#!/bin/sh\ncat >/dev/null\nsleep 1.5\nexit 1\n"); chmodSync(falso, 0o755);
let pedido = { id: "d1", agente_id: "redator", tipo: "escrever_post", titulo: "T", instrucoes: "", entrada: {}, tentativa: 1, cliente: null }, sinalFalha = false;
const chamadas = [];
const servidor = createServer(async (q, r) => {
  let c = ""; for await (const x of q) c += x;
  const nome = q.url.split("/rpc/")[1]?.split("?")[0]; chamadas.push(nome);
  if (nome === "especialista_batimento" && sinalFalha && chamadas.filter((x) => x === nome).length > 1) { r.statusCode = 500; return r.end("{}"); }
  r.setHeader("Content-Type", "application/json");
  if (nome === "especialista_pegar") { const d = pedido; pedido = null; return r.end(JSON.stringify(d)); }
  r.end("null");
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${servidor.address().port}`;
const rodar = () => new Promise((ok) => spawn(process.execPath, [VERIFICADOR], { stdio: "inherit", env: { ...process.env, SPECTRA_HOME: casa, SPECTRA_SUPABASE_URL: base, SPECTRA_CHAVE_TESTE: "k", SPECTRA_CLAUDE_BIN: falso, SPECTRA_ESPECIALISTAS: "redator", SPECTRA_SINAL_MS: "300" } }).on("close", ok));
const sinais = () => chamadas.filter((x) => x === "especialista_batimento").length;
try {
  const guardado = pedido;
  assert.equal(await rodar(), 0);
  assert.ok(sinais() >= 4, `poucos sinais: ${sinais()}`); assert.ok(chamadas.includes("especialista_falhar"));
  assert.ok(!existsSync(join(casa, ".verificando"))); // terminou e soltou a trava: o relógio do sinal não segura o programa
  // sinal que falha no meio não derruba o trabalho
  chamadas.length = 0; pedido = guardado; sinalFalha = true;
  assert.equal(await rodar(), 0); assert.ok(chamadas.includes("especialista_falhar")); assert.match(readFileSync(join(casa, "logs", "verificador.log"), "utf8"), /sinal falhou/);
  console.log("Sinal do Mac: tudo certo");
} finally { servidor.close(); rmSync(casa, { recursive: true, force: true }); }
