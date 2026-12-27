package io.github.halgazark.trilha.player;

import android.net.Uri;
import android.webkit.WebView;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.ScriptHandler;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** O WebView do Robolectric não roda a página: esta faz o papel de js/nativo.js, com as mesmas mensagens. */
@Implements(WebViewCompat.class)
public final class PaginaFalsa {
    static Set<String> origens;
    static final List<String> antesDaPagina = new ArrayList<>(); // o que o app põe para rodar antes dos scripts dela
    static boolean antiga; // um WebView que conversa, mas não deixa escrever na página
    static final List<String> recebidas = new ArrayList<>();
    private static WebView web;
    private static WebViewCompat.WebMessageListener app;
    private static final JavaScriptReplyProxy VOLTA = new JavaScriptReplyProxy() {
        @Override public void postMessage(String m) {
            recebidas.add(m);
        }

        @Override public void postMessage(byte[] m) {
            throw new UnsupportedOperationException();
        }
    };

    @Implementation
    protected static void addWebMessageListener(WebView w, String nome, Set<String> de, WebViewCompat.WebMessageListener l) {
        web = w;
        origens = de;
        app = l;
        recebidas.clear();
        antesDaPagina.clear();
    }

    @Implementation
    protected static ScriptHandler addDocumentStartJavaScript(WebView w, String script, Set<String> de) {
        antesDaPagina.add(script);
        return null;
    }

    static void manda(String json) {
        app.onPostMessage(web, new WebMessageCompat(json), Uri.parse("https://halgazark.github.io"), true, VOLTA);
    }

    /** Um WebView de hoje, que sabe conversar. */
    @Implements(WebViewFeature.class)
    public static final class EmDia {
        @Implementation
        protected static boolean isFeatureSupported(String f) {
            return !antiga || !WebViewFeature.DOCUMENT_START_SCRIPT.equals(f);
        }
    }
}
