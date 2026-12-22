// Juega de punta a punta un paseo con historia (sin dibujar, salvo en las fotos) y deja una captura por renglón.
//   NODE_PATH=$(npm root -g) node scripts/historias.mjs vela|lucecita|semilla|rincon|monarca [celular|compu] [consulta] [http://…]
// Necesita `npm run build && npm start`. HISTORIAS_SHOTS=<carpeta> guarda las capturas.
import { createRequire } from 'node:module';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const [id, dev='celular', q='', base='http://localhost:8787'] = process.argv.slice(2);
const DIR = process.env.HISTORIAS_SHOTS || '';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(dev==='celular'?{...devices['iPhone 13'],deviceScaleFactor:1.5}:{viewport:{width:1280,height:760}});
  await ctx.addInitScript(() => { localStorage.setItem('huellita.quality.v3','low'); localStorage.setItem('huellita.welcomed','1'); });
  const p = await ctx.newPage(); const errs=[];
  p.on('pageerror',e=>errs.push(e.message+(e.stack||'').split('\n').slice(0,4).join('|'))); p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,300));});
  await p.goto(`${base}/?debug&${q}`); await p.waitForSelector('#enter:not([disabled])',{timeout:90000});
  await p.click('#enter'); await p.waitForTimeout(1500); await p.mouse.click(200,300);
  await p.waitForFunction(()=>window.__huellita?.spirits,{timeout:30000}); await p.waitForTimeout(2500);
  await p.evaluate(()=>{ const H=__huellita; const r=H.renderer; H._r=r.render.bind(r); H.quiet=(v)=>{ r.render = v ? ()=>{} : H._r; }; H.quiet(true); });
  await p.evaluate(()=>{ const H=__huellita; H.controls.placePlayer(new H.THREE.Vector3(6,0,24), new H.THREE.Vector3(8,0,30)); H.controls.snapFollow(); H.startWalk('luca'); });
  await p.waitForFunction(()=>{const c=__huellita.spirits.companion; return c&&c.state==='follow'&&c.pos.distanceTo(__huellita.controls.player.pos)<5},{timeout:60000});
  await p.evaluate((id)=>__huellita.beginStory(id),id);
  let n=0; const shot=async(k)=>{ await p.evaluate(()=>__huellita.quiet(false)); await p.waitForTimeout(700); if (DIR) await p.screenshot({path:`${DIR}/${id}-${dev[0]}-${String(n++).padStart(2,'0')}.png`}); await p.evaluate(()=>__huellita.quiet(true)); };
  let last='',t0=Date.now(),shots=0, lead=false;
  while(Date.now()-t0<150000){
    const s=await p.evaluate(()=>{ const H=__huellita,c=H.spirits.companion,P=H.controls.player; const S=H.stories; if(!S?.on) return {off:1,line:document.querySelector('#toast').textContent};
      const d=c?.pos.distanceTo(P.pos); if((c?.state==='led')&&d>3.3&&!P.moving&&!S.waiting&&H.controls.mode==='follow') H.controls.walkTo(c.pos); if(S.waiting&&!S.action&&S.waiting.at) H.controls.walkTo(S.waiting.at);
      return {line:document.querySelector('#story-line.on')?.textContent||'',act:S.action?.lbl,d,mode:H.controls.mode}; });
    if(s.off){ console.log('FIN:',s.line,((Date.now()-t0)/1000).toFixed(0)+'s'); break; }
    const key=s.line+'|'+(s.act||'');
    if(key!==last){ last=key; console.log(`[${((Date.now()-t0)/1000).toFixed(0)}s] ${s.line} ${s.act?'<'+s.act+'>':''} d=${s.d?.toFixed(1)} ${s.mode}`); if(s.line||s.act) await shot(); if(s.act) await p.evaluate(()=>__huellita.stories.action?.run()); }
    await p.waitForTimeout(120);
  }
  console.log('errores:',errs.slice(0,5)); await b.close();
})();
