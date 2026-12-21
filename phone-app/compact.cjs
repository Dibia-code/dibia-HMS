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
// Compress native libraries in transit. Android extracts them on installation.
const properties='android/gradle.properties'
const defaults=fs.readFileSync(properties,'utf8')
if(!defaults.includes('expo.useLegacyPackaging=false'))throw Error('Review native packaging defaults')
fs.writeFileSync(properties,defaults.replace('expo.useLegacyPackaging=false','expo.useLegacyPackaging=true'))
