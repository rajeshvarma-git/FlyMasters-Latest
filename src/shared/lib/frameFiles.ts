// Uploaded HTML and SVG must never get same-origin frame URLs.
export function frameFile(dataUrl:string) {
  const match=/^data:(application\/pdf|image\/(?:png|jpeg|webp|gif));base64,/i.exec(dataUrl);
  if(!match)throw new Error("Only PDFs and raster images can be previewed.");
  const type=match[1].toLowerCase();
  const binary=atob(dataUrl.slice(match[0].length));
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type}));
  let released=false;
  return {url,pdf:type==="application/pdf",release(){
    if(!released)URL.revokeObjectURL(url);
    released=true;
  }};
}

export function showInvoice(popup:Window,dataUrl:string){
  if(popup.closed)return;
  const file=frameFile(dataUrl);
  try{
    popup.addEventListener("pagehide",file.release,{once:true});
    const frame=popup.document.createElement("iframe");
    frame.title="Invoice";
    frame.src=file.url;
    frame.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0";
    popup.document.body.replaceChildren(frame);
  }catch(error){file.release();throw error;}
}
