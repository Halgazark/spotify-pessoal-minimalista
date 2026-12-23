package io.github.halgazark.trilha.player;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Looper;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsetsController;
import android.webkit.WebView;
import android.widget.FrameLayout;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;

import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.annotation.Config;
import org.xmlpull.v1.XmlPullParser;

import java.io.ByteArrayOutputStream;
import java.time.Duration;
import java.util.Collections;
import java.util.List;
import java.util.Random;

/**
 * O app que toca a música, num Android simulado (Robolectric), com uma página de mentira (PaginaFalsa) que manda as
 * mesmas mensagens de js/nativo.js: a notificação é a da Trilha, com o símbolo dela, e os botões chegam à página.
 * O que só um WebView de verdade mostra (a música tocando com a tela apagada, a sincronização) foi conferido num
 * emulador: android/LEIA-ME.md, "O app que toca a música".
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {26, 29, 34, 36}, shadows = {PaginaFalsa.class, PaginaFalsa.EmDia.class}, instrumentedPackages = "androidx.webkit")
public class PlayerTest {
    private static final String SITE = "https://halgazark.github.io/spotify-pessoal-minimalista/";
    private static final String LINK = SITE + "#parear=abcdefghijklmnopqrstuv";

    private Application app;
    private ActivityController<TelaActivity> tela;
    private ServiceController<TocandoService> servico;

    @Before public void prepara() {
        app = RuntimeEnvironment.getApplication();
    }

    @After public void limpa() {
        if (servico != null) servico.destroy();
        if (tela != null) tela.pause().stop().destroy();
        Midia.esquece();
    }

    /** Abre a janela e devolve o endereço que ela carregou. */
    private String abre(Intent i) {
        if (tela != null) tela.pause().stop().destroy();
        tela = Robolectric.buildActivity(TelaActivity.class, i.setClass(app, TelaActivity.class)).setup();
        FrameLayout raiz = (FrameLayout) ((FrameLayout) tela.get().findViewById(android.R.id.content)).getChildAt(0);
        return shadowOf((WebView) raiz.getChildAt(0)).getLastLoadedUrl();
    }

    private void faixa(boolean comCapa) {
        ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
        Bitmap.createBitmap(8, 8, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.JPEG, 90, jpeg);
        String capa = comCapa ? Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP) : "";
        PaginaFalsa.manda("{'t':'faixa','titulo':'Segunda','artista':'Coral de Vidro','album':'Alta Definição','capa':'" + capa + "'}");
    }

    private Notification toca() {
        return toca(true);
    }

    private Notification toca(boolean comCapa) {
        abre(new Intent(Intent.ACTION_MAIN));
        faixa(comCapa);
        PaginaFalsa.manda("{'t':'estado','tocando':true,'pos':3,'dur':200,'vel':1}");
        Intent pedido = shadowOf(app).getNextStartedService();
        assertNotNull("tocar não pediu o serviço", pedido);
        assertEquals(TocandoService.class.getName(), pedido.getComponent().getClassName());
        servico = Robolectric.buildService(TocandoService.class, pedido).create().startCommand(0, 1);
        Notification n = shadowOf(servico.get()).getLastForegroundNotification();
        assertNotNull("tocando, o app não ficou em primeiro plano", n);
        return n;
    }

    private Notification sobrou() {
        List<Notification> l = shadowOf(app.getSystemService(NotificationManager.class)).getAllNotifications();
        return l.isEmpty() ? null : l.get(0);
    }

    @Test public void aNotificacaoEDaTrilhaComOSimboloDela() {
        Notification n = toca();
        assertEquals("o símbolo da barra de cima", R.drawable.ic_trilha, n.getSmallIcon().getResId());
        assertEquals(app.getPackageName(), n.getSmallIcon().getResPackage());
        assertEquals("Segunda", n.extras.getString(Notification.EXTRA_TITLE));
        assertEquals("Coral de Vidro", n.extras.getString(Notification.EXTRA_TEXT));
        assertEquals("android.app.Notification$MediaStyle", n.extras.getString(Notification.EXTRA_TEMPLATE));
        assertNotNull("a capa", n.getLargeIcon());
        assertEquals(3, n.actions.length);
        assertEquals("Pausar", n.actions[1].title.toString());
        assertTrue((n.flags & Notification.FLAG_ONGOING_EVENT) != 0);
        assertTrue(Midia.de(app).sessao.isActive());
    }

    @Test public void aCapaQueDemoraEntraNaNotificacaoAssimQueChega() {
        assertNull(toca(false).getLargeIcon());
        faixa(true);
        assertNotNull("a notificação ficou sem a capa", shadowOf(servico.get()).getLastForegroundNotification().getLargeIcon());
    }

    @Test public void pausadaDizTocarEDepoisDeDezMinutosPodeSerDispensada() {
        toca();
        PaginaFalsa.manda("{'t':'estado','tocando':false,'pos':5,'dur':200,'vel':1}");
        Notification n = shadowOf(servico.get()).getLastForegroundNotification();
        assertEquals("Tocar", n.actions[1].title.toString());
        assertFalse((n.flags & Notification.FLAG_ONGOING_EVENT) != 0);
        assertFalse(shadowOf(servico.get()).isForegroundStopped());
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(11));
        assertTrue("continua em primeiro plano, segurando memória", shadowOf(servico.get()).isForegroundStopped());
        assertFalse("a notificação sumiu junto", shadowOf(servico.get()).getNotificationShouldRemoved());
        // Algo muda com o app fora da tela (o ponto da música): só a notificação é refeita.
        PaginaFalsa.manda("{'t':'estado','tocando':false,'pos':9,'dur':200,'vel':1}");
        assertTrue(shadowOf(servico.get()).isForegroundStopped());
    }

    @Test public void osBotoesChegamAPagina() throws Exception {
        Notification n = toca();
        for (Notification.Action a : n.actions) servico.get().onStartCommand(shadowOf(a.actionIntent).getSavedIntent(), 0, 2);
        app.sendBroadcast(new Intent(AudioManager.ACTION_AUDIO_BECOMING_NOISY)); // o fone saiu do lugar
        shadowOf(Looper.getMainLooper()).idle();
        String[] espera = {"previoustrack", "pause", "nexttrack", "pause"};
        assertEquals(espera.length, PaginaFalsa.recebidas.size());
        for (int i = 0; i < espera.length; i++) {
            JSONObject m = new JSONObject(PaginaFalsa.recebidas.get(i));
            assertEquals("acao", m.getString("t"));
            assertEquals(espera[i], m.getString("acao"));
        }
    }

    @Test public void umBotaoQueSobrouDeUmAppEncerradoNaoMostraNadaVazio() {
        servico = Robolectric.buildService(TocandoService.class, new Intent().putExtra("acao", "play")).create().startCommand(0, 1);
        assertTrue(shadowOf(servico.get()).isStoppedBySelf());
        assertNull(sobrou());
    }

    @Test public void semMusicaOuForaDosRecentesTudoPara() {
        toca();
        PaginaFalsa.manda("{'t':'nada'}");
        assertFalse(Midia.de(app).sessao.isActive());
        assertNotNull("o serviço devia parar", shadowOf(app).getNextStoppedService());
        servico.destroy();
        servico = null;
        toca();
        servico.get().onTaskRemoved(new Intent());
        assertFalse(Midia.de(app).sessao.isActive());
        assertTrue(shadowOf(servico.get()).isStoppedBySelf());
        servico.destroy();
        servico = null;
        assertNull(sobrou());
    }

    @Test public void aJanelaAbreOSiteOuOLinkPedido() {
        assertEquals(SITE, abre(new Intent(Intent.ACTION_MAIN)));
        assertEquals("só o site conversa com o app", Collections.singleton("https://halgazark.github.io"), PaginaFalsa.origens);
        assertEquals("o link do código, pela câmera do celular", LINK, abre(new Intent(Intent.ACTION_VIEW, Uri.parse(LINK))));
        assertEquals("um endereço de fora não entra no app", SITE, abre(new Intent(Intent.ACTION_VIEW, Uri.parse("https://exemplo.com/"))));
        assertEquals("nem um parecido", SITE, abre(new Intent(Intent.ACTION_VIEW, Uri.parse("https://halgazark.github.io.exemplo.com/spotify-pessoal-minimalista/"))));
    }

    @Test public void asBarrasDoAndroidSeguemACorDaPagina() {
        abre(new Intent(Intent.ACTION_MAIN));
        assertTrue("antes de a página dizer, vale o tema do celular (claro)", iconesEscuros());
        for (boolean escuro : new boolean[] {true, false, true}) { // o tema muda com o app aberto, e a janela é a mesma
            String cor = escuro ? "#0b0b0c" : "#ffffff";
            PaginaFalsa.manda("{'t':'cor','fundo':'" + cor + "','escuro':" + escuro + "}");
            assertEquals("ícones escuros só no fundo claro", !escuro, iconesEscuros());
            Drawable fundo = tela.get().getWindow().getDecorView().getBackground();
            assertEquals("atrás das barras", Color.parseColor(cor), ((ColorDrawable) fundo).getColor());
        }
        assertEquals(Color.TRANSPARENT, tela.get().getWindow().getStatusBarColor());
        assertEquals(Color.TRANSPARENT, tela.get().getWindow().getNavigationBarColor());
    }

    private boolean iconesEscuros() {
        View v = tela.get().getWindow().getDecorView();
        int topo = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        int baixo = View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int ha = v.getSystemUiVisibility();
        if (Build.VERSION.SDK_INT >= 30) {
            topo = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
            // 1 << 9: o próprio Android obriga ícones escuros embaixo quando o fundo da janela é claro (Android 15).
            baixo = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS | 1 << 9;
            ha = v.getWindowInsetsController().getSystemBarsAppearance();
        }
        assertEquals("as duas barras juntas", (ha & topo) != 0, (ha & baixo) != 0);
        return (ha & topo) != 0;
    }

    @Test public void voltarPerguntaAPagina() {
        toca();
        tela.get().onBackPressed();
        assertEquals(Collections.singletonList("{\"t\":\"voltar\"}"), PaginaFalsa.recebidas);
        assertFalse("o Voltar fechou o app, e a música com ele", tela.get().isFinishing());
    }

    @Test public void osAtalhosDoIconeAbremOApp() throws Exception {
        XmlPullParser x = app.getResources().getXml(R.xml.atalhos);
        String android = "http://schemas.android.com/apk/res/android";
        int n = 0;
        while (x.next() != XmlPullParser.END_DOCUMENT) {
            if (x.getEventType() != XmlPullParser.START_TAG || !"intent".equals(x.getName())) continue;
            n++;
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(x.getAttributeValue(android, "data")));
            assertEquals(app.getPackageName(), x.getAttributeValue(android, "targetPackage"));
            assertEquals(TelaActivity.class.getName(), x.getAttributeValue(android, "targetClass"));
            assertEquals(i.getDataString(), abre(i));
        }
        assertEquals(3, n);
    }

    @Test public void leOCodigoDoComputador() throws Exception {
        toca();
        int w = 800;
        int h = 600;
        BitMatrix codigo = new QRCodeWriter().encode(LINK, BarcodeFormat.QR_CODE, 260, 260);
        byte[] luz = new byte[w * h];
        Random acaso = new Random(7);
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++) {
                boolean dentro = x >= 300 && x < 560 && y >= 180 && y < 440;
                int v = !dentro ? 90 : codigo.get(x - 300, y - 180) ? 45 : 200; // uma tela, não papel branco
                luz[y * w + x] = (byte) (v + acaso.nextInt(30)); // o chuvisco da câmera
            }
        assertEquals(LINK, Leitor.le(luz, w, h));
        assertEquals("sem código no quadro", "", Leitor.le(new byte[w * h], w, h));
        assertEquals("quadro cortado", "", Leitor.le(new byte[10], w, h));
        PaginaFalsa.manda(new JSONObject().put("t", "qr").put("n", 4).put("w", w).put("h", h).put("luz", Base64.encodeToString(luz, Base64.NO_WRAP)).toString());
        for (int i = 0; i < 100 && PaginaFalsa.recebidas.isEmpty(); i++) {
            Thread.sleep(50);
            shadowOf(Looper.getMainLooper()).idle();
        }
        JSONObject r = new JSONObject(PaginaFalsa.recebidas.get(0));
        assertEquals(4, r.getInt("n"));
        assertEquals(LINK, r.getString("texto"));
    }
}
