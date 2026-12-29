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
  let field3D, formTitle;
  let paused = false;
  let progress = 0;

  function labelMotion() {
    const labels = page.lang === 'en' ? ['Pause animation', 'Play animation'] : ['暂停动画', '播放动画'];
    motion.setAttribute('aria-label', labels[Number(paused)]);
    motion.classList.toggle('paused', paused);
  }

  function setLanguage(lang) {
    const atFooter = scrollY > 0 && scrollY + innerHeight >= page.scrollHeight - 1;
    const films = document.getElementById('films');
    const atFilmsStart = Math.abs(films.getBoundingClientRect().top) < 2;
    const filmsTop = films.offsetTop;
    page.lang = lang;
    for (const button of languages) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-lang') === lang));
    }
    for (const {node, en, zh} of copy) node.textContent = lang === 'en' ? en : zh;
    labelMotion();
    if (atFilmsStart) {
      window.scrollBy({top:films.offsetTop-filmsTop, behavior:'instant'});
    } else if (atFooter) {
      window.scrollTo({top:page.scrollHeight, behavior:'instant'});
    }
  }
  for (const button of languages) {
    button.addEventListener('click', () => setLanguage(button.getAttribute('data-lang')));
  }
  setLanguage(new URLSearchParams(location.search).get('lang') === 'zh' ? 'zh-CN' : 'en');
  document.getElementById('controls').hidden = false;

  // The covers are local. Only request the selected film after a click.
  const player = document.querySelector('dialog');
  const video = player.querySelector('video');
  const videoError = player.querySelector('.player-error');
  let opener;
  function showVideoError() {
    if (player.open && video.hasAttribute('src')) videoError.removeAttribute('hidden');
  }
  video.addEventListener('error', showVideoError);
  for (const film of document.querySelectorAll('a.film')) {
    film.addEventListener('click', event => {
      if (!player.showModal || !(event instanceof MouseEvent) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = film;
      release();
      const name = film.querySelector('.film-name').textContent;
      document.getElementById('player-title').textContent = name;
      video.setAttribute('aria-label', name);
      videoError.setAttribute('hidden', '');
      const source = film.getAttribute('href');
      videoError.querySelector('a').href = source;
      video.poster = film.querySelector('img').src;
      video.src = source;
      player.showModal();
      wake();
      video.play().catch(error => {
        if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') showVideoError();
      });
    });
  }
  player.addEventListener('click', event => {
    if (event.target === player) player.close();
  });
  player.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
    opener?.focus({preventScroll:true});
    wake();
  });

  const scene = {elapsed:0, step:0, progress:0, width:0, height:0, hover:0, x:0, y:0, dx:0, dy:0};
  // Both interfaces share one wordmark, even during the opening animation.
  const title = document.getElementById('name');
  const wordmark = title.querySelector('img');
  function prepareTitle() {
    if (!field3D || paused || scene.elapsed > .8 || scrollY > 0) return;
    const rect = title.getBoundingClientRect();
    const em = rect.height;
    const pad = Math.ceil(em * .9);
    const layer = document.createElement('canvas');
    layer.className = 'title-grains';
    layer.setAttribute('aria-hidden', 'true');
    layer.width = Math.ceil(rect.width) + 2 * pad;
    layer.height = Math.ceil(rect.height) + 2 * pad;
    layer.style.left = layer.style.top = -pad + 'px';
    const ctx = layer.getContext('2d', {willReadFrequently:true});
    if (!ctx) return;
    ctx.drawImage(wordmark, pad, pad, rect.width, rect.height);
    const {width, height} = layer;
    let mask;
    try {
      mask = ctx.getImageData(0,0,width,height).data;
    } catch {
      // Some file URLs block reading a sibling SVG. Keep the static wordmark.
      return;
    }
    const grains = [];
    const spacing = Math.max(2, em / 44);
    for (let row=pad; row<height-pad/2; row+=spacing) {
      for (let col=pad; col<width-pad; col+=spacing) {
        const x=col+Math.random()*spacing, y=row+Math.random()*spacing;
        if (mask[(Math.floor(y)*width+Math.floor(x))*4+3] < 120) continue;
        grains.push({x,y,dx:(Math.random()-.5)*em,dy:(Math.random()-.5)*em*1.5,
          delay:.44*x/width+.46*Math.random(), size:Math.min(2.4,spacing*(.28+Math.random()*.33))});
      }
    }
    ctx.clearRect(0,0,width,height);
    ctx.fillStyle = '#fcfbf8';
    title.append(layer);
    formTitle = (time) => {
      if (time >= 2.45 || paused || reduced.matches) {
        layer.remove();
        title.style.removeProperty('--glass');
        formTitle = null;
        return;
      }
      const fill = Math.max(0, Math.min(1, (time-.94)/1.43));
      title.style.setProperty('--glass', String(.21+.65*fill*fill*(3-2*fill)));
      ctx.clearRect(0,0,width,height);
      ctx.globalAlpha = Math.min(1,time*3) * Math.min(1,(2.45-time)*1.65);
      for (const g of grains) {
        const t = Math.max(0,Math.min(1,(time-g.delay)/1.24));
        const drift = (1-t)*(1-t);
        ctx.fillRect(g.x+drift*(g.dx+g.dy*t),g.y+drift*(g.dy-g.dx*t),g.size,g.size);
      }
    };
    formTitle(scene.elapsed);
  }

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
    if (!field3D || paused || document.hidden || player.open || offscreen) return;
    const dt=last ? Math.min(.25,(now-last)/1000) : 0;
    last=now;
    scene.elapsed+=dt;
    formTitle?.(scene.elapsed);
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
    if (!document.hidden && !paused && field3D && !player.open && !offscreen) raf=requestAnimationFrame(tick);
  }
  let offscreen = false;
  function layout() {
    if (field.clientWidth!==scene.width || field.clientHeight!==scene.height || scrollY>0) formTitle?.(2.6);
    scene.width=field.clientWidth;
    scene.height=field.clientHeight;
    // Once the transition ends, let a long introduction scroll past the artwork.
    page.style.setProperty('--tail', Math.max(0, scrollY - scene.height) + 'px');
    const offset=scrollY/scene.height;
    if (offscreen !== (offset >= 2)) {
      offscreen = offset >= 2;
      wake();
    }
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
    if (paused || !field3D || player.open || offscreen) return;
    if (event.target.closest('button,a,header')) { release(); return; }
    aim.x=event.clientX*2/scene.width-1;
    aim.y=1-(event.clientY+Math.max(0,scrollY-scene.height))*2/scene.height;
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
      formTitle?.(2.6);
      scene.elapsed=Math.max(scene.elapsed,2.6);
      release();
      scene.step=scene.dx=scene.dy=0;
      field3D.draw(scene);
    }
    labelMotion();
    wake();
  });
  function fallback() {
    formTitle?.(2.6);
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
      wordmark.decode().then(prepareTitle, () => {});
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
