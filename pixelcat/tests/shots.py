from playwright.sync_api import sync_playwright
S='/tmp/claude-0/-home-claude/1405b9eb-a205-531a-aba0-297d2a2dad54/scratchpad/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':1280,'height':720},bypass_csp=True,device_scale_factor=2).new_page()
    pg.add_init_script("window.__PC_MANUAL=true")
    pg.goto('http://localhost:8765/src/renderer/index.html'); pg.wait_for_function('window.PC && PC.app && PC.app.ready'); pg.wait_for_timeout(1300)
    pg.evaluate("PC.app.brain.decide=()=>{}")
    def shot(name,js,n,clip):
        pg.evaluate(js); pg.evaluate(f"for(let i=0;i<{n};i++){{PC.app.step(1/60);PC.app.render();}}"); pg.screenshot(path=S+name+'.png',clip=clip)
    c={'x':440,'y':430,'width':420,'height':200}
    shot('s_run',"const c=PC.app.cat;Object.assign(c,{x:500,y:600});c.go('RUN',{tx:900,ty:600,speedMul:0.6})",27,{'x':380,'y':420,'width':560,'height':200})
    shot('s_tail',"const c=PC.app.cat;Object.assign(c,{x:640,y:600,dir:1});c.go('IDLE',{act:'tailflick'})",40,c)
    shot('s_menupet',"const c=PC.app.cat;Object.assign(c,{x:640,y:600,dir:1});c.go('PETTED',{act:'menuPet'})",70,c)
    shot('s_roll',"const c=PC.app.cat;Object.assign(c,{x:640,y:600,dir:1});c.go('PLAY',{act:'roll'})",90,c)
    b.close()
