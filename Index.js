const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const pino = require('pino');

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('session');
  const sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }) });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', (u) => {
    const { qr, connection } = u;
    if (qr) qrcode.generate(qr, { small: true });
    if (connection === 'open') console.log('RAJJHANA BOT ONLINE ✅');
  });
  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0];
    if (!m.message || m.key.fromMe) return;
    const text = m.message.conversation || m.message.extendedTextMessage?.text || '';
    const jid = m.key.remoteJid;
    if (text === '.menu') await sock.sendMessage(jid, { text: '🔥 RAJJHANA BOT MENU 🔥\n\n.menu - Ye Menu\n.ping - Bot Check\n.owner - Owner Info\n.rajjhana - Rajjhana Power' });
    if (text === '.ping') await sock.sendMessage(jid, { text: 'Pong! RAJJHANA BOT Online ✅' });
    if (text === '.owner') await sock.sendMessage(jid, { text: 'Mera Owner RAJJHANA se hai 👑🔥' });
    if (text === '.rajjhana') await sock.sendMessage(jid, { text: 'RAJJHANA ZINDABAD! 👑🔥\nFaisalabad ka King!' });
  });
}
start();
