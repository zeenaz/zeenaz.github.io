// @ts-check
(() => {
  const page = document.documentElement;
  const field = document.querySelector('.field');
  const motion = document.getElementById('motion');
  const symbol = new XMLSerializer().serializeToString(document.getElementById('symbol'));
  const mark = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(symbol);
  document.getElementById('icon').setAttribute('href', mark);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const languages = document.querySelectorAll('[data-lang]');
  const copy = Array.from(document.querySelectorAll('[data-zh]'), node => ({
    node, en: node.textContent, zh: node.getAttribute('data-zh'),
  }));
  let field3D;
  let paused = false;
  let progress = 0;

  function labelMotion() {
    const labels = page.lang === 'en' ? ['Pause animation', 'Play animation'] : ['暂停动画', '播放动画'];
    motion.setAttribute('aria-label', labels[Number(paused)]);
    motion.classList.toggle('paused', paused);
  }

  for (const button of languages) {
    button.addEventListener('click', () => {
      page.lang = button.getAttribute('data-lang');
      for (const item of languages) item.setAttribute('aria-pressed', String(item === button));
      for (const {node, en, zh} of copy) node.textContent = page.lang === 'en' ? en : zh;
      labelMotion();
    });
  }
  document.getElementById('controls').hidden = false;

  const scene = {elapsed:0, step:0, progress:0, width:0, height:0, hover:0, x:0, y:0, dx:0, dy:0};
  const aim = {hover:0, x:0, y:0};
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const trail = Array.from({length: 8}, (_,i) => {
    const node = document.createElement('i');
    node.className = 'pixel-trace';
    node.setAttribute('aria-hidden', 'true');
    document.body.append(node);
    return {node, x:0, y:0, opacity: .55-i*.067};
  });
  function follow(dt) {
    let x = aim.x, y = aim.y;
    const easing = 1 - Math.exp(-dt*26);
    for (const pixel of trail) {
      pixel.x += (x-pixel.x)*easing;
      pixel.y += (y-pixel.y)*easing;
      x=pixel.x; y=pixel.y;
      const left=(1+x)*scene.width/2, top=(1-y)*scene.height/2;
      const distance=Math.hypot((x-aim.x)*scene.width,(y-aim.y)*scene.height);
      pixel.node.style.transform='translate('+left+'px,'+top+'px)';
      pixel.node.style.opacity=String(pixel.opacity*Math.min(1,distance/30));
    }
  }
  let raf=0, last=0;
  function tick(now) {
    if (!field3D || paused || document.hidden) return;
    const dt=last ? Math.min(.25,(now-last)/1000) : 0;
    last=now;
    scene.elapsed+=dt;
    scene.step=Math.min(3,dt*60);
    const x=scene.x, y=scene.y;
    const ease=1-Math.pow(.78,scene.step);
    scene.x+=(aim.x-x)*ease;
    scene.y+=(aim.y-y)*ease;
    scene.hover+=(aim.hover-scene.hover)*(1-Math.exp(-dt*8));
    scene.dx=(scene.x-x)*aim.hover/Math.max(.25,scene.step);
    scene.dy=(scene.y-y)*aim.hover/Math.max(.25,scene.step);
    if (page.classList.contains('pixel-pointer')) follow(dt);
    field3D.draw(scene);
    raf=requestAnimationFrame(tick);
  }
  function wake() {
    cancelAnimationFrame(raf);
    last=0;
    if (!document.hidden && !paused && field3D) raf=requestAnimationFrame(tick);
  }
  function layout() {
    scene.width=field.clientWidth;
    scene.height=field.clientHeight;
    const offset=scrollY/scene.height;
    const amount=Math.max(0, Math.min(1,(offset-.22)/.56));
    progress=amount*amount*(3-2*amount);
    scene.progress=progress;
    page.style.setProperty('--frame',String(progress));
    page.style.setProperty('--fade',String(Math.max(0, Math.min(1, offset/.22))));
    page.classList.toggle('light',progress>0);
    if (progress>0) {
      release();
      scene.elapsed=Math.max(2.6,scene.elapsed);
    }
    if (paused) field3D.draw(scene);
  }
  function point(event) {
    if (paused || !field3D) return;
    if (event.target.closest('button,a,header')) { release(); return; }
    aim.x=event.clientX*2/scene.width-1;
    aim.y=1-event.clientY*2/scene.height;
    if (!aim.hover) {
      scene.x=aim.x;
      scene.y=aim.y;
    }
    if (progress===0 && finePointer.matches && event.pointerType==='mouse' && !page.classList.contains('pixel-pointer')) {
      for (const pixel of trail) { pixel.x=aim.x; pixel.y=aim.y; }
      page.classList.add('pixel-pointer');
    }
    aim.hover=1;
  }
  function release() {
    aim.hover=0;
    page.classList.remove('pixel-pointer');
  }
  window.addEventListener('blur',release);
  page.addEventListener('pointermove',point,{passive:true});
  page.addEventListener('pointerdown',point,{passive:true});
  page.addEventListener('pointerleave',release);
  page.addEventListener('pointercancel',release);
  page.addEventListener('pointerup',event=>{ if (event.pointerType==='touch') release(); });
  motion.addEventListener('click', () => {
    paused=!paused;
    if (paused) {
      scene.elapsed=Math.max(scene.elapsed,2.6);
      release();
      scene.step=scene.dx=scene.dy=0;
      field3D.draw(scene);
    }
    labelMotion();
    wake();
  });
  function fallback() {
    cancelAnimationFrame(raf);
    release();
    page.classList.remove('animated','light');
    motion.hidden=true;
    window.removeEventListener('scroll',layout);
    window.removeEventListener('resize',layout);
    field3D?.dispose();
    field3D=null;
  }
  function run() {
    if (reduced.matches || typeof GreenField==='undefined') return;
    try {
      field3D=GreenField.create(field);
      if (!field3D) return;
      const atEnd=scrollY>0 && scrollY+innerHeight>=page.scrollHeight-1;
      page.classList.add('animated');
      if (atEnd) window.scrollTo({top:page.scrollHeight,behavior:'instant'});
      field3D.canvas.addEventListener('webglcontextlost',fallback,{once:true});
      scene.elapsed=scrollY?2.6:0;
      paused=false;
      labelMotion();
      motion.hidden=false;
      layout();
      window.addEventListener('scroll',layout,{passive:true});
      window.addEventListener('resize',layout);
      wake();
    } catch (error) {
      console.warn('Static logo fallback',error);
      fallback();
    }
  }
  document.addEventListener('visibilitychange',wake);
  reduced.addEventListener('change',()=>reduced.matches?fallback():run());
  run();
})();
