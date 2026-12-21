function video(row){
  if(!row?.video_url)return row;
  let url;
  try{url=new URL(row.video_url);}catch{return row;}
  const host=url.hostname.replace(/^(www|m)\./,'');
  if(!['youtube.com','youtu.be','youtube-nocookie.com'].includes(host))return row;
  const id=host==='youtu.be'?url.pathname.slice(1):url.pathname==='/watch'?url.searchParams.get('v'):
    url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1];
  if(!id || !/^[a-zA-Z0-9_-]{11}$/.test(id))return {...row,video_url:''};
  const base=host==='youtube-nocookie.com'?host:'youtube.com';
  const embed=new URL('https://www.'+base+'/embed/'+id);
  for(const key of ['start','end','rel','mute','controls']){
    const value=url.searchParams.get(key);
    if(value && /^\d+$/.test(value))embed.searchParams.set(key,value);
  }
  return {...row,video_url:embed.href,thumbnail_url:row.thumbnail_url||'https://img.youtube.com/vi/'+id+'/maxresdefault.jpg'};
}

export function publicVideos(table,rows){
  if(['video_testimonials','country_content','country_testimonials'].includes(table))return rows.map(video);
  if(table!=='countries')return rows;
  return rows.map(row=>{
    const copy={...row};
    for(const key of ['country_content','country_testimonials']){
      if(Array.isArray(row[key]))copy[key]=row[key].map(video);
    }
    return copy;
  });
}
