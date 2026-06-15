// ===== CONFIGURAÇÕES DO JOGO E CANVAS =====
const canvas = document.getElementById('soloCanvas');
const ctx = canvas.getContext('2d');

const CELL_SIZE = 20;
const GRID_WIDTH = 40;
const GRID_HEIGHT = 30;

canvas.width = GRID_WIDTH * CELL_SIZE;
canvas.height = GRID_HEIGHT * CELL_SIZE;

// ===== CARREGAMENTO SEGURO DE ASSETS (IMAGENS) =====
const imagens = {
    background: new Image(),
    lumus: new Image(),
    minhoca: new Image(),
    fungo: new Image(),
    toxico: new Image()
};

// Caminhos corretos baseados na pasta local de assets do projeto
imagens.background.src = 'assets/img/bgsolo.jpg';
imagens.lumus.src = 'assets/img/lumus.png';
imagens.minhoca.src = 'assets/img/minhoca.png';
imagens.fungo.src = 'assets/img/fungo.png';
imagens.toxico.src = 'assets/img/tox.png';

let assetsCarregados = 0;
const totalAssets = Object.keys(imagens).length;

// Pre-loader assíncrono: Garante que o jogo só mostre o banner se os arquivos visuais existirem
function verificarCarregamentoCompleto() {
    assetsCarregados++;
    if (assetsCarregados === totalAssets) {
        // Renderiza o fundo uma vez antes para servir de plano de fundo do painel de ajuda
        ctx.drawImage(imagens.background, 0, 0, canvas.width, canvas.height);
        // Exibe o Banner de Instruções na abertura de forma limpa
        document.getElementById('modalInstrucoes').style.display = "flex";
    }
}

// Configuração dos observadores de carregamento
Object.values(imagens).forEach(img => {
    img.onload = verificarCarregamentoCompleto;
    img.onerror = () => {
        console.error(`Erro crítico ao carregar imagem: ${img.src}. Certifique-se de que o arquivo está na pasta correta.`);
    };
});

// ===== ESTADO DO MOTOR DO ECOSSISTEMA =====
let gameRunning = false; // Começa congelado até o clique no botão do banner de ajuda
let biodiversidade = 0;
let energiaVital = 100;
let residuosDigeridos = 0; 
let tempoRestante = 90;
let timerInterval = null;
let gameLoopInterval = null;

let player = { x: 20, y: 15 };
let residuos = [];
let inimigos = [];

let minhocaAtiva = false;
let fungoAtivo = false;
let minhocaCooldown = 0; 

const keys = { 
    ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false, 
    w: false, s: false, a: false, d: false 
};

let modoNoturno = false;

// ===== CLASSES DOS ATORES GRÁFICOS =====
class Residuo {
    constructor(x, y, tipo) {
        this.x = x;
        this.y = y;
        this.tipo = tipo; // 'organico', 'bioplastico', 'plastico', 'toxico'
    }

    desenhar() {
        if (this.tipo === 'toxico') {
            // Desenha a imagem do sprite químico severo (tox.png)
            ctx.drawImage(imagens.toxico, this.x * CELL_SIZE, this.y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        } else {
            // Elementos convencionais desenhados em matriz com alto contraste ecológico
            ctx.beginPath();
            ctx.arc(this.x * CELL_SIZE + CELL_SIZE/2, this.y * CELL_SIZE + CELL_SIZE/2, CELL_SIZE/2 - 2, 0, Math.PI * 2);
            
            if (this.tipo === 'organico') ctx.fillStyle = '#4caf50'; 
            else if (this.tipo === 'bioplastico') ctx.fillStyle = '#cddc39'; 
            else if (this.tipo === 'plastico') ctx.fillStyle = '#ff9800'; 
            
            ctx.fill();
            ctx.closePath();
        }
    }
}

class InimigoGlifosato {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.passo = 0.08; 
    }

    mover() {
        if (this.x < player.x) this.x += this.passo;
        if (this.x > player.x) this.x -= this.passo;
        if (this.y < player.y) this.y += this.passo;
        if (this.y > player.y) this.y -= this.passo;
    }

    desenhar() {
        // Inimigos usam o asset tox.png
        ctx.drawImage(imagens.toxico, Math.round(this.x) * CELL_SIZE, Math.round(this.y) * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
}

// ===== INICIALIZAÇÃO DA MATRIZ =====
function gerarSementesMundo() {
    residuos = [];
    inimigos = [];
    
    for (let i = 0; i < 25; i++) {
        let rx = Math.floor(Math.random() * GRID_WIDTH);
        let ry = Math.floor(Math.random() * GRID_HEIGHT);
        if(rx === player.x && ry === player.y) continue;
        
        let rand = Math.random();
        let tipo = 'organico';
        if (rand > 0.5 && rand <= 0.75) tipo = 'bioplastico';
        else if (rand > 0.75 && rand <= 0.9) tipo = 'plastico';
        else if (rand > 0.9) tipo = 'toxico';

        residuos.push(new Residuo(rx, ry, tipo));
    }

    for (let i = 0; i < 3; i++) {
        let ix = Math.random() > 0.5 ? 2 : GRID_WIDTH - 3;
        let iy = Math.random() > 0.5 ? 2 : GRID_HEIGHT - 3;
        inimigos.push(new InimigoGlifosato(ix, iy));
    }
}

// ===== CONTROLE DE FLUXO E MANEJO =====
function iniciarJogo() {
    clearInterval(timerInterval);
    clearInterval(gameLoopInterval);
    
    // Oculta todas as telas sobrepostas
    document.getElementById('modalInstrucoes').style.display = "none";
    document.getElementById('mensagemGameOver').style.display = "none";
    
    gameRunning = true;
    biodiversidade = 0;
    energiaVital = 100;
    residuosDigeridos = 0;
    tempoRestante = 90;
    
    player.x = 20;
    player.y = 15;
    
    minhocaAtiva = false;
    fungoAtivo = false;
    minhocaCooldown = 0;

    gerarSementesMundo();
    atualizarInterfaceUI();

    timerInterval = setInterval(() => {
        if (gameRunning) {
            tempoRestante--;
            if (tempoRestante <= 0) {
                finalizarJogo(false, "⏱️ O tempo de manejo acabou! O solo ficou compactado por falta de ação biológica.");
            }
            if (minhocaCooldown > 0) minhocaCooldown--;
            atualizarInterfaceUI();
        }
    }, 1000);

    gameLoopInterval = setInterval(cicloJogo, 100);
}

function cicloJogo() {
    if (!gameRunning) return;
    
    processarMovimentoJogador();
    
    inimigos.forEach(inimigo => {
        inimigo.mover();
        let dist = Math.hypot(inimigo.x - player.x, inimigo.y - player.y);
        if (dist < 0.8) {
            energiaVital -= 15;
            biodiversidade = Math.max(0, biodiversidade - 5);
            if (energiaVital <= 0) {
                finalizarJogo(false, "🔴 A colônia de Lumus sucumbiu à saturação química severa!");
            }
        }
    });

    // Desbloqueios por sucessão biológica baseada na biodiversidade
    if (!minhocaAtiva && biodiversidade >= 30) minhocaAtiva = true;
    if (!fungoAtivo && biodiversidade >= 60) fungoAtivo = true;

    desenharMundo();
}

function processarMovimentoJogador() {
    let dx = 0;
    let dy = 0;

    if (keys.ArrowUp || keys.w) dy = -1;
    if (keys.ArrowDown || keys.s) dy = 1;
    if (keys.ArrowLeft || keys.a) dx = -1;
    if (keys.ArrowRight || keys.d) dx = 1;

    if (dx !== 0 || dy !== 0) {
        let proxoX = player.x + dx;
        let proxiY = player.y + dy;

        if (proxoX >= 0 && proxoX < GRID_WIDTH && proxiY >= 0 && proxiY < GRID_HEIGHT) {
            player.x = proxoX;
            player.y = proxiY;
            verificarColisaoResiduos();
        }
        // Reseta o mapa de inputs para exigir clique individual por bloco (Movimento responsivo em Grid)
        ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].forEach(k => keys[k] = false);
    }
}

function verificarColisaoResiduos() {
    for (let i = residuos.length - 1; i >= 0; i--) {
        let r = residuos[i];
        if (r.x === player.x && r.y === player.y) {
            residuosDigeridos++;
            
            if (r.tipo === 'organico') {
                biodiversidade = Math.min(100, biodiversidade + 5);
                energiaVital = Math.min(100, energiaVital + 8);
            } else if (r.tipo === 'bioplastico') {
                biodiversidade = Math.min(100, biodiversidade + 1);
                energiaVital = Math.min(100, energiaVital + 2);
            } else if (r.tipo === 'plastico') {
                biodiversidade = Math.max(0, biodiversidade - 3);
                energiaVital = Math.max(0, energiaVital - 12);
            } else if (r.tipo === 'toxico') {
                biodiversidade = Math.max(0, biodiversidade - 10);
                energiaVital = Math.max(0, energiaVital - 25);
            }

            residuos.splice(i, 1);
            
            if (energiaVital <= 0) {
                finalizarJogo(false, "🔴 Lumus esgotou sua energia ao tentar processar compostos sintéticos nocivos.");
                return;
            }

            if (biodiversidade >= 100) {
                finalizarJogo(true, "🎉 Vitória! O solo foi totalmente recuperado e a biodiversidade está restabelecida!");
                return;
            }

            // Reposição contínua de matéria orgânica nativa
            if (residuos.length < 10) {
                let rx = Math.floor(Math.random() * GRID_WIDTH);
                let ry = Math.floor(Math.random() * GRID_HEIGHT);
                residuos.push(new Residuo(rx, ry, Math.random() > 0.4 ? 'organico' : 'bioplastico'));
            }
            
            atualizarInterfaceUI();
            break;
        }
    }
}

function usarPoderMinhoca() {
    if (!minhocaAtiva || minhocaCooldown > 0) return;

    // Cavar túnel: Teleporta Lumus instantaneamente para fugir dos agrotóxicos móveis
    player.x = Math.floor(Math.random() * GRID_WIDTH);
    player.y = Math.floor(Math.random() * GRID_HEIGHT);
    
    minhocaCooldown = 15; 
    atualizarInterfaceUI();
    verificarColisaoResiduos();
}

// ===== COMPONENTE GRÁFICO (RENDER DO CANVAS COM ASSETS) =====
function desenharMundo() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Renderiza o solo de fundo (bgsolo.jpg)
    ctx.drawImage(imagens.background, 0, 0, canvas.width, canvas.height);

    // 2. Renderiza todos os Resíduos ativos
    residuos.forEach(r => r.desenhar());

    // 3. Renderiza os indicadores bio (Minhoca e Fungo se desbloqueados na sucessão)
    if (minhocaAtiva) {
        ctx.drawImage(imagens.minhoca, (player.x - 1) * CELL_SIZE, player.y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
    if (fungoAtivo) {
        ctx.drawImage(imagens.fungo, (player.x + 1) * CELL_SIZE, player.y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }

    // 4. Renderiza as moléculas móveis de agrotóxicos
    inimigos.forEach(i => i.desenhar());

    // 5. Renderiza o protagonista Lumus (lumus.png)
    ctx.drawImage(imagens.lumus, player.x * CELL_SIZE, player.y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    
    // Filtro do modo acessível (Acionado via tecla N)
    if (modoNoturno) {
        ctx.fillStyle = "rgba(57, 255, 20, 0.08)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
}

// ===== ATUALIZAÇÃO DA INTERFACE DO USUÁRIO (DOM) =====
function atualizarInterfaceUI() {
    document.getElementById('barraBio').style.width = `${biodiversidade}%`;
    document.getElementById('textoBio').innerText = `${biodiversidade}%`;
    document.getElementById('valEnergia').innerText = energiaVital;
    document.getElementById('valTempo').innerText = `${tempoRestante}s`;
    document.getElementById('valDigeridos').innerText = residuosDigeridos;

    const cardMinhoca = document.getElementById('aliadoMinhoca');
    const cdM = document.getElementById('cdMinhoca');
    if (minhocaAtiva) {
        cardMinhoca.classList.remove('inativo');
        cardMinhoca.classList.add('ativo');
        cdM.innerText = minhocaCooldown > 0 ? `⏳ Recarga: ${minhocaCooldown}s` : "⚡ Pronta (Pressione Z)";
    }

    const cardFungo = document.getElementById('aliadoFungo');
    const cdF = document.getElementById('cdFungo');
    if (fungoAtivo) {
        cardFungo.classList.remove('inativo');
        cardFungo.classList.add('ativo');
        cdF.innerText = "🍄 Ativo (Bônus Passivo)";
    }
}

// ===== TELA DE FIM DE JOGO =====
function finalizarJogo(vitoria, motivo) {
    gameRunning = false;
    clearInterval(timerInterval);
    clearInterval(gameLoopInterval);

    const modal = document.getElementById('mensagemGameOver');
    const titulo = document.getElementById('msgTitulo');
    const texto = document.getElementById('msgTexto');

    if (vitoria) {
        titulo.innerText = "🌿 BIOMA TOTALMENTE RESTAURADO!";
        titulo.style.color = "#4caf50";
        texto.innerHTML = `${motivo}<br><br><strong>Manejo Sustentável Concluído com Sucesso:</strong><br>Elementos Processados: ${residuosDigeridos}<br>Biodiversidade Final: 100%`;
    } else {
        titulo.innerText = "⚠️ MANEJO INTERROMPIDO";
        titulo.style.color = "#f44336";
        texto.innerHTML = `${motivo}<br><br>Tente novamente equilibrar o uso da terra para preservar a vida microscópica no campo.`;
    }

    modal.style.display = "flex";
}

// ===== GESTÃO DOS EVENTOS DE CONTROLE =====
document.addEventListener('keydown', (e) => {
    const key = e.key;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(key)) {
        e.preventDefault();
        keys[key] = true;
    }
    if(key === 'z' || key === 'Z') {
        e.preventDefault();
        usarPoderMinhoca();
    }
    if(key === 'n' || key === 'N') {
        modoNoturno = !modoNoturno;
        document.body.classList.toggle('modo-noturno', modoNoturno);
    }
});

document.addEventListener('keyup', (e) => {
    const key = e.key;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(key)) {
        keys[key] = false;
    }
});

// Vinculação mecânica dos botões de inicialização rápida
document.getElementById('btnEntendido').addEventListener('click', iniciarJogo);
document.getElementById('btnReiniciar').addEventListener('click', iniciarJogo);
document.getElementById('btnReiniciarModal').addEventListener('click', iniciarJogo);