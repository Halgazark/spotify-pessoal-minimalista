import java.util.Properties

plugins {
    id("com.android.application")
}

// A chave de assinatura fica fora do repositório, em android/keystore.properties (android/LEIA-ME.md,
// "Assinar"). Sem ela, o APK sai sem assinatura (app-release-unsigned.apk), e o Android não o instala.
val chave = rootProject.file("keystore.properties")
val assinatura = Properties()
if (chave.exists()) chave.inputStream().use { assinatura.load(it) }

android {
    namespace = "io.github.halgazark.trilha"
    compileSdk = 37

    defaultConfig {
        applicationId = "io.github.halgazark.trilha"
        minSdk = 24 // o mínimo da androidbrowserhelper (Android 7.0)
        targetSdk = 37
        // A versão desta casca, não a da Trilha: o app abre o site, e a Trilha se atualiza sozinha.
        // Para um APK novo, some 1 em versionCode: o Android recusa instalar por cima um número menor.
        // 1.0.1: declara a ManageDataLauncherActivity (sem ela, o 1.0 fechava ao abrir).
        versionCode = 2
        versionName = "1.0.1"
    }

    // O teste da abertura (app/src/test) roda no Robolectric, que precisa dos recursos e do manifesto
    // finais do app: ./gradlew testDebugUnitTest (android/LEIA-ME.md, "Testar a abertura"). O AGP 9 só
    // roda testes de unidade no debug, que tem o mesmo manifesto e os mesmos recursos do release.
    testOptions {
        unitTests.isIncludeAndroidResources = true
    }

    signingConfigs {
        if (chave.exists()) {
            create("trilha") {
                storeFile = file(assinatura.getProperty("storeFile"))
                storePassword = assinatura.getProperty("storePassword")
                keyAlias = assinatura.getProperty("keyAlias")
                keyPassword = assinatura.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            // Tira da biblioteca o que o app não usa: o APK fica com menos de 1 MB.
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            if (chave.exists()) signingConfig = signingConfigs.getByName("trilha")
        }
    }
}

dependencies {
    // Abre o site num Trusted Web Activity e cuida da abertura, dos atalhos e da escolha do navegador.
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")

    // Só para o teste da abertura; nada disto entra no APK.
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18.1")
}
