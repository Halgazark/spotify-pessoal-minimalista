// Para reproduzir uma queda no meio de uma música sem depender de UDP. O Playwright encaminha
// os dados em ordem entre duas páginas. O pareamento, o relay local e a gravação são os normais.
// CANAL_SIMULADO=1 permite usar o mesmo recurso nas suítes em ambientes sem UDP.
// Com a variável ausente, os testes de conexão continuam usando o WebRTC do navegador.
if (process.env.CANAL_SIMULADO === '1') console.log('Canal local simulado. O transporte WebRTC fica fora desta rodada.');
export function canalSimulado() {
  const paginas = new Map();
  return async (ctx) => {
    await ctx.exposeBinding('__canalLocal', async ({ page }, id, msg) => {
      if (!msg) return void paginas.set(id, page);
      const outro = paginas.get(id);
      if (outro && !outro.isClosed()) await outro.evaluate(([id, msg]) => window.__canais.get(id)?.receber(msg), [id, msg]);
    });
    await ctx.addInitScript(() => {
      const canais = window.__canais = new Map();
      window.RTCPeerConnection = class extends EventTarget {
        iceGatheringState = 'complete';
        id = crypto.randomUUID();
        fila = Promise.resolve();
        constructor() {
          super();
          canais.set(this.id, this);
          this.canal = Object.assign(new EventTarget(), {
            readyState: 'connecting',
            bufferedAmount: 0,
            send: (d) => this.enviar(typeof d === 'string' ? { texto: d } : { bytes: new Uint8Array(d).toBase64() }),
            close: () => this.close(),
          });
        }
        createDataChannel() { return this.canal; }
        // O relay local identifica as ofertas e respostas pelo tamanho para simular a perda
        // delas. O identificador sozinho é muito menor que uma descrição de sessão.
        // O app comprime a descrição antes do envio. Espaços repetidos desaparecem nessa etapa.
        descricao() { return this.id + ' ' + Array.from({ length: 16 }, () => crypto.randomUUID()).join(' '); }
        createOffer() { return { type: 'offer', sdp: this.descricao() }; }
        createAnswer() { return { type: 'answer', sdp: this.descricao() }; }
        getStats() { return new Map(); }
        async setLocalDescription(d) {
          this.localDescription = d;
          this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable';
          await window.__canalLocal(this.id);
        }
        setRemoteDescription(d) {
          this.destino = d.sdp.split(' ')[0];
          if (d.type === 'offer') {
            this.dispatchEvent(Object.assign(new Event('datachannel'), { channel: this.canal }));
          } else {
            this.signalingState = 'stable';
            this.enviar({ abrir: true });
            this.receber({ abrir: true });
          }
        }
        enviar(m) {
          this.fila = this.fila.then(() => window.__canalLocal(this.destino, m));
        }
        receber(m) {
          if (m.fim) return this.close();
          if (m.abrir) {
            this.iceConnectionState = 'connected';
            this.dispatchEvent(new Event('iceconnectionstatechange'));
            this.canal.readyState = 'open';
            this.canal.dispatchEvent(new Event('open'));
          } else {
            const data = m.texto ?? Uint8Array.fromBase64(m.bytes).buffer;
            this.canal.dispatchEvent(new MessageEvent('message', { data }));
          }
        }
        close() {
          if (!canais.delete(this.id)) return;
          this.canal.readyState = 'closed';
          this.canal.dispatchEvent(new Event('close'));
          this.enviar({ fim: true });
        }
      };
    });
  };
}
