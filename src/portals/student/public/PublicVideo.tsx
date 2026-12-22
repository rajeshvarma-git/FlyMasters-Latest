import {useState} from 'react';
import {Play} from 'lucide-react';
import {publicImage, publicVideo} from '@shared/publicMedia';

export function PublicVideo({url, title, thumbnail}: {url:string; title:string; thumbnail?:string|null}) {
  const src=publicVideo(url);
  const [playing,setPlaying]=useState<string>();
  if (!src) return null;
  if (playing===src) return <iframe src={src+'?autoplay=1'} title={title} className="absolute inset-0 w-full h-full"
    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />;
  return <button type="button" aria-label={'Play '+title} className="absolute inset-0 w-full h-full grid place-items-center"
    onClick={()=>setPlaying(src)}>
    <img src={publicImage(thumbnail) || publicVideo(url,true)} alt="" loading="lazy" decoding="async"
      className="absolute inset-0 w-full h-full object-cover"/>
    <span className="relative rounded-full bg-black/70 p-3 text-white"><Play aria-hidden="true" /></span>
  </button>;
}
