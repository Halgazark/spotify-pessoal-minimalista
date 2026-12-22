package io.github.halgazark.trilha;

import android.content.ComponentName;
import android.content.pm.PackageManager;

import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.shadows.ShadowApplicationPackageManager;

/**
 * O PackageManager do Robolectric, com uma regra a mais, a do Android de verdade: ligar ou desligar
 * (setComponentEnabledSetting) uma tela que o app não declara lança IllegalArgumentException
 * ("Component class ... does not exist in ..."), como o PackageManagerService faz para apps com
 * targetSdk 16 ou mais. O Robolectric sozinho aceita qualquer nome. Foi esse o erro do APK 1.0: a
 * biblioteca liga a ManageDataLauncherActivity a cada abertura, e o manifesto não a declarava.
 */
@Implements(className = "android.app.ApplicationPackageManager", isInAndroidSdk = false)
public class PacotesComoNoAndroid extends ShadowApplicationPackageManager {

    @Implementation
    @Override
    protected void setComponentEnabledSetting(ComponentName componente, int estado, int opcoes) {
        // O próprio Robolectric liga provedores dele (FakeMediaProvider) ao montar o app de teste.
        boolean doSimulador = componente.getClassName().startsWith("org.robolectric.");
        if (!doSimulador && !declarado(componente)) {
            throw new IllegalArgumentException("Component class " + componente.getClassName()
                    + " does not exist in " + componente.getPackageName());
        }
        super.setComponentEnabledSetting(componente, estado, opcoes);
    }

    private static boolean declarado(ComponentName componente) {
        PackageManager pm = RuntimeEnvironment.getApplication().getPackageManager();
        int opcoes = PackageManager.MATCH_DISABLED_COMPONENTS;
        try {
            pm.getActivityInfo(componente, opcoes);
            return true;
        } catch (PackageManager.NameNotFoundException naoEhTela) {
            // segue: pode ser serviço, receptor ou provedor
        }
        try {
            pm.getServiceInfo(componente, opcoes);
            return true;
        } catch (PackageManager.NameNotFoundException naoEhServico) {
            // segue
        }
        try {
            pm.getReceiverInfo(componente, opcoes);
            return true;
        } catch (PackageManager.NameNotFoundException naoEhReceptor) {
            // segue
        }
        try {
            pm.getProviderInfo(componente, opcoes);
            return true;
        } catch (PackageManager.NameNotFoundException naoEhProvedor) {
            return false;
        }
    }
}
