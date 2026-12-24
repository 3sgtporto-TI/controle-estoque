
const db = require('./database');

function cadastrarFornecedor(dados) {
    const comando = db.prepare(`
        INSERT INTO fornecedores (
            nome_empresa,
            cnpj,
            endereco,
            telefone,
            email,
            contato_principal
        ) VALUES (?, ?, ?, ?, ?, ?)
    `);

    return comando.run(
        dados.nome_empresa,
        dados.cnpj,
        dados.endereco,
        dados.telefone,
        dados.email,
        dados.contato_principal
    );
}

function listarFornecedores() {
    return db.prepare(`
        SELECT * FROM fornecedores
        ORDER BY nome_empresa
    `).all();
}

function buscarFornecedorPorId(id) {
    return db.prepare(`
        SELECT * FROM fornecedores
        WHERE id = ?
    `).get(id);
}

function atualizarFornecedor(id, dados) {
    const comando = db.prepare(`
        UPDATE fornecedores
        SET nome_empresa = ?,
            cnpj = ?,
            endereco = ?,
            telefone = ?,
            email = ?,
            contato_principal = ?
        WHERE id = ?
    `);

    return comando.run(
        dados.nome_empresa,
        dados.cnpj,
        dados.endereco,
        dados.telefone,
        dados.email,
        dados.contato_principal,
        id
    );
}

function excluirFornecedor(id) {
    return db.prepare(`
        DELETE FROM fornecedores
        WHERE id = ?
        AND NOT EXISTS (
            SELECT 1 FROM produto_fornecedor
            WHERE fornecedor_id = ?
        )
    `).run(id, id);
}

module.exports = {
    cadastrarFornecedor,
    listarFornecedores,
    buscarFornecedorPorId,
    atualizarFornecedor,
    excluirFornecedor
};
