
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

module.exports = {
    cadastrarFornecedor,
    listarFornecedores
};
