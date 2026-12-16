import test from "node:test";
import assert from "node:assert/strict";
import { telefoneComDDI, telefoneNacionalBR } from "./format.js";

test("telefone brasileiro mantém no campo apenas DDD e número", () => {
  assert.equal(telefoneNacionalBR("00000000000"), "(00) 00000-0000");
  assert.equal(telefoneNacionalBR("+55 (00) 00000-0000"), "(00) 00000-0000");
});

test("telefone enviado ao backend recebe o DDI uma única vez", () => {
  assert.equal(telefoneComDDI("(00) 00000-0000"), "+5500000000000");
  assert.equal(telefoneComDDI(""), "");
});
