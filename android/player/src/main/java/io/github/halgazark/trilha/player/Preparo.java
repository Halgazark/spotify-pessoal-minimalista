package io.github.halgazark.trilha.player;

import android.annotation.SuppressLint;
import android.app.Service;
import android.content.Intent;
import android.os.Binder;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Process;
import android.util.Log;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;

/**
 * Só na primeira abertura do app, e num processo à parte (android:process, no manifesto): abre um WebView sem tela no
 * endereço da Trilha, com uma página de uma linha, que não vem da rede, e guarda e apaga um banco vazio. Com isso o
 * WebView cria o registro dos dados da Trilha, que o Cofre marca em seguida. O processo termina logo depois: é o único
 * jeito de fechar o WebView de verdade.
 */
public final class Preparo extends Service {
    private static final String PAGINA = "<!DOCTYPE html><script>"
            + "function fim(){document.title='pronto'}"
            + "var p=indexedDB.open('preparo');p.onerror=fim;"
            + "p.onsuccess=function(){p.result.close();var a=indexedDB.deleteDatabase('preparo');a.onsuccess=a.onerror=fim}"
            + "</script>";

    WebView web;

    @Override public IBinder onBind(Intent i) {
        new Handler(Looper.getMainLooper()).post(() -> {
            try {
                abre();
            } catch (RuntimeException e) { // sem WebView: a janela mostra isso melhor
                Log.w("Trilha", "preparo", e);
                acaba();
            }
        });
        return new Binder();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void abre() {
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
                return new WebResourceResponse("text/html", "utf-8", new ByteArrayInputStream(PAGINA.getBytes(StandardCharsets.UTF_8)));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onReceivedTitle(WebView w, String titulo) {
                if ("pronto".equals(titulo)) acaba();
            }
        });
        web.loadUrl(BuildConfig.ENDERECO);
    }

    private static void acaba() {
        Process.killProcess(Process.myPid());
    }
}
