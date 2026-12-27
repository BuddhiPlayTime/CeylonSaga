export function strawRoof(face,rand,rich){
  // Overlapping rows with split straw tips and darker roots.
  function thatch(x,y,width,drop,z0,z1,rows){
    const n=Math.ceil((z1-z0)*9);
    const pt=(t,i,h=0)=>[x+width*t,y-drop*t+.11*t*t+h,z0+(z1-z0)*i/n];
    for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
      const u=j/rows,v=(j+1)/rows,light=.85+rand()*.45;
      const a=pt(u,i),b=pt(u,i+1),c=pt(v,i+1,.077),d=pt(v,i,.077);
      const quad=[a,b,c,d];
      if(width<0)quad.reverse();
      face(quad,rich?0xff9635:0xffaf37,light,width<0?[1,1,.65,.65]:[.65,.65,1,1]);
      face([d,c,pt(v,i+1,-.02),pt(v,i,-.02)],0xb3541c);
      const mid=pt(v,i+.52,.072);
      for(const [p,q,k] of [[d,mid,.21],[mid,c,.76]]){
        const tip=pt(v+(.045+rand()*.093)/Math.abs(width),i+k,.033);
        face(width>0?[p,q,tip]:[q,p,tip],0xffb449,light);
      }
    }
  }
  return thatch;
}
