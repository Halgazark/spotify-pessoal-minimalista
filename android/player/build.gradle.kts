import java.util.Properties

plugins {
    id("com.android.application")
}

// Cópia com outra assinatura e armazenamento próprio. Os atalhos do Android exigem o pacote literal.
val independente = providers.gradleProperty("independente").orNull == "true"
val pacote = "io.github.halgazark.trilha.player" + if (independente) ".independente" else ""
val versao = "2.8.7" // o número da Trilha com que este APK saiu, para o app e o site terem o mesmo nome
val chave = rootProject.file("keystore.properties")
val assinatura = Properties()
if (!independente && chave.exists()) chave.inputStream().use { assinatura.load(it) }

android {
    namespace = "io.github.halgazark.trilha.player"
    compileSdk = 37

    defaultConfig {
        applicationId = pacote
        manifestPlaceholders["verificarLinks"] = (!independente).toString()
        minSdk = 26 // canais de notificação e ícone adaptável
        // 36 de propósito: um app feito para a 37 precisa pedir a permissão "Dispositivos por perto"
        // para falar com o computador na rede de casa.
        targetSdk = 36
        versionCode = 6 // sempre maior que o do APK anterior: é ele, e não o nome, que o Android compara
        versionName = versao
        // O que este app sabe fazer. A página lê (Ponte.java) e só pede o que o número cobre (js/nativo.js). Não segue o nome
        // da versão. A 2.3 era o pedido de foco do som, que saiu (Midia.java). A 2.5: a página não congela com músicas passando
        // (Pagina.java), e o aviso diz se o celular recebe ou envia, e quantas já foram.
        buildConfigField("String", "PONTE", "\"2.5\"")
        buildConfigField("String", "ENDERECO", "\"https://halgazark.github.io/spotify-pessoal-minimalista/\"")
        // Quanto esperar pelo Preparo na primeira abertura (Cofre.java), em ms. Um emulador sem aceleração precisa de mais.
        buildConfigField("long", "ESPERA", providers.gradleProperty("espera").orNull ?: "12000")
    }

    if (independente) {
        val recursos = layout.buildDirectory.dir("independente/res")
        val preparar = tasks.register<Sync>("prepararRecursosIndependentes") {
            from("src/main/res")
            into(recursos)
            filteringCharset = "UTF-8"
            filesMatching("xml/atalhos.xml") {
                filter { linha -> linha.replace("targetPackage=\"io.github.halgazark.trilha.player\"", "targetPackage=\"$pacote\"") }
            }
            filesMatching("values/strings.xml") {
                filter { linha -> linha.replace(">Trilha</string>", ">Trilha $versao</string>") }
            }
        }
        sourceSets.getByName("main").res.setSrcDirs(listOf(recursos))
        tasks.named("preBuild").configure { dependsOn(preparar) }
    }

    buildFeatures {
        buildConfig = true
    }

    testOptions {
        unitTests.isIncludeAndroidResources = true
    }

    signingConfigs {
        if (!independente && chave.exists()) {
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
            if (!independente && chave.exists()) signingConfig = signingConfigs.getByName("trilha")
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
