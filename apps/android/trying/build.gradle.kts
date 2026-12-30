plugins {
    alias(libs.plugins.android.test)
}

android {
    namespace = "io.github.fiddur.byggvir.trying"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    targetProjectPath = ":app"
    experimentalProperties["android.experimental.self-instrumenting"] = true

    defaultConfig {
        minSdk = 26
        targetSdk = 36
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        create("develop") {
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

androidComponents {
    beforeVariants(selector().withBuildType("debug")) { it.enable = false }
}

dependencies {
    implementation(libs.core.ktx)
    implementation(libs.mockwebserver)
    implementation(libs.okhttp)
    implementation(libs.test.ext)
    implementation(libs.test.runner)
    implementation(libs.uiautomator)
}
