package io.github.halgazark.trilha.player;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

/** Só enquanto músicas passam de um aparelho para o outro, nos dois sentidos. O canal de dados e os arquivos continuam no WebView. */
public final class RecebendoService extends Service {
    private static final String CANAL = "recebendo";
    private static final int ID = 2;
    private static final long PRAZO = 120000;
    private static RecebendoService vivo; // acessado só na thread da tela
    private static boolean pedido; // a transferência ainda está em andamento
    private static boolean envia; // este aparelho manda; senão, recebe
    private static int passaram, total;
    private static Runnable aoFim; // o serviço acabou sem a página pedir
    private final Handler relogio = new Handler(Looper.getMainLooper());
    private final Runnable semDados = this::acabou;
    private PowerManager.WakeLock cpu;

    static void atualiza(Context c, boolean ativo, boolean mandando, int n, int de, Runnable fim) {
        boolean mudou = mandando != envia || n != passaram || de != total;
        pedido = ativo;
        envia = mandando;
        passaram = n;
        total = de;
        aoFim = ativo ? fim : null;
        if (vivo != null) {
            if (ativo) {
                vivo.renova();
                if (mudou) vivo.getSystemService(NotificationManager.class).notify(ID, vivo.aviso());
            } else vivo.fim();
        } else if (ativo) {
            try {
                c.startForegroundService(new Intent(c, RecebendoService.class));
            } catch (IllegalStateException | SecurityException e) {
                // O Android 12+ pode negar o início se a pessoa já trocou de app.
                Log.w("Trilha", "Transferindo sem o serviço em primeiro plano", e);
            }
        }
        // Parou com o serviço ainda a caminho: ele sai sozinho em onStartCommand. Pará-lo antes disso derruba o app, porque o
        // Android exige que um serviço pedido com startForegroundService chegue ao primeiro plano.
    }

    private Notification aviso() {
        PendingIntent abrir = PendingIntent.getActivity(this, ID, new Intent(this, TelaActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder aviso = new Notification.Builder(this, CANAL)
                .setSmallIcon(R.drawable.ic_trilha)
                .setContentTitle(getString(envia ? R.string.enviando : R.string.recebendo))
                .setContentText(total > 0 ? getString(R.string.andamento, passaram, total) : getString(R.string.acompanhar))
                .setContentIntent(abrir)
                .setCategory(Notification.CATEGORY_PROGRESS)
                .setOnlyAlertOnce(true)
                .setOngoing(true);
        if (total > 0) aviso.setProgress(total, passaram, false);
        if (Build.VERSION.SDK_INT >= 31) aviso.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return aviso.build();
    }

    @Override public int onStartCommand(Intent i, int flags, int inicio) {
        NotificationChannel canal = new NotificationChannel(CANAL, getString(R.string.transferencia), NotificationManager.IMPORTANCE_LOW);
        canal.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(canal);
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, aviso(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(ID, aviso());
            vivo = this;
            if (pedido) renova();
            else fim();
        } catch (IllegalStateException | SecurityException e) {
            Log.w("Trilha", "O sistema recusou o serviço da transferência", e);
            acabou();
        }
        return START_NOT_STICKY;
    }

    private void renova() {
        if (cpu == null) {
            cpu = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Trilha:recebendo");
            cpu.setReferenceCounted(false);
        }
        cpu.acquire(PRAZO);
        relogio.removeCallbacks(semDados);
        relogio.postDelayed(semDados, PRAZO);
    }

    private void libera() {
        if (vivo == this) vivo = null;
        relogio.removeCallbacks(semDados);
        if (cpu != null && cpu.isHeld()) cpu.release();
    }

    private void fim() {
        libera();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    // Sem a página pedir: ficou sem notícias dela, ou o Android chegou ao limite de tempo do serviço.
    private void acabou() {
        fim();
        if (aoFim != null) aoFim.run();
    }

    @Override public void onTimeout(int inicio, int tipo) { acabou(); }
    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onDestroy() {
        libera();
        super.onDestroy();
    }
}
