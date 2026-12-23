// Projeto Android da Trilha: dois apps (APKs) que abrem o mesmo site. Como gerar cada um: android/LEIA-ME.md.
//   :app     abre o site no Chrome (Trusted Web Activity). Sem código próprio: o manifesto, os recursos e a
//            biblioteca androidbrowserhelper do Google. Quem toca é o Chrome, e o símbolo na barra é o dele.
//   :player  toca ele mesmo (um WebView) e mostra o símbolo da Trilha. Código próprio, em Java.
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
include(":player")
