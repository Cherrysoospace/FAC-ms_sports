// Prueba manual del chat en tiempo real (HU-GH-01): conecta dos usuarios al
// socket /chat, inicia (o continúa) su conversación y manda un mensaje de A a B.
//
// Uso (PowerShell):
//   $env:TOKEN_A="<jwt del usuario A>"; $env:TOKEN_B="<jwt del usuario B>"
//   $env:EMAIL_B="<correo del hincha o jugador B>"
//   node scripts/chat-smoke.mjs
//
// No agrega dependencias a ms-sports: toma `socket.io-client` del repo de las
// vistas (VISTAS_DIR, por defecto ../../FAC-gestionDeportiva-vistas).
import { createRequire } from 'node:module';
import path from 'node:path';

const API = process.env.API_URL ?? 'http://localhost:3001';
const PREFIX = '/gestion-deportiva';
const { TOKEN_A, TOKEN_B, EMAIL_B } = process.env;
const vistasDir = path.resolve(
  process.env.VISTAS_DIR ?? '../../FAC-gestionDeportiva-vistas',
);

if (!TOKEN_A || !TOKEN_B || !EMAIL_B) {
  console.error('Faltan TOKEN_A, TOKEN_B o EMAIL_B');
  process.exit(1);
}

const require = createRequire(path.join(vistasDir, 'package.json'));
const { io } = require('socket.io-client');

const connect = (name, token) =>
  new Promise((resolve, reject) => {
    const socket = io(`${API}/chat`, { auth: { token }, transports: ['websocket'] });
    socket.on('auth_error', (e) => reject(new Error(`${name}: ${e.message}`)));
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (e) => reject(new Error(`${name}: ${e.message}`)));
    for (const event of ['message_received', 'messages_read', 'presence_changed']) {
      socket.on(event, (payload) => console.log(`[${name}] ${event}`, payload));
    }
  });

const response = await fetch(`${API}${PREFIX}/me/conversations`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${TOKEN_A}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ recipientEmail: EMAIL_B }),
});
const conversation = await response.json();
if (!response.ok) {
  console.error('No se pudo iniciar la conversación:', conversation);
  process.exit(1);
}
console.log(`Conversación ${conversation.id} (nueva: ${conversation.created})`);

const a = await connect('A', TOKEN_A);
const b = await connect('B', TOKEN_B);

const ack = await a.emitWithAck('send_message', {
  conversationId: conversation.id,
  content: `Hola desde el script (${new Date().toLocaleTimeString()})`,
});
console.log('[A] ack send_message', ack);

const read = await b.emitWithAck('mark_read', { conversationId: conversation.id });
console.log('[B] ack mark_read', read);

setTimeout(() => {
  a.close();
  b.close();
}, 1000);
