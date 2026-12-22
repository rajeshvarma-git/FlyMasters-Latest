const PUBLIC_BUCKETS = new Set(['website_media', 'travel-packages', 'test-prep-media']);
export function publicMediaPath(bucket: string, path: string) {
  if (!PUBLIC_BUCKETS.has(bucket)) return path;
  const prefix = `public-media/${bucket}/`;
  return path.startsWith(prefix) ? path : prefix + path.replace(/^\/+/, '');
}
export function isPublicMediaPath(path: string) {
  const parts = path.split('/');
  return parts[0] === 'public-media' && PUBLIC_BUCKETS.has(parts[1]) && parts.length > 2
    && parts.every((part) => part !== '..' && part !== '.' && part !== '');
}

export function allowedPublicMediaType(mime: string) {
  return /^(image\/(png|jpeg|gif|webp|avif)|video\/(mp4|webm)|audio\/(mpeg|ogg|mp4)|application\/pdf)$/.test(mime);
}

// Only accept IDs or standard YouTube links. Never use a CMS URL directly as a frame.
export function publicVideo(value?: string | null, thumbnail=false) {
  const raw=value?.trim();
  if(!raw)return undefined;
  let id=raw;
  if(!/^[a-zA-Z0-9_-]{11}$/.test(raw)){
    try{
      const url=new URL(raw);
      const host=url.hostname.replace(/^(www|m)\./,'');
      if(!['youtube.com','youtube-nocookie.com','youtu.be'].includes(host))return undefined;
      id=host==='youtu.be'?url.pathname.slice(1):url.pathname==='/watch'?url.searchParams.get('v')||'':url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1]||'';
    }catch{return undefined}
  }
  if(!/^[a-zA-Z0-9_-]{11}$/.test(id))return undefined;
  return thumbnail?'https://img.youtube.com/vi/'+id+'/hqdefault.jpg':'https://www.youtube-nocookie.com/embed/'+id;
}

export function publicImage(source?:string|null){
  if(!source)return undefined;
  if(source.startsWith('public-media/'))return isPublicMediaPath(source)?'/__public_media?path='+encodeURIComponent(source):undefined;
  if(/^\/(?!\/)/.test(source))return source;
  if(typeof window==='undefined')return undefined;
  try{
    const url=new URL(source,window.location.origin);
    if(url.origin===window.location.origin)return url.href;
    if(url.protocol==='https:' && ['images.unsplash.com','img.youtube.com','i.ytimg.com'].includes(url.hostname))return url.href;
  }catch{}
  return undefined;
}
