const fs=require('node:fs')
const path='android/app/build.gradle'
const source=fs.readFileSync(path,'utf8')
if(!source.includes('    signingConfigs {') || !source.includes('enableShrinkResources')) throw Error('Review build template')
fs.writeFileSync(path,source.replace('    signingConfigs {',`    splits {
        abi {
            enable true
            reset()
            include "arm64-v8a", "armeabi-v7a"
            universalApk false
        }
    }
    signingConfigs {`))
fs.appendFileSync('android/gradle.properties',`
android.enableMinifyInReleaseBuilds=true
android.enableShrinkResourcesInReleaseBuilds=true
android.enableBundleCompression=true
org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m
`)
