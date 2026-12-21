const {statSync,appendFileSync}=require('node:fs')
const rows=process.argv.slice(2)
if(rows.length!==3)throw Error('Expected three APKs')
for(const abi of ['arm64-v8a','armeabi-v7a','universal']){
 const file=rows.find(name=>name.endsWith('-'+abi+'.apk'))
 if(!file) throw Error('Missing processor build')
 const size=statSync(file).size
 const result=abi+' · '+size+' bytes · '+(size<=25000000?'within target':'over 25 MB target')
 console.log(result)
 appendFileSync(process.env.GITHUB_STEP_SUMMARY,result+'\n\n')
}
