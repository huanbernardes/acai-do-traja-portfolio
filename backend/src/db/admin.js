async function salvarAdministrador(banco, { nome, email, senhaHash }) {
  const result = await banco.query(
    `INSERT INTO usuarios (nome, email, senha_hash, role, ativo)
     VALUES ($1, $2, $3, 'administrador', TRUE)
     ON CONFLICT ((LOWER(email))) DO UPDATE
     SET nome = EXCLUDED.nome,
         email = EXCLUDED.email,
         senha_hash = EXCLUDED.senha_hash,
         role = 'administrador',
         ativo = TRUE
     RETURNING id, nome, email, role, ativo`,
    [nome, email, senhaHash]
  );
  return result.rows[0];
}

module.exports = { salvarAdministrador };
