const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const qrcode = require('qrcode-terminal');

const userState = new Map();
const MEU_NUMERO = '5584994504989@c.us'; // <-- COLOCA SEU NUMERO COM DDD + 55

const MENU = `📱 *BEM-VINDO A TELARES PLAY* 📱

Escolha:
1 - Planos
2 - Suporte
3 - Ativar
0 - Atendente

Digite a opção 👇`;

const PLANOS = `📺 *PLANOS*

1 - Mensal R$ 25,00
2 - Trimestral R$ 65,00
3 - Semestral R$ 120,00
4 - Anual R$ 200,00

Digite *0* para falar com atendente`;

const DETALHES = {
    '1': `✅ *PLANO MENSAL R$ 25,00*

Validade: 30 dias

Digite *0* para falar com atendente`,
    '2': `✅ *PLANO TRIMESTRAL R$ 65,00*

Validade: 90 dias

Digite *0* para falar com atendente`,
    '3': `✅ *PLANO SEMESTRAL R$ 120,00*

Validade: 180 dias

Digite *0* para falar com atendente`,
    '4': `✅ *PLANO ANUAL R$ 200,00*

Validade: 365 dias

Digite *0* para falar com atendente`
};

const SUPORTE = `🛠️ *SUPORTE*

Descreva seu problema que um atendente vai te responder em breve.
Digite *0* para falar com atendente`;

const ATIVAR = `Perfeito! Para ativar me diga:

1️⃣ *TV*
2️⃣ *Celular/Tablet*
3️⃣ *Marca da TV*

Digite o número da opção:`;

const ATENDENTE = `👨‍💻 *ATENDIMENTO TELARES PLAY*

Recebemos sua solicitação! ✅

Um de nossos atendentes está verificando sua conversa e em instantes será a sua vez de ser atendido.

Por favor aguarde na linha. Obrigado pela paciência! 💙`;

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    const sock = makeWASocket({
        auth: state,
        browser: Browsers.ubuntu('Chrome')
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) {
            console.log('Escaneia esse QR Code abaixo:');
            qrcode.generate(qr, { small: true });
        }
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error)?.output?.statusCode!== DisconnectReason.loggedOut;
            console.log('Conexão fechada. Reconectando...', shouldReconnect);
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log('Bot Telares Play Conectado! ✅');
        }
    });

    sock.ev.on('messages.upsert', async m => {
        const msg = m.messages[0];
        if (!msg.message || msg.key.fromMe) return;

        const from = msg.key.remoteJid;
        const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();
        let estado = userState.get(from) || 'menu';

        // SE ESTÁ RESPONDENDO DISPOSITIVO
        if (estado === 'aguardando_dispositivo') {
            userState.set(from, { etapa: 'aguardando_marca', dispositivo: text });
            await sock.sendMessage(from, { text: `Anotado: ${text}\n\nAgora me diga a marca da sua TV. Ex: Samsung, LG, TCL` });
            return;
        }

        // SE ESTÁ RESPONDENDO MARCA
        if (estado.etapa === 'aguardando_marca') {
            await sock.sendMessage(from, { text: `✅ Pedido de Ativação recebido!\n\nDispositivo: ${estado.dispositivo}\nMarca: ${text}\n\nUm atendente vai entrar em contato em breve.` });
            const nomeCliente = from.split('@')[0];
            await sock.sendMessage(MEU_NUMERO, { text: `🚨 *NOVA ATIVAÇÃO* 🚨\n\nCliente: ${nomeCliente}\nDispositivo: ${estado.dispositivo}\nMarca: ${text}` });
            userState.set(from, 'menu');
            return;
        }

        // O ZERO CHAMA ATENDENTE DE QUALQUER LUGAR
        if (text === '0') {
            userState.set(from, 'atendente');
            await sock.sendMessage(from, { text: ATENDENTE });
            const nomeCliente = from.split('@')[0];
            await sock.sendMessage(MEU_NUMERO, { text: `🚨 *NOVO ATENDIMENTO* 🚨\n\nCliente: ${nomeCliente}` });
            return;
        }

        // SE ESTÁ NA FILA DO ATENDENTE
        if (estado === 'atendente') {
            await sock.sendMessage(from, { text: '⏳ Aguarde, um atendente já foi notificado.' });
            return;
        }

        // MENU PRINCIPAL
        if (estado === 'menu') {
            if (['oi','ola','olá','menu','start'].includes(text.toLowerCase())) {
                await sock.sendMessage(from, { text: MENU });
            }
            else if (text === '1') {
                userState.set(from, 'planos');
                await sock.sendMessage(from, { text: PLANOS });
            }
            else if (text === '2') {
                await sock.sendMessage(from, { text: SUPORTE });
            }
            else if (text === '3') {
                userState.set(from, 'aguardando_dispositivo');
                await sock.sendMessage(from, { text: ATIVAR });
            }
            else {
                await sock.sendMessage(from, { text: MENU });
            }
        }

        // LISTA DE PLANOS
        else if (estado === 'planos') {
            if (['1','2','3','4'].includes(text)) {
                userState.set(from, 'detalhe_plano');
                await sock.sendMessage(from, { text: DETALHES[text] });
            }
            else {
                await sock.sendMessage(from, { text: 'Digite de 1 a 4 ou *0* para falar com atendente' });
            }
        }

        // DETALHE DO PLANO
        else if (estado === 'detalhe_plano') {
            await sock.sendMessage(from, { text: 'Digite *0* para falar com atendente' });
        }
    });
}

startBot();
