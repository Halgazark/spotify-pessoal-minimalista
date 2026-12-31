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
import android.content.ServiceConnection;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Looper;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceResponse;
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
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Duration;
import java.util.Arrays;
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
        assertTrue(registro().getParentFile().mkdirs()); // um app já usado: o WebView abre na hora
    }

    @After public void limpa() {
        if (servico != null) servico.destroy();
        if (tela != null) tela.pause().stop().destroy();
        Midia.esquece();
        Cofre.esquece();
        PaginaFalsa.antiga = false;
    }

    /** Abre a janela e devolve o endereço que ela carregou. */
    private String abre(Intent i) {
        if (tela != null) tela.pause().stop().destroy();
        tela = Robolectric.buildActivity(TelaActivity.class, i.setClass(app, TelaActivity.class)).setup();
        return shadowOf(pagina()).getLastLoadedUrl();
    }

    /** O WebView da janela; null enquanto a primeira abertura se prepara. */
    private WebView pagina() {
        FrameLayout raiz = (FrameLayout) ((FrameLayout) tela.get().findViewById(android.R.id.content)).getChildAt(0);
        return (WebView) raiz.getChildAt(0);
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

    private ServiceController<RecebendoService> recebe() {
        abre(new Intent());
        PaginaFalsa.manda("{'t':'recebendo','ativo':true}");
        Intent i = shadowOf(app).getNextStartedService();
        assertNotNull(i);
        assertEquals(RecebendoService.class.getName(), i.getComponent().getClassName());
        return Robolectric.buildService(RecebendoService.class, i).create().startCommand(0, 1);
    }

    @Test public void recebeMesmoSemTocarAteParar() {
        ServiceController<RecebendoService> c = recebe();
        try {
            Notification n = shadowOf(c.get()).getLastForegroundNotification();
            assertEquals("Recebendo músicas", n.extras.getString(Notification.EXTRA_TITLE));
            assertNotNull(n.contentIntent);
            assertTrue((n.flags & Notification.FLAG_ONGOING_EVENT) != 0);
            tela.pause().stop();
            assertFalse(shadowOf(c.get()).isStoppedBySelf());
            PaginaFalsa.manda("{'t':'recebendo','ativo':false}");
            assertTrue(shadowOf(c.get()).isStoppedBySelf());
            tela.restart().start().resume();
        } finally {
            c.destroy();
        }
    }

    // O Android congela uma página escondida em minutos, com serviço ou sem: com músicas passando, ela não sabe que saiu da tela.
    @Test public void aPaginaNaoCongelaEnquantoMusicasPassam() {
        ServiceController<RecebendoService> c = recebe();
        try {
            Pagina p = (Pagina) pagina();
            assertEquals(View.VISIBLE, p.conta(View.GONE));
            PaginaFalsa.manda("{'t':'recebendo','ativo':false}");
            assertEquals("terminou", View.GONE, p.conta(View.GONE));
            assertEquals(View.VISIBLE, p.conta(View.VISIBLE));
        } finally {
            c.destroy();
        }
        c = recebe();
        try {
            Pagina p = (Pagina) pagina();
            assertEquals(View.VISIBLE, p.conta(View.INVISIBLE));
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(121));
            assertTrue(shadowOf(c.get()).isStoppedBySelf());
            assertEquals("ficou sem notícias da página", View.INVISIBLE, p.conta(View.INVISIBLE));
        } finally {
            c.destroy();
        }
    }

    @Test public void oAvisoDizSeOCelularRecebeOuEnviaEQuantas() {
        ServiceController<RecebendoService> c = recebe();
        try {
            PaginaFalsa.manda("{'t':'recebendo','ativo':true,'envia':true,'n':12,'total':200}");
            Notification n = shadowOf(app.getSystemService(android.app.NotificationManager.class)).getNotification(2);
            assertEquals("Enviando músicas", n.extras.getString(Notification.EXTRA_TITLE));
            assertEquals("12 de 200", n.extras.getString(Notification.EXTRA_TEXT));
            assertEquals(200, n.extras.getInt(Notification.EXTRA_PROGRESS_MAX));
            PaginaFalsa.manda("{'t':'recebendo','ativo':true}"); // um site antigo não conta
            n = shadowOf(app.getSystemService(android.app.NotificationManager.class)).getNotification(2);
            assertEquals("Recebendo músicas", n.extras.getString(Notification.EXTRA_TITLE));
        } finally {
            c.destroy();
        }
    }

    @Test public void oServicoEsperaDadosMasNaoFicaParaSempre() {
        ServiceController<RecebendoService> c = recebe();
        try {
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(90));
            PaginaFalsa.manda("{'t':'recebendo','ativo':true}");
            assertNull(shadowOf(app).getNextStartedService());
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(90));
            assertFalse(shadowOf(c.get()).isStoppedBySelf());
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(31));
            assertTrue(shadowOf(c.get()).isStoppedBySelf());
        } finally {
            c.destroy();
        }
    }

    @Test public void oLimiteDoSistemaEAFaltaDaPaginaEncerramORecebimento() {
        ServiceController<RecebendoService> c = recebe();
        try {
            if (Build.VERSION.SDK_INT >= 35) c.get().onTimeout(1, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else tela.get().passando(false, false, 0, 0);
            assertTrue(shadowOf(c.get()).isStoppedBySelf());
        } finally {
            c.destroy();
        }
        c = recebe();
        try {
            tela.pause().stop().destroy();
            tela = null;
            assertTrue(shadowOf(c.get()).isStoppedBySelf());
        } finally {
            c.destroy();
        }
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

    // Uma ligação de meia hora: fora do primeiro plano, o Android não deixaria a música voltar.
    @Test public void numaLigacaoLongaOAppContinuaEmPrimeiroPlano() {
        toca();
        AudioManager audio = app.getSystemService(AudioManager.class);
        audio.setMode(AudioManager.MODE_IN_CALL);
        PaginaFalsa.manda("{'t':'estado','tocando':false,'pos':3}");
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(30));
        assertFalse(shadowOf(servico.get()).isForegroundStopped());
        audio.setMode(AudioManager.MODE_NORMAL); // acabou, e a música não voltou (a pessoa tinha pausado)
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(1));
        assertTrue(shadowOf(servico.get()).isForegroundStopped());
    }

    @Test public void umaLigacaoEsquecidaNaoSeguraOAppParaSempre() {
        toca();
        app.getSystemService(AudioManager.class).setMode(AudioManager.MODE_IN_COMMUNICATION);
        PaginaFalsa.manda("{'t':'estado','tocando':false,'pos':3}");
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(170));
        assertFalse(shadowOf(servico.get()).isForegroundStopped());
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(15));
        assertTrue(shadowOf(servico.get()).isForegroundStopped());
    }

    // O Android derruba o app que para um serviço antes de ele chegar ao primeiro plano (startForegroundService).
    @Test public void pararComOServicoAindaACaminhoNaoOPara() {
        abre(new Intent(Intent.ACTION_MAIN));
        faixa(false);
        PaginaFalsa.manda("{'t':'estado','tocando':true,'pos':0,'dur':200,'vel':1}");
        Intent tocando = shadowOf(app).getNextStartedService();
        PaginaFalsa.manda("{'t':'nada'}");
        assertNull("parou o que ainda não tinha começado", shadowOf(app).getNextStoppedService());
        servico = Robolectric.buildService(TocandoService.class, tocando).create().startCommand(0, 1);
        assertNotNull("chegou ao primeiro plano", shadowOf(servico.get()).getLastForegroundNotification());
        assertTrue("e saiu", shadowOf(servico.get()).isStoppedBySelf());
        PaginaFalsa.manda("{'t':'recebendo','ativo':true}");
        Intent recebendo = shadowOf(app).getNextStartedService();
        PaginaFalsa.manda("{'t':'recebendo','ativo':false}");
        assertNull(shadowOf(app).getNextStoppedService());
        ServiceController<RecebendoService> c = Robolectric.buildService(RecebendoService.class, recebendo).create().startCommand(0, 1);
        try {
            assertTrue("chegou ao primeiro plano e saiu dele", shadowOf(c.get()).isForegroundStopped());
            assertTrue(shadowOf(c.get()).isStoppedBySelf());
        } finally {
            c.destroy();
        }
    }

    // O WebView já pede o som ao Android pela música que toca nele. Um segundo pedido, do app, tira o som do primeiro, e a
    // música para logo depois de começar. "espera" vem das Trilhas 1.9.18 a 2.0, que esperavam esse pedido.
    @Test public void oAppNuncaPedeOSomQuemPedeEOWebView() {
        toca();
        PaginaFalsa.manda("{'t':'estado','tocando':true,'espera':false,'pos':3}");
        PaginaFalsa.manda("{'t':'estado','tocando':false,'espera':true,'pos':3}");
        PaginaFalsa.manda("{'t':'estado','tocando':true,'espera':false,'pos':3}");
        assertNull(shadowOf(app.getSystemService(AudioManager.class)).getLastAudioFocusRequest());
        assertTrue("mandou algo à página", PaginaFalsa.recebidas.isEmpty());
        assertFalse("a página ligaria o lado dela do pedido", Arrays.asList("2.3", "2.4").contains(BuildConfig.PONTE));
    }

    // A música parou para uma ligação e voltaria sozinha: sem o fone, ela não pode voltar pelo alto-falante.
    @Test public void tirarOFoneComAMusicaParadaTambemAvisaAPagina() throws Exception {
        toca();
        PaginaFalsa.manda("{'t':'estado','tocando':false,'pos':3}");
        app.sendBroadcast(new Intent(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals("pause", new JSONObject(PaginaFalsa.recebidas.get(0)).getString("acao"));
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(11)); // pausada de vez: ninguém mais vigia o fone
        app.sendBroadcast(new Intent(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals(1, PaginaFalsa.recebidas.size());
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
        assertEquals("nem outra pasta que só começa igual", SITE, abre(new Intent(Intent.ACTION_VIEW, Uri.parse("https://halgazark.github.io/spotify-pessoal-minimalista-velho/"))));
        String semBarra = SITE.substring(0, SITE.length() - 1);
        assertEquals("a pasta sem a barra é a Trilha", semBarra, abre(new Intent(Intent.ACTION_VIEW, Uri.parse(semBarra))));
    }

    // O nome do navegador vai junto em todo pedido à internet: ele não pode dizer que app é este.
    @Test public void aPaginaSabeOQueOAppFazSemOsPedidosDizeremQualAppE() {
        String ponte = "window.trilhaPonte='" + BuildConfig.PONTE + "'";
        abre(new Intent(Intent.ACTION_MAIN));
        assertTrue(PaginaFalsa.antesDaPagina.contains(ponte));
        assertFalse(pagina().getSettings().getUserAgentString().contains("Trilha"));
        PaginaFalsa.antiga = true; // sem outro jeito de contar
        abre(new Intent(Intent.ACTION_MAIN));
        assertTrue(PaginaFalsa.antesDaPagina.isEmpty());
        assertTrue(pagina().getSettings().getUserAgentString().endsWith(" TrilhaAndroid/" + BuildConfig.PONTE));
    }

    @Test public void umaMensagemEstragadaNaoFechaOApp() {
        abre(new Intent(Intent.ACTION_MAIN));
        PaginaFalsa.manda("{'t':'cor','fundo':'azul-céu','escuro':true}");
        PaginaFalsa.manda("{'t':'qr','n':1,'w':2,'h':2,'luz':'a'}"); // um base64 pela metade
        PaginaFalsa.manda("{'t':'cor'}");
        PaginaFalsa.manda("{'t':'cor','fundo':'#ffffff','escuro':false}"); // e a seguinte vale
        assertEquals(Color.WHITE, ((ColorDrawable) tela.get().getWindow().getDecorView().getBackground()).getColor());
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

    // Desde o Android 15, a janela vai de uma ponta à outra da tela: quem afasta a página das barras é o app.
    // Até o 10, o próprio Android faz isso.
    @Test public void aPaginaFicaEntreAsBarras() {
        abre(new Intent(Intent.ACTION_MAIN));
        if (Build.VERSION.SDK_INT < 30) return;
        View raiz = (View) pagina().getParent();
        WindowInsets.Builder i = new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.statusBars(), Insets.of(0, 66, 0, 0))
                .setInsets(WindowInsets.Type.displayCutout(), Insets.of(0, 90, 0, 0))
                .setInsets(WindowInsets.Type.navigationBars(), Insets.of(0, 0, 0, 48));
        raiz.dispatchApplyWindowInsets(i.build());
        assertEquals("abaixo da barra de cima e da câmera, acima da de baixo", "0 90 0 48", afastada(raiz));
        i.setInsets(WindowInsets.Type.ime(), Insets.of(0, 0, 0, 700));
        raiz.dispatchApplyWindowInsets(i.build());
        assertEquals("acima do teclado", "0 90 0 700", afastada(raiz));
        i.setInsets(WindowInsets.Type.ime(), Insets.NONE);
        WebChromeClient c = shadowOf(pagina()).getWebChromeClient();
        c.onShowCustomView(new View(app), () -> {});
        raiz.dispatchApplyWindowInsets(i.build());
        assertEquals("na tela cheia do Fluxo, a tela toda", "0 0 0 0", afastada(raiz));
        c.onHideCustomView();
        raiz.dispatchApplyWindowInsets(i.build());
        assertEquals("e de volta", "0 90 0 48", afastada(raiz));
    }

    private static String afastada(View v) {
        return v.getPaddingLeft() + " " + v.getPaddingTop() + " " + v.getPaddingRight() + " " + v.getPaddingBottom();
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

    @SuppressWarnings("deprecation") // o getParcelableExtra com a classe só existe desde o Android 13
    @Test public void compartilharAbreAListaDeAppsComOTexto() {
        abre(new Intent(Intent.ACTION_MAIN));
        PaginaFalsa.manda("{'t':'compartilhar','titulo':'Equalizações','texto':'curva grave = +6 0 0 0 0 0 0 0 0 0\\nMaré Alta | * | grave'}");
        Intent lista = shadowOf(tela.get()).getNextStartedActivity();
        assertEquals(Intent.ACTION_CHOOSER, lista.getAction());
        Intent i = lista.getParcelableExtra(Intent.EXTRA_INTENT);
        assertEquals(Intent.ACTION_SEND, i.getAction());
        assertEquals("text/plain", i.getType());
        assertEquals("Equalizações", i.getStringExtra(Intent.EXTRA_SUBJECT));
        assertEquals("curva grave = +6 0 0 0 0 0 0 0 0 0\nMaré Alta | * | grave", i.getStringExtra(Intent.EXTRA_TEXT));
        assertNull("abriu mais de uma coisa", shadowOf(tela.get()).getNextStartedActivity());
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

    /* ---------- a biblioteca que o WebView apagaria com o celular quase cheio (Cofre, Preparo) ---------- */

    private File registro() {
        return new File(app.getDataDir(), "app_webview/Default/WebStorage/QuotaManager");
    }

    /** O registro como o WebView 145 o cria (quota_database.cc, versão 11), com os dados do site ainda sem a marca. */
    private void criaRegistro() {
        try (SQLiteDatabase b = SQLiteDatabase.openOrCreateDatabase(registro(), null)) {
            b.execSQL("CREATE TABLE meta(key LONGVARCHAR NOT NULL UNIQUE PRIMARY KEY, value LONGVARCHAR)");
            b.execSQL("INSERT INTO meta VALUES('version', '11')");
            b.execSQL("CREATE TABLE buckets(id INTEGER PRIMARY KEY AUTOINCREMENT, storage_key TEXT NOT NULL, host TEXT NOT NULL, name TEXT NOT NULL, use_count INTEGER NOT NULL, last_accessed INTEGER NOT NULL, last_modified INTEGER NOT NULL, expiration INTEGER NOT NULL, quota INTEGER NOT NULL, persistent INTEGER NOT NULL, durability INTEGER NOT NULL)");
            b.execSQL("INSERT INTO buckets VALUES(1, 'https://halgazark.github.io/', 'halgazark.github.io', '_default', 7, 13442489046567597, 13442489046567598, 0, 0, 0, 1)");
        }
    }

    private String linha() {
        try (SQLiteDatabase b = SQLiteDatabase.openDatabase(registro().getPath(), null, SQLiteDatabase.OPEN_READONLY); Cursor c = b.rawQuery("SELECT * FROM buckets", null)) {
            StringBuilder r = new StringBuilder();
            while (c.moveToNext()) for (int i = 0; i < c.getColumnCount(); i++) r.append(c.getString(i)).append(i < c.getColumnCount() - 1 ? "|" : ";");
            return r.toString();
        }
    }

    @Test public void aBibliotecaGanhaAMarcaAntesDeOWebViewAbrir() {
        criaRegistro();
        assertEquals(SITE, abre(new Intent(Intent.ACTION_MAIN)));
        assertTrue(Cofre.protegido);
        assertEquals("só a marca muda", "1|https://halgazark.github.io/|halgazark.github.io|_default|7|13442489046567597|13442489046567598|0|0|1|1;", linha());
        assertTrue("a tela Ajustes tem de saber", PaginaFalsa.antesDaPagina.contains(Ponte.PROTEGIDO));
        assertTrue("já marcada, continua", Cofre.marca(registro()));
    }

    @Test public void umRegistroQueOAppNaoEntendeFicaComoEstava() throws Exception {
        assertEquals("sem registro, o app abre do mesmo jeito", SITE, abre(new Intent(Intent.ACTION_MAIN)));
        assertFalse(Cofre.protegido);
        assertFalse("sem a marca, a página não pode dizer que está protegida", PaginaFalsa.antesDaPagina.contains(Ponte.PROTEGIDO));
        assertFalse("o app não cria um registro", registro().exists());
        for (String s : new String[] {"", "isto não é um banco de dados, e o Android apagaria um arquivo assim"}) {
            byte[] antes = s.getBytes(StandardCharsets.UTF_8);
            Files.write(registro().toPath(), antes);
            assertFalse(Cofre.marca(registro()));
            assertTrue("mexeu no arquivo", Arrays.equals(antes, Files.readAllBytes(registro().toPath())));
        }
        assertTrue(registro().delete());
        try (SQLiteDatabase b = SQLiteDatabase.openOrCreateDatabase(registro(), null)) {
            b.execSQL("CREATE TABLE baldes(id INTEGER, permanente INTEGER)"); // um WebView do futuro, com outros nomes
            b.execSQL("INSERT INTO baldes VALUES(1, 0)");
        }
        byte[] antes = Files.readAllBytes(registro().toPath());
        assertFalse(Cofre.marca(registro()));
        assertTrue("mexeu no arquivo", Arrays.equals(antes, Files.readAllBytes(registro().toPath())));
    }

    /** Um celular em que a Trilha nunca abriu: o Preparo roda antes, e a janela espera por ele, vazia. */
    private ServiceConnection primeiraVez(Intent i) {
        for (File f = registro().getParentFile(); !f.equals(app.getDataDir()); f = f.getParentFile()) assertTrue(f.delete());
        tela = Robolectric.buildActivity(TelaActivity.class, i.setClass(app, TelaActivity.class)).setup();
        assertNull("abriu o WebView com o do Preparo ainda aberto", pagina());
        assertEquals(Preparo.class.getName(), shadowOf(app).getNextStartedService().getComponent().getClassName());
        return shadowOf(app).getBoundServiceConnections().get(0);
    }

    @Test public void naPrimeiraAberturaORegistroNasceMarcadoAntesDaPagina() {
        ServiceConnection fio = primeiraVez(new Intent(Intent.ACTION_MAIN));
        tela.newIntent(new Intent(Intent.ACTION_VIEW, Uri.parse(LINK))); // o link do código, lido nesse instante
        tela.get().onBackPressed(); // e o Voltar, sem página ainda
        assertTrue(registro().getParentFile().mkdirs());
        criaRegistro(); // o que o WebView do Preparo faz
        fio.onServiceDisconnected(null); // o processo dele acabou
        assertTrue(Cofre.protegido);
        assertEquals(LINK, shadowOf(pagina()).getLastLoadedUrl());
        assertTrue(PaginaFalsa.antesDaPagina.contains(Ponte.PROTEGIDO));
        assertTrue("o fio com o Preparo ficou ligado", shadowOf(app).getBoundServiceConnections().isEmpty());
        assertEquals("da segunda vez em diante, na hora", SITE, abre(new Intent(Intent.ACTION_MAIN)));
    }

    @Test public void umPreparoQueNaoAcabaNaoPrendeOApp() {
        ServiceConnection fio = primeiraVez(new Intent(Intent.ACTION_MAIN));
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(BuildConfig.ESPERA - 100));
        assertNull(pagina());
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(200));
        WebView w = pagina();
        assertEquals(SITE, shadowOf(w).getLastLoadedUrl());
        assertFalse(Cofre.protegido);
        fio.onServiceDisconnected(null); // o aviso atrasado não abre outra página
        assertTrue(w == pagina());
    }

    @Test public void fecharNaPrimeiraAberturaNaoDerrubaOApp() {
        ServiceConnection fio = primeiraVez(new Intent(Intent.ACTION_MAIN));
        tela.pause().stop().destroy();
        fio.onServiceDisconnected(null);
        tela = null;
        assertEquals(SITE, abre(new Intent(Intent.ACTION_MAIN)));
    }

    @Test public void oPreparoGuardaAlgoNoEnderecoDaTrilhaSemUsarARede() throws Exception {
        ServiceController<Preparo> p = Robolectric.buildService(Preparo.class).create();
        assertNotNull(p.get().onBind(new Intent()));
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals("o registro é por endereço: tem de ser o mesmo", SITE, shadowOf(p.get().web).getLastLoadedUrl());
        WebResourceResponse r = shadowOf(p.get().web).getWebViewClient().shouldInterceptRequest(p.get().web, (android.webkit.WebResourceRequest) null);
        String html = new String(r.getData().readAllBytes(), StandardCharsets.UTF_8);
        assertEquals("text/html", r.getMimeType());
        assertTrue(html.contains("indexedDB.open('preparo')") && html.contains("deleteDatabase('preparo')") && html.contains("document.title='pronto'"));
    }
}
