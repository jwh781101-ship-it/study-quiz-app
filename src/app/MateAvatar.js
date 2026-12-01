'use client';
import { MATE_ITEMS } from './lib/mate';
const PETS={dog:{name:'비솜이',file:'bisom',src:'/mascots/bisom.webp'},cat:{name:'냥이',file:'cat',src:'/mascots/cat.webp'},bear:{name:'곰이',file:'bear',src:'/mascots/bear.webp'},penguin:{name:'펭귄이',file:'penguin',src:'/mascots/penguin.webp'}};
const SCENES={sky:{base:'#f3f5f9',light:'#e5ebf5',arch:'#e7ecf4'},mint:{base:'#f0f5f2',light:'#e1ece5',arch:'#e1eae4'},peach:{base:'#f8f3ee',light:'#f0e3d7',arch:'#efe5db'},lilac:{base:'#f4f1f9',light:'#e8e1f3',arch:'#e6dff1'},night:{base:'#212b40',light:'#3b4a66',arch:'#2d3a53'},forest:{base:'#eef4ee',light:'#d5e6d6',arch:'#cfe1d1'},sunset:{base:'#fbf0ea',light:'#f6d9cc',arch:'#f3d2c5'}};
export const mateImageSrc=(character,accessory)=>{
 const pet=PETS[character]||PETS.dog;
 const parts=String(accessory||'none').split('+');
 const valid=accessory&&accessory!=='none'&&parts.length<=2&&parts.every(p=>MATE_ITEMS.some(i=>i.kind==='accessory'&&i.id===p&&i.id!=='none'));
 return valid?`/mascots/items/${pet.file}-${parts.join('-')}.webp`:pet.src;
};
export default function MateAvatar({character='dog',background='sky',accessory='none',size=360,decorative=false}){
 const pet=PETS[character]||PETS.dog,scene=SCENES[background]||SCENES.sky;
 const bgName=MATE_ITEMS.find(i=>i.kind==='background'&&i.id===background)?.name||'라이트 스튜디오';
 const accName=String(accessory||'none').split('+').map(p=>MATE_ITEMS.find(i=>i.kind==='accessory'&&i.id===p&&p!=='none')?.name).filter(Boolean).join(', ')||'기본 스타일';
 return <span className="mate-avatar-art" style={{display:'block',position:'relative',isolation:'isolate',width:size,maxWidth:'100%',aspectRatio:'1 / 1',overflow:'hidden',borderRadius:18,background:`radial-gradient(ellipse at 50% 34%, ${scene.light}, ${scene.base} 74%)`}} role={decorative?undefined:'img'} aria-hidden={decorative?true:undefined} aria-label={decorative?undefined:`${pet.name}, ${bgName} 배경, ${accName} 착용`}>
  <span aria-hidden="true" style={{position:'absolute',left:'15%',right:'15%',top:'17%',bottom:'8%',borderRadius:'48% 48% 23% 23%',background:scene.arch,opacity:.52}}/>
  <span aria-hidden="true" style={{position:'absolute',left:'20%',right:'20%',bottom:'3%',height:'5%',borderRadius:'50%',background:background==='night'?'#101726':'#9aa3b0',opacity:.22,filter:'blur(7px)'}}/>
  <img key={character+accessory} src={mateImageSrc(character,accessory)} alt="" aria-hidden="true" width="640" height="640" decoding="async" fetchPriority={typeof size==='number'&&size>=240?'high':'auto'} onError={e=>{if(!e.currentTarget.src.endsWith(pet.src))e.currentTarget.src=pet.src;}} style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'contain',display:'block'}}/>
 </span>;
}
