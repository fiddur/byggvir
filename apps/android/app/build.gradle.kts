import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.compose.compiler)
    alias(libs.plugins.kotlin.serialization)
}

val packageJson = providers.fileContents(rootProject.layout.projectDirectory.file("../../package.json")).asText.get()
val byggvirVersion = providers.gradleProperty("byggvirVersion")
    .orElse(providers.environmentVariable("BYGGVIR_VERSION"))
    .orNull
    ?: Regex(""""version":\s*"(\d+\.\d+\.\d+)"""").find(packageJson)!!.groupValues[1]
val (major, minor, patch) = byggvirVersion.split(".").map(String::toInt)

android {
    namespace = "io.github.fiddur.byggvir"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "io.github.fiddur.byggvir"
        minSdk = 26
        targetSdk = 36
        versionCode = major * 10_000_000 + minor * 100_000 + patch
        versionName = byggvirVersion
        buildConfigField("String", "PLAIN_HOSTS", "\"\"")
        buildConfigField("boolean", "CHANGES_WITHIN_VERSION", "false")
    }

    signingConfigs {
        create("test") {
            storeFile = file("../test.p12")
            storePassword = "byggvir-test"
            keyAlias = "test"
            keyPassword = "byggvir-test"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "keep.pro")
        }
        create("develop") {
            initWith(getByName("release"))
            applicationIdSuffix = ".develop"
            signingConfig = signingConfigs.getByName("test")
            buildConfigField("String", "PLAIN_HOSTS", "\"10.0.2.2,localhost\"")
            buildConfigField("boolean", "CHANGES_WITHIN_VERSION", "true")
            matchingFallbacks += "release"
        }
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }

    bundle {
        language { enableSplit = false }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        resources.excludes += setOf("META-INF/*.version", "META-INF/LICENSE*", "DebugProbesKt.bin", "okhttp3/**/NOTICE")
    }

    lint {
        warningsAsErrors = true
        disable += setOf("AndroidGradlePluginVersion", "GradleDependency", "NewerVersionAvailable", "OldTargetApi")
    }
}

androidComponents {
    beforeVariants(selector().withBuildType("debug")) { it.enable = false }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_17
        allWarningsAsErrors = true
    }
}

dependencies {
    implementation(project(":core"))
    implementation(platform(libs.compose.bom))
    implementation(libs.activity.compose)
    implementation(libs.browser)
    implementation(libs.coil.compose)
    implementation(libs.coil.okhttp)
    implementation(libs.compose.foundation)
    implementation(libs.compose.material3)
    implementation(libs.compose.ui)
    implementation(libs.core.ktx)
    implementation(libs.coroutines.android)
    implementation(libs.exifinterface)
    implementation(libs.lifecycle.compose)
    implementation(libs.lifecycle.viewmodel)
    implementation(libs.navigation.compose)
    implementation(libs.profileinstaller)
    implementation(libs.zxing)
}
