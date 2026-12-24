// Para reproduzir uma queda no meio de uma música sem depender de UDP. O Playwright encaminha
// os dados em ordem entre duas páginas. O pareamento, o relay local e a gravação são os normais.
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
        createOffer() { return { type: 'offer', sdp: this.id }; }
        createAnswer() { return { type: 'answer', sdp: this.id }; }
        getStats() { return new Map(); }
        async setLocalDescription(d) {
          this.localDescription = d;
          this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable';
          await window.__canalLocal(this.id);
        }
        setRemoteDescription(d) {
          this.destino = d.sdp;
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
