// Exercise Login with a router location that deliberately lacks a hostname.
import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {renderToStaticMarkup} from 'react-dom/server'
import {createElement} from 'react'
import {StaticRouter} from 'react-router-dom'
test('Cloudflare demo login renders inside the router and links to the sign directory',async()=>{
 const result=await build({
   absWorkingDir:fileURLToPath(new URL('..',import.meta.url)),
   entryPoints:['src/pages/Login.jsx'],bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
   external:['react','react-router-dom'],alias:{'@':'./src'},
   define:{'import.meta.env':'{"VITE_HMS_DEMO_MODE":"true"}','window.location.hostname':'"preview.pages.dev"'},
   plugins:[{name:'isolate-login',setup(b){
     b.onResolve({filter:/^@\//},({path})=>/demoData|runtimeMode/.test(path)?undefined:{path,namespace:'stub'})
     b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:`
       export const useAuth=()=>({}),useToast=()=>({}),Button=({children})=>children,Field=Button,
       Icon=()=>null,Input=Icon,Modal=Icon,getDB=Icon,desks=Icon,locked=Icon,apiBase=Icon,
       permissionsFor=Icon,landingPath=Icon
       export default Icon`}))
   }}]
 })
 const mod={}
 new Function('module','require',result.outputFiles[0].text)(mod,createRequire(import.meta.url))
 const html=renderToStaticMarkup(createElement(StaticRouter,{location:'/demo'},createElement(mod.exports.default)))
 assert.match(html,/Use this demo role/)
 assert.match(html,/href="\/signs"/)
 assert.match(html,/Receiving doctor/)
})
