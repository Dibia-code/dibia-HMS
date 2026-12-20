const {getDefaultConfig}=require('expo/metro-config')
const path=require('node:path')
const config=getDefaultConfig(__dirname)
config.watchFolders=[path.resolve(__dirname,'../backend/src/shared')]
module.exports=config
