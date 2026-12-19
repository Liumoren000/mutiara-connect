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

let camera, frameTimer;
function stopCamera() {
  clearTimeout(frameTimer);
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
  return new Promise((resolve,reject)=>{
    const reader=new window.QrCode();
    reader.callback=(error,value)=>error?reject(Error('No QR code found.')):resolve(value.result);
    reader.decode(ctx.getImageData(0,0,canvas.width,canvas.height));
  });
}
function setupScanner() {
  const video=$('#video'), info=$('#scan-info'), start=$('#camera');
  const finish=value=>{
    if(!video.isConnected) return;
    stopCamera();video.hidden=true;start.textContent='Start camera';
    if(!/^MC-[0-9A-F]{24}$/.test(value)){info.textContent='This is not a Mutiara pass.';return;}
    $('#checkin').elements.pass.value=value;
    info.textContent='QR code read. Confirm the meeting and select Check in.';
  };
  async function scan() {
    if(!camera||!video.isConnected)return;
    try{const code=await decodeFrame(video);if(camera)finish(code);}
    catch{frameTimer=setTimeout(scan,450);}
  }
  start.onclick=async()=>{
    if(camera){stopCamera();video.hidden=true;start.textContent='Start camera';return;}
    try {
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
      if(!video.isConnected){stream.getTracks().forEach(t=>t.stop());return;}
      camera=stream;video.hidden=false;video.srcObject=stream;await video.play();
      start.textContent='Stop camera';info.textContent='Hold a pass in front of the camera.';scan();
    }catch{stopCamera();info.textContent='Camera unavailable. Upload the QR image or paste the code.';}
  };
  $('#upload').onchange=async ev=>{
    const file=ev.target.files[0];if(!file)return;
    let image;
    try {
      if(file.size>8000000)throw Error();
      image=await createImageBitmap(file);finish(await decodeFrame(image));
    }catch{info.textContent='Use a clear QR image under 8 MB or enter the code manually.';}
    finally{image?.close();ev.target.value='';}
  };
}
