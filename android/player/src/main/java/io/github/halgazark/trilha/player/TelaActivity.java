package io.github.halgazark.trilha.player;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** A janela da Trilha: o site, num WebView deste app, que é quem toca a música. */
public final class TelaActivity extends Activity implements Ponte.Tela {
    private static final int ARQUIVOS = 1;
    private static final int SALVAR = 2;
    private static final int CAMERA = 3;
    private static final int AVISOS = 4;
    private static final int PASTA = 2; // FileChooserParams.MODE_OPEN_FOLDER, que só tem nome desde o Android 16

    private FrameLayout raiz;
    private Pagina web;
    private View cheia; // a tela cheia do Fluxo
    private WebChromeClient.CustomViewCallback fimDaCheia;
    private Ponte ponte;
    private ValueCallback<Uri[]> escolhidos;
    private PermissionRequest pedido;
    private String aSalvar;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false); // quem cuida do contraste é pinta
        raiz = new FrameLayout(this);
        raiz.setOnApplyWindowInsetsListener((v, i) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets x = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                if (cheia != null) x = Insets.NONE;
                v.setPadding(x.left, x.top, x.right, x.bottom);
                return WindowInsets.CONSUMED;
            }
            return v.onApplyWindowInsets(i);
        });
        setContentView(raiz);
        pinta(getColor(R.color.fundo), noite());
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        ponte = new Ponte(Midia.de(this), this);
        Midia.de(this).ouvir(ponte);
        // Uma notificação que sobrou de quando o Android encerrou o app: a música dela não existe mais.
        if (!Midia.de(this).tem) getSystemService(NotificationManager.class).cancelAll();
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::volta);
        Cofre.prepara(this, () -> {
            if (!isDestroyed()) abre(endereco(getIntent()));
        });
    }

    // O endereço pedido (um atalho ou um link do site), ou o da Trilha.
    private String endereco(Intent i) {
        Uri u = i == null ? null : i.getData();
        return u != null && nosso(u) ? u.toString() : BuildConfig.ENDERECO;
    }

    private static boolean nosso(Uri u) {
        Uri e = Uri.parse(BuildConfig.ENDERECO);
        String pasta = String.valueOf(e.getPath()).replaceAll("/$", "");
        return e.getScheme().equals(u.getScheme()) && String.valueOf(e.getAuthority()).equals(u.getAuthority())
                && (u.getPath() + "/").startsWith(pasta + "/"); // a pasta inteira: outra que só começa igual não é a Trilha
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void abre(String url) {
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        web = new Pagina(this);
        web.setBackgroundColor(getColor(R.color.fundo));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // a próxima música começa sozinha, com o app fora da tela
        s.setTextZoom(100);
        // Só num WebView antigo: o nome do navegador vai junto em todo pedido à internet, e não deve dizer que app é este.
        if (!Ponte.escreve()) s.setUserAgentString(s.getUserAgentString() + " TrilhaAndroid/" + BuildConfig.PONTE);
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        boolean conversa = ponte.ligar(web, BuildConfig.ENDERECO);
        web.setWebViewClient(new Paginas());
        web.setWebChromeClient(new Janelas());
        raiz.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.requestFocus();
        if (conversa) web.loadUrl(url);
        else recado(web, "Falta uma atualização", "A Trilha precisa do “Android System WebView” em dia. Atualize-o na Play Store e tente de novo.");
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getData() == null || !nosso(i.getData())) return;
        if (web == null) { // a primeira abertura ainda está se preparando: a janela já abre no endereço pedido
            setIntent(i);
            return;
        }
        String u = org.json.JSONObject.quote(i.getData().toString());
        web.evaluateJavascript("window.V&&V.nativo?V.nativo.open(" + u + "):location.assign(" + u + ")", null);
    }

    private final class Paginas extends WebViewClient {
        @Override public void onPageStarted(WebView w, String url, android.graphics.Bitmap icone) {
            if (passando) passando(false, false, 0, 0);
        }

        @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
            if (nosso(r.getUrl())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
            } catch (ActivityNotFoundException ignored) {
            }
            return true;
        }

        @Override public void onReceivedError(WebView w, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) recado(w, "Sem internet", "A primeira abertura da Trilha precisa de internet. Depois disso, ela abre sem.");
        }

        // O Android derrubou a página (memória): abre outra, em vez de fechar o app.
        @Override public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) {
            if (passando) passando(false, false, 0, 0);
            raiz.removeView(w);
            w.destroy();
            ponte.esquece();
            Midia.de(TelaActivity.this).fim();
            abre(BuildConfig.ENDERECO);
            return true;
        }
    }

    private void recado(WebView w, String titulo, String texto) {
        String html = "<!DOCTYPE html><html lang=pt-BR><meta name=viewport content='width=device-width'><style>body{font:16px/1.5 sans-serif;margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;text-align:center;padding:24px;box-sizing:border-box;background:"
                + (noite() ? "#0b0b0c;color:#f4f4f5" : "#fff;color:#141416") + "}button{font:600 16px sans-serif;border:0;border-radius:99px;min-height:48px;padding:12px 24px;"
                + (noite() ? "background:#f2555a;color:#1a0a0b" : "background:#cc373d;color:#fff") + "}</style>" // as cores do css/app.css
                + "<h2>" + titulo + "</h2><p>" + texto + "</p><button onclick=\"location.href='" + BuildConfig.ENDERECO + "'\">Tentar de novo</button>";
        w.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    private final class Janelas extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> volta, FileChooserParams p) {
            if (escolhidos != null) escolhidos.onReceiveValue(null);
            escolhidos = volta;
            Intent i;
            if (p.getMode() == PASTA) i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            else {
                i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                String[] tipos = tipos(p.getAcceptTypes());
                if (tipos.length == 1) i.setType(tipos[0]);
                else if (tipos.length > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, tipos);
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() != FileChooserParams.MODE_OPEN);
            }
            try {
                startActivityForResult(i, ARQUIVOS);
                return true;
            } catch (ActivityNotFoundException e) {
                escolhidos = null;
                return false;
            }
        }

        @Override public void onPermissionRequest(PermissionRequest r) {
            boolean video = false;
            for (String x : r.getResources()) video |= PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x);
            if (!video || !nosso(Uri.parse(r.getOrigin() + Uri.parse(BuildConfig.ENDERECO).getPath().substring(1)))) {
                r.deny();
            } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                r.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                pedido = r;
                requestPermissions(new String[] {Manifest.permission.CAMERA}, CAMERA);
            }
        }

        @Override public void onShowCustomView(View v, CustomViewCallback volta) {
            if (cheia != null) {
                volta.onCustomViewHidden();
                return;
            }
            cheia = v;
            fimDaCheia = volta;
            raiz.addView(v, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            barras(false);
        }

        @Override public void onHideCustomView() {
            if (cheia == null) return;
            raiz.removeView(cheia);
            cheia = null;
            fimDaCheia.onCustomViewHidden();
            barras(true);
        }
    }

    private static String[] tipos(String[] pedidos) {
        java.util.LinkedHashSet<String> r = new java.util.LinkedHashSet<>();
        for (String x : pedidos) {
            for (String y : x.split(",")) {
                String t = y.trim().toLowerCase();
                if (t.contains("/")) r.add(t);
                else if (t.startsWith(".")) {
                    String m = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(t.substring(1));
                    if (m == null) return new String[0]; // uma extensão que o Android não conhece: mostra tudo
                    r.add(m);
                }
            }
        }
        return r.toArray(new String[0]);
    }

    private void barras(boolean sim) {
        if (Build.VERSION.SDK_INT < 30) return;
        WindowInsetsController c = getWindow().getInsetsController();
        if (c == null) return;
        c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (sim) c.show(WindowInsets.Type.systemBars());
        else c.hide(WindowInsets.Type.systemBars());
        raiz.requestApplyInsets();
    }

    @Override protected void onActivityResult(int codigo, int r, Intent d) {
        if (codigo == ARQUIVOS && escolhidos != null) {
            Uri[] u = null;
            if (r == RESULT_OK && d != null) {
                if (d.getClipData() != null) {
                    u = new Uri[d.getClipData().getItemCount()];
                    for (int i = 0; i < u.length; i++) u[i] = d.getClipData().getItemAt(i).getUri();
                } else if (d.getData() != null) u = new Uri[] {d.getData()};
            }
            escolhidos.onReceiveValue(u);
            escolhidos = null;
        } else if (codigo == SALVAR) {
            boolean sim = false;
            if (r == RESULT_OK && d != null && d.getData() != null && aSalvar != null) {
                try (OutputStream o = getContentResolver().openOutputStream(d.getData(), "wt")) {
                    o.write(aSalvar.getBytes(StandardCharsets.UTF_8));
                    sim = true;
                } catch (IOException | NullPointerException ignored) {
                }
            }
            aSalvar = null;
            ponte.salvo(sim);
        }
    }

    @Override public void onRequestPermissionsResult(int codigo, String[] nomes, int[] r) {
        if (codigo != CAMERA || pedido == null) return;
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) pedido.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else pedido.deny();
        pedido = null;
    }

    private void volta() {
        if (ponte.pronta()) ponte.voltar(); // a página fecha o que está por cima, volta uma tela ou pede para sair
        else moveTaskToBack(true);
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        volta();
    }

    @Override public void sair() {
        moveTaskToBack(true);
    }

    @Override public void cor(int fundo, boolean escuro) {
        pinta(fundo, escuro);
        web.setBackgroundColor(fundo);
    }

    private boolean noite() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    // O fundo da janela, que aparece atrás das barras do Android, e os ícones delas: escuros no fundo claro, claros
    // no escuro. A janela não é recriada quando o tema muda, então o fundo do tema não serve: ficaria o de antes.
    @SuppressWarnings("deprecation")
    private void pinta(int fundo, boolean escuro) {
        raiz.setBackgroundColor(fundo);
        getWindow().setBackgroundDrawable(new ColorDrawable(fundo));
        if (Build.VERSION.SDK_INT >= 30) {
            int claras = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) c.setSystemBarsAppearance(escuro ? 0 : claras, claras);
        } else {
            int claras = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            View v = getWindow().getDecorView();
            v.setSystemUiVisibility(escuro ? v.getSystemUiVisibility() & ~claras : v.getSystemUiVisibility() | claras);
        }
    }

    @Override public void salvar(String nome, String tipo, String texto) {
        aSalvar = texto;
        try {
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(tipo).putExtra(Intent.EXTRA_TITLE, nome), SALVAR);
        } catch (ActivityNotFoundException e) {
            aSalvar = null;
            ponte.salvo(false);
        }
    }

    // Um texto para outro app: a lista de apps do Android. A página não manda mais do que cabe (js/nativo.js).
    @Override public void compartilhar(String titulo, String texto) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, titulo).putExtra(Intent.EXTRA_TITLE, titulo).putExtra(Intent.EXTRA_TEXT, texto);
        startActivity(Intent.createChooser(i, null));
    }

    private boolean passando;

    // Músicas indo de um aparelho para o outro, nos dois sentidos: o serviço segura o app, e a página não congela.
    @Override public void passando(boolean ativo, boolean envia, int n, int total) {
        if (ativo && (isFinishing() || isDestroyed())) return;
        passando = ativo;
        RecebendoService.atualiza(this, ativo, envia, n, total, () -> {
            passando = false; // o prazo ou o limite do Android: a página volta a saber da janela
            if (web != null) web.segura(false);
        });
        if (web != null) web.segura(ativo);
        // A permissão só controla a exibição do aviso. Recusar não cancela a transferência.
        if (ativo && Build.VERSION.SDK_INT >= 33 && hasWindowFocus() && pedido == null
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && !getPreferences(MODE_PRIVATE).getBoolean("pediuAvisos", false)) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("pediuAvisos", true).apply();
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, AVISOS);
        }
    }

    @Override protected void onDestroy() {
        if (passando) passando(false, false, 0, 0);
        Midia.de(this).fim();
        Midia.de(this).ouvir(null);
        raiz.removeAllViews();
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
