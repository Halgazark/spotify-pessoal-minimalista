import java.util.Properties

plugins {
    id("com.android.application")
}

val chave = rootProject.file("keystore.properties")
val assinatura = Properties()
if (chave.exists()) chave.inputStream().use { assinatura.load(it) }

android {
    namespace = "io.github.halgazark.trilha.player"
    compileSdk = 37

    defaultConfig {
        applicationId = "io.github.halgazark.trilha.player"
        minSdk = 26 // canais de notificação e ícone adaptável
        // 36 de propósito: um app feito para a 37 precisa pedir a permissão "Dispositivos por perto"
        // para falar com o computador na rede de casa.
        targetSdk = 36
        versionCode = 2
        versionName = "2.1" // vai no User-Agent; a página só pede o que esta versão sabe fazer (js/nativo.js)
        buildConfigField("String", "ENDERECO", "\"https://halgazark.github.io/spotify-pessoal-minimalista/\"")
        // Quanto esperar pelo Preparo na primeira abertura (Cofre.java), em ms. Um emulador sem aceleração precisa de mais.
        buildConfigField("long", "ESPERA", providers.gradleProperty("espera").orNull ?: "12000")
    }

    buildFeatures {
        buildConfig = true
    }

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
        debug {
            // Os testes no emulador abrem uma cópia do site servida pelo computador (adb reverse).
            val local = providers.gradleProperty("endereco").orNull
            if (local != null) buildConfigField("String", "ENDERECO", "\"$local\"")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            if (chave.exists()) signingConfig = signingConfigs.getByName("trilha")
        }
    }
}

dependencies {
    // A conversa com a página, só para o endereço da Trilha (Ponte.java).
    implementation("androidx.webkit:webkit:1.15.0")
    // Lê o QR code do computador nos quadros que a página manda da câmera (Leitor.java). Licença Apache 2.0.
    implementation("com.google.zxing:core:3.5.3")

    // Só para os testes; nada disto entra no APK.
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18.1")
}
