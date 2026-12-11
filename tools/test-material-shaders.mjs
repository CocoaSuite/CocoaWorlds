// Compile and draw the portable node catalog in a real headless WebGL2 context.
// Run after npm ci: node tools/test-material-shaders.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const catalog = JSON.parse(readFileSync(new URL('../docs/cocoamat/nodes.json', import.meta.url), 'utf8'));
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const results = await page.evaluate(c => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) throw new Error('WebGL2 unavailable');
    const size=16;
    function compile(kind,src) {
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,src);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    }
    const vert=compile(gl.VERTEX_SHADER,c.vertexShader);
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    function texture(n,pixels) {
      const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
      return t;
    }
    const data=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){const k=(y*size+x)*4;data.set([x*17,y*17,(x+y)*8,255],k);}
    const source=texture(size,data),output=texture(size,null);
    const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,output,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete framebuffer');
    gl.viewport(0,0,size,size);
    const errors=[];let draws=0;
    const rgb=hex=>[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16)/255);
    for(const d of c.nodes) {
      let prog,frag;
      try {
        const decl=['uniform float u_px;'];
        for(const p of d.params) {
          if(p.kind==='color')decl.push('uniform vec3 p_'+p.id+';');
          else if(p.kind==='ramp')decl.push('uniform vec3 p_'+p.id+'_c[8];','uniform float p_'+p.id+'_t[8];','uniform float p_'+p.id+'_n;');
          else if(p.kind==='image')decl.push('uniform sampler2D p_'+p.id+';','uniform float p_'+p.id+'_ok;');
          else decl.push('uniform float p_'+p.id+';');
        }
        for(const i of d.inputs) {
          const fallback=i.fallback.map(x=>x.toFixed(4)).join(', ');
          decl.push('uniform sampler2D i_'+i.id+';','uniform float h_'+i.id+';',
            'vec4 inC_'+i.id+'(vec2 uv) { return h_'+i.id+' > 0.5 ? textureLod(i_'+i.id+', uv, 0.) : vec4('+fallback+', 1.); }',
            'float inG_'+i.id+'(vec2 uv) { return dot(inC_'+i.id+'(uv).rgb, vec3(0.2126, 0.7152, 0.0722)); }');
        }
        frag=compile(gl.FRAGMENT_SHADER,['#version 300 es','precision highp float;','precision highp int;','in vec2 vUv;','out vec4 outColor;',c.library,decl.join('\n'),'void main() {','vec2 uv=vUv;',d.glsl,'}'].join('\n'));
        prog=gl.createProgram();gl.attachShader(prog,vert);gl.attachShader(prog,frag);gl.bindAttribLocation(prog,0,'a_pos');gl.linkProgram(prog);
        if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));
        gl.useProgram(prog);
        const loc=name=>gl.getUniformLocation(prog,name);
        const f=(name,v)=>gl.uniform1f(loc(name),v);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,source);f('u_px',1/size);
        for(const p of d.params) {
          const k='p_'+p.id,v=p.default;
          if(p.kind==='color')gl.uniform3fv(loc(k),rgb(v));
          else if(p.kind==='ramp'){
            const colors=[],ts=[];for(let j=0;j<8;j++){const s=v[Math.min(j,v.length-1)];colors.push(...rgb(s.color));ts.push(j<v.length?s.at:2);}
            gl.uniform3fv(loc(k+'_c[0]'),colors);gl.uniform1fv(loc(k+'_t[0]'),ts);f(k+'_n',v.length);
          } else if(p.kind==='image'){gl.uniform1i(loc(k),0);f(k+'_ok',0);}
          else f(k,p.kind==='choice'?p.options.findIndex(o=>o.value===v):Number(v));
        }
        for(const i of d.inputs)gl.uniform1i(loc('i_'+i.id),0);
        const pixels=new Uint8Array(size*size*4);
        const draw=()=>{gl.drawArrays(gl.TRIANGLES,0,3);gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);const error=gl.getError();if(error!==gl.NO_ERROR)throw new Error('WebGL error '+error);if(!pixels.some((p,i)=>i%4===3&&p===255))throw new Error('No opaque output');draws++;};
        for(const linked of [0,1]){for(const i of d.inputs)f('h_'+i.id,linked);draw();}
        if(['shape','blend','math'].includes(d.type)){
          const choice=d.params.find(p=>p.kind==='choice');
          for(let j=0;j<choice.options.length;j++){f('p_'+choice.id,j);draw();}
        }
        if(d.type==='normalFormatConverter'){
          draw();for(let k=0;k<pixels.length;k+=4){if(Math.abs(pixels[k]-data[k])>1||Math.abs(pixels[k+1]-(255-data[k+1]))>1||Math.abs(pixels[k+2]-data[k+2])>1)throw new Error('Normal format pixel mismatch');}
        }
      }catch(e){errors.push(d.type+': '+e.message);}
      finally{if(prog)gl.deleteProgram(prog);if(frag)gl.deleteShader(frag);}
    }
    return {nodes:c.nodes.length,draws,errors};
  },catalog);
  console.log(JSON.stringify(results,null,2));
  assert.deepEqual(results.errors,[]);
} finally {await browser.close();}
