const rate=(n,d)=>d?Math.round(n/d*100)+'%':'—';
function download(blob,name) {
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function csvCell(value) {
  const s=String(value);
  const safe=/^[\s]*[=+@-]/.test(s)?"'"+s:s;
  return '"'+safe.replaceAll('"','""')+'"';
}
function exportReport(events,formatType) {
  if(formatType==='csv') {
    const rows=[['Event','Starts MYT','Venue','Capacity','Registrations','Checked in','Attendance','Tasks complete','Tasks','Readiness / 5'],
      ...events.map(e=>[e.title,e.starts,e.venue,e.capacity,e.booked,e.attended,rate(e.attended,e.booked),e.done,e.taskCount,e.score??''])];
    download(new Blob(['\ufeff',rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'Mutiara-attendance.csv');
  } else {
    const pages=[];
    for(let from=0;from<Math.max(1,events.length);from+=8) {
      const page=document.createElement('canvas');page.width=1240;page.height=1754;
      const ctx=page.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,1240,1754);ctx.fillStyle='#174e3e';
      ctx.font='bold 28px sans-serif';ctx.fillText('MUTIARA CONNECT     /     COMMUNITY EVENTS',72,90);
      ctx.font='bold 54px sans-serif';ctx.fillText('Attendance & readiness',72,177);
      ctx.font='26px sans-serif';ctx.fillText('Generated '+format(Date.now())+' MYT',72,235);
      events.slice(from,from+8).forEach((e,i)=>{
        const top=285+i*169;
        ctx.fillStyle=i%2?'#f5f8f5':'#e6f1ec';ctx.fillRect(72,top,1096,156);
        ctx.fillStyle='#143e34';ctx.font='bold 32px sans-serif';ctx.fillText(e.title,96,top+42,1040);
        ctx.font='26px sans-serif';ctx.fillText(format(e.starts)+' MYT     /     '+e.venue,96,top+84,1040);
        ctx.fillText(`${e.attended} of ${e.booked} checked in (${rate(e.attended,e.booked)})     /     ${e.done} of ${e.taskCount} tasks done     /     Score ${e.score??'—'} of 5`,96,top+126,1040);
      });
      ctx.fillText('Page '+(1+pages.length)+' of '+Math.max(1,Math.ceil(events.length/8)),72,1690);
      pages.push(Uint8Array.from(atob(page.toDataURL('image/jpeg',.93).split(',')[1]),c=>c.charCodeAt(0)));
    }
    download(pdfPages(pages),'Mutiara-attendance.pdf');
  }
}
// One JPEG per A4 page preserves multilingual titles without embedding a font.
function pdfPages(images) {
  const parts=[], offsets=[0];let length=0;
  function write(value) {
    const bytes=typeof value==='string'?new TextEncoder().encode(value):value;
    parts.push(bytes);length+=bytes.length;
  }
  function object(number,body,stream) {
    offsets[number]=length;
    write(number+' 0 obj\n'+body+'\n');
    if(stream) {write('stream\n');write(stream);write('\nendstream\n');}
    write('endobj\n');
  }
  write('%PDF-1.4\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_,i)=>(3+3*i)+' 0 R').join(' ')}] >>`);
  images.forEach((bytes,i)=>{
    const n=3+3*i;
    object(n,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`);
    object(n+1,`<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>`,bytes);
    const command='q 595 0 0 842 0 0 cm /PageImage Do Q';
    object(n+2,'<< /Length '+command.length+' >>',command);
  });
  const xref=length;
  write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  offsets.slice(1).forEach(pos=>write(String(pos).padStart(10,'0')+' 00000 n \n'));
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts,{type:'application/pdf'});
}
