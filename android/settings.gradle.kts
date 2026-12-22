// Projeto Android da Trilha: um app (APK) que abre o site num Trusted Web Activity do Chrome.
// Não há código próprio: o manifesto, os recursos e a biblioteca androidbrowserhelper do Google.
// Como gerar o APK: android/LEIA-ME.md.
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "Trilha"
include(":app")
