'use strict';

// Senhas fixas que versões antigas gravavam. Servem só para achar, no boot, as
// contas que ainda as aceitam e invalidá-las. Cada conta tem salt próprio, então
// um hash guardado aqui não bastaria para essa busca. A codificação só evita
// leitura casual: os valores já estão no histórico do git e deixam de valer.
const decode = (value) => Buffer.from(value, 'base64').toString('utf8');

const RETIRED_BOOTSTRAP_PASSWORD = decode('YWRtaW4xMjM=');
const RETIRED_QA_PASSWORDS = Object.freeze({
  Heron: decode('SGVyb24xMjM='),
  Roger: decode('Um9nZXIxMjM='),
});

module.exports = { RETIRED_BOOTSTRAP_PASSWORD, RETIRED_QA_PASSWORDS };
