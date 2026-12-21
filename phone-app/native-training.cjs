const fs=require('node:fs')
function edit(path,match,replacement){
 const source=fs.readFileSync(path,'utf8')
 if(!source.includes(match))throw Error('Unexpected native template')
 fs.writeFileSync(path,source.replace(match,replacement))
}
const root='android/app/src/main/java/app/dibia/training/'
edit(root+'MainApplication.kt','super.onCreate()',`super.onCreate()
    com.facebook.react.modules.network.OkHttpClientProvider.setOkHttpClientFactory {
      com.facebook.react.modules.network.OkHttpClientProvider.createClientBuilder()
        .followRedirects(false).followSslRedirects(false)
        .addInterceptor { chain ->
          val url = chain.request().url
          if (url.scheme != "https" || url.host != "dibia-staging-api.onrender.com" || url.port != 443 ||
              url.encodedPath !in setOf("/health","/auth/login")) throw java.io.IOException("Training only")
          chain.proceed(chain.request())
        }.build()
    }`)
edit(root+'MainActivity.kt','super.onCreate(null)','super.onCreate(null)\n    window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)')
edit('android/app/build.gradle',"storePassword 'android'",'storePassword System.getenv("TRAINING_PASS")')
edit('android/app/build.gradle',"keyPassword 'android'",'keyPassword System.getenv("TRAINING_PASS")')
