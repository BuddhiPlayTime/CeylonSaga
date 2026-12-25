requireGameOrigin();
const chapterSpeech=document.querySelector('#speech');
const chapterPortraits=new Map([
  ['General Assaguththa',{
    image:document.querySelector('#assaguththaPortrait'),
    src:'Story/Chapter/Horseman/Assaguththa_Dialogue_1.png'
  }],
  ['Miththa',{
    image:document.querySelector('#miththaPortrait'),
    src:'Story/Chapter/Return_Of_TrueKing/Miththa_Dialogue_1.png'
  }],
  ['Nanda',{
    image:document.querySelector('#nandaPortrait'),
    src:'Story/Chapter/Expedition_Tutorial/Nanda_Dialogue.png'
  }],
  ['Chief Abhaya',{
    image:chapterSpeech.querySelector('img'),
    src:'Story/Chapter/Prologue_TheArrival/Chief_Upper_Dialogue_1.png?v=4'
  }],
  ['General Sumitta',{
    image:document.querySelector('#sumittaPortrait'),
    src:'Story/Chapter/Prologue_TheArrival/General_Sumitta_Dialogue_1.png'
  }],
  ['Minister Tissa',{
    image:document.querySelector('#tissaPortrait'),
    src:'Story/Chapter/Prologue_TheArrival/Minister_Tissa_Dialogue_1.png'
  }],
  ['Prince MahaNaga',{
    image:document.querySelector('#princePortrait'),
    src:'Story/Chapter/Prologue_TheArrival/MahaNaga_Dialogue_2.png'
  }]
]);
for(const portrait of chapterPortraits.values())portrait.image.src=portrait.src;

// A third field on a dialogue line overrides the portrait for that line only.
function showChapterLine(speaker,line,portraitSrc){
  const active=chapterPortraits.get(speaker);
  for(const portrait of chapterPortraits.values()){
    portrait.image.hidden=portrait!==active;
  }
  if(active){
    const src=portraitSrc??active.src;
    if(active.image.getAttribute('src')!==src)active.image.src=src;
  }
  chapterSpeech.classList.toggle('prince',speaker==='Prince MahaNaga');
  chapterSpeech.classList.toggle('narration',!active);
  chapterSpeech.querySelector('strong').textContent=speaker;
  chapterSpeech.querySelector('blockquote').textContent=line;
}
