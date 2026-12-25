requireGameOrigin();
function createGranary(){
  const geometry=new T.BufferGeometry();
  for(const [name,data] of Object.entries(granaryAsset.attrs)){
    const raw=atob(data),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(bytes.buffer),name==='uv'?2:3));
  }
  const loader=new T.TextureLoader();
  const load=src=>loader.load(src,()=>{dirty=true;});
  const map=load(granaryAsset.color);
  map.colorSpace=T.SRGBColorSpace;
  const rm=load(granaryAsset.rm);
  const material=new T.MeshStandardMaterial({map,normalMap:load(granaryAsset.normal),roughnessMap:rm,metalnessMap:rm,metalness:1});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Grenary_Lvl1';
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

function oldGranary(){
  const timber=0x78401f, cedar=0xa55a28, rope=0xefba62;
  const box=(color,...args)=>add(cube,color,...args);
  const center=-.45;
  // Raised floor with stone shoes under each timber pier.
  for(const x of [-2,0,2])for(const z of [-2.23,center,1.33]){
    box(0x887866,x,.14,z,.68,.28,.66);
    box(0xb3a18a,x,.36,z,.55,.23,.54);
    box(timber,x,.9,z,.36,1.1,.36);
  }
  box(timber,0,1.42,center,4.65,.27,4.1);
  box(0xc78336,0,2.55,center,4.24,2,3.7);
  for(const side of [-1,1]){
    const z=center+side*1.88;
    for(const y of [1.6,3.5]){
      box(cedar,0,y,z,4.65,.19,.23);
      box(cedar,side*2.16,y,center,.19,.19,4.08);
    }
    // Woven bamboo panels and a slatted triangular gable.
    for(let i=0;i<14;i++){
      const y=1.76+i*.121;
      const tone=i%2?0xe6a650:0xd09342;
      box(tone,0,y,z,4.23,.082,.066);
      box(tone,side*2.14,y,center,.07,.082,3.7);
      box(tone,0,3.62+i*.134,z,4.58-i*.32,.145,.115);
    }
    for(let i=-8;i<=8;i++){
      box(0xb67432,i*.25,2.53,z+side*.05,.036,1.76,.045);
      box(0xb67432,side*2.19,2.53,center+i*.21,.045,1.76,.036);
    }
    for(const x of [-2.12,-.72,.72,2.12])box(timber,x,2.54,z,.16,2.11,.24);
    box(timber,side*2.19,2.54,center,.18,2,.18);
    box(timber,0,4.46,z,.18,1.92,.21);
    for(const dir of [-1,1])
      box(cedar,dir*1.25,4.55,z+side*.08,3.46,.17,.2,0,-dir*.665);
  }
  for(let i=-2;i<=2;i++)box(i%2?0x914723:cedar,i*.25,2.49,1.54,.237,1.77,.12);
  for(const y of [1.85,2.97])box(timber,0,y,1.64,1.3,.105,.1);
  add(leaf,0xffc055,.42,2.46,1.74,.09,.09,.09);
  for(let j=0;j<5;j++)box(0xb66a31,0,.23+j*.295,2.8-j*.27,1.56,.14,.34);
  for(const side of [-1,1])
    box(timber,side*.73,.8,2.22,2.05,.18,.16,Math.PI/2,.825);

  // Overlapping straw courses with irregular ends and a bound ridge pole.
  const straw=[0xdb9135,0xf2b655,0xc7802e,0xe8a342,0xffc665];
  for(const side of [-1,1]){
    box(0x935321,side*1.39,4.46,center,3.56,.18,4.75,0,-side*.665);
    for(let row=0;row<5;row++){
      const dx=.29+row*.55;
      for(let i=0;i<40;i++){
        const variation=Math.sin(i*37+row*17+side);
        box(straw[(i*3+row)%5],side*dx,5.83-.79*dx-row*.049+variation*.023,
          center+(i-19.5)*.12,.93+.11*variation,.17,.129,0,-side*.665);
      }
    }
    for(const dir of [-1,1])
      box(cedar,0,5.77,center+side*2.29,1.33,.15,.16,0,dir*.85);
  }
  box(timber,0,5.89,center,.32,.28,5.04);
  for(let j=-3;j<=3;j++)box(rope,0,5.9,center+j*.75,.36,.33,.105);

  // Wicker grain bins and a terracotta jar flank the stairs.
  for(const [x,z,r] of [[-1.62,2.24,.5],[-2.43,2.04,.37],[1.69,2.02,.44]]){
    for(let i=0;i<8;i++)add(round,i%2?0xac6020:0xcd8536,x,(i+.5)*r*.21,z,r,r*.22,r);
    add(leaf,0xffcb63,x,r*1.65,z,r,.22,r);
  }
  add(leaf,0xb84d23,2.36,.43,2.44,.41,.49,.41);
  add(round,0xe38145,2.36,.84,2.44,.26,.15,.26);
  add(round,0x512d1f,2.36,.92,2.44,.19,.02,.19);
}
