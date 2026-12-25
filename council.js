requireGameOrigin();
function createCouncilHall(part,box,ball,guide){
  const hall=new T.Scene();
  hall.background=new T.Color(0x25120e);
  const camera=new T.OrthographicCamera(-6,6,4,-4,.1,80);
  const gold=0xe8ac47,wood=0x64321d,ebony=0x381e17,red=0x932b23;
  const cylinder=new T.CylinderGeometry(1,1,1,32);
  const skirt=new T.CylinderGeometry(.72,1,1,12);
  const beam=(color,x,y,z,w,h,d)=>part(hall,box,color,x,y,z,w,h,d);
  const disc=(color,y,r,h)=>part(hall,cylinder,color,0,y,0,r,h,r);
  const stone=0x393648,basalt=0x242332,bronze=0xb17739;
  const key=new T.DirectionalLight(0xffe0b8,2.55);
  key.position.set(-4,8,5);
  const moon=new T.DirectionalLight(0x91caff,3.15);
  moon.position.set(3,6,-8);
  hall.add(key,moon,new T.HemisphereLight(0xb1bce8,0xb87352,.76));
  hall.fog=new T.FogExp2(0x241e31,.015);

  // Batch repeated masonry, metal trim and floor inlays by shape and finish.
  const batches=new Map();
  const finishes={
    stone:new T.MeshStandardMaterial({roughness:.84}),
    metal:new T.MeshStandardMaterial({metalness:.55,roughness:.32}),
    sky:new T.MeshBasicMaterial()
  };
  const transform=new T.Object3D();
  function detail(shape,color,x,y,z,w,h,d,angle=0,roll=0,finish='stone'){
    const id=shape.uuid+finish;
    if(!batches.has(id))batches.set(id,{shape,finish,items:[]});
    transform.position.set(x,y,z);
    transform.rotation.set(0,angle,roll,'YXZ');
    transform.scale.set(w,h,d);
    transform.updateMatrix();
    batches.get(id).items.push([transform.matrix.clone(),new T.Color(color)]);
  }
  function band(x,y,z,r,h,color=bronze){
    detail(cylinder,color,x,y,z,r,h,r,0,0,'metal');
  }
  const radians=Math.PI*2;
  const maps=[];
  function paint(width,height,draw){
    const canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=height;
    draw(canvas.getContext('2d'));
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    maps.push(texture);
    return texture;
  }
  // A continuous slate floor with staggered joints and light from the rear arches.
  const slate=paint(2048,1024,ctx=>{
    ctx.fillStyle='#272335';
    ctx.fillRect(0,0,2048,1024);
    let seed=45;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    for(let row=0;row<16;row++)for(let col=-1;col<16;col++){
      const x=128*col+64*(row%2),y=64*row;
      const shade=ctx.createLinearGradient(x,y,x+96,y+64);
      shade.addColorStop(0,['#514959','#534e5c','#584f5c','#484553'][Math.floor(rand()*4)]);
      shade.addColorStop(1,'#393747');
      ctx.fillStyle=shade;
      ctx.fillRect(x,y,127,63);
      ctx.fillStyle='#dcc9bb32';
      ctx.fillRect(x,y,127,1);
    }
    for(let i=0;i<55000;i++){
      ctx.fillStyle=rand()>.5?'#fff2d20a':'#140c230e';
      ctx.fillRect(rand()*2048,rand()*1024,rand()*7,rand()*2);
    }
    ctx.save();
    ctx.translate(1024,286);
    ctx.transform(1,0,-.42,1,0,0);
    ctx.filter='blur(5px)';
    const light=ctx.createLinearGradient(0,0,0,385);
    light.addColorStop(0,'#9ad9ff52');
    light.addColorStop(1,'#77aaff00');
    ctx.fillStyle=light;
    for(let bay=-5;bay<=5;bay++)if(bay){
      for(let j=-2;j<=2;j++)for(let k=0;k<5;k++)
        ctx.fillRect(bay*168+j*24-11,k*76,21,70);
    }
    ctx.restore();
    for(const radius of [211,217,273,275]){
      ctx.beginPath();
      ctx.arc(1024,512,radius,0,radians);
      ctx.strokeStyle='#c1965a99';
      ctx.lineWidth=1.6;
      ctx.stroke();
    }
  });
  // Extend the slate past the foreground even on tall displays.
  slate.wrapT=T.MirroredRepeatWrapping;
  slate.repeat.y=2;
  slate.offset.y=-.5;
  const floor=new T.Mesh(new T.PlaneGeometry(2048/48,2048/48),
    new T.MeshStandardMaterial({map:slate,roughness:.66}));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-.01;
  hall.add(floor);
  finishes.sky.map=paint(128,256,ctx=>{
    const sky=ctx.createLinearGradient(0,0,0,256);
    sky.addColorStop(0,'#35578e');
    sky.addColorStop(.64,'#94d5eb');
    sky.addColorStop(1,'#ffe4b4');
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,128,256);
    for(let layer=0;layer<3;layer++){
      ctx.fillStyle=['#678ca8','#435f7b','#263e58'][layer];
      ctx.beginPath();
      ctx.moveTo(0,256);
      for(let x=0;x<=128;x++)
        ctx.lineTo(x,177+layer*25+13*Math.sin(x*.054+layer*4)+5*Math.cos(x*.13+layer));
      ctx.lineTo(128,256);
      ctx.fill();
    }
  });

  // Recessed lancet windows with bronze lattice and deep stone ribs.
  detail(box,basalt,0,3,-7.6,40,9,.4);
  for(let bay=-5;bay<=5;bay++){
    const x=bay*3.5;
    const tint=bay===0?0x96251d:0xffffff;
    detail(box,tint,x,2.15,-6.34,2.65,3.8,.1,0,0,bay?'sky':'stone');
    for(const side of [-1,1]){
      detail(box,stone,x+side*1.55,2,-6.15,.48,5,.65);
      for(let j=0;j<10;j++){
        const t=(j+.5)/10;
        const a=t*1.13;
        const offset=1.42-2.5*(1-Math.cos(a));
        detail(box,stone,x+side*offset,2.2+2.5*Math.sin(a),-5.93,.44,.3,.65,0,side*a);
        detail(box,bronze,x+side*offset,2.2+2.5*Math.sin(a),-5.57,.07,.29,.07,0,side*a,'metal');
      }
    }
    if(bay){
      for(let j=-2;j<=2;j++)detail(box,bronze,x+j*.51,2.1,-6.12,.032,3.9,.09);
      for(let j=0;j<4;j++)detail(box,bronze,x,.55+j*.84,-6.1,2.65,.032,.09);
    }
    for(let j=0;j<3;j++)detail(box,stone,x,.1+j*.14,-5.55-j*.25,3.5,.25,1.8-j*.4);
  }
  // Royal sun emblem and embroidered standards.
  for(const x of [-4.4,0,4.4]){
    detail(box,0x7d1621,x,2.95,-5.45,1.52,4.3,.09);
    for(const side of [-1,1])detail(box,bronze,x+side*.69,2.95,-5.38,.05,4.3,.05);
    for(let i=0;i<16;i++){
      const a=i*radians/16;
      detail(box,gold,x+.45*Math.sin(a),2.1+.45*Math.cos(a),-5.32,.075,i%2 ? .18 : .37,.07,0,-a,'metal');
    }
    detail(ball,gold,x,2.1,-5.27,.32,.32,.13,0,0,'metal');
  }
  disc(ebony,.004,4.15,.025);
  disc(bronze,.019,4.02,.02);
  disc(0x661c29,.034,3.93,.02);
  for(let i=0;i<80;i++){
    const a=i*radians/80;
    detail(box,i%2?bronze:gold,3.71*Math.sin(a),.05,3.71*Math.cos(a),.19,.012,.19,a+Math.PI/4);
  }
  band(0,.05,0,3.5,.012);
  disc(0x651b28,.058,3.45,.01);
  disc(ebony,.51,.82,.91);
  band(0,.17,0,1.04,.17);
  band(0,.96,0,1.83,.16);
  disc(wood,1.07,1.85,.15);
  for(let i=0;i<40;i++){
    const a=i*radians/40;
    detail(ball,gold,1.76*Math.sin(a),1.15,1.76*Math.cos(a),.045,.033,.045,0,0,'metal');
  }
  const parchment=paint(512,384,ctx=>{
    const paper=ctx.createRadialGradient(256,192,32,256,192,308);
    paper.addColorStop(0,'#ffe9ad');
    paper.addColorStop(1,'#b47837');
    ctx.fillStyle=paper;
    ctx.fillRect(0,0,512,384);
    ctx.strokeStyle='#926331';
    ctx.lineWidth=3;
    ctx.strokeRect(16,14,480,356);
    ctx.strokeRect(21,19,470,346);
    for(let i=0;i<18;i++){
      const x=48+(i*113)%383,y=52+(i*83)%280;
      ctx.beginPath();
      ctx.moveTo(x-14,y);
      ctx.lineTo(x,y-19);
      ctx.lineTo(x+14,y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(312,0);
    ctx.bezierCurveTo(118,165,410,200,196,384);
    ctx.strokeStyle='#377e86';
    ctx.lineWidth=13;
    ctx.stroke();
    ctx.strokeStyle='#a34824';
    ctx.lineWidth=5;
    ctx.setLineDash([9,7]);
    ctx.beginPath();
    ctx.moveTo(60,250);
    ctx.quadraticCurveTo(294,69,455,188);
    ctx.stroke();
  });
  const chart=new T.Mesh(new T.PlaneGeometry(2,1.45),new T.MeshStandardMaterial({map:parchment}));
  chart.rotation.x=-Math.PI/2;
  chart.position.y=1.175;
  hall.add(chart);
  for(const x of [-1,1]){
    beam(gold,x,1.19,0,.08,.08,1.55);
    for(let j=0;j<3;j++)detail(skirt,x<0?red:0x326c79,x*(.4+j*.16),1.28,.35-j*.32,.084,.2,.084);
  }

  const haze=paint(128,128,ctx=>{
    const radial=ctx.createRadialGradient(64,64,0,64,64,64);
    radial.addColorStop(0,'#ffffff');
    radial.addColorStop(.32,'#ffffff88');
    radial.addColorStop(1,'#ffffff00');
    ctx.fillStyle=radial;
    ctx.fillRect(0,0,128,128);
  });
  const haloMaterial=new T.SpriteMaterial({map:haze,color:0xff8027,opacity:.54,
    blending:T.AdditiveBlending,depthWrite:false});
  const fires=[];
  const fireMaterial=new T.MeshBasicMaterial({color:0xffbd42});
  const heartMaterial=new T.MeshBasicMaterial({color:0xfff4ae});
  for(const x of [-4.65,4.65]){
    for(const z of [-3.15,2.05]){
      band(x,.18,z,.48,.28);
      detail(cylinder,ebony,x,.76,z,.21,1.1,.21);
      band(x,1.16,z,.32,.16);
      const bowl=part(hall,skirt,bronze,x,1.4,z,.52,.4,.52);
      bowl.rotation.x=Math.PI;
      band(x,1.59,z,.55,.09,gold);
      const flames=new T.Group();
      flames.position.set(x,1.58,z);
      for(let i=0;i<7;i++){
        const flame=new T.Mesh(ball,i===0?heartMaterial:fireMaterial);
        const a=i*radians/6;
        const radius=i===0?0:.23;
        flame.position.set(radius*Math.sin(a),.23,radius*Math.cos(a));
        flame.scale.set(.15,i===0 ? .52 : .27+.1*Math.sin(i),.15);
        flames.add(flame);
      }
      const halo=new T.Sprite(haloMaterial);
      halo.position.set(0,.4,.16);
      halo.scale.set(2.7,2.9,1);
      flames.add(halo);
      const lamp=new T.PointLight(0xff8c36,10,7);
      lamp.position.set(x,2,z);
      hall.add(lamp,flames);
      fires.push({lamp,flames});
    }
  }
  const fixtures=[];
  for(const {shape,finish,items} of batches.values()){
    const mesh=new T.InstancedMesh(shape,finishes[finish],items.length);
    items.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,color);
    });
    hall.add(mesh);
    fixtures.push(mesh);
  }
  function lightFires(time){
    fires.forEach(({lamp,flames},i)=>{
      const t=time*.006+i*3.7;
      const flicker=.12*Math.sin(t)+.09*Math.sin(t*2.63);
      lamp.intensity=11+flicker*8;
      flames.scale.y=1+flicker;
      flames.rotation.z=.1*Math.sin(t*1.7);
    });
  }
  const members=new Map();
  guide.ring.visible=false;
  function seat(name,person,x,z){
    hall.add(person);
    person.standInCouncil(x,.063,z,3.54);
    members.set(name,person);
  }
  // Leave the near edge open for the camera.
  seat('Chief Abhaya',guide,-1.12,-2.16);
  seat('Prince MahaNaga',createStandingCharacter(mahanagaAsset,mahanagaTextures),1.12,-2.16);
  seat('Minister Tissa',createStandingCharacter(tissaAsset,tissaTextures),-2.4,.54);
  seat('General Sumitta',createStandingCharacter(sumittaAsset,sumittaTextures),2.4,.54);

  const shadowMaterial=new T.MeshBasicMaterial({color:0x100615,map:haze,transparent:true,opacity:.88,depthWrite:false});
  const shadowShape=new T.CircleGeometry(1,32);
  function shadow(x,z,width,depth){
    const patch=new T.Mesh(shadowShape,shadowMaterial);
    patch.rotation.x=-Math.PI/2;
    patch.scale.set(width*1.52,depth*1.52,1);
    patch.position.set(x,.068,z);
    hall.add(patch);
  }
  for(const {lamp} of fires)shadow(lamp.position.x,lamp.position.z,.82,.7);
  shadow(.12,.12,1.93,1.82);
  for(const person of members.values())shadow(person.position.x+.1,person.position.z,.62,.49);
  const lines=[
    ['Chief Abhaya','මහානාග කුමරුනි, මේ රුහුණු දේශයේ විවිධ ප්‍රදේශ හා කටයුතු භාරව සිටින පාලකවරුන්. ඔබතුමා හමුවේ ඉදිරිපත් කිරීමට ඔවුන්ට වැදගත් කරුණු කිහිපයක් තිබෙනවා.'],
    ['Minister Tissa','කුමරුනි, ඔබතුමාගේ පැමිණීම අපට මහත් ගෞරවයක්. මා තිස්ස. මාගම කෘෂිකර්මාන්තය, වාරිමාර්ග හා ධාන්‍ය සංචිත භාරව කටයුතු කරන්නේ මා විසින්.'],
    ['Minister Tissa','වසර ගණනාවක් පුරා අපගේ ගොවි ජනාවාසවලට එල්ල වන ප්‍රහාර හේතුවෙන් ජනතාව මහත් පීඩාවට පත්ව සිටිනවා. සතුරන් අපගේ අස්වනු කොල්ලකනවා. ගම්මාන විනාශ කරනවා. ඇතැම් ගොවීන් තම වගාබිම් පවා අතහැර ගොස් තිබෙනවා.'],
    ['Minister Tissa','ඔබතුමා අපගේ රජු බවට පත්වන්නේ නම්, එය රුහුණේ ජනතාවට නව බලාපොරොත්තුවක් වේවි.'],
    ['General Sumitta','කුමරුනි, මා සුමිත්ත. මාගම හා ඒ අවට ජනාවාසවල ආරක්ෂාව භාරව සිටින්නේ මායි.'],
    ['General Sumitta','වසර ගණනාවක් තිස්සේ අපට එල්ල වන ප්‍රහාර මැඬපැවැත්වීමට ප්‍රමාණවත් සෙබළුන් හෝ අවි ආයුධ අප සතුව නැහැ. අපගේ ප්‍රාදේශීය පාලකයන් සතුව වෙන වෙනම සේනාංක පැවතියත්, ඒ සියල්ල එක් නායකත්වයක් යටතේ මෙහෙයවීමට අපට හැකි වී නැහැ.'],
    ['General Sumitta','අපට අවශ්‍ය වන්නේ මුළු රුහුණම එක්සේසත් කළ හැකි නායකයෙක්. එබැවින් අපගේ ඉල්ලීම සලකා බලා රුහුණේ රාජ්‍යත්වය භාරගන්නා ලෙස ඔබතුමාගෙන් ගෞරවයෙන් ඉල්ලා සිටිනවා.'],
    ['Prince MahaNaga','මා රුහුණට පැමිණියේ කිරුළක් අපේක්ෂාවෙන් නොවෙයි. මාගේ පවුලේත්, මා සමඟ පැමිණි පිරිසගේත් ජීවිත ආරක්ෂා කරගැනීමේ අරමුණින්.'],
    ['Prince MahaNaga','එහෙත් ඔබ පවසන කරුණු අනුව රුහුණට ශක්තිමත් නායකත්වයක අවශ්‍යතාවක් පවතින බව මට වැටහෙනවා. රාජ්‍යත්වය පිළිබඳ තීරණයක් ගැනීමට පෙර, ඔබගේ ජනතාවට මේ තරම් පීඩාවක් ගෙන දෙන සතුරන් කවුරුන්දැයි දැනගැනීමට මා කැමතියි.']
    ,['Chief Abhaya','කුමරුනි, අපගේ ප්‍රධානතම තර්ජනය වන්නේ මිත්ත නම් ප්‍රාදේශීය පාලකයායි. වසර කිහිපයක සිට ඔහු මාගම තම අණසකට යටත් කරගැනීමට උත්සාහ කරනවා.']
    ,['Minister Tissa','ඔහුගේ සේනාවන් අපගේ ගොවි ජනාවාසවලට පහර දී අස්වනු කොල්ලකනවා. ඔහුට කප්පම් ගෙවීම ප්‍රතික්ෂේප කරන ගම්මාන විනාශ කරනවා.']
    ,['General Sumitta','අප කිහිප වතාවක්ම ඔහුගේ සේනාවන්ට එරෙහිව සටන් කළා. එහෙත් අපගේ පාලකයන් අතර පවතින අසමගිය නිසා ඔහුව පරාජය කිරීමට අපට හැකි වූයේ නැහැ.']
    ,['Chief Abhaya','අපට අවශ්‍ය තවත් ප්‍රාදේශීය පාලකයකු නොවෙයි, කුමරුනි. අප සියලු දෙනා එක් ධජයක් යටතට ගෙන ආ හැකි රජෙකුයි.']
    ,['Prince MahaNaga','හොඳයි. එසේ නම් අප පළමුව කළ යුත්තේ මාගම නගරය ශක්තිමත් කිරීමයි. සතුරු ප්‍රහාර හමුවේ දුර්වල වී ඇති මේ නගරය අපි යළි ගොඩනඟමු.']
    ,['Prince MahaNaga','විසිර ගිය ජනතාව එක්රැස් කර ඔවුන්ට නිසි මඟපෙන්වීමක් ලබා දෙමු. අතහැර දැමූ වගාබිම් යළි අස්වද්දමු. ජනතාවගේ ජීවනෝපාය නඟා සිටුවමු.']
    ,['Prince MahaNaga','මාගම ආරක්ෂා කිරීමේ වගකීම මා භාරගන්නම්. ඔබ සැමට පැවරී ඇති කටයුතු පිළිබඳව ඔබට මනා අවබෝධයක් ඇති බව මා විශ්වාස කරනවා. එබැවින් ඒ ඒ අංශ දියුණු කිරීමට අවශ්‍ය උපදෙස් හා යෝජනා මා වෙත ඉදිරිපත් කරන්න.']
    ,['Prince MahaNaga','අපගේ ජනතාව සමෘද්ධිමත් වූ විට අපගේ සේනාවද ශක්තිමත් වේවි. එවිට අපට සතුරන් පලවා හැරීම පමණක් නොව, මුළු රුහුණු දේශයටම සාමය උදා කිරීමට හැකි වේවි.']
    ,['Minister Tissa','එසේය කුමරුනි. අප පළමුව ජනතාවගේ ආහාර අවශ්‍යතා සපුරාලිය යුතුයි. ඒ සඳහා වැව් හා වාරිමාර්ග ප්‍රතිසංස්කරණය කර වගාබිම් යළි අස්වැද්දිය යුතුයි.']
    ,['General Sumitta','ඒ අතරතුර අපි නගරයේ ආරක්ෂක පවුරු ශක්තිමත් කරමු. නව සෙබළුන් බඳවාගෙන ඔවුන්ට අවශ්‍ය පුහුණුව ලබා දෙමු.']
    ,['Chief Abhaya','කුමරුනි, ඔබතුමාගේ නායකත්වය යටතේ මේ සියලු කටයුතු ඉටු කිරීමට අප සූදානම්. මාගම යළි ගොඩනැඟීම සඳහා අපගේ පූර්ණ සහයෝගය ඔබතුමාට හිමි වනු ඇති.']
    ,['Prince MahaNaga','එසේ නම් අද සිට අපගේ පළමු අරමුණ මාගම යළි ගොඩනැඟීමයි. අප සටන් කළ යුත්තේ භූමිය වෙනුවෙන් පමණක් නොව, එහි ජීවත් වන ජනතාව වෙනුවෙනුයි.']
  ];
  const marker=part(hall,new T.RingGeometry(.68,.74,48),gold,0,.09,0,1,1,1);
  marker.rotation.x=-Math.PI/2;
  const glow=new T.PointLight(0xffd985,3,4);
  hall.add(glow);
  let frameId;
  let previousTime=0;
  function render(time){
    const dt=Math.min(.05,(time-previousTime)/1000);
    for(const person of members.values())person.animate(dt,0);
    previousTime=time;
    lightFires(time);
    const aspect=innerWidth/innerHeight;
    const height=Math.max(6.35,3.8/aspect);
    camera.position.set(0,8,15);
    camera.lookAt(0,0,0);
    camera.left=-height*aspect;
    camera.right=height*aspect;
    camera.top=height*1.09;
    camera.bottom=-height*.91;
    camera.updateProjectionMatrix();
    renderer.render(hall,camera);
    frameId=requestAnimationFrame(render);
  }
  render(0);
  function highlight(name){
    const speaker=members.get(name);
    const {x,z}=speaker.position;
    marker.position.set(x,.09,z);
    glow.position.set(x,2.7,z+.5);
  }
  function stop(){
    cancelAnimationFrame(frameId);
    for(const person of members.values())if(person!==guide)person.dispose();
    for(const mesh of fixtures)mesh.dispose();
    for(const material of Object.values(finishes))material.dispose();
    chart.geometry.dispose();
    chart.material.dispose();
    floor.geometry.dispose();
    floor.material.dispose();
    haloMaterial.dispose();
    for(const map of maps)map.dispose();
    shadowMaterial.dispose();
    shadowShape.dispose();
    fireMaterial.dispose();
    heartMaterial.dispose();
  }
  return {lines,highlight,stop};
}
