const db = require('./database');
const {saldoSemLote} = require('./lotes');

function registrarMovimentacao(dados) {
    const {produto_id, tipo, quantidade, observacao, lote_id, motivo} = dados || {};
    if (!Number.isSafeInteger(produto_id) || produto_id <= 0) throw new Error('Produto inválido');
    if (tipo !== 'entrada' && tipo !== 'saida') throw new Error('Tipo de movimentação inválido');
    if (!Number.isSafeInteger(quantidade) || quantidade <= 0) throw new Error('Quantidade inválida');
    const temLote = lote_id !== undefined && lote_id !== null;
    if (temLote && (!Number.isSafeInteger(lote_id) || lote_id <= 0)) throw new Error('Lote inválido');
    if (motivo !== undefined && motivo !== null &&
        (tipo !== 'saida' || !['venda','perda','descarte','ajuste','outro'].includes(motivo))) {
        throw new Error('Motivo de saída inválido');
    }
    if (observacao !== undefined && observacao !== null &&
        (typeof observacao !== 'string' || observacao.length > 1000)) throw new Error('Observação inválida');
    db.exec('BEGIN IMMEDIATE');
    try {
        const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(produto_id);
        if (!produto) throw new Error('Produto não encontrado');
        if (!produto.ativo && (tipo === 'entrada' || motivo === 'venda')) {
            throw new Error('Produto inativo não pode receber entradas ou vendas');
        }
        const semLote = saldoSemLote(produto);
        const novaQuantidade = produto.quantidade + (tipo === 'entrada' ? quantidade : -quantidade);
        if (!Number.isSafeInteger(novaQuantidade) || novaQuantidade < 0) throw new Error('Estoque insuficiente ou quantidade inválida');
        if (temLote) {
            const lote = db.prepare(`
                SELECT *, data_validade < date('now', '-3 hours') AS vencido FROM lotes
                WHERE id = ? AND produto_id = ?
            `).get(lote_id, produto_id);
            if (!lote) throw new Error('Lote não pertence ao produto');
            if (tipo === 'entrada' && lote.vencido) throw new Error('Não é possível acrescentar unidades a um lote vencido');
            if (tipo === 'saida' && lote.vencido &&
                (!['perda','descarte'].includes(motivo) || !observacao?.trim())) {
                throw new Error('Lote vencido: registre saída por perda ou descarte com observação.');
            }
            const novoSaldoLote = lote.quantidade + (tipo === 'entrada' ? quantidade : -quantidade);
            if (!Number.isSafeInteger(novoSaldoLote) || novoSaldoLote < 0) throw new Error('Estoque insuficiente no lote');
            db.prepare('UPDATE lotes SET quantidade = ? WHERE id = ?').run(novoSaldoLote, lote_id);
        } else if (tipo === 'saida' && quantidade > semLote) {
            throw new Error('Saldo sem lote insuficiente. Selecione um lote para movimentar.');
        }
        db.prepare('UPDATE produtos SET quantidade = ? WHERE id = ?').run(novaQuantidade, produto_id);
        db.prepare(`
            INSERT INTO movimentacoes (produto_id, tipo, quantidade, observacao, lote_id, motivo)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(produto_id, tipo, quantidade, observacao || null, lote_id ?? null, motivo ?? null);
        db.exec('COMMIT');
        return {mensagem: 'Movimentação registrada com sucesso!', estoque_atual: novaQuantidade};
    } catch (erro) {
        db.exec('ROLLBACK');
        throw erro;
    }
}
function listarMovimentacoes() {
    return db.prepare(`
        SELECT movimentacoes.*, produtos.nome AS nome_produto, lotes.codigo AS codigo_lote
        FROM movimentacoes
        INNER JOIN produtos ON produtos.id = movimentacoes.produto_id
        LEFT JOIN lotes ON lotes.id = movimentacoes.lote_id
        ORDER BY movimentacoes.id DESC
    `).all();
}
module.exports = {registrarMovimentacao, listarMovimentacoes};
