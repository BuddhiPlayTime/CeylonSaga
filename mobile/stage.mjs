import {writeFileSync,cpSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=join(root,'mobile','www');
const files=['index.html','style.css','privacy.html','terms.html','ceylon_saga_logo.png','lanka-dawn.png','Characters','Creatures','Story','Units','Musics','build','dist'];
const html=readFileSync(join(root,'index.html'),'utf8');
const scripts=[...html.matchAll(/src="(dist\/.+?\.js)"/g)].map(m=>m[1]);
if(!scripts.some(s=>s.startsWith('dist/game.'))) throw Error('Missing bundled release');
rmSync(out,{recursive:true,force:true});
for(const name of files)cpSync(join(root,name),join(out,name),{recursive:true,filter:f=>!/[\\/]local\.[a-f0-9]+\.min\.js$/.test(f)});
for(const script of scripts)if(!readdirSync(join(out,'dist')).includes(script.slice(5)))throw Error('Missing '+script);
for(const name of ['model-mode.js','touch.js','touch.css','interface.js','interface.css'])cpSync(join(root,'mobile',name),join(out,name));
if(!html.includes('id="settingsDone"')) throw Error('Missing Android settings');
// Preserve the original meshes before generating the mobile variant.
for(const src of scripts.filter(s=>/^dist\/(assets|game)\./.test(s))){
  cpSync(join(out,src),join(out,src.replace('dist/','pc/')));
}
const page=html
  .replace(/(<template id="gameScripts">[\s\S]*?<\/template>)/,'$1<script src="model-mode.js"></script>')
  .replace('<button id="settingsDone"', '<label class="muteMusic"><input type="checkbox" id="mobileProfile" autocomplete="off"> Performance profiler</label><label class="muteMusic" id="modelChoice"><input type="checkbox" id="mobileModels" autocomplete="off" checked><span>Mobile models<small id="modelHint" aria-live="polite"></small></span></label><button id="settingsDone"')
  .replace('<div id="fpsDisplay"', '<pre id="mobileStats" hidden aria-live="off"></pre><div id="fpsDisplay"')
  .replace('</head>','<link rel="stylesheet" href="touch.css"><link rel="stylesheet" href="interface.css"></head>').replace('</body>','<script src="interface.js"></script><script src="touch.js"></script></body>')
  .replace('Left-click or drag to select \u00b7 Right-click to move \u00b7 Right-drag to pan','Tap to select or move \u00b7 Hold and drag to select a group \u00b7 Pinch to zoom');
if(!page.includes('id="mobileModels"')||!page.includes('src="model-mode.js"')) throw Error('Missing model selector');
writeFileSync(join(out,'index.html'),page);

import {optimizeMobile} from './optimize.mjs';
await optimizeMobile(out);
