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
        // Para um APK novo, some 1 em versionCode (o Android só atualiza para um número maior).
        versionCode = 1
        versionName = "1.0"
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
}
