package io.github.halgazark.trilha.player;

import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.SystemClock;

/**
 * O que está tocando, como o Android o vê: a sessão de mídia (tela bloqueada, fone, relógio, carro) e os dados da
 * notificação. Quem toca é a página, no WebView; ela conta o que mudou (Ponte) e recebe daqui os botões apertados.
 */
final class Midia {
    interface Acoes {
        /** acao: play, pause, nexttrack, previoustrack ou seekto (com o tempo em segundos). */
        void acao(String acao, double tempo);
    }

    private static Midia unica;

    final MediaSession sessao;
    private final Context ctx;
    private Acoes acoes;
    private AudioFocusRequest pedido;
    boolean espera; // interrupção temporária, com a música pronta para voltar

    String titulo = "";
    String artista = "";
    String album = "";
    Bitmap capa;
    long duracao = -1;
    boolean tocando;
    boolean tem; // há uma música carregada

    static Midia de(Context c) {
        if (unica == null) unica = new Midia(c.getApplicationContext());
        return unica;
    }

    /** Só para os testes: cada um começa sem nada. */
    static void esquece() {
        if (unica != null) {
            unica.libera();
            unica.sessao.release();
        }
        unica = null;
    }

    private Midia(Context c) {
        ctx = c;
        sessao = new MediaSession(c, "Trilha");
        sessao.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { pede("play", 0); }
            @Override public void onPause() { pede("pause", 0); }
            @Override public void onStop() { pede("pause", 0); }
            @Override public void onSkipToNext() { pede("nexttrack", 0); }
            @Override public void onSkipToPrevious() { pede("previoustrack", 0); }
            @Override public void onSeekTo(long ms) { pede("seekto", ms / 1000.0); }
        });
    }

    void ouvir(Acoes a) {
        acoes = a;
    }

    void pede(String acao, double tempo) {
        if (acoes != null) acoes.acao(acao, tempo);
    }

    void faixa(String titulo, String artista, String album, Bitmap capa) {
        // A mesma música, agora com a capa (uma imagem grande demora a ficar pronta): refaz a notificação. Numa música
        // nova quem refaz é o estado, que a página manda em seguida.
        boolean soCapa = tem && titulo.equals(this.titulo) && artista.equals(this.artista) && album.equals(this.album);
        this.titulo = titulo;
        this.artista = artista;
        this.album = album;
        this.capa = capa;
        tem = !titulo.isEmpty();
        metadados();
        if (soCapa) TocandoService.atualiza(ctx);
    }

    private void metadados() {
        MediaMetadata.Builder b = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, titulo)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artista)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, album)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, duracao);
        if (capa != null) b.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, capa);
        sessao.setMetadata(b.build());
    }

    // Só a página que manda "espera" conhece as ações de foco. A antiga continua funcionando mesmo offline.
    void estado(boolean tocando, double pos, double dur, double vel, boolean comFoco, boolean espera) {
        boolean retomarPorContaPropria = this.espera && tocando && interrompida;
        this.espera = espera && !tocando;
        if (!comFoco || (!tocando && !this.espera) || retomarPorContaPropria) libera();
        long d = dur > 0 ? Math.round(dur * 1000) : -1;
        this.tocando = tocando;
        if (d != duracao) {
            duracao = d;
            metadados();
        }
        long botoes = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_STOP
                | (d > 0 ? PlaybackState.ACTION_SEEK_TO : 0);
        sessao.setPlaybackState(new PlaybackState.Builder()
                .setActions(botoes)
                .setState(tocando ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        Math.max(0, Math.round(pos * 1000)), tocando ? (float) vel : 0f, SystemClock.elapsedRealtime())
                .build());
        sessao.setActive(tem);
        TocandoService.atualiza(ctx);
        if (comFoco && tocando && pedido == null) solicita();
    }

    private boolean interrompida;
    private int geracao;

    private void solicita() {
        AudioManager audio = ctx.getSystemService(AudioManager.class);
        int atual = ++geracao;
        AudioManager.OnAudioFocusChangeListener ouvinte = new AudioManager.OnAudioFocusChangeListener() {
            @Override public void onAudioFocusChange(int foco) {
                // O Android pode entregar um aviso enfileirado depois de abandonar o pedido.
                if (pedido == null || atual != geracao) return;
                switch (foco) {
                    case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                        interrompida = true;
                        pede("interromper", 0);
                        break;
                    case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                        // Normalmente o Android já baixa o som sozinho e não manda este aviso.
                        if (!interrompida) pede("reduzir", 0);
                        break;
                    case AudioManager.AUDIOFOCUS_GAIN:
                        interrompida = false;
                        pede("devolver", 0);
                        break;
                    case AudioManager.AUDIOFOCUS_LOSS:
                        libera();
                        pede("perder", 0);
                        break;
                }
            }
        };
        pedido = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setOnAudioFocusChangeListener(ouvinte)
                .build();
        if (audio.requestAudioFocus(pedido) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            pedido = null;
            pede("perder", 0);
        }
    }

    private void libera() {
        AudioFocusRequest anterior = pedido;
        pedido = null;
        interrompida = false;
        if (anterior != null) ctx.getSystemService(AudioManager.class).abandonAudioFocusRequest(anterior);
    }

    void fim() {
        libera();
        espera = false;
        tem = false;
        tocando = false;
        sessao.setActive(false);
        ctx.stopService(new Intent(ctx, TocandoService.class));
    }
}
