const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const root = path.join(__dirname, '..');
const testPassword = 'senha-ficticia-de-teste-2026';

async function server(t, mode, extra = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'estoque-teste-'));
    for (const file of ['app.js','auth.js','database.js','produtos.js','fornecedores.js','vinculos.js','movimentacoes.js','lotes.js']) {
        fs.copyFileSync(path.join(root,file),path.join(dir,file));
    }
    fs.cpSync(path.join(root,'frontend'),path.join(dir,'frontend'),{recursive:true});
    const socket = net.createServer();
    socket.listen(0,'127.0.0.1');
    await once(socket,'listening');
    const port = socket.address().port;
    await new Promise(resolve=>socket.close(resolve));
    const env = {...process.env, PORT:String(port), ESTOQUE_AUTH_MODE:mode,
        ESTOQUE_ADMIN_USER:'admin',ESTOQUE_ADMIN_PASSWORD:mode==='required'?testPassword:'',
        NODE_ENV:'test',RENDER:'false',ESTOQUE_SECURE_COOKIE:'false',...extra};
    const child = spawn(process.execPath,['app.js'],{cwd:dir,env,stdio:['ignore','pipe','pipe']});
    t.after(async()=>{
        if(child.exitCode===null && child.signalCode===null){child.kill();await once(child,'exit')}
        fs.rmSync(dir,{recursive:true,force:true});
    });
    const base='http://127.0.0.1:'+port;
    for(let i=0;i<100;i++){
        try{if((await fetch(base)).ok)return base}catch{}
        if(child.exitCode!==null)throw new Error('Servidor de teste encerrou.');
        await new Promise(r=>setTimeout(r,30));
    }
    throw new Error('Servidor de teste indisponível.');
}
async function req(base, route, method='GET', body, headers={}) {
    const r=await fetch(base+route,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
    const result=await r.json();
    return {status:r.status,result,cookie:r.headers.get('set-cookie')};
}
test('modo demonstração mantém os endpoints anteriores públicos',async t=>{
    const base=await server(t,'demo');
    assert.deepEqual((await req(base,'/auth/status')).result,{autenticacao:false,autenticado:false});
    assert.equal((await req(base,'/produtos/estoque-baixo?limite=10')).status,200);
    assert.equal((await req(base,'/produtos/proximos-vencimento?dias=30')).status,200);
    assert.equal((await req(base,'/auth/login','POST',{usuario:'admin',senha:testPassword})).status,403);
    assert.equal((await fetch(base+'/painel')).status,200);
});
test('modo protegido autentica, exige CSRF, valida logout e preserva as rotas',async t=>{
    const base=await server(t,'required');
    assert.equal((await req(base,'/auth/status')).result.autenticacao,true);
    for(const endpoint of ['/produtos','/fornecedores','/movimentacoes','/produtos/estoque-baixo?limite=10','/produtos/proximos-vencimento?dias=30']){
        assert.equal((await req(base,endpoint)).status,401);
    }
    assert.equal((await req(base,'/produtos','POST',{nome:'Teste'})).status,401);
    assert.equal((await req(base,'/auth/login','POST',{usuario:'admin',senha:'errada'})).status,401);
    assert.equal((await req(base,'/auth/login','POST',{usuario:'admin',senha:testPassword},{Origin:'https://outro.example'})).status,403);
    const login=await req(base,'/auth/login','POST',{usuario:'admin',senha:testPassword},{Origin:base});
    assert.equal(login.status,200);
    assert.match(login.cookie,/HttpOnly/);
    assert.match(login.cookie,/SameSite=Strict/);
    const cookie=login.cookie.split(';')[0];
    const auth={Cookie:cookie,'X-CSRF-Token':login.result.csrf,Origin:base};
    assert.equal((await req(base,'/auth/status','GET',undefined,{Cookie:cookie})).result.autenticado,true);
    assert.equal((await req(base,'/produtos','GET',undefined,{Cookie:cookie})).status,200);
    const item={nome:'Teste',categoria:'Alimentos',descricao:'Fictício',quantidade:5,preco:10};
    assert.equal((await req(base,'/produtos','POST',item,{Cookie:cookie})).status,403);
    assert.equal((await req(base,'/produtos','POST',item,{...auth,Origin:'https://outro.example'})).status,403);
    assert.equal((await req(base,'/produtos','POST',item,auth)).status,201);
    assert.equal((await req(base,'/produtos/estoque-baixo?limite=10','GET',undefined,{Cookie:cookie})).result.length,1);
    assert.equal((await req(base,'/auth/logout','POST',undefined,{Cookie:cookie})).status,403);
    const logout=await req(base,'/auth/logout','POST',undefined,auth);
    assert.equal(logout.status,200);
    assert.match(logout.cookie,/Max-Age=0/);
    assert.equal((await req(base,'/produtos','GET',undefined,{Cookie:cookie})).status,401);
});
test('limite de tentativas e cookie Secure em ambiente HTTPS',async t=>{
    const base=await server(t,'required',{ESTOQUE_SECURE_COOKIE:'true'});
    const login=await req(base,'/auth/login','POST',{usuario:'admin',senha:testPassword});
    assert.equal(login.status,200);
    assert.match(login.cookie,/^__Host-estoque_session=/);
    assert.match(login.cookie,/; Secure/);
    for(let i=0;i<10;i++)assert.equal((await req(base,'/auth/login','POST',{usuario:'admin',senha:'errada'})).status,401);
    assert.equal((await req(base,'/auth/login','POST',{usuario:'admin',senha:'errada'})).status,429);
});
test('modo obrigatório falha sem senha adequada',()=>{
    const {spawnSync}=require('node:child_process');
    const r=spawnSync(process.execPath,['-e',"require('./auth')"],{cwd:root,env:{...process.env,ESTOQUE_AUTH_MODE:'required',ESTOQUE_ADMIN_PASSWORD:''},encoding:'utf8'});
    assert.notEqual(r.status,0);
    assert.match(r.stderr,/Configure ESTOQUE_ADMIN_PASSWORD/);
});
