package io.github.halgazark.trilha.player;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;

/**
 * Deixa a música tocar com o app fora da tela: enquanto toca, o app fica em primeiro plano para o Android, com a
 * notificação de mídia da Trilha (o símbolo dela na barra de cima).
 */
public final class TocandoService extends Service {
    private static final String CANAL = "tocando";
    private static final int ID = 1;
    private static final String ACAO = "acao";
    private static final long SOLTA = 10 * 60 * 1000; // pausada por 10 min, a notificação já pode ser dispensada
    private static final long LIGACAO = 3 * 60 * 60 * 1000; // o máximo que uma ligação segura o app em primeiro plano
    private static final long OLHA = 30 * 1000; // de quanto em quanto tempo ele vê se a ligação acabou
    private static final long DORME = 30 * 1000; // depois de pausar, o processador fica acordado mais um pouco

    private static TocandoService viva;
    private static boolean aCaminho; // pedido ao Android, e ainda sem ter chegado ao primeiro plano
    private final Handler relogio = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock acordado;
    private boolean ouvindoFone;
    private boolean naFrente; // em primeiro plano para o Android
    private long parou; // quando a música parou

    // Fone desligado ou Bluetooth que caiu: pausa, para a música não sair pelo alto-falante.
    private final BroadcastReceiver fone = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            Midia.de(c).pede("pause", 0);
        }
    };

    static void atualiza(Context c) {
        Midia m = Midia.de(c);
        if (viva != null) viva.mostra();
        else if (m.tocando) {
            try {
                c.startForegroundService(new Intent(c, TocandoService.class));
                aCaminho = true;
            } catch (IllegalStateException e) {
                Log.w("Trilha", "sem primeiro plano agora", e); // o Android não deixou começar com o app fora da tela
            }
        }
    }

    // Um serviço ainda a caminho sai sozinho em onStartCommand: pará-lo antes de chegar ao primeiro plano derruba o app.
    static void encerra(Context c) {
        if (!aCaminho) c.stopService(new Intent(c, TocandoService.class));
    }

    @Override public void onCreate() {
        super.onCreate();
        viva = this;
        NotificationChannel canal = new NotificationChannel(CANAL, getString(R.string.canal), NotificationManager.IMPORTANCE_LOW);
        canal.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(canal);
        acordado = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Trilha:tocando");
        acordado.setReferenceCounted(false);
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        String acao = i == null ? null : i.getStringExtra(ACAO);
        aCaminho = false;
        if (acao == null) naFrente = true; // startForegroundService: o Android exige ir para a frente em seguida
        else if (!Midia.de(this).tem) {
            stopSelf(); // um botão da notificação que sobrou de quando o app foi encerrado: não há o que tocar
            return START_NOT_STICKY;
        } else Midia.de(this).pede(acao, 0);
        mostra();
        Midia m = Midia.de(this);
        if (!m.tem && !m.tocando) stopSelf(); // a música saiu enquanto o serviço estava a caminho
        return START_NOT_STICKY;
    }

    private void mostra() {
        Midia m = Midia.de(this);
        relogio.removeCallbacks(solta);
        relogio.removeCallbacks(dorme);
        Notification n = notificacao();
        if (m.tocando || naFrente) frente(n);
        else getSystemService(NotificationManager.class).notify(ID, n);
        if (m.tocando) {
            acordado.acquire(6 * 60 * 60 * 1000L);
            if (!ouvindoFone) {
                registerReceiver(fone, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
                ouvindoFone = true;
            }
        } else {
            // O fone continua vigiado: tirado durante uma ligação, a música não pode voltar pelo alto-falante.
            parou = SystemClock.elapsedRealtime();
            relogio.postDelayed(dorme, DORME);
            relogio.postDelayed(solta, SOLTA);
        }
    }

    private void frente(Notification n) {
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(ID, n);
            naFrente = true;
        } catch (IllegalStateException e) {
            Log.w("Trilha", "só a notificação", e); // o Android não deixou voltar para a frente com o app fora da tela
            naFrente = false;
            getSystemService(NotificationManager.class).notify(ID, n);
        }
    }

    private final Runnable dorme = () -> {
        if (acordado.isHeld()) acordado.release();
    };
    private final Runnable solta = this::solta;
    // Numa ligação a música volta sozinha no fim, mas só de um app em primeiro plano: enquanto ela dura, o app fica.
    private void solta() {
        boolean ligacao = getSystemService(AudioManager.class).getMode() != AudioManager.MODE_NORMAL;
        if (ligacao && SystemClock.elapsedRealtime() - parou < LIGACAO) {
            relogio.postDelayed(solta, OLHA);
            return;
        }
        surdo();
        stopForeground(STOP_FOREGROUND_DETACH);
        naFrente = false;
    }

    private void surdo() {
        if (ouvindoFone) unregisterReceiver(fone);
        ouvindoFone = false;
    }

    private Notification notificacao() {
        Midia m = Midia.de(this);
        PendingIntent abrir = PendingIntent.getActivity(this, 0,
                new Intent(this, TelaActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this, CANAL)
                .setSmallIcon(R.drawable.ic_trilha)
                .setLargeIcon(m.capa)
                .setContentTitle(m.titulo)
                .setContentText(m.artista)
                .setSubText(m.album)
                .setContentIntent(abrir)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setShowWhen(false)
                .setOngoing(m.tocando)
                .setColor(getColor(R.color.coral))
                .addAction(botao(R.drawable.ic_anterior, R.string.anterior, "previoustrack", 1))
                .addAction(m.tocando ? botao(R.drawable.ic_pausar, R.string.pausar, "pause", 2) : botao(R.drawable.ic_tocar, R.string.tocar, "play", 3))
                .addAction(botao(R.drawable.ic_proxima, R.string.proxima, "nexttrack", 4))
                .setStyle(new Notification.MediaStyle().setMediaSession(m.sessao.getSessionToken()).setShowActionsInCompactView(0, 1, 2))
                .build();
    }

    private Notification.Action botao(int icone, int nome, String acao, int codigo) {
        PendingIntent p = PendingIntent.getService(this, codigo, new Intent(this, TocandoService.class).putExtra(ACAO, acao),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Action.Builder(Icon.createWithResource(this, icone), getString(nome), p).build();
    }

    // O app foi tirado da lista de recentes: a página fecha, e a música com ela.
    @Override public void onTaskRemoved(Intent i) {
        Midia.de(this).fim();
        stopSelf();
    }

    @Override public void onDestroy() {
        relogio.removeCallbacksAndMessages(null);
        surdo();
        dorme.run();
        getSystemService(NotificationManager.class).cancel(ID);
        viva = null;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent i) {
        return null;
    }
}
