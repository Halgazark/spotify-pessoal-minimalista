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

/** Só durante o recebimento. O canal de dados e os arquivos continuam no WebView. */
public final class RecebendoService extends Service {
    private static final String CANAL = "recebendo";
    private static final int ID = 2;
    private static final long PRAZO = 120000;
    private static RecebendoService vivo; // acessado só na thread da tela
    private final Handler relogio = new Handler(Looper.getMainLooper());
    private final Runnable semDados = this::fim;
    private PowerManager.WakeLock cpu;

    static void atualiza(Context c, boolean ativo) {
        Intent pedido = new Intent(c, RecebendoService.class);
        if (!ativo) {
            if (vivo != null) vivo.fim();
            else c.stopService(pedido);
        } else if (vivo != null) {
            vivo.renova();
        } else {
            try {
                c.startForegroundService(pedido);
            } catch (IllegalStateException | SecurityException e) {
                // O Android 12+ pode negar o início se a pessoa já trocou de app.
                Log.w("Trilha", "Recebendo sem o serviço em primeiro plano", e);
            }
        }
    }

    @Override public int onStartCommand(Intent pedido, int flags, int inicio) {
        NotificationChannel canal = new NotificationChannel(CANAL, getString(R.string.recebendo), NotificationManager.IMPORTANCE_LOW);
        canal.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(canal);
        PendingIntent abrir = PendingIntent.getActivity(this, ID, new Intent(this, TelaActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder aviso = new Notification.Builder(this, CANAL)
                .setSmallIcon(R.drawable.ic_trilha)
                .setContentTitle(getString(R.string.recebendo))
                .setContentText(getString(R.string.acompanhar))
                .setContentIntent(abrir)
                .setCategory(Notification.CATEGORY_PROGRESS)
                .setOnlyAlertOnce(true)
                .setOngoing(true);
        if (Build.VERSION.SDK_INT >= 31) aviso.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, aviso.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(ID, aviso.build());
            vivo = this;
            renova();
        } catch (IllegalStateException | SecurityException e) {
            Log.w("Trilha", "O sistema recusou o serviço de recebimento", e);
            fim();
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

    @Override public void onTimeout(int inicio, int tipo) { fim(); }
    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onDestroy() {
        libera();
        super.onDestroy();
    }
}
