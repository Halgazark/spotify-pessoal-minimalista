package io.github.halgazark.trilha.player;

import android.content.Context;
import android.webkit.WebView;

/**
 * O WebView da Trilha. O Android congela uma página que está fora da tela (em 5 minutos, ou em 1 nas versões novas), e o
 * serviço em primeiro plano não impede: ele segura o app, e não a página. Só não congela a que está com som. Por isso, enquanto
 * músicas passam de um aparelho para o outro (RecebendoService), a página não fica sabendo que saiu da tela.
 */
final class Pagina extends WebView {
    private boolean segura;

    Pagina(Context c) {
        super(c);
    }

    /** true enquanto há músicas passando; false devolve à página o que a janela diz de verdade. */
    void segura(boolean sim) {
        if (segura == sim) return;
        segura = sim;
        super.onWindowVisibilityChanged(conta(getWindowVisibility()));
    }

    /** O que a página fica sabendo quando a janela está assim. */
    int conta(int janela) {
        return segura ? VISIBLE : janela;
    }

    @Override protected void onWindowVisibilityChanged(int janela) {
        super.onWindowVisibilityChanged(conta(janela));
    }
}
