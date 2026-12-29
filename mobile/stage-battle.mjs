import {cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const out='android/app/build/arena/assets';
mkdirSync(out,{recursive:true});
cpSync('android/app/src/main/assets',out,{recursive:true});
writeFileSync(out+'/public/battle-test.js',readFileSync('battle-vat.js','utf8')+'\n'+readFileSync('battle-diagnostics.js','utf8')+'\n'+readFileSync('battle-test.js','utf8'));
const page=out+'/public/index.html';
const html=readFileSync(page,'utf8').replace(/<template id="startupScripts">[\s\S]*?<\/template>/,'<template id="startupScripts"><script src="battle-test.js"></script></template>');
if(!html.includes('battle-test.js')||html.includes('dist/login.'))throw Error('Unexpected login loader');
writeFileSync(page,html);
const res='android/app/build/arena/res/values';
mkdirSync(res,{recursive:true});
writeFileSync(res+'/strings.xml','<resources><string name="app_name">Ceylon Saga 30v30</string><string name="title_activity_main">Ceylon Saga 30v30</string></resources>');


cpSync('vat',out+'/public/vat',{recursive:true});
const dist=out+'/public/dist/';
const game=dist+html.match(/dist\/(game\.[a-f0-9]+\.min\.js)/)[1];
const original=readFileSync(game,'utf8');
const patched=original.replace(/if\(!([\w$]+)\.children\.length\)return;renderer\.getDrawingBufferSize/,'if(!$1.children.length&&!window.battleVAT)return;renderer.getDrawingBufferSize')
.replace(/(renderer\.setRenderTarget\([\w$]+\),[\w$]+\([\w$]+,([\w$]+)\),)renderer\.setRenderTarget\(null\)/,'$1window.battleVAT?.depth($2),renderer.setRenderTarget(null)');
if(!patched.includes('battleVAT?.depth')||!patched.includes('&&!window.battleVAT'))throw Error('Review outline pass');
writeFileSync(game,patched);
