// The stroke, two faint orbital traces and one moving bead are made solely of points.
const GreenField = (() => {
  const TAU = 2 * Math.PI;
  function particles() {
    let seed = 50130;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const spread = () => random() + random() + random() - 1.5;
    const points = [];
    // xyz = position or orbital coordinates. The final three values vary each grain.
    function add(x, y, z, family, plane) {
      points.push(x, y, z, family, plane, random(), random(), random());
    }

    // Sample both original SVG strokes separately. The mark's open loop
    // carries its own depth and stays distinct from the two faint orbits.
    const mask = document.createElement('canvas');
    mask.width = mask.height = 768;
    const ctx = mask.getContext('2d', {willReadFrequently:true});
    ctx.scale(3, 3);
    function sample(id, count) {
      const path = document.getElementById(id);
      const shape = new Path2D(path.getAttribute('d'));
      const ring = id === 'orbit';
      ctx.clearRect(0, 0, 256, 256);
      if (ring) {
        ctx.lineWidth = Number(path.getAttribute('stroke-width'));
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.stroke(shape);
      } else {
        ctx.fill(shape, 'evenodd');
      }
      const pixels = ctx.getImageData(0, 0, 768, 768).data;
      const inside = [];
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 127) inside.push((i-3)/4);
      if (!inside.length) throw Error('Empty symbol path');
      for (let i = 0; i < count; i++) {
        const k = inside[Math.floor(random() * inside.length)];
        const x = (k % 768 + random()) / 3 - 128;
        const y = 128 - (Math.floor(k / 768) + random()) / 3;
        const mist = i % 16 === 0 ? 4.3 : .43;
        const z = ring ? .32*x - y : 9*Math.sin(y*.032);
        add(x + spread()*mist, y + spread()*mist, spread()*(ring ? 4 : 9) + z, 0, ring ? 1 : 0);
      }
    }
    sample('function', 21300);
    sample('orbit', 12300);

    const dot = Number(document.getElementById('dot').getAttribute('r'));
    // Exactly two fine tracks. No extra satellite, trail or asteroid belt.
    for (const [plane, radius, count] of [[0, 107, 4500], [1, 121, 3900]]) {
      for (let i = 0; i < count; i++) {
        add(random()*TAU, radius + spread()*.96, spread()*.85, 1, plane);
      }
    }
    for (let i = 0; i < 2800; i++) {
      const t = random()*TAU, h = random()*2-1, r = dot * Math.cbrt(random());
      const s = r * Math.sqrt(1-h*h);
      add(Math.cos(t)*s, Math.sin(t)*s, h*r, 2, 0);
    }
    for (let i=0; i<3200; i++) add(spread()*410,spread()*260,spread()*98,3,0);
    return new Float32Array(points);
  }

  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 home;
    layout(location=1) in vec2 group;
    layout(location=2) in vec3 seed;
    layout(location=3) in vec4 state;
    out vec4 response;
    uniform vec2 centre, scale, tilt;
    uniform vec3 simulation;
    uniform vec4 pointer;
    uniform float time, intro, size, heading;
    out vec4 tint;
    const float TAU=6.28318531;
    mat2 rotate(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    vec3 orbit(int layer, float angle, float r, float z) {
      float a=layer==0 ? .325 : -.54;
      float h=layer==0 ? .28 : .315;
      float d=sqrt(1.-h*h);
      vec3 major=vec3(cos(a),sin(a),0.);
      vec3 minor=vec3(-sin(a)*h,cos(a)*h,-d);
      return r*(cos(angle)*major+sin(angle)*minor)+cross(major,minor)*z;
    }
    void main(){
      int family=int(group.x), layer=int(group.y);
      vec3 p=home;
      float phase=seed.x*TAU;
      float opacity=1., weight=1., spread=.7;
      float speed=layer==0 ? 1. : -.8;
      float bead=.52+time*TAU/10.;
      if(family==0){
        opacity=layer==1 ? .99 : .91;
        spread=.53+pow(seed.z,14.)*1.85;
      }else if(family==1){
        float angle=home.x+time*speed*(.27+seed.y*.13);
        p=orbit(layer,angle,home.y,home.z);
        opacity=layer==0 ? .40 : .27;
        weight=.69;
        spread=.29;
      }else if(family==2){
        p.xz=rotate(time*.84)*p.xz;
        p+=orbit(0,bead,107.,0.);
        opacity=.89; weight=1.; spread=.52;
      }else{
        p+=vec3(sin(time*.19+phase),cos(time*.27+seed.y*38.),0.)*14.;
        opacity=.47; weight=1.04;
      }
      // Small ambient motion remains visible when the pointer leaves.
      p+=vec3(cos(time+phase),sin(time*.84+seed.z*27.),cos(time*.71+seed.y*33.))*spread;
      p.yz=rotate(tilt.y)*p.yz;
      p.xz=rotate(tilt.x)*p.xz;
      // Particle state is independent of its orbit. Work in CSS pixels so a
      // stroke feels the same at both ends of the scroll transition.
      float w=1.-p.z/740.;
      float px=simulation.x, dt=simulation.y;
      vec2 offset=state.xy, velocity=state.zw;
      vec2 pos=p.xy*px/w+offset;
      vec2 d=pos-pointer.xy;
      vec2 drag=clamp(pointer.zw/40.,-1.,1.);
      // Hover scatters the original patch in many directions. Each grain
      // follows its own drifting target instead of gathering at a fixed radius.
      float reach=clamp(px*37.,54.,112.);
      vec2 anchor=d-offset;
      float hover=simulation.z*exp(-dot(anchor,anchor)/(reach*reach));
      float stroke=min(1.,length(drag)*3.)*exp(-dot(d,d)/(1.85*reach*reach));
      float energy=max(hover,stroke);
      float angle=phase+time*(.38+seed.y*.81)+.52*sin(time*1.7+seed.z*TAU);
      vec2 scatter=vec2(cos(angle),sin(angle))*reach*sqrt(seed.z)*(.65+seed.y);
      vec2 q=pos*.024+vec2(time*.35,-time*.2)+seed.yz*.34;
      vec2 curl=vec2(cos(q.y)+.6*cos(q.y*2.3+q.x),-sin(q.x)-.6*cos(q.x*2.+q.y));
      vec2 swirl=vec2(-d.y,d.x)*inversesqrt(dot(d,d)+420.);
      float mobility=.45+seed.x*1.1;
      vec2 impulse=(drag*2.4*stroke+(swirl*.39+curl*.59)*energy)*mobility;
      float spring=.03*(.65+.7*seed.x);
      velocity+=(impulse-.08*velocity*energy+(scatter*hover-offset)*spring)*dt;
      velocity*=pow(mix(.93,.955,energy),dt);
      offset+=velocity*dt;
      response=vec4(offset,velocity);
      vec2 ndc=centre+scale*(p.xy/w+offset/px);
      float t=smoothstep(0.,1.,clamp((intro-.18*seed.y)/.82,0.,1.));
      vec2 start=vec2(cos(phase),sin(phase))*(1.52+seed.z);
      ndc=mix(rotate((1.-t)*1.23)*start,ndc,t);
      gl_Position=vec4(ndc*w,-p.z/475.,w);

      float nearSide=smoothstep(-110.,110.,p.z);
      float spark=pow(seed.z, family==3 ? 4. : 12.);
      float twinkle=.88+.12*cos(time*(1.+seed.x)+seed.y*39.);
      vec3 c=mix(vec3(.54,.73,.49),vec3(.79,.875,.795),clamp((p.y+108.)/216.,0.,1.)*.72);
      if(family==0 && layer==1) c=mix(c,vec3(.94,1.,.90),.34);
      float trace=smoothstep(1.,42.,length(offset));
      c=mix(c,vec3(.42,.64,.31),trace*.82);
      float light=(.62+.46*seed.x)*twinkle;
      float depth=family==0 ? (layer==1 ? 1.04 : .98) : family==2 ? 1.02 : mix(.74,1.14,nearSide);
      // Leave the type readable as the bead passes behind it.
      float underType = 1. - smoothstep(.11, .38, abs(ndc.y - .05));
      light *= 1. - heading * underType;
      tint=vec4(c*light*depth,opacity*smoothstep(.0,.12,intro));
      gl_PointSize=clamp(size*weight*(1.+spark*1.65)/w,1.,6.);
    }
  `;
  const fragment = `#version 300 es
    precision highp float;
    in vec4 tint;
    out vec4 color;
    void main(){
      float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
      color=vec4(tint.rgb*mix(.72,1.24,grain),tint.a);
    }
  `;
  function create(host) {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', {alpha:false, antialias:true});
    if (!gl) return null;
    const program = gl.createProgram();
    function attach(type, source) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,vertex);
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.transformFeedbackVaryings(program,['response'],gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const u = {};
    for (const key of ['centre','scale','tilt','pointer','time','intro','size','heading','simulation']) {
      u[key] = gl.getUniformLocation(program,key);
    }
    const data = particles();
    const pointCount = data.length/8;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    for (const [location,count,offset] of [[0,3,0],[1,2,3],[2,3,5]]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,count,gl.FLOAT,false,32,offset*4);
    }
    // Alternate the two buffers. One draw moves and renders all 48,000 grains.
    const states=[gl.createBuffer(),gl.createBuffer()];
    for (const state of states) {
      gl.bindBuffer(gl.ARRAY_BUFFER,state);
      gl.bufferData(gl.ARRAY_BUFFER,pointCount*4*Float32Array.BYTES_PER_ELEMENT,gl.DYNAMIC_COPY);
    }
    let current=0;
    gl.enableVertexAttribArray(3);
    gl.clearColor(35/255,62/255,50/255,1);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    host.append(canvas);

    function draw({elapsed,step,progress,hover,x,y,dx,dy,width,height}) {
      const ratio=Math.min(2,window.devicePixelRatio);
      const w=Math.round(width*ratio), h=Math.round(height*ratio);
      if (!w || !h) return;
      if (canvas.width!==w || canvas.height!==h) {
        canvas.width=w; canvas.height=h;
        gl.viewport(0,0,w,h);
      }
      const portrait=width/height<=.9;
      // The original full-viewport hero centres the mark behind the wordmark.
      const from = Math.min(height*.72/204, width*.925/220);
      const to = portrait ? Math.min(width*.74/254,height*.265/216)
                          : Math.min(width*.35/245,height*.51/215);
      const scale=from+(to-from)*progress;
      const cx=portrait ? 0 : .495*progress;
      const cy=portrait ? .075+.335*progress : .02*progress;
      const t=Math.max(0,elapsed-2.38);
      gl.uniform1f(u.time,t);
      gl.uniform1f(u.heading,(portrait ? .32 : .25) * (1-progress));
      gl.uniform1f(u.intro,Math.min(1,elapsed/2.6));
      gl.uniform1f(u.size,Math.min(4.,scale*ratio*.44));
      gl.uniform2f(u.centre,cx,cy);
      gl.uniform2f(u.scale,2*scale/width,2*scale/height);
      const sx=width/2, sy=height/2;
      gl.uniform3f(u.simulation,scale,step,hover);
      gl.uniform4f(u.pointer,(x-cx)*sx,(y-cy)*sy,dx*sx,dy*sy);
      gl.uniform2f(u.tilt,.085+.145*Math.sin(t*.49)+x*hover*.28,.03+.092*Math.sin(t*.69+.3)-y*hover*.19);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.bindBuffer(gl.ARRAY_BUFFER,states[current]);
      gl.vertexAttribPointer(3,4,gl.FLOAT,false,0,0);
      current=1-current;
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,states[current]);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS,0,pointCount);
      gl.endTransformFeedback();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
    }
    function dispose() {
      for (const state of states) gl.deleteBuffer(state);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      canvas.remove();
    }
    return {canvas,draw,dispose};
  }
  return {create};
})();
