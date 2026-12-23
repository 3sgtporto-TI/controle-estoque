const db = require('./database');

function registrarMovimentacao(dados) {
    const {
        produto_id,
        tipo,
        quantidade,
        observacao
    } = dados;

    if (!Number.isSafeInteger(produto_id) || produto_id <= 0) {
        throw new Error('Produto inválido');
    }

    if (tipo !== 'entrada' && tipo !== 'saida') {
        throw new Error('Tipo de movimentação inválido');
    }

    if (!Number.isSafeInteger(quantidade) || quantidade <= 0) {
        throw new Error('Quantidade inválida');
    }

    db.exec('BEGIN IMMEDIATE');

    try {
        const produto = db.prepare(`
            SELECT * FROM produtos WHERE id = ?
        `).get(produto_id);

        if (!produto) {
            throw new Error('Produto não encontrado');
        }

        let novaQuantidade = produto.quantidade;

        if (tipo === 'entrada') {
            novaQuantidade += quantidade;
        } else {
            if (quantidade > produto.quantidade) {
                throw new Error('Estoque insuficiente');
            }

            novaQuantidade -= quantidade;
        }

        db.prepare(`
            UPDATE produtos
            SET quantidade = ?
            WHERE id = ?
        `).run(novaQuantidade, produto_id);

        db.prepare(`
            INSERT INTO movimentacoes
            (produto_id, tipo, quantidade, observacao)
            VALUES (?, ?, ?, ?)
        `).run(
            produto_id,
            tipo,
            quantidade,
            observacao || null
        );

        db.exec('COMMIT');

        return {
            mensagem: 'Movimentação registrada com sucesso!',
            estoque_atual: novaQuantidade
        };

    } catch (erro) {
        db.exec('ROLLBACK');
        throw erro;
    }
}

function listarMovimentacoes() {
    return db.prepare(`
        SELECT movimentacoes.*, produtos.nome
        AS nome_produto
        FROM movimentacoes
        INNER JOIN produtos
        ON produtos.id = movimentacoes.produto_id
        ORDER BY movimentacoes.id DESC
    `).all();
}

module.exports = {
    registrarMovimentacao,
    listarMovimentacoes
};