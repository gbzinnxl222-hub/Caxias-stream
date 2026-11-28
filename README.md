# Caxias Stream

Aplicação web de salas privadas para compartilhamento de tela via WebRTC.

## Rodar localmente
Requer Node.js 18+:
```bash
npm install
npm start
```
Abra http://localhost:3000

## Publicar
Use uma hospedagem Node.js que suporte WebSocket. Build: `npm install`. Start: `npm start`. Configure HTTPS. Para redes restritivas, adicione servidor TURN. O modo direto atual é indicado para poucos espectadores.

## Transmitir pelo navegador
O botão “Transmitir minha tela” chama `getDisplayMedia()` diretamente durante o toque do usuário. Não exige aplicativo nativo quando o navegador e o sistema operacional oferecem essa API. A compatibilidade varia por navegador, versão e aparelho; em celulares Android, a API pode não estar disponível. O site precisa estar publicado em HTTPS (ou em localhost para testes).

Quem assiste pode entrar pelo navegador com o código da sala. A transmissão é via WebRTC e pode falhar em algumas redes sem um servidor TURN configurado.
