// Shared build-time mesh tools for original Android buildings.
import sharp from 'sharp';
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,s)=>a.map(v=>v*s);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const unit=a=>mul(a,1/Math.hypot(...a));
export const mix=(a,b,t)=>add(a,mul(sub(b,a),t));
const bytes=a=>Buffer.from(a.buffer).toString('base64');
export function random(seed){
  return ()=>((seed=seed*16807%2147483647)/2147483647);
}
// Project the finished mesh against a hemisphere of sky directions at build time.
// Bake shelter under eaves, railings and roof courses without runtime shadow passes.
function bakeShelter(position,index,color){
  const size=384, rays=36, n=position.length/3;
  const depth=new Float32Array(size*size), visible=new Float32Array(n);
  const x=new Float32Array(n),y=new Float32Array(n),z=new Float32Array(n);
  for(let k=0;k<rays;k++){
    const az=k*2.399963,co=Math.cos(az),si=Math.sin(az),h=(k+.5)/rays,r=Math.sqrt(1-h*h);
    for(let i=0;i<n;i++){
      const a=position[i*3],b=position[i*3+1]-3.3,c=position[i*3+2],t=a*co+c*si;
      x[i]=(c*co-a*si)*22+size/2;
      y[i]=(b*r-t*h)*22+size/2;
      z[i]=b*h+t*r;
    }
    depth.fill(-Infinity);
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];
      const bx=x[b]-x[a],by=y[b]-y[a],cx=x[c]-x[a],cy=y[c]-y[a];
      const det=bx*cy-cx*by;
      if(Math.abs(det)<.001)continue;
      const left=Math.ceil(Math.min(x[a],x[b],x[c])),right=Math.max(x[a],x[b],x[c]);
      const bottom=Math.ceil(Math.min(y[a],y[b],y[c])),top=Math.max(y[a],y[b],y[c]);
      for(let v=bottom;v<=top;v++)for(let u=left;u<=right;u++){
        const f=((u-x[a])*cy-(v-y[a])*cx)/det,g=((v-y[a])*bx-(u-x[a])*by)/det;
        if(f<0||g<0||f+g>1)continue;
        const d=z[a]+f*(z[b]-z[a])+g*(z[c]-z[a]);
        const pixel=v*size+u;
        if(d>depth[pixel])depth[pixel]=d;
      }
    }
    for(let i=0;i<n;i++){
      const gap=depth[Math.round(y[i])*size+Math.round(x[i])]-z[i];
      visible[i]+=gap<.06?1:gap>.8?.32:0;
    }
  }
  for(let i=0;i<color.length;i++)color[i]*=.37+.77*visible[Math.floor(i/3)]/rays;
}
async function grain(){
  const rand=random(400), pixels=Buffer.alloc(256*256);
  const strip=Array.from({length:256},()=>rand()*52);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const p=x+Math.sin(y*.039+x*.075)*1.8+Math.sin(y*.09+x*.11)*.4;
    pixels[y*256+x]=Math.min(255,185+strip[Math.round(p)&255]+rand()*18+14*Math.sin(p*.42));
  }
  const data=await sharp(pixels,{raw:{width:256,height:256,channels:1}}).png().toBuffer();
  return 'data:image/png;base64,'+data.toString('base64');
}

export function workshop(rand,scale=1){
  const position=[],normal=[],color=[],uv=[],index=[];
  function face(points,c,light=1,values=[1,1,1,1],grain=.15){
    const first=position.length/3;
    const n=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
    const offset=rand()*(1-grain);
    points.forEach((v,i)=>{
      position.push(...mul(v,scale));normal.push(...n);
      uv.push(offset+(i===1||i===2?grain:0),i>1?.96:.04);
      for(const shift of [16,8,0])color.push((((c>>shift)&255)/255)**2.2*light*values[i]);
    });
    index.push(first,first+1,first+2);
    if(points.length===4)index.push(first,first+2,first+3);
  }
  function beam(a,b,w,d,c,light=1){
    const dir=unit(sub(b,a));
    const right=mul(unit(cross(dir,Math.abs(dir[2])>.96?[1,0,0]:[0,0,1])),w/2);
    const forward=mul(unit(cross(right,dir)),d/2);
    const ring=p=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,z])=>add(add(p,mul(right,x)),mul(forward,z)));
    const lo=ring(a),hi=ring(b);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face([lo[i],lo[j],hi[j],hi[i]],c,light,[.7,.83,1,.91]);
    }
    face(hi,c,light*1.18);face(lo.reverse(),c,light*.6);
  }
  const box=(x,y,z,w,h,d,c,l)=>beam([x,y-h/2,z],[x,y+h/2,z],w,d,c,l);
  function lathe(x,z,profile,c,sides=9){
    let prev;
    for(const [y,r,light=1] of profile){
      const row=Array.from({length:sides},(_,i)=>{
        const a=i*Math.PI*2/sides;return [x+Math.cos(a)*r,y,z+Math.sin(a)*r];
      });
      if(prev)for(let i=0;i<sides;i++){
        const j=(i+1)%sides;
        face([prev[j],prev[i],row[i],row[j]],c,light,[.72,.72,1,1]);
      }
      prev=row;
    }
  }
  async function finish(){
    bakeShelter(position,index,color);
    if(position.length/3>65535||!normal.every(Number.isFinite))throw Error("Invalid Android building mesh");
    const attrs={};
    for(const [name,list] of Object.entries({position,normal,color,uv}))attrs[name]=bytes(new Float32Array(list));
    return {attrs,index:bytes(new Uint16Array(index)),color:await grain()};
  }
  return {face,beam,box,lathe,finish};
}
