import sys, json
from playwright.sync_api import sync_playwright
S='/tmp/claude-0/-home-claude/1405b9eb-a205-531a-aba0-297d2a2dad54/scratchpad/'
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':1280,'height':720},bypass_csp=True).new_page()
    pg.on('console',lambda m: errs.append(m.text) if m.type in('error','warning') else None)
    pg.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)))
    pg.add_init_script("window.__PC_MANUAL=true;")
    pg.goto('http://localhost:8765/src/renderer/index.html'); pg.wait_for_function('window.PC && PC.app && PC.app.ready',timeout=15000)
    # drive every state through the real update/render path
    res=pg.evaluate("""()=>{
      const a=PC.app,c=a.cat,out={}; const realDecide=a.brain.decide.bind(a.brain); a.brain.decide=()=>{};
      const run=(name,fn,secs=3)=>{ try{ fn(); let n=0; for(let i=0;i<secs*60;i++){a.step(1/60);a.render();n++; if(c.done&&!c.busy&&c.state!=='PETTED'){} } out[name]=c.state+'/'+c.cur.pose; }catch(e){out[name]='ERR '+e.stack.split('\\n').slice(0,3).join('|');} };
      const W=PC.world;
      run('SIT',()=>c.go('SIT',{act:'sit',dur:2}));
      run('SIT-lie',()=>c.go('SIT',{act:'lie',dur:2}));
      for(const act of ['stand','look','tilt','meow','tailflick','watch','lookback']) run('IDLE-'+act,()=>c.go('IDLE',{act}));
      run('WALK',()=>c.go('WALK',{tx:c.x+300,ty:c.y}));
      run('RUN',()=>c.go('RUN',{tx:c.x-500,ty:c.y}));
      run('JUMP',()=>c.go('JUMP',{h:100,dx:80}),2);
      run('SLEEP',()=>c.go('SLEEP',{dur:4}),3);
      run('WAKE',()=>c.go('WAKE'));
      run('STRETCH',()=>c.go('STRETCH',{}));
      run('YAWN',()=>c.go('STRETCH',{act:'yawn',dur:1.9}));
      for(const act of ['lick','ears','wash']) run('GROOM-'+act,()=>c.go('GROOM',{act}));
      for(const act of ['paws','tail','roll']) run('PLAY-'+act,()=>c.go('PLAY',{act}));
      run('PLAY-ball',()=>{PC.toys.spawnBall(c.x+150,c.y,-1);c.go('PLAY',{act:'ball'});},6);
      run('PLAY-eat',()=>{PC.toys.spawnBowl(c.x+200,c.y);c.go('PLAY',{act:'eat'});},12);
      run('PETTED-pet',()=>{c.go('PETTED',{act:'pet'});c.petting=true;},2);
      run('PETTED-happy',()=>c.go('PETTED',{act:'happy'}));
      run('PETTED-menu',()=>c.go('PETTED',{act:'menuPet'}),4);
      for(const act of ['startled','surprised','annoyed']) run('STARTLED-'+act,()=>c.go('STARTLED',{act}));
      run('DRAGGED',()=>{c.pickUp(c.x,c.y-50);c.dragTo(c.x+100,c.y-150);},1);
      run('DROP',()=>{c.release(100,200);},3);
      a.brain.decide=realDecide; return out; }""")
    print(json.dumps(res,indent=1))
    # autonomous brain soak: 10 simulated minutes
    soak=pg.evaluate("""()=>{ const a=PC.app,c=a.cat; const seen={}; let frames=0,errs=0;
      PC.toys.ball=null;PC.toys.bowl=null;
      for(let i=0;i<60*600;i++){ try{ a.step(1/60); if(i%6==0)a.render(); }catch(e){errs++; if(errs<3) seen['ERR'+e.message]=1;} seen[c.state]=(seen[c.state]||0)+1; }
      const m=c.cur.pose; return {seen, x:c.x, y:c.y, finite:[c.x,c.y,c.z].every(Number.isFinite), pers:a.pers.serialize()}; }""")
    print(json.dumps(soak,indent=1))
    pg.evaluate("PC.app.cat.go('SIT',{act:'sit',dur:5});for(let i=0;i<30;i++){PC.app.step(1/60);PC.app.render();}")
    pg.screenshot(path=S+'shot_sit.png',clip={'x':0,'y':400,'width':1280,'height':320})
    b.close()
print('ERRORS:',errs[:10])
