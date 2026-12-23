package io.github.halgazark.trilha.player;

import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.database.DatabaseUtils;
import android.database.sqlite.SQLiteDatabase;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Process;
import android.util.Log;

import java.io.File;
import java.util.List;

/**
 * Guarda a biblioteca de quando o celular fica quase cheio.
 *
 * Com menos de 2 GB livres (ou 10% do total, o que for menor), o WebView apaga, numa ronda de 30 em 30 minutos, os
 * dados dos sites sem a marca de permanentes. Aqui isso seria a Trilha inteira: músicas, playlists e curtidas. Num
 * navegador, quem pede a marca é a página (navigator.storage.persist); num WebView, esse pedido é sempre negado. Então
 * quem a põe é o app, no registro dele mesmo: a coluna persistent da tabela buckets, que o Chromium consulta antes de
 * apagar (storage/browser/quota/quota_database.cc).
 *
 * O registro só pode ser mexido com o WebView fechado, e só existe depois que uma página guarda alguma coisa. Por isso,
 * na primeira abertura, o Preparo o cria num processo à parte, que termina antes de a Trilha abrir.
 */
final class Cofre {
    /** Os dados da Trilha estão marcados: o WebView não os apaga para liberar espaço. */
    static boolean protegido;

    private static boolean aberto; // este processo já abriu um WebView: o registro é dele até o processo acabar
    private static boolean ocupado;
    private static Runnable depois;

    private Cofre() {
    }

    /** Chama depois quando o WebView pode abrir: na hora ou, só na primeira abertura do app, assim que o registro existir. */
    static void prepara(Context c, Runnable depois) {
        if (aberto) {
            depois.run();
            return;
        }
        Cofre.depois = depois;
        if (ocupado) return;
        ocupado = true;
        Context app = c.getApplicationContext();
        if (new File(app.getDataDir(), "app_webview").exists()) termina(app, 60);
        else new Fio(app).liga();
    }

    /** Liga o Preparo e espera o processo dele acabar, que é como ele diz que terminou. */
    private static final class Fio implements ServiceConnection, Runnable {
        private final Context app;
        private final Handler janela = new Handler(Looper.getMainLooper());
        private boolean foi;

        Fio(Context app) {
            this.app = app;
        }

        void liga() {
            janela.postDelayed(this, BuildConfig.ESPERA); // um celular muito lento, ou um WebView com problema: abre sem a marca
            if (!app.bindService(new Intent(app, Preparo.class), this, Context.BIND_AUTO_CREATE)) janela.post(this);
        }

        @Override public void onServiceConnected(ComponentName n, IBinder b) {
        }

        @Override public void onServiceDisconnected(ComponentName n) {
            run();
        }

        @Override public void run() {
            if (foi) return;
            foi = true;
            janela.removeCallbacks(this);
            app.unbindService(this);
            termina(app, 60);
        }
    }

    // Dois processos não podem usar o WebView ao mesmo tempo (o Android derruba o segundo): espera o do Preparo sumir.
    private static void termina(Context app, int vezes) {
        int outro = processo(app, app.getPackageName() + ":preparo");
        if (outro != 0 && vezes > 0) {
            Process.killProcess(outro);
            new Handler(Looper.getMainLooper()).postDelayed(() -> termina(app, vezes - 1), 50);
            return;
        }
        protegido = marca(new File(app.getDataDir(), "app_webview/Default/WebStorage/QuotaManager"));
        aberto = true;
        ocupado = false;
        Runnable r = depois;
        depois = null;
        r.run();
    }

    private static int processo(Context app, String nome) {
        List<ActivityManager.RunningAppProcessInfo> l = app.getSystemService(ActivityManager.class).getRunningAppProcesses();
        if (l != null) for (ActivityManager.RunningAppProcessInfo p : l) if (nome.equals(p.processName)) return p.pid;
        return 0;
    }

    /** Marca tudo o que está no registro. false: ainda não há registro, ou este WebView guarda isso de outro jeito. */
    static boolean marca(File registro) {
        if (!registro.isFile()) return false;
        // Sem as tabelas que o Android põe por conta própria (NO_LOCALIZED_COLLATORS) e, principalmente, sem apagar o
        // arquivo quando algo nele parece errado, que é o que o Android faria: sem o registro, o WebView recomeça do zero.
        int modo = SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.NO_LOCALIZED_COLLATORS;
        try (SQLiteDatabase b = SQLiteDatabase.openDatabase(registro.getPath(), null, modo, x -> { })) {
            if (DatabaseUtils.queryNumEntries(b, "buckets", "persistent = 0") > 0) b.execSQL("UPDATE buckets SET persistent = 1 WHERE persistent = 0");
            return DatabaseUtils.queryNumEntries(b, "buckets", "persistent = 1") > 0;
        } catch (RuntimeException e) {
            Log.w("Trilha", "o registro dos dados não aceitou a marca", e);
            return false;
        }
    }

    static void esquece() {
        protegido = aberto = ocupado = false;
        depois = null;
    }
}
