const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const readline = require('readline');
const { exec } = require('child_process');
const fs = require('fs');
const yts = require('yt-search');
const config = require('./config');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const question = (text) => new Promise((resolve) => rl.question(text, resolve));

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('./session');
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' }))
        },
        browser: ['Ubuntu', 'Chrome', '20.0.04']
    });

    // Pairing Code System
    if (!sock.authState.creds.registered) {
        const phoneNumber = await question('Apna WhatsApp Number likhein (Country code ke saath, e.g. 92300xxxxxxx): ');
        const code = await sock.requestPairingCode(phoneNumber.trim());
        console.log(`\n========================================`);
        console.log(`Aap ka Pairing Code: ${code}`);
        console.log(`========================================\n`);
    }

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Connection band ho gaya, dobara connect ho raha hai...', shouldReconnect);
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log(`✅ ${config.botName} successfully connect ho gaya hai!`);
        }
    });

    // Messages Handle Karna
    sock.ev.on('messages.upsert', async ({ messages }) => {
        try {
            const m = messages[0];
            if (!m.message || m.key.fromMe) return;

            const from = m.key.remoteJid;
            const body = m.message.conversation || m.message.extendedTextMessage?.text || '';
            if (!body.startsWith(config.prefix)) return;

            const args = body.slice(config.prefix.length).trim().split(/ +/);
            const command = args.shift().toLowerCase();
            const text = args.join(' ');

            // 1. MENU COMMAND
            if (command === 'menu' || command === 'help') {
                const menuText = `🏴‍☠️ *${config.botName}* 🏴‍☠️\n` +
                    `👑 *Owner:* ${config.ownerName}\n\n` +
                    `📌 *Commands List:*\n` +
                    `1️⃣ *${config.prefix}menu* - Bot commands dekhne ke liye\n` +
                    `2️⃣ *${config.prefix}video* <naam> - Koi bhi video/drama download karne ke liye\n` +
                    `3️⃣ *${config.prefix}song* <naam> - Audio/MP3 song download karne ke liye\n` +
                    `4️⃣ *${config.prefix}owner* - Bot owner ki maloomat`;
                await sock.sendMessage(from, { text: menuText }, { quoted: m });
            }

            // 2. OWNER COMMAND
            else if (command === 'owner') {
                await sock.sendMessage(from, { text: `👑 *Bot Owner:* ${config.ownerName}\n📱 *Number:* wa.me/${config.ownerNumber}` }, { quoted: m });
            }

            // 3. VIDEO / DRAMA / MOVIE DOWNLOAD COMMAND
            else if (command === 'video' || command === 'drama' || command === 'movie') {
                if (!text) return sock.sendMessage(from, { text: `❌ Video ya drama ka naam likhein!\nMisal: *${config.prefix}video Ertugrul Episode 1*` }, { quoted: m });

                await sock.sendMessage(from, { text: `🔍 *"${text}"* search aur download ho rahi hai, thora intezar karein...` }, { quoted: m });

                const search = await yts(text);
                const video = search.videos[0];
                if (!video) return sock.sendMessage(from, { text: '❌ Koi video nahi mili.' }, { quoted: m });

                const fileName = `temp_${Date.now()}.mp4`;
                // yt-dlp se video download karna (best mp4 format up to 720p)
                const cmd = `yt-dlp -f "best[ext=mp4][height<=720]/best[ext=mp4]" -o "${fileName}" "${video.url}"`;

                exec(cmd, async (error) => {
                    if (error || !fs.existsSync(fileName)) {
                        return sock.sendMessage(from, { text: '❌ Video download karne mein masla aaya. Check karein ke server par yt-dlp aur ffmpeg install hain.' }, { quoted: m });
                    }

                    await sock.sendMessage(from, {
                        video: fs.readFileSync(fileName),
                        caption: `🎬 *Title:* ${video.title}\n⏱️ *Duration:* ${video.timestamp}\n🏴‍☠️ *By:* ${config.botName}`
                    }, { quoted: m });

                    fs.unlinkSync(fileName); // Bhejne ke baad server se file delete karna
                });
            }

            // 4. AUDIO / SONG DOWNLOAD COMMAND
            else if (command === 'song' || command === 'mp3') {
                if (!text) return sock.sendMessage(from, { text: `❌ Song ka naam likhein!\nMisal: *${config.prefix}song Pasoori*` }, { quoted: m });

                await sock.sendMessage(from, { text: `🎵 *"${text}"* download ho raha hai...` }, { quoted: m });

                const search = await yts(text);
                const video = search.videos[0];
                if (!video) return sock.sendMessage(from, { text: '❌ Song nahi mila.' }, { quoted: m });

                const fileName = `temp_${Date.now()}.mp3`;
                const cmd = `yt-dlp -x --audio-format mp3 -o "${fileName}" "${video.url}"`;

                exec(cmd, async (error) => {
                    if (error || !fs.existsSync(fileName)) {
                        return sock.sendMessage(from, { text: '❌ Audio download fail ho gaya.' }, { quoted: m });
                    }

                    await sock.sendMessage(from, {
                        audio: fs.readFileSync(fileName),
                        mimetype: 'audio/mp4'
                    }, { quoted: m });

                    fs.unlinkSync(fileName);
                });
            }

        } catch (err) {
            console.error('Error:', err);
        }
    });
}

startBot();
      
