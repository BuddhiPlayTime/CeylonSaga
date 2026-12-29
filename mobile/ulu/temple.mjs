export function temple(face,beam,box,rand){
 function slope(pt,n,rows,reverse=false){
   const emit=(points,color,l,tones)=>face(reverse?points.reverse():points,color,l,reverse?tones.reverse():tones);
   for(let j=0;j<rows;j++){
     let a=j/rows,b=(j+1)/rows;
     for(let i=0;i<n;i++){
       const tint=[0xdd4821,0xea5726,0xdf501e,0xf26932,0xe45021][Math.floor(rand()*5)];
       const tone=.94+rand()*.12;
       for(let k=0;k<2;k++){
         const u=(i+k*.5)/n,v=u+.5/n;
         const r=k?.042:0,l=k?0:.042;
         const p=pt(a,u,.025+r),q=pt(a,v,.025+l),c=pt(b,v,.087+l),d=pt(b,u,.087+r);
         if(Math.hypot(...p.map((x,i)=>q[i]-x))<.001)continue;
         emit([p,q,c,d],tint,tone,[.67,.7,1.12,1.07]);
         emit([d,c,pt(b,v,.012+l),pt(b,u,.012+r)],0xa73417,.85,[1,1,.62,.62]);
       }
     }
   }
 }
 function hip(x,z,w,d,y,h,inset,turn=false){
   const point=(a,b,v)=>turn?[x+b,v,z-a]:[x+a,v,z+b];
   for(const s of [-1,1]){
     for(const end of [false,true]){
       if(end&&!inset)continue;
       const pt=(t,u,v=0)=>point((end?1:2*u-1)*s*(w-inset+inset*t),(end?1-2*u:1)*s*d*t,y+h*(1-t)+v-.045*Math.sin(t*Math.PI));
       const n=Math.ceil((end?d:w)*6);
       slope((t,u,v)=>pt(end?.002+.998*t:t,u,v),n,Math.ceil(h*3.6)+1,true);
       beam(pt(1,0),pt(1,1),.16,.15,0x6f2a14);
       beam(pt(1,0,-.085),pt(1,1,-.085),.041,.165,0xffba50);
       if(!end)for(const side of [0,1]){
         beam(pt(0,side,.097),pt(1,side,.099),.136,.145,0xa33d1e);
         beam(pt(0,side,.145),pt(1,side,.15),.054,.08,0xff9447);
       }
     }
   }
   const a=w-inset;
   if(a>.02){
    beam(point(-a-.08,0,y+h+.116),point(a+.08,0,y+h+.116),.228,.236,0xb9431c);
    for(const s of [-1,1]){
      const [X,Y,Z]=point(s*a,0,y+h+.16);
      box(X,Y,Z,.265,.28,.26,0xffb53e);
      box(X,Y+.18,Z,.165,.129,.16,0xa13216);
    }
   }
 }
 function carved(x,y,z,size){
   for(let i=0;i<8;i++){
     const p=(a,r)=>[x+size*r*Math.sin(a),y+size*r*Math.cos(a),z];
     const a=i*Math.PI/4;
     face([p(a,.3),p(a+.39,1),p(a+.78,.3),[x,y,z+size*.28]],0xffc459,1.4);
   }
 }
 return {hip,slope,carved}
}
