package io.github.halgazark.trilha.player;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.Log;
import android.webkit.WebView;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * A conversa com a página (js/nativo.js), em JSON, pelo objeto trilhaApp. Ele só existe para o endereço da Trilha:
 * nenhuma outra página que o WebView abrisse o veria.
 */
final class Ponte implements WebViewCompat.WebMessageListener, Midia.Acoes {
    interface Tela {
        void cor(int fundo, boolean escuro);
        void salvar(String nome, String tipo, String texto);
        void passando(boolean ativo, boolean envia, int n, int total);
        void compartilhar(String titulo, String texto);
        void sair();
    }

    static final String PROTEGIDO = "if(navigator.storage)navigator.storage.persisted=navigator.storage.persist=function(){return Promise.resolve(true)}";

    private final Midia midia;
    private final Tela tela;
    private final Handler janela = new Handler(Looper.getMainLooper());
    private final ExecutorService fila = Executors.newSingleThreadExecutor();
    private JavaScriptReplyProxy pagina;

    Ponte(Midia midia, Tela tela) {
        this.midia = midia;
        this.tela = tela;
    }

    /** O WebView deste celular deixa escrever na página antes de ela começar. */
    static boolean escreve() {
        return WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT);
    }

    /** false se o WebView deste celular é antigo demais para a conversa. */
    boolean ligar(WebView w, String endereco) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return false;
        Uri u = Uri.parse(endereco);
        String origem = u.getScheme() + "://" + u.getAuthority();
        WebViewCompat.addWebMessageListener(w, "trilhaApp", Collections.singleton(origem), this);
        if (escreve()) {
            WebViewCompat.addDocumentStartJavaScript(w, "window.trilhaPonte='" + BuildConfig.PONTE + "'", Collections.singleton(origem));
            // O WebView responde que os dados podem ser apagados, porque não sabe da marca do Cofre. A tela Ajustes pergunta.
            if (Cofre.protegido) WebViewCompat.addDocumentStartJavaScript(w, PROTEGIDO, Collections.singleton(origem));
        }
        return true;
    }

    boolean pronta() {
        return pagina != null;
    }

    void esquece() {
        pagina = null;
    }

    @Override public void onPostMessage(WebView w, WebMessageCompat msg, Uri origem, boolean principal, JavaScriptReplyProxy volta) {
        if (!principal || msg.getData() == null) return;
        pagina = volta;
        try {
            recebe(new JSONObject(msg.getData()));
        } catch (JSONException | IllegalArgumentException e) { // uma cor ou um base64 que não existe não pode fechar o app
            Log.w("Trilha", "mensagem da página", e);
        }
    }

    private void recebe(JSONObject m) throws JSONException {
        switch (m.getString("t")) {
            case "faixa":
                midia.faixa(m.optString("titulo"), m.optString("artista"), m.optString("album"), imagem(m.optString("capa")));
                break;
            case "estado":
                midia.estado(m.getBoolean("tocando"), m.optDouble("pos", 0), m.optDouble("dur", 0), m.optDouble("vel", 1));
                break;
            case "nada":
                midia.fim();
                break;
            case "cor":
                tela.cor(android.graphics.Color.parseColor(m.getString("fundo")), m.getBoolean("escuro"));
                break;
            case "qr":
                le(m.getInt("n"), m.getInt("w"), m.getInt("h"), Base64.decode(m.getString("luz"), Base64.DEFAULT));
                break;
            case "salvar":
                tela.salvar(m.getString("nome"), m.getString("tipo"), m.getString("texto"));
                break;
            case "recebendo":
                tela.passando(m.getBoolean("ativo"), m.optBoolean("envia"), m.optInt("n"), m.optInt("total"));
                break;
            case "compartilhar":
                tela.compartilhar(m.optString("titulo"), m.getString("texto"));
                break;
            case "sair":
                tela.sair();
                break;
            default:
        }
    }

    // Um quadro de cada vez: a página só manda o próximo depois da resposta.
    private void le(int n, int w, int h, byte[] luz) {
        fila.execute(() -> {
            String texto = Leitor.le(luz, w, h);
            janela.post(() -> {
                try {
                    manda(new JSONObject().put("t", "qr").put("n", n).put("texto", texto));
                } catch (JSONException ignored) {
                }
            });
        });
    }

    private static Bitmap imagem(String b64) {
        if (b64.isEmpty()) return null;
        try {
            byte[] d = Base64.decode(b64, Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(d, 0, d.length);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private void manda(JSONObject m) {
        if (pagina != null) pagina.postMessage(m.toString());
    }

    @Override public void acao(String acao, double tempo) {
        try {
            manda(new JSONObject().put("t", "acao").put("acao", acao).put("tempo", tempo));
        } catch (JSONException ignored) {
        }
    }

    void voltar() {
        try {
            manda(new JSONObject().put("t", "voltar"));
        } catch (JSONException ignored) {
        }
    }

    void salvo(boolean sim) {
        try {
            manda(new JSONObject().put("t", "salvo").put("sim", sim));
        } catch (JSONException ignored) {
        }
    }
}
