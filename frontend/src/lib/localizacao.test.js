import test from "node:test";
import assert from "node:assert/strict";
import {
  PRECISAO_MAXIMA_METROS,
  capturarLocalizacaoPrecisa,
  escolherMelhorLeitura,
} from "./localizacao.js";

const posicao = (latitude, longitude, accuracy) => ({
  coords: { latitude, longitude, accuracy },
  timestamp: Date.now(),
});

test("escolhe a leitura mais precisa em vez da primeira posição recebida", () => {
  const ruim = posicao(-8.0, -34.9, 850);
  const boa = posicao(-8.01, -34.91, 18);
  assert.equal(escolherMelhorLeitura(null, ruim), ruim);
  assert.equal(escolherMelhorLeitura(ruim, boa), boa);
  assert.equal(escolherMelhorLeitura(boa, ruim), boa);
});

test("captura contínua encerra quando alcança a precisão-alvo e limpa o watcher", async () => {
  let sucesso;
  let watcherLimpo = null;
  const geolocation = {
    watchPosition(onSuccess) {
      sucesso = onSuccess;
      queueMicrotask(() => {
        sucesso(posicao(-8.0, -34.9, 500));
        sucesso(posicao(-8.01, -34.91, 22));
      });
      return 7;
    },
    clearWatch(id) { watcherLimpo = id; },
  };

  const leitura = await capturarLocalizacaoPrecisa(geolocation, { timeoutMs: 1000 });
  assert.equal(leitura.precisao, 22);
  assert.equal(watcherLimpo, 7);
});

test("não aceita como endereço uma leitura além da precisão máxima", async () => {
  const geolocation = {
    watchPosition(onSuccess) {
      queueMicrotask(() => onSuccess(posicao(-8.0, -34.9, PRECISAO_MAXIMA_METROS + 1)));
      return 9;
    },
    clearWatch() {},
  };

  await assert.rejects(
    capturarLocalizacaoPrecisa(geolocation, { timeoutMs: 5 }),
    /precisão suficiente/i,
  );
});
