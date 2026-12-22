package io.github.halgazark.trilha;

import android.net.Uri;
import android.os.Bundle;

import androidx.browser.customtabs.CustomTabsService;
import androidx.browser.customtabs.CustomTabsSessionToken;

import java.util.ArrayList;
import java.util.List;

/**
 * Um Chrome de mentira para o teste da abertura: o serviço de Custom Tabs ao qual a biblioteca se
 * liga antes de abrir a Trilha. Aceita a sessão e a imagem da abertura, como o Chrome de verdade, e
 * guarda o que recebeu.
 */
public class ChromeFalso extends CustomTabsService {
    int sessoes;
    final List<Uri> arquivos = new ArrayList<>();

    @Override
    protected boolean warmup(long flags) {
        return true;
    }

    @Override
    protected boolean newSession(CustomTabsSessionToken sessao) {
        sessoes++;
        return true;
    }

    @Override
    protected boolean mayLaunchUrl(CustomTabsSessionToken sessao, Uri endereco, Bundle extras,
            List<Bundle> outros) {
        return true;
    }

    @Override
    protected Bundle extraCommand(String comando, Bundle argumentos) {
        return null;
    }

    @Override
    protected boolean updateVisuals(CustomTabsSessionToken sessao, Bundle visual) {
        return true;
    }

    @Override
    protected boolean requestPostMessageChannel(CustomTabsSessionToken sessao, Uri origem) {
        return false;
    }

    @Override
    protected int postMessage(CustomTabsSessionToken sessao, String mensagem, Bundle extras) {
        return RESULT_FAILURE_DISALLOWED;
    }

    @Override
    protected boolean validateRelationship(CustomTabsSessionToken sessao, int relacao, Uri origem,
            Bundle extras) {
        return true;
    }

    @Override
    protected boolean receiveFile(CustomTabsSessionToken sessao, Uri arquivo, int finalidade,
            Bundle extras) {
        arquivos.add(arquivo);
        return true;
    }
}
