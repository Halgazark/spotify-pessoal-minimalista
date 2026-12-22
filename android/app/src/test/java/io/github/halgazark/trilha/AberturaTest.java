package io.github.halgazark.trilha;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;
import static org.robolectric.Shadows.shadowOf;

import android.app.AlertDialog;
import android.app.Application;
import android.content.ComponentName;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.IBinder;
import android.os.Looper;

import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.ManageDataLauncherActivity;
import com.google.androidbrowserhelper.trusted.ShortcutTrampolineActivity;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowAlertDialog;
import org.robolectric.shadows.ShadowPackageManager;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.function.Supplier;

/**
 * A abertura do app, do toque no ícone até o pedido ao Chrome, num Android simulado (Robolectric),
 * com o manifesto e os recursos finais do app e um Chrome de mentira (ChromeFalso). Pega o erro do
 * APK 1.0, que fechava ao abrir: PacotesComoNoAndroid recusa ligar uma tela não declarada, como o
 * Android. Não substitui abrir o APK num celular: o Chrome de verdade, a confirmação do site e o
 * R8 (que só age no APK de release) ficam de fora. Ver android/LEIA-ME.md, "Testar a abertura".
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {29, 34, 37}, shadows = PacotesComoNoAndroid.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE) // desenha a abertura de verdade, para conferir a imagem
public class AberturaTest {
    private static final String CHROME = "com.android.chrome";
    private static final String SERVICO = "android.support.customtabs.action.CustomTabsService";
    private static final String ENDERECO = "https://halgazark.github.io/spotify-pessoal-minimalista/";
    private static final String COMO_TWA = "android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY";
    private static final String ABERTURA = "androidx.browser.trusted.EXTRA_SPLASH_SCREEN_PARAMS";

    private Application app;
    private ChromeFalso chrome;

    /** Um Chrome atual instalado, com o serviço de Custom Tabs que abre Trusted Web Activities. */
    @Before
    public void instalaOChrome() {
        app = RuntimeEnvironment.getApplication();
        ShadowPackageManager pacotes = shadowOf(app.getPackageManager());

        PackageInfo info = new PackageInfo();
        info.packageName = CHROME;
        info.versionName = "143.0.7499.192";
        info.versionCode = 749919233;
        info.setLongVersionCode(749919233L);
        info.applicationInfo = new ApplicationInfo();
        info.applicationInfo.packageName = CHROME;
        info.applicationInfo.enabled = true;
        Signature[] certificado = {new Signature("3082010a0282010100c0ffee")};
        info.signatures = certificado;
        SigningInfo assinatura = Shadow.newInstanceOf(SigningInfo.class);
        shadowOf(assinatura).setSignatures(certificado);
        info.signingInfo = assinatura;
        pacotes.installPackage(info);

        ComponentName servico = new ComponentName(CHROME,
                "org.chromium.chrome.browser.customtabs.CustomTabsConnectionService");
        pacotes.addServiceIfNotPresent(servico);
        IntentFilter filtro = new IntentFilter(SERVICO);
        filtro.addCategory("androidx.browser.trusted.category.TrustedWebActivities");
        filtro.addCategory("androidx.browser.trusted.category.TrustedWebActivitySplashScreensV1");
        filtro.addCategory("androidx.browser.trusted.category.LaunchSiteSettings");
        pacotes.addIntentFilterForService(servico, filtro);

        // Criado direto, sem o Robolectric.buildService: o Chrome não é uma peça do app, e o
        // buildService o registraria no app (e PacotesComoNoAndroid recusaria, com razão).
        chrome = new ChromeFalso();
        IBinder binder = chrome.onBind(new Intent(SERVICO));
        shadowOf(app).setComponentNameAndServiceForBindServiceForIntent(
                new Intent(SERVICO).setPackage(CHROME), servico, binder);
    }

    @Test
    public void oIconeAbreATrilhaNoChrome() throws Exception {
        Intent icone = new Intent(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER)
                .setClass(app, LauncherActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ActivityController<LauncherActivity> controle =
                Robolectric.buildActivity(LauncherActivity.class, icone);
        LauncherActivity tela = controle.get();
        shadowOf(tela).setIsTaskRoot(true); // aberta pelo ícone, a tela começa a tarefa: tem abertura
        try {
            controle.create().start().resume();
            Intent twa = espera(() -> shadowOf(tela).peekNextStartedActivity());

            assertEquals("abre no Chrome, e só nele", CHROME, twa.getPackage());
            assertEquals(Uri.parse(ENDERECO), twa.getData());
            assertTrue("como Trusted Web Activity", twa.getBooleanExtra(COMO_TWA, false));
            assertNotNull("com a abertura", twa.getBundleExtra(ABERTURA));
            assertTrue("a tela do app sai depois de chamar o Chrome", tela.isFinishing());

            // A imagem da abertura chegou ao Chrome pelo FileProvider do app (res/xml/arquivos.xml) e
            // é o ícone: um PNG com o quadrado coral de cantos redondos e a onda branca no meio.
            assertEquals(1, chrome.arquivos.size());
            Uri imagem = chrome.arquivos.get(0);
            assertEquals("io.github.halgazark.trilha.arquivos", imagem.getAuthority());
            assertEquals("/twa_splash/splash_image.png", imagem.getPath());
            File png = new File(app.getFilesDir(), "twa_splash/splash_image.png");
            assertTrue("a imagem da abertura foi gravada", png.isFile());
            assertTrue("em PNG", comecaComoPng(png));
            Bitmap desenho = BitmapFactory.decodeFile(png.getPath());
            assertNotNull("e abre como imagem", desenho);
            int lado = desenho.getWidth();
            assertEquals("quadrada", lado, desenho.getHeight());
            assertEquals("canto de fora do quadrado: transparente", 0, Color.alpha(desenho.getPixel(1, 1)));
            assertEquals("em cima, no meio: coral", 0xFFF2555A, desenho.getPixel(lado / 2, lado * 60 / 512));
            assertEquals("no centro: a onda branca", 0xFFFFFFFF, desenho.getPixel(lado / 2, lado / 2));

            // A biblioteca liga a tela de configurações do site e põe o atalho dela no ícone. Por isso
            // o manifesto precisa declarar a tela (sem ela, PacotesComoNoAndroid lança o erro do 1.0).
            ComponentName configuracoes = new ComponentName(app, ManageDataLauncherActivity.class);
            assertEquals(PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                    app.getPackageManager().getComponentEnabledSetting(configuracoes));
            boolean temAtalho = false;
            for (ShortcutInfo atalho : app.getSystemService(ShortcutManager.class).getDynamicShortcuts()) {
                temAtalho |= ManageDataLauncherActivity.SITE_SETTINGS_SHORTCUT_ID.equals(atalho.getId());
            }
            assertTrue("o atalho das configurações do site está no ícone", temAtalho);
        } finally {
            controle.pause().stop().destroy();
        }
    }

    @Test
    public void umAtalhoDoIconeAbreAPaginaDeleNoChrome() throws Exception {
        // Como o atalho "Buscar" de res/xml/atalhos.xml, com o app fechado.
        Uri busca = Uri.parse(ENDERECO + "#busca");
        Intent atalho = new Intent(Intent.ACTION_VIEW, busca)
                .setClass(app, ShortcutTrampolineActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ActivityController<ShortcutTrampolineActivity> controle =
                Robolectric.buildActivity(ShortcutTrampolineActivity.class, atalho);
        try {
            controle.create();
            Intent twa = espera(() -> shadowOf(app).peekNextStartedActivity());

            assertEquals(CHROME, twa.getPackage());
            assertEquals("abre direto na busca", busca, twa.getData());
            assertTrue(twa.getBooleanExtra(COMO_TWA, false));
            assertTrue("o atalho não fica aberto", controle.get().isFinishing());
        } finally {
            controle.destroy();
        }
    }

    private static boolean comecaComoPng(File arquivo) throws IOException {
        byte[] assinatura = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'};
        byte[] inicio = new byte[assinatura.length];
        try (InputStream entrada = new FileInputStream(arquivo)) {
            return entrada.read(inicio) == inicio.length && Arrays.equals(assinatura, inicio);
        }
    }

    @Test
    @Config(qualifiers = "pt-rBR")
    public void semOChromeOAppAvisaEmVezDeFechar() {
        // Celular sem o Chrome, ou com ele desativado: o serviço dele não existe para o app.
        shadowOf(app.getPackageManager()).deletePackage(CHROME);
        shadowOf(app).declareActionUnbindable(SERVICO);
        Intent icone = new Intent(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER)
                .setClass(app, LauncherActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ActivityController<LauncherActivity> controle =
                Robolectric.buildActivity(LauncherActivity.class, icone);
        LauncherActivity tela = controle.get();
        shadowOf(tela).setIsTaskRoot(true);
        try {
            controle.create().start().resume();
            shadowOf(Looper.getMainLooper()).idle();

            AlertDialog aviso = ShadowAlertDialog.getLatestAlertDialog();
            assertNotNull("mostra um aviso", aviso);
            assertTrue(aviso.isShowing());
            assertEquals("Este app está indisponível porque Chrome está bloqueado",
                    shadowOf(aviso).getMessage().toString());
            assertFalse("e espera a pessoa ler", tela.isFinishing());
            assertNull("sem abrir outro navegador", shadowOf(tela).peekNextStartedActivity());
        } finally {
            controle.pause().stop().destroy();
        }
    }

    /**
     * Roda a fila do Android até o app pedir uma tela ao Chrome. A abertura grava a imagem numa
     * thread à parte antes do pedido, por isso a espera em vez de uma rodada só.
     */
    private static Intent espera(Supplier<Intent> pedido) throws InterruptedException {
        for (int vez = 0; vez < 500; vez++) {
            shadowOf(Looper.getMainLooper()).idle();
            Intent intent = pedido.get();
            if (intent != null && CHROME.equals(intent.getPackage())) {
                return intent;
            }
            Thread.sleep(10);
        }
        fail("o app não chamou o Chrome em 5 segundos");
        return null;
    }
}
