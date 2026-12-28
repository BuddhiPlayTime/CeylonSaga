import {workshop,random} from './workshop.mjs';

const oak=0xe7743c,light=0xff9856,dark=0xa04322,rope=0xffbd63,iron=0x50423c,brass=0xf39b42;
export async function makeBallistaPart(name){
  const rand=random(672);
  const {face,beam,box,lathe,finish}=workshop(rand);
  const bar=(a,b,r,c)=>beam(a,b,r,r,c);
  const ring=(x,z,y,r,h,c,n=12)=>lathe(x,z,[[y,r],[y+h*.22,r*1.035],[y+h*.8,r*1.035],[y+h,r]],c,n);
  if(name==='Foundation'){
    const heart=0xb75525,honey=0xff9e52,post=0xf58840;
    const deck=[0xf6b66c,0xeaa35b,0xedaa5e,0xffc279,0xde924e];
    // Lay boards along their long axis so the baked grain follows the cut.
    for(let i=0;i<16;i++){
      const z=(i-7.5)*.338;
      beam([-2.705,5.708,z],[2.705,5.708,z],.173,.332,deck[i%deck.length]);
    }
    for(const s of [-1,1])for(const side of [true,false]){
      const pt=(u,y,d=0)=>side?[s*(2.55+d),y,u]:[u,y,s*(2.55+d)];
      const run=(u,y,w,h,d,c,l=1)=>beam(pt(u-w/2,y),pt(u+w/2,y),h,d,c,l);
      // Rough-sawn planks with a recessed lower edge and a sunlit bevel.
      function board(u,y,w){
        const c=0xfc8c42,shade=1.04+rand()*.18,d=.124+rand()*.027;
        const profile=[[-.194,.081],[-.147,d],[.139,d],[.187,d-.046],[.187,-.12],[-.194,-.12]];
        for(let i=0;i<profile.length;i++){
          const edge=(k,v)=>pt(u+v*w/2,y+profile[k][0],profile[k][1]);
          const j=(i+1)%profile.length;
          const quad=[edge(i,-1),edge(j,-1),edge(j,1),edge(i,1)];
          if((side?1:-1)*s<0)quad.reverse();
          face(quad,c,shade*[.56,1.07,1.34,.98,.66,.54][i],[.87,1,1,.87],.084);
        }
        // Small tapered checks, inset to leave room for the corner bindings.
        const v=u-w*.31+rand()*w*.47;
        const h=y+rand()*.16-.08;
        face([pt(v,h,d+.003),pt(v+.29*w,h+.018,d+.003),pt(v+.054,h-.018,d+.003)],heart,.85);
      }
      for(let j=0;j<14;j++){
        const y=.292+j*.392;
        if(!side&&j>=5&&j<=7){
          for(const k of [-1,1])board(k*1.49,y,2.08);
        }else board(0,y,5.08);
      }
      for(const y of [.35,3.89,5.49,7.03]){
        run(0,y,5.42,.298,.424,post,1.32);
        bar(pt(-2.38,y+.115,.211),pt(2.38,y+.115,.211),.048,honey);
      }
      for(let i=-3;i<=3;i++)run(i*.589,6.345,.233,1.119,.247,post,1.07);
      for(const k of [-1,1]){
        for(const y of [.37,3.85]){
          run(k*1.81,y,.22,.205,.804,honey);
          bar(pt(k*1.81,y,.402),pt(k*1.81,y,.422),.109,heart);
        }
        for(const [a,b,h,v] of [[2.24,1.18,4.06,5.36],[2.21,1.19,.5,1.53]]){
          bar(pt(k*a,h,.204),pt(k*b,v,.204),.194,post);
          for(const t of [.14,.86]){
            const u=k*(a+(b-a)*t),y=h+(v-h)*t;
            bar(pt(u,y,.295),pt(u,y,.334),.083,dark);
          }
        }
        if(side)bar(pt(k*2.14,.57,.196),pt(0,3.73,.196),.196,heart);
      }
      if(!side){
        for(const y of [2,3.29])run(0,y,1.793,.186,.57,honey);
        for(const k of [-1,1])run(k*.55,2.65,.245,1.15,.472,post);
        run(0,2.65,.886,1.12,.01,dark,.18);
      }
    }
    for(const x of [-2.57,2.57])for(const z of [-2.57,2.57]){
      for(const y of [3.85,7.03])for(const s of [-1,1]){
        const a=[x+Math.sign(x)*.439,y+s*.165,z],b=[x,y-s*.165,z+Math.sign(z)*.439];
        const m=[x+Math.sign(x)*.327,y,z+Math.sign(z)*.327];
        bar(a,m,.062,rope);
        bar(m,b,.062,rope);
      }
      box(x,.31,z,.698,.62,.698,post);
      lathe(x,z,[[.48,.37],[1,.355],[6.98,.35],[7.5,.359],[7.72,.333],[7.8,.275]],post,10);
      // Growth rings across the exposed end grain of each upright.
      lathe(x,z,[[7.8,.275],[7.801,.23],[7.802,.207,.6],[7.804,.146],[7.805,.12,.64],[7.806,.049],[7.807,0]],honey,10);
      for(const y of [.7,3.85,5.48,7.03]){
        for(const d of [-.113,0,.113])ring(x,z,y+d,.405,.11,rope,9);
      }
    }
  }else if(name==='Platform'){
    box(0,.084,0,1.98,.162,1.98,dark);
    lathe(0,0,[[.135,1.19],[.27,1.21],[.32,1.05],[.64,.906],[.72,.97],[.86,.962],[.9,.796],[.9,0]],oak,16);
    ring(0,0,.68,.953,.115,iron,16);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      box(.982*Math.sin(a),.745,.982*Math.cos(a),.074,.079,.075,brass);
    }
  }else if(name==='Arm'){
    // Dimensions here are relative to the yaw pivot, before the original 0.049 scale.
    lathe(0,0,[[.891,.65],[1.03,.77],[1.16,.749],[1.18,0]],dark,16);
    for(const s of [-1,1]){
      bar([s*.53,1.08,-.21],[s*.53,2.298,-1.09],.276,oak);
      bar([s*.53,1.08,.18],[s*.53,2.25,.628],.261,oak);
      box(s*.52,1.37,0,.257,.22,.89,iron);
      box(s*.312,2.433,.015,.25,.368,2.977,oak);
      box(s*.312,2.634,.015,.243,.043,2.946,light);
      for(const z of [-1.186,.845,1.339]){
        box(s*.312,2.452,z,.281,.432,.139,iron);
        box(s*.312,2.678,z,.078,.04,.078,brass);
      }
      // Curved laminated bow and iron tips.
      const bow=(t,h=0)=>[s*(.43+1.977*t),2.47+h+.096*t,.96-.747*t*t];
      for(let i=0;i<8;i++){
        const a=i/8,b=(i+1)/8;
        bar(bow(a),bow(b),.264-.127*a,oak);
        bar(bow(a,.113-.056*a),bow(b,.113-.056*b),.054,light);
        if(i<2||i===6)for(const d of [0,.041,.082])
          bar(bow(a+d),bow(a+d+.031),.296-.124*a,rope);
      }
      bar(bow(.947),bow(1.034),.198,iron);
      bar(bow(1,.067),[0,2.727,-.823],.036,rope);
      bar([s*.49,2.257,.81],bow(.674,-.065),.099,dark);
    }
    box(0,2.27,-.054,1.282,.218,2.701,oak);
    box(0,2.558,.058,.391,.226,2.828,dark);
    bar([-1.15,2.77,-1.123],[1.15,2.77,-1.123],.159,iron);
    for(let i=-4;i<=4;i++)
      box(i*.056,2.77,-1.123,.046,.28,.28,rope);
  }else if(name==='Wheel_1'||name==='Wheel_2'){
    const x=name==='Wheel_1'?.906:-.906;
    const p=(i,r,d=0)=>[x+d,2.77+Math.cos(i*Math.PI/8)*r,-1.123+Math.sin(i*Math.PI/8)*r];
    for(let i=0;i<16;i++){
      bar(p(i,.394),p(i+1,.394),.094,oak);
      if(i%2===0){
        bar(p(i,.065),p(i,.524),.069,light);
        bar(p(i,.452),p(i,.56),.109,dark);
        bar(p(i,.365),p(i,.412),.109,brass);
      }
    }
    bar(p(0,0,-.125),p(0,0,.125),.224,iron);
  }else throw Error('Unrecognized tower component '+name);
  // Bake shading in world units, then convert into the game's rig coordinates.
  const mesh=await finish();
  const bytes=Buffer.from(mesh.attrs.position,'base64');
  const positions=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
  for(let i=0;i<positions.length;i++)positions[i]/=name==='Foundation'?.078:.049;
  mesh.attrs.position=bytes.toString('base64');
  return mesh;
}
