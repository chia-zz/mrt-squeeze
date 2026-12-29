plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 遊戲本體：根目錄 `npm run build:android` 產生的 dist-android/，整包放進 APK 的 assets
val webDist = rootDir.resolve("../dist-android")

// 版本名稱跟著 package.json；版本碼 = 1000 + CI 的執行次數（每次打包遞增，新版才能蓋過舊版）
// 從 1000 起跳：測試平台要求版本碼大於平台上現有的版本（101）
val packageVersion = Regex("\"version\"\\s*:\\s*\"([^\"]+)\"")
    .find(rootDir.resolve("../package.json").readText())?.groupValues?.get(1) ?: "0.0.0"
val versionCodeBase = 1000
val buildNumber = versionCodeBase + (System.getenv("APP_VERSION_CODE")?.toIntOrNull() ?: 0)

// 簽章金鑰由 CI 從 GitHub Secrets 解出來；沒有就用 debug 金鑰（每次可能不同，只能當臨時測試）
val keystoreFile = System.getenv("ANDROID_KEYSTORE_FILE")?.let { file(it) }?.takeIf { it.exists() }

android {
    namespace = "tw.mrtsqueeze.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "tw.mrtsqueeze.app"
        minSdk = 24
        targetSdk = 35
        versionCode = buildNumber
        versionName = packageVersion
    }

    signingConfigs {
        create("release") {
            if (keystoreFile != null) {
                storeFile = keystoreFile
                storeType = "pkcs12"
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = "mrt-squeeze"
                keyPassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            }
            enableV1Signing = true
            enableV2Signing = true
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (keystoreFile != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    sourceSets.getByName("main").assets.srcDir(webDist)

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.webkit:webkit:1.12.1")
}

// 沒先打包遊戲就停下來，避免做出一個打開是白畫面的 APK
tasks.named("preBuild") {
    doFirst {
        if (!webDist.resolve("index.html").exists()) {
            throw GradleException("找不到 dist-android/index.html：請先在專案根目錄跑 npm run build:android")
        }
    }
}
