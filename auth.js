const { randomBytes, createHash, scryptSync, timingSafeEqual } = require('node:crypto');

const modo = process.env.ESTOQUE_AUTH_MODE ||
    (process.env.ESTOQUE_ADMIN_PASSWORD ? 'required' : 'demo');
if (!['required', 'demo'].includes(modo)) {
    throw new Error('ESTOQUE_AUTH_MODE deve ser required ou demo.');
}
const protegido = modo === 'required';
const usuario = process.env.ESTOQUE_ADMIN_USER || 'admin';
const senha = process.env.ESTOQUE_ADMIN_PASSWORD || '';
if (protegido && (senha.length < 12 || senha.length > 256)) {
    throw new Error('Configure ESTOQUE_ADMIN_PASSWORD com 12 a 256 caracteres.');
}
const secure = process.env.RENDER === 'true' || process.env.NODE_ENV === 'production' ||
    process.env.ESTOQUE_SECURE_COOKIE === 'true';
const cookieName = secure ? '__Host-estoque_session' : 'estoque_session';
const salt = randomBytes(16);
const senhaHash = protegido ? scryptSync(senha, salt, 32) : null;
const hash = valor => createHash('sha256').update(valor).digest();
const token = () => randomBytes(32).toString('hex');
const sessoes = new Map();
const duracao = 8 * 60 * 60 * 1000;
const inatividade = 30 * 60 * 1000;
const janela = 60 * 1000;
let inicioTentativas = 0;
let tentativas = 0;

function responder(res, status, dados) {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(dados));
}
function cookie(req) {
    const partes = (req.headers.cookie || '').split(';');
    for (const parte of partes) {
        const [nome, valor] = parte.trim().split('=');
        if (nome === cookieName && /^[a-f0-9]{64}$/.test(valor || '')) return valor;
    }
    return null;
}
function chave(valor) { return hash(valor).toString('hex'); }
function limparSessoes(agora) {
    for (const [id, sessao] of sessoes) {
        if (agora >= sessao.expira || agora - sessao.ultimoAcesso >= inatividade) {
            sessoes.delete(id);
        }
    }
}
function getSessao(req) {
    const agora = Date.now();
    limparSessoes(agora);
    const valor = cookie(req);
    const sessao = valor ? sessoes.get(chave(valor)) : null;
    if (sessao) sessao.ultimoAcesso = agora;
    return sessao;
}
function setCookie(res, valor, apagar = false) {
    const atributos = ['Path=/', 'HttpOnly', 'SameSite=Strict'];
    if (secure) atributos.push('Secure');
    if (apagar) atributos.push('Max-Age=0');
    res.setHeader('Set-Cookie', cookieName + '=' + valor + '; ' + atributos.join('; '));
}
function origemPermitida(req) {
    const origem = req.headers.origin;
    if (req.headers['sec-fetch-site'] === 'cross-site') return false;
    if (!origem) return true; // Clientes REST não-browser podem não enviar Origin.
    try {
        const url = new URL(origem);
        const protocolo = secure || req.socket.encrypted ? 'https:' : 'http:';
        return url.protocol === protocolo && url.host === req.headers.host;
    } catch { return false; }
}
function csrfValido(req, sessao) {
    const valor = req.headers['x-csrf-token'];
    return typeof valor === 'string' && valor.length === 64 &&
        timingSafeEqual(hash(valor), hash(sessao.csrf));
}
function lerJSON(req, res, callback) {
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
        req.resume();
        return responder(res, 415, {erro: 'Use Content-Type: application/json.'});
    }
    let tamanho = 0;
    const partes = [];
    let encerrado = false;
    req.on('data', parte => {
        tamanho += parte.length;
        if (tamanho > 4096 && !encerrado) {
            encerrado = true;
            responder(res, 413, {erro: 'Requisição muito grande.'});
        } else if (!encerrado) partes.push(parte);
    });
    req.on('end', () => {
        if (encerrado) return;
        try {
            callback(JSON.parse(Buffer.concat(partes).toString('utf8')));
        } catch {
            responder(res, 400, {erro: 'JSON inválido.'});
        }
    });
}
function login(req, res) {
    if (!protegido) return responder(res, 403, {erro: 'Autenticação não configurada. Use a demonstração.'});
    if (!origemPermitida(req)) return responder(res, 403, {erro: 'Origem não permitida.'});
    lerJSON(req, res, dados => {
        const agora = Date.now();
        if (agora - inicioTentativas >= janela) {
            inicioTentativas = agora;
            tentativas = 0;
        }
        if (tentativas >= 10) {
            res.setHeader('Retry-After', String(Math.max(1, Math.ceil((janela - (agora - inicioTentativas))/1000))));
            return responder(res, 429, {erro: 'Muitas tentativas. Aguarde um minuto.'});
        }
        tentativas++;
        const fornecido = typeof dados?.senha === 'string' && dados.senha.length <= 256 ? dados.senha : '';
        const nome = typeof dados?.usuario === 'string' && dados.usuario.length <= 128 ? dados.usuario : '';
        const senhaOk = timingSafeEqual(scryptSync(fornecido, salt, 32), senhaHash);
        const usuarioOk = timingSafeEqual(hash(nome), hash(usuario));
        if (!senhaOk || !usuarioOk) return responder(res, 401, {erro: 'Usuário ou senha inválidos.'});
        tentativas = 0;
        limparSessoes(agora);
        if (sessoes.size >= 100) return responder(res, 503, {erro: 'Limite de sessões atingido. Tente mais tarde.'});
        const anterior = cookie(req);
        if (anterior) sessoes.delete(chave(anterior));
        const id = token();
        const csrf = token();
        sessoes.set(chave(id), {csrf, expira: agora + duracao, ultimoAcesso: agora});
        setCookie(res, id);
        responder(res, 200, {autenticacao: true, autenticado: true, usuario, csrf});
    });
}

// Retorna true quando a camada de autenticação encerra a requisição.
function autenticar(req, res) {
    const url = req.url.split('?')[0];
    const sessao = protegido ? getSessao(req) : null;
    if (req.method === 'GET' && url === '/auth/status') {
        responder(res, 200, {
            autenticacao: protegido,
            autenticado: Boolean(sessao),
            ...(sessao ? {usuario, csrf: sessao.csrf} : {})
        });
        return true;
    }
    if (req.method === 'POST' && url === '/auth/login') {
        login(req, res);
        return true;
    }
    if (req.method === 'POST' && url === '/auth/logout') {
        if (protegido && (!sessao || !origemPermitida(req) || !csrfValido(req, sessao))) {
            responder(res, sessao ? 403 : 401, {erro: 'Sessão inválida ou expirada.'});
            return true;
        }
        const valor = cookie(req);
        if (valor) sessoes.delete(chave(valor));
        setCookie(res, '', true);
        responder(res, 200, {mensagem: 'Sessão encerrada.'});
        return true;
    }
    if (!protegido) return false;
    if (req.method === 'GET' && url === '/') return false; // Sonda de disponibilidade.
    if (!sessao) {
        req.resume();
        responder(res, 401, {erro: 'Autenticação necessária.'});
        return true;
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        (!origemPermitida(req) || !csrfValido(req, sessao))) {
        req.resume();
        responder(res, 403, {erro: 'Requisição não autorizada. Atualize a sessão.'});
        return true;
    }
    res.setHeader('Cache-Control', 'no-store');
    return false;
}

module.exports = { autenticar };
