function paint(canvas, value) {
  const qr=window.encodePass(value), unit=10, margin=4;
  const size=(qr.size+margin*2)*unit;
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,size,size);
  ctx.fillStyle='#102e26';
  for(let y=0;y<qr.size;y++) for(let x=0;x<qr.size;x++) {
    if(qr.getModule(x,y)) ctx.fillRect((x+margin)*unit,(y+margin)*unit,unit,unit);
  }
}
function passes(id) {
  main.innerHTML=title('MY REGISTRATIONS','My passes','Show your QR code to the organizer at the entrance.');
  if(!state.passes.length) {
    main.innerHTML+=empty('You have no registrations yet.')+button('events','Find a meeting');return;
  }
  if(!id) {
    main.innerHTML+='<div class="stack">'+state.passes.map(p=>eventCard(findEvent(p.event))
      .replace('#event/','#passes/')).join('')+'</div>';return;
  }
  const p=passFor(id),e=findEvent(id);
  if(!p||!e) return missing();
  main.innerHTML+=`<article class="card ticket"><section>
    ${badge(p.attended?'Checked in':'Confirmed','reserved')}<h2>${esc(e.title)}</h2>
    <p>${format(e.starts)} MYT<br>${esc(e.venue)}</p><b>${esc(state.user.name)}</b>
    <p class="meta">Registered ${format(p.registered)} MYT</p>
    ${p.attended?`<p>Checked in ${format(p.attended)} MYT</p>`:''}
    <div class="actions"><button id="download" class="primary">Save QR image</button><button id="copy" class="secondary">Copy code</button></div></section>
    <div class="pass-code"><canvas id="qr" aria-label="QR code for this registration"></canvas><code>${p.pass}</code></div></article>
    <div class="actions">${button('passes','All passes',true)}
    ${!p.attended && e.starts>state.now?'<button id="cancel" class="secondary">Cancel registration</button>':''}</div>`;
  paint($('#qr'),p.pass);
  $('#download').onclick=()=>$('#qr').toBlob(blob=>download(blob,'Mutiara-'+id+'.png'));
  $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(p.pass);toast('Pass code copied.');}catch{toast('Select and copy the code below the QR image.');}};
  if($('#cancel')) $('#cancel').onclick=()=>{
    if(confirm('Release your seat and invalidate this pass?')) save('cancel',{event:id},'passes','Registration cancelled.').catch(e=>toast(e.message));
  };
}

let camera, frameTimer, scanGeneration=0;
function stopCamera() {
  ++scanGeneration;clearTimeout(frameTimer);
  camera?.getTracks().forEach(track=>track.stop());camera=null;
}
async function decodeFrame(source) {
  const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
  if(!w||!h) throw Error('Waiting for image.');
  const canvas=document.createElement('canvas'),scale=Math.min(1,900/Math.max(w,h));
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  if(window.BarcodeDetector) {
    try {
      const found=await new BarcodeDetector({formats:['qr_code']}).detect(canvas);
      if(found[0]) return found[0].rawValue;
    } catch { /* Use the bundled decoder when the platform has no QR support. */ }
  }
  const image=ctx.getImageData(0,0,canvas.width,canvas.height);
  const decoded=window.jsQR(image.data,image.width,image.height);
  if(!decoded)throw Error('No QR code found.');
  return decoded.data;
}
function setupScanner(invalidate=()=>{}) {
  const video=$('#video'),info=$('#scan-info'),start=$('#camera'),upload=$('#upload');
  const field=$('#checkin').elements.pass;
  let starting=false;
  function reset(clear=true) {
    stopCamera(); starting=false; video.hidden=true;video.srcObject=null;start.textContent='Start camera';
    if(clear)field.value='';
    invalidate();info.textContent='';
    return scanGeneration;
  }
  const current=seq=>seq===scanGeneration&&video.isConnected;
  function finish(value,seq) {
    if(!current(seq))return;
    reset();
    if(!/^MC-[0-9A-F]{24}$/.test(value)){info.textContent='This is not a Mutiara pass.';return;}
    field.value=value;
    info.textContent='QR code read. Verify the pass to see the participant and meeting.';
  }
  async function scan(seq) {
    if(!current(seq)||!camera)return;
    try {finish(await decodeFrame(video),seq);}
    catch {if(current(seq))frameTimer=setTimeout(()=>scan(seq),450);}
  }
  field.oninput=()=>reset(false);
  start.onclick=async()=>{
    const stop=starting||camera,seq=reset();
    if(stop)return;
    starting=true;start.textContent='Stop camera';
    try {
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
      if(!current(seq)){stream.getTracks().forEach(t=>t.stop());return;}
      camera=stream;video.hidden=false;video.srcObject=stream;await video.play();
      if(!current(seq))return;
      info.textContent='Hold a pass in front of the camera.';scan(seq);
    }catch{if(current(seq)){reset();info.textContent='Camera unavailable. Upload the QR image or paste the code.';}}
  };
  upload.onclick=upload.oncancel=()=>reset();
  upload.onchange=async ev=>{
    const seq=reset(),file=ev.target.files[0];if(!file)return;
    ev.target.value='';
    let image;
    try {
      if(file.size>8000000)throw Error();
      image=await createImageBitmap(file);
      if(current(seq))finish(await decodeFrame(image),seq);
    }catch{if(current(seq))info.textContent='Use a clear QR image under 8 MB or enter the code manually.';}
    finally{image?.close();}
  };
}
