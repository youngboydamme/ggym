// GGym — giao diện PC (cửa sổ từ 1024px): khung chung và 6 chế độ xem của tab Lịch sử. Điện thoại không chạy phần này.
// Tab Cơ thể trên PC: js/pc-body.js, dùng chung khung ở đây (mount) và đăng ký qua PC.SC.
/* Dùng lại dữ liệu và cách tính của app (best, wVol, groupSets, statBuckets…); chỉ khác cách bày.
   S.hv = view đang mở: log | stats | year | muscle | cmp | data. Hai view đầu trùng tên với bản điện thoại,
   nên thu nhỏ cửa sổ thì vẫn ở đúng chỗ (view chỉ có trên PC sẽ về Buổi tập). */
const PC=(()=>{
const MQ=window.matchMedia?matchMedia('(min-width:1024px)'):{matches:false};
const on=()=>MQ.matches;
const VS=[['log','Buổi tập'],['stats','Thống kê'],['year','Cả năm'],['muscle','Nhóm cơ theo tuần'],['cmp','So sánh buổi'],['data','Bảng dữ liệu']];
const cur=()=>VS.some(v=>v[0]===S.hv)?S.hv:'log';
const DMS=864e5,EMPTY='<p class="empty">Chưa có buổi tập nào.<br>Bắt đầu ở tab Tập.</p>';

/* ---------- tiện ích ---------- */
const sum=(l,f)=>l.reduce((s,x)=>s+f(x),0);
const work=sets=>sets.filter(s=>s.t!=='w');
/* các bài trong buổi, gộp nếu một bài được thêm hai lần; bỏ bài chỉ có set khởi động ở những chỗ cần số liệu */
const exs=w=>{const m=new Map();for(const e of w.exercises){const x=m.get(e.exId);if(x)x.sets=x.sets.concat(e.sets);else m.set(e.exId,{id:e.exId,sets:e.sets})}return[...m.values()]};
const sT=s=>setTxt(s).replace(' kg × ',' × ');
/* set tốt nhất: theo 1RM; bài không có tạ thì theo số reps; bài tính giờ / km theo best() */
const topS=ws=>{const b=best(ws);return b.mr&&!b.e1?ws.find(s=>+s.r===b.mr):b.top||ws[0]};
const prsOf=(w,id)=>(w.prs||[]).filter(p=>p.exId===id);
const prTip=l=>'Kỷ lục mới\n'+l.map(p=>p.k+': '+p.v).join('\n');
const medal=l=>l.length?` <i class="md" data-tip="${esc(prTip(l))}"></i>`:'';
const kk=v=>v>=1e6?fx(Math.round(v/1e4)/100)+'tr':v>=1000?fx(r1(v/1000))+'k':fmtVol(v);
const addD=(t,n)=>{const d=new Date(t);d.setDate(d.getDate()+n);return+d};
const wkLbl=a=>a===+startOfWeek(new Date())?'Tuần này':`Tuần ${dm(a)} – ${dm(addD(a,6))}`;
/* so với buổi / kỳ trước; plain = tăng giảm không nói lên tốt xấu (thời gian) */
const pct=(c,p,u,plain)=>{if(!p)return '<em>&nbsp;</em>';const d=Math.round((c-p)/p*100);return `<em class="${d>0&&!plain?'up':'dn'}">${d>0?'▲':d<0?'▼':'='} ${Math.abs(d)}% ${u}</em>`};
const diff=(d,f)=>`<span class="${d>0?'up':'dn'}">${d>0?'+':d<0?'−':'='}${d?f(Math.abs(d)):''}</span>`;
const exn=(id,sub,pr)=>{const e=exOf(id);return `<div class="exn">${thumb(e)}<div><b>${esc(e.name)}${pr||''}</b><small>${sub}</small></div></div>`};
const opts=(l,act,sel,k='k')=>l.map(([v,t])=>`<button class="${v===sel?'on':''}" data-act="${act}" data-${k}="${v}" aria-pressed="${v===sel}">${t}</button>`).join('');
const spark=(v,w=110,h=30)=>{if(v.length<2)return '';const a=Math.min(...v),b=Math.max(...v),X=i=>4+i/(v.length-1)*(w-10),Y=y=>4+(1-(y-a)/((b-a)||1))*(h-8);
 return `<svg width="${w}" height="${h}" aria-hidden="true"><path d="${v.map((y,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(y).toFixed(1)).join('')}" fill="none" stroke="var(--mute)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(v.length-1)}" cy="${Y(v[v.length-1])}" r="4" fill="var(--red)" stroke="var(--card)" stroke-width="2"/></svg>`};
/* đỉnh trục sát số lớn nhất, chia đôi vẫn tròn số (biểu đồ PC cao, niceTop của điện thoại để trống nhiều) */
const axTop=m=>{if(m<=2)return 2;const p=Math.pow(10,Math.floor(Math.log10(m)));for(const k of [1,1.2,1.6,2,3,4,5,6,8,10]){const v=Math.round(k*p*100)/100;if(v>=m&&(m>=100||v%2===0))return v}return p*10};
const axMin=m=>[30,60,90,120,180,240,360,480,600,720,960,1200,1800,2400,3000,3600,4800,6000].find(v=>v>=m)||axTop(m); // trục thời gian (phút): chẵn giờ
/* biểu đồ cột: rê chuột xem số; cột có id thì bấm để mở buổi đó */
function bars(el,pts,o){if(!el||!pts.length)return;const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;
 const P={l:42,r:2,t:8,b:22},n=pts.length,mx=(o.t===SM.dur.t?axMin:axTop)(Math.max(...pts.map(p=>p.v))),Y=v=>P.t+(1-v/mx)*(h-P.t-P.b),y0=h-P.b,bw=(w-P.l-P.r)/n,b=Math.min(bw-Math.max(2,bw*.3),56),st=Math.max(1,Math.ceil(40/bw));let s='';
 for(const t of [0,mx/2,mx])s+=`<line x1="${P.l}" x2="${w-P.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${P.l-8}" y="${Y(t)+4}" text-anchor="end" font-size="12" fill="var(--mute)">${o.t(t)}</text>`;
 pts.forEach((p,i)=>{const cx=P.l+i*bw+bw/2,x=cx-b/2,y=Math.min(Y(p.v),y0-2),r=Math.min(4,b/2,y0-y),tx=p.k+'\n'+o.u(p.v);
  s+=`<g data-tip="${esc(tx)}" ${p.id?`data-act="wopen" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(tx.replace('\n',', '))}"`:''}>${p.v>0?`<path d="M${x} ${y0}V${y+r}Q${x} ${y} ${x+r} ${y}H${x+b-r}Q${x+b} ${y} ${x+b} ${y+r}V${y0}Z" fill="var(--red)" fill-opacity="${i===o.hi?1:.42}"/>`:''}<rect class="hit" x="${P.l+i*bw}" y="${P.t}" width="${bw}" height="${h-P.t}"/></g>`;
  if((n-1-i)%st===0)s+=`<text x="${cx+20>w?w:cx}" y="${h-5}" text-anchor="${cx+20>w?'end':'middle'}" font-size="12" fill="var(--mute)" ${i===o.hi?'font-weight="700"':''}>${esc(p.l)}</text>`});
 el.innerHTML=`<svg width="${w}" height="${h}" role="group" aria-label="${esc(o.a)}">${s}</svg>`}

/* ---------- 1. Buổi tập ---------- */
const same=w=>D.workouts.filter(x=>norm(x.name)===norm(w.name)); // mới → cũ
let selM=null,selI=0;
function vLog(){const ws=D.workouts;if(!ws.length)return EMPTY;
 const now=new Date(),lo=mKey(ws[ws.length-1].start),hi=Math.max(mKey(+now),mKey(ws[0].start));
 if(S.hm==null)S.hm=mKey(ws[0].start);S.hm=Math.max(lo,Math.min(hi,S.hm));
 const y=Math.floor(S.hm/12),m=S.hm%12,ms=ws.filter(w=>mKey(w.start)===S.hm);
 /* buổi đang chọn vừa bị xoá: chọn buổi kế bên trong cùng tháng */
 if(!ms.some(w=>w.id===S.wid))S.wid=ms.length?ms[selM===S.hm?Math.min(selI,ms.length-1):0].id:null;
 selM=S.hm;selI=Math.max(0,ms.findIndex(w=>w.id===S.wid));
 const by=new Map();for(const w of ms){const k=new Date(w.start).getDate();by.set(k,(by.get(k)||[]).concat(w))}
 const tk=dayKey(+now);let c=['T2','T3','T4','T5','T6','T7','CN'].map(d=>`<span class="dh">${d}</span>`).join('')+'<span></span>'.repeat((new Date(y,m,1).getDay()+6)%7);
 for(let d=1,n=new Date(y,m+1,0).getDate();d<=n;d++){const dt=new Date(y,m,d),l=by.get(d),k=(dayKey(+dt)===tk?' td':'')+(dt>now?' fu':'');
  c+=l?`<button class="d on${k}${l.some(w=>w.id===S.wid)?' sel':''}" data-act="wopen" data-id="${esc(l[0].id)}" data-tip="${esc(l.map(w=>w.name+'\n'+(wVol(w)?fmtVol(wVol(w))+' kg, ':'')+wSets(w)+' set').join('\n'))}" aria-label="${d}/${m+1}: ${esc(l.map(w=>w.name).join(', '))}">${d}</button>`:`<span class="d${k}">${d}</span>`}
 const cal=`<div class="card"><div class="calh"><button class="icon" data-act="hm" data-d="-1" ${S.hm>lo?'':'disabled'} aria-label="Tháng trước">${ICON.back}</button><button class="calt" data-act="hm-pick">Tháng ${m+1}, ${y} ${ICON.down}</button><button class="icon fwd" data-act="hm" data-d="1" ${S.hm<hi?'':'disabled'} aria-label="Tháng sau">${ICON.back}</button></div><div class="cal">${c}</div>
  <p class="msum">${ms.length?`<b>${ms.length}</b> buổi · <b>${fmtVol(sum(ms,wVol))}</b> kg · <b>${durS(sum(ms,w=>w.end-w.start))}</b>`:'Chưa có buổi tập nào trong tháng này'}</p></div>`;
 let l='',lw=null;for(const w of ms){const a=+startOfWeek(w.start),d=new Date(w.start),p=(w.prs||[]).length;
  if(a!==lw){lw=a;l+=`<p class="wk-l"><span>${wkLbl(a)}</span><span>${ms.filter(x=>+startOfWeek(x.start)===a).length} buổi</span></p>`}
  l+=`<button class="wr ${w.id===S.wid?'on':''}" data-act="wopen" data-id="${esc(w.id)}" aria-pressed="${w.id===S.wid}"><span class="dt">${DAY[d.getDay()]}<b>${d.getDate()}</b></span><span><strong>${esc(w.name)}</strong><small>${(v=>v?fmtVol(v)+' kg · ':'')(wVol(w))}${durS(w.end-w.start)} · ${wSets(w)} set</small></span>${p?`<span class="pr" data-tip="${p} kỷ lục mới"><i class="md"></i>${p}</span>`:''}</button>`}
 const w=S.wid&&findW(S.wid);
 return `<div>${cal}</div><div class="pane" data-p="list">${l||'<p class="empty">Tháng này chưa có buổi tập nào.</p>'}</div><div class="pane det" data-p="det">${w?detail(w):''}</div>`}
const sameM=l=>l.some(x=>wVol(x))?'vol':'dur';
function detail(w){const d=new Date(w.start),prev=same(w).find(x=>x.start<w.start),u='so với buổi trước',L=exs(w),mx=Math.max(1,...L.map(e=>work(e.sets).length)),v=wVol(w),rp=wReps(w),prs=w.prs||[],g=groupSets([w]);
 const rows=L.map(e=>{const h=exHistory(e.id,w.id,w.start)[0],ws=work(e.sets),ps=h?work(h.sets):[],wu=e.sets.filter(s=>s.t==='w'),b=best(e.sets),pb=h?best(h.sets):null,dl=pb&&pb.e1&&b.e1?r1(b.e1-pb.e1):0;
  return `<tr><td>${exn(e.id,wu.length?'Khởi động '+wu.map(s=>sT(s).replace(' × ','×')).join(', '):esc(exOf(e.id).group),medal(prsOf(w,e.id)))}</td>${Array.from({length:mx},(_,i)=>`<td>${ws[i]?`<span class="v">${sT(ws[i])}</span><small>${ps[i]?sT(ps[i]):'–'}</small>`:''}</td>`).join('')}<td class="r"><span class="v">${b.e1?fx(r1(b.e1)):'–'}</span><small>${dl?diff(dl,fx):'&nbsp;'}</small></td><td class="r"><span class="v">${b.tv?fmtVol(b.tv):'–'}</span><small>&nbsp;</small></td></tr>`}).join('');
 return `<div class="wdh"><div><h2>${esc(w.name)}</h2><p>${DAYF[d.getDay()]}, ${dm(w.start)}/${d.getFullYear()} · ${hm(w.start)} – ${hm(w.end)}</p></div><span class="wb"><button class="btn" data-act="p-cmp">So sánh</button><button class="btn" data-act="wedit" data-id="${esc(w.id)}">Sửa</button><button class="btn" data-act="wrepeat" data-id="${esc(w.id)}">Tập lại</button><button class="btn danger" data-act="wdel" data-id="${esc(w.id)}">Xoá</button></span></div>
 <div class="t4"><div><b>${fmtVol(v)}</b><span>kg volume</span>${pct(v,prev&&wVol(prev),u)}</div><div><b>${durS(w.end-w.start)}</b><span>thời gian</span>${pct(wMin(w),prev&&wMin(prev),u,true)}</div><div><b>${wSets(w)}</b><span>set${rp?`, ${rp} reps`:''}</span>${pct(rp,prev&&wReps(prev),'reps')}</div><div><b>${prs.length}</b><span>kỷ lục mới</span><em class="dn">${prs.length?esc([...new Set(prs.map(p=>exOf(p.exId).name.replace(/ \(.*/,'')))].join(', ')):'&nbsp;'}</em></div></div>
 <div class="two"><div class="card"><div class="ch"><h2>${sameM(same(w))==='vol'?'Volume':'Thời gian'} các buổi cùng tên</h2><p>Bấm cột để mở</p></div><div class="pbar" id="p-same"></div></div><div class="card"><div class="ch"><h2>Set theo nhóm cơ</h2></div>${mgBars(g,null,0)||'<p class="empty">Buổi này không có set tạ.</p>'}</div></div>
 <div class="card"><div class="ch"><h2>Các bài đã tập</h2><p>Dòng nhỏ là lần tập trước của bài đó</p></div><div class="cw"><table class="pt"><thead><tr><th>Bài tập</th>${Array.from({length:mx},(_,i)=>`<th>Set ${i+1}</th>`).join('')}<th class="r">1RM (kg)</th><th class="r">Volume</th></tr></thead><tbody>${rows}</tbody></table></div></div>`}

/* ---------- 2. Thống kê ---------- */
const spOf=()=>S.sp||90;
function vStats(){if(!D.workouts.length)return EMPTY;
 const sp=spOf(),a=Date.now()-sp*DMS,cur=D.workouts.filter(w=>w.start>=a),prev=D.workouts.filter(w=>w.start>=a-sp*DMS&&w.start<a),weeks=sp/7,sm=S.sm||'vol';
 const T=[['n','buổi tập',v=>v],['vol','kg volume',fmtVol],['dur','thời gian',v=>durS(v*6e4)],['sets','set',v=>v]];
 const mg=mgBars(groupSets(cur),groupSets(prev),weeks),top=topEx(cur).slice(0,6),prs=cur.flatMap(w=>(w.prs||[]).map(p=>Object.assign({t:w.start},p)));
 const WD=[1,2,3,4,5,6,0],wd=WD.map(d=>cur.filter(w=>new Date(w.start).getDay()===d).length),wm=Math.max(1,...wd),hrs={};cur.forEach(w=>{const h=new Date(w.start).getHours();hrs[h]=(hrs[h]||0)+1});
 const hr=Object.keys(hrs).sort((p,q)=>hrs[q]-hrs[p])[0],H=[['Buổi mỗi tuần',fx(r1(cur.length/weeks))],['Trung bình mỗi buổi',cur.length?durS(sum(cur,wMin)/cur.length*6e4):'—'],['Set mỗi buổi',cur.length?Math.round(sum(cur,wSets)/cur.length):'—'],['Giờ hay tập',hr==null?'—':hr+' giờ']];
 return `<div class="t4">${T.map(([k,l,f])=>{const c=sum(cur,SM[k].f);return `<div><b>${f(c)}</b><span>${l}</span>${dlt(c,sum(prev,SM[k].f))}</div>`}).join('')}</div>
 <div class="sg"><div class="card c8"><div class="ch"><h2>${SM[sm].l} theo ${sp===365?'tháng':'tuần'}</h2><div class="seg">${opts(Object.keys(SM).map(k=>[k,SM[k].l]),'sm',sm)}</div></div><div class="pbar" id="p-stat"></div></div>
 <div class="card c4"><div class="ch"><h2>Phân bổ nhóm cơ</h2><p>số set</p></div>${mg?mg+`<div class="leg"><span><i></i>${SP[sp]} qua</span><span><u></u>${SP[sp]} trước đó</span></div>`:'<p class="empty">Chưa có set nào trong kỳ này.</p>'}</div>
 <div class="card c6 w5"><div class="ch"><h2>Bài tập chính</h2><p>1RM ước tính</p></div>${top.map(x=>{const e=exOf(x.id),l=x.e[x.e.length-1],d=x.e.length>1?r1(l-x.e[0]):0;
  return `<div class="tx" data-act="exopen" data-id="${esc(x.id)}" role="button" tabindex="0">${thumb(e)}<div><b>${esc(e.name)}</b><small>${x.n} buổi · ${x.s} set</small></div><div class="sk">${spark(x.e)}</div><div class="tv">${l?`<b>${fx(r1(l))} kg</b><small>${diff(d,fx)}</small>`:''}</div></div>`}).join('')||'<p class="empty">Chưa có bài nào trong kỳ này.</p>'}</div>
 <div class="card c6 w4"><div class="ch"><h2>Kỷ lục</h2><p>${prs.length} trong ${SP[sp]}</p></div>${prs.length?`<ul class="prs">${prs.slice(0,6).map(p=>`<li><i class="medal"></i><span>${esc(exOf(p.exId).name)}</span><small>${esc(p.k)} · ${dm(p.t)}</small><b>${esc(p.v)}</b></li>`).join('')}</ul>`:`<p class="empty">Chưa có kỷ lục mới trong ${SP[sp]} qua.</p>`}</div>
 <div class="card c12 w3"><div class="ch"><h2>Thói quen</h2></div><div class="wd">${wd.map((c,i)=>`<div><b>${c||''}</b><i class="${c?'':'z'}" style="height:${c?Math.max(6,c/wm*64):2}px"></i><span>${DAY[WD[i]]}</span></div>`).join('')}</div>
 <table class="pt" style="margin-top:14px"><tbody>${H.map(([l,v])=>`<tr><td>${l}</td><td class="r"><span class="v">${v}</span></td></tr>`).join('')}</tbody></table></div></div>`}

/* ---------- 3. Cả năm ---------- */
const years=()=>{const y=new Date().getFullYear(),l=D.workouts;return l.length?[Math.min(y,new Date(l[l.length-1].start).getFullYear()),Math.max(y,new Date(l[0].start).getFullYear())]:[y,y]};
const yrOf=()=>{const [a,b]=years();return Math.max(a,Math.min(b,S.yr||new Date().getFullYear()))};
function vYear(){if(!D.workouts.length)return EMPTY;
 const y=yrOf(),now=new Date(),inY=k=>D.workouts.filter(w=>new Date(w.start).getFullYear()===k),ys=inY(y),py=inY(y-1);
 /* gộp theo ngày: một ngày có thể tập nhiều buổi */
 const days=new Map();for(const w of ys){const k=dayKey(w.start),x=days.get(k)||{ws:[],v:0,pr:0};x.ws.push(w);x.v+=wVol(w);x.pr+=(w.prs||[]).length;days.set(k,x)}
 const mv=Math.max(1,...[...days.values()].map(x=>x.v)),s0=startOfWeek(new Date(y,0,1)),end=new Date(y,11,31);
 const has=new Set(ys.flatMap(w=>w.exercises.map(e=>exOf(e.exId).group))),gs=GROUPS.filter(g=>has.has(g)),yg=gs.includes(S.yg)?S.yg:'';
 const inG=x=>!yg||x.ws.some(w=>w.exercises.some(e=>exOf(e.exId).group===yg));
 let c=['T2','T3','T4','T5','T6','T7','CN'].map((d,i)=>`<span class="dl" style="grid-column:1;grid-row:${i+2}">${d}</span>`).join(''),lm=-1,nw=1;
 for(let i=0,d=new Date(s0);d<=end;i++,d.setDate(d.getDate()+1)){if(d.getFullYear()!==y)continue;
  const col=Math.floor(i/7)+2,row=i%7+2,x=days.get(dayKey(+d)),t=dayKey(+d)===dayKey(+now)?' td':'',z=`style="grid-column:${col};grid-row:${row}"`;nw=col-1;
  if(d.getMonth()!==lm){lm=d.getMonth();c+=`<span class="ml" style="grid-column:${col+(row>5?1:0)}/span 3">Th ${lm+1}</span>`}
  if(x)c+=`<button class="yc${x.pr?' g':''}${inG(x)?'':' off'}${t}" ${z} data-act="wopen" data-id="${esc(x.ws[0].id)}" data-tip="${esc(x.ws.map(w=>fmtDate(w.start)+' · '+w.name+'\n'+(wVol(w)?fmtVol(wVol(w))+' kg, ':'')+wSets(w)+' set, '+fmtMin(w.end-w.start).trim()).join('\n')+(x.pr?'\n'+x.pr+' kỷ lục mới':''))}" aria-label="${esc(fmtDate(x.ws[0].start)+', '+x.ws.map(w=>w.name).join(', '))}"><i style="width:${Math.round(34+60*Math.sqrt(x.v/mv))}%"></i></button>`;
  else c+=`<span class="yc${t}" ${z}>${d<=now?'<u></u>':''}</span>`}
 const wks=new Set(ys.map(w=>+startOfWeek(w.start)));let run=0,mr=0;for(let i=0;i<=nw;i++)wks.has(addD(+s0,i*7))?mr=Math.max(mr,++run):run=0;
 const nd=[...days.values()].filter(inG).length,mo=Array.from({length:12},(_,m)=>ys.filter(w=>new Date(w.start).getMonth()===m));
 const R=[['Buổi tập',()=>1,v=>v],['Volume (kg)',wVol,kk],['Giờ tập',w=>wMin(w)/60,v=>fx(r1(v))],['Set',wSets,fmtVol],['Kỷ lục',w=>(w.prs||[]).length,v=>v]];
 return `<div class="card"><div class="ys"><button class="chip ${yg?'':'on'}" data-act="p-yg" data-g="">Tất cả</button>${gs.map(g=>`<button class="chip ${yg===g?'on':''}" data-act="p-yg" data-g="${g}">${g}</button>`).join('')}<p>${yg?`${nd} ngày có tập ${yg.toLowerCase()}`:`${nd} ngày tập${mr>1?`, dài nhất ${mr} tuần liên tiếp`:''}`}</p></div>
 <div class="yg" style="grid-template-columns:30px repeat(${nw},minmax(0,1fr))">${c}</div>
 <div class="ylg"><span><i style="width:9px;height:9px"></i><i style="width:14px;height:14px"></i><i style="width:20px;height:20px"></i>Đĩa càng to, volume càng lớn</span><span><i class="g" style="width:16px;height:16px"></i>Ngày có kỷ lục mới</span><span>Bấm một đĩa để mở buổi đó</span></div></div>
 <div class="card" style="margin-top:12px"><div class="ch"><h2>Từng tháng</h2><p>Bấm tên tháng để xem các buổi</p></div><table class="pt mt"><thead><tr><th></th>${mo.map((l,m)=>`<th>${l.length?`<button data-act="p-mon" data-k="${y*12+m}">Th ${m+1}</button>`:'Th '+(m+1)}</th>`).join('')}<th class="tot">${y}</th>${py.length?`<th>${y-1}</th>`:''}</tr></thead><tbody>${R.map(([l,f,t])=>{const v=mo.map(x=>sum(x,f)),mx=Math.max(...v)||1;return `<tr><td>${l}</td>${v.map(x=>`<td>${x?t(x):'–'}<span class="hb"><i style="width:${x/mx*100}%"></i></span></td>`).join('')}<td class="tot">${t(sum(ys,f))}</td>${py.length?`<td class="mute">${t(sum(py,f))}</td>`:''}</tr>`}).join('')}</tbody></table></div>`}

/* ---------- 4. Nhóm cơ theo tuần ---------- */
/* mức 10–20 set / tuần chỉ áp cho nhóm cơ lớn; tay và bụng còn được tập gián tiếp nên không báo thiếu */
const BIG=['Ngực','Lưng','Vai','Chân','Mông'],lvl=n=>!n?0:n<5?1:n<10?2:n<=20?3:4;
function vMuscle(){const ws=D.workouts;if(!ws.length)return EMPTY;
 const n=S.mw||16,t0=startOfWeek(new Date()),wk=Array.from({length:n},(_,i)=>{const a=addD(+t0,-7*(n-1-i)),b=addD(a,7),l=ws.filter(w=>w.start>=a&&w.start<b);return{a,b,l,g:groupSets(l)}});
 const first=ws[ws.length-1].start,full=wk.filter(x=>x.a<+t0&&x.b>first),l4=wk.slice(-5,-1),avg=(l,g)=>l.length?sum(l,x=>x.g[g]||0)/l.length:0;
 const gs=GROUPS.filter(g=>g!=='Cardio'&&(g!=='Khác'||wk.some(x=>x.g[g]))),rk=gs.map(g=>[g,avg(l4,g)]).sort((a,b)=>b[1]-a[1]),low=rk.filter(x=>BIG.includes(x[0])&&x[1]<10).reverse(),ok4=first<l4[0].b;
 if(!S.mg||!gs.includes(S.mg.g)||!wk.some(x=>x.a===S.mg.a)){const x=wk.slice(0,-1).reverse().find(x=>x.l.length)||wk[n-1];S.mg={g:gs.slice().sort((a,b)=>(x.g[b]||0)-(x.g[a]||0))[0],a:x.a}}
 const {g:sg,a:sa}=S.mg,sw=wk.find(x=>x.a===sa);
 let c='<span></span>'+wk.map((x,i)=>`<span class="wh">${n>20&&(n-1-i)%2?'':i===n-1?'nay':dm(x.a)}</span>`).join('')+'<span class="wh" style="text-align:right">TB/tuần</span>';
 for(const g of gs)c+=`<span class="gn">${g}</span>`+wk.map(x=>{const k=x.g[g]||0;return `<button class="mc s${lvl(k)}${g===sg&&x.a===sa?' sel':''}" data-act="p-mc" data-g="${g}" data-k="${x.a}" data-tip="${g} · ${wkLbl(x.a)}\n${k?k+' set':'Không tập'}" aria-label="${g}, ${wkLbl(x.a)}, ${k} set">${k||'·'}</button>`}).join('')+`<span class="av">${full.length?fx(r1(avg(full,g))):'–'}</span>`;
 const det=sw.l.flatMap(w=>exs(w).filter(e=>exOf(e.id).group===sg&&work(e.sets).length).map(e=>[w,e]));
 return `<div class="card"><div class="ch"><h2>Số set mỗi tuần</h2><div class="mxl"><span><i style="background:var(--m1)"></i>1–4</span><span><i style="background:var(--m2)"></i>5–9</span><span><i style="background:var(--m3)"></i>10–20, mức hay dùng để tăng cơ</span><span><i style="background:var(--m4)"></i>trên 20</span></div></div>
 <p class="say">${!ok4?'Tập đủ 4 tuần, app sẽ chỉ ra nhóm cơ lớn nào đang ít set.':low.length?`4 tuần gần nhất, <b>${low.map(x=>x[0].toLowerCase()).join(', ')}</b> đang dưới 10 set mỗi tuần.`:'4 tuần gần nhất, mọi nhóm cơ lớn đều đủ 10 set mỗi tuần.'}</p>
 <div class="mx" style="grid-template-columns:82px repeat(${n},minmax(0,1fr)) 64px">${c}</div></div>
 <div class="two eq"><div class="card"><div class="ch"><h2>${sg}, ${wkLbl(sa).toLowerCase()}</h2><p>${sw.g[sg]||0} set</p></div>${det.length?`<table class="pt"><tbody>${det.map(([w,e])=>`<tr><td>${exn(e.id,esc(fmtDate(w.start)+' · '+w.name))}</td><td class="r"><span class="v">${work(e.sets).length} set</span><small>${sT(topS(work(e.sets)))}</small></td></tr>`).join('')}</tbody></table>`:'<p class="empty">Tuần này không tập nhóm cơ này.</p>'}</div>
 <div class="card"><div class="ch"><h2>Trung bình 4 tuần gần nhất</h2><p>vùng xanh: 10–20 set</p></div><div class="lv">${rk.map(([g,v])=>`<div><span>${g}</span><div class="b"><em style="left:33.3%;width:33.4%"></em><i style="width:${Math.min(100,v/30*100)}%"></i></div><b>${fx(r1(v))}</b><small>${!ok4?'':v<10?BIG.includes(g)?`thiếu ${fx(r1(10-r1(v)))} set`:'nhóm nhỏ':v<=20?'trong mức':'trên mức'}</small></div>`).join('')}</div></div></div>`}

/* ---------- 5. So sánh buổi ---------- */
/* các tên buổi đã tập, mới nhất trước */
const names=()=>{const m=new Map();for(const w of D.workouts){const k=norm(w.name),x=m.get(k);if(x)x.n++;else m.set(k,{k,l:w.name,n:1})}return[...m.values()]};
const cnOf=()=>{const l=names();return(l.find(x=>x.k===S.cn)||l[0]||{k:''}).k};
/* số để theo dõi tiến bộ của một bài: 1RM, nếu không có tạ thì reps / km / thời gian */
const trend=bs=>bs.some(b=>b.e1)?[b=>b.e1,v=>fx(r1(v)),' kg']:bs.some(b=>b.mr)?[b=>b.mr,String,' reps']:bs.some(b=>b.mk)?[b=>b.mk,fx,' km']:[b=>b.mt,fmtClock,''];
function vCmp(){if(!D.workouts.length)return EMPTY;
 const k=cnOf(),cc=S.cc||'all',W=innerWidth,n=W>=1512?8:W>=1280?6:W>=1200?5:4,cs=D.workouts.filter(w=>norm(w.name)===k).slice(0,n).reverse(),last=cs.length-1,M=cs.map(w=>new Map(exs(w).map(e=>[e.id,Object.assign(e,{b:best(e.sets)})])));
 const ids=[...new Set(M.slice().reverse().flatMap(m=>[...m.keys()]))],cl=i=>i===last?' class="cur"':'';
 const cell=(id,i)=>{const e=M[i].get(id),w=cs[i],ws=e?work(e.sets):[];if(!ws.length)return `<td${cl(i)}><span class="mute">–</span></td>`;const b=e.b,md=medal(prsOf(w,id));
  if(cc==='all'){const t=topS(ws);return `<td${cl(i)}><div class="sl">${ws.map(s=>`<span class="${s===t?'bs':''}">${sT(s)}${s===t?md:''}</span>`).join('')}</div></td>`}
  if(cc==='vol'){const p=i&&M[i-1].get(id),d=p&&p.b.tv&&b.tv?Math.round((b.tv-p.b.tv)/p.b.tv*100):0;return `<td${cl(i)}><span class="v">${b.tv?fmtVol(b.tv):sT(topS(ws))}</span>${md}<small class="lt">${d?`<span class="${d>0?'up':'dn'}">${d>0?'▲':'▼'} ${Math.abs(d)}%</span>`:'&nbsp;'}</small></td>`}
  return `<td${cl(i)} data-tip="${esc(fmtDate(w.start)+'\n'+ws.map(sT).join('\n'))}"><span class="v">${sT(topS(ws))}</span>${md}<small class="lt">${ws.length} set</small></td>`};
 const lift=M.some(m=>[...m.values()].some(e=>e.b.e1)),tv=cs.map(wVol),hasV=tv.some(v=>v);
 const row=id=>{const bs=M.map(m=>m.get(id)).filter(e=>e&&work(e.sets).length).map(e=>e.b),[f,t,u]=trend(bs),v=bs.map(f).filter(x=>x>0),d=v.length>1?Math.round((v[v.length-1]-v[0])*10)/10:0;
  return `<tr><td>${exn(id,esc(exOf(id).group))}</td>${cs.map((w,i)=>cell(id,i)).join('')}<td class="r"><div class="tr">${spark(v,84)}<div><span class="v">${v.length?t(v[v.length-1])+u:'–'}</span><small class="lt">${v.length>1?diff(d,t):'&nbsp;'}</small></div></div></td></tr>`};
 return `<div class="card"><div class="ch"><h2>${cs.length>1?cs.length+' buổi '+esc(cs[last].name)+' gần nhất':esc(cs[last].name)}</h2><p>${cs.length<2?'Mới có một buổi tên này, chưa có gì để so sánh':{top:'Set tốt nhất của mỗi bài, rê chuột để xem đủ các set',vol:'Tổng kg của mỗi bài, so với buổi liền trước',all:'Set in đậm là set tốt nhất của bài trong buổi đó'}[cc]}</p></div><div class="cw" data-p="cmp"><table class="pt ct"><thead><tr><th>Bài tập</th>${cs.map((w,i)=>`<th${cl(i)}><button data-act="wopen" data-id="${esc(w.id)}">${fmtDate(w.start)}</button><small>${durS(w.end-w.start)} · ${wSets(w)} set</small></th>`).join('')}<th class="r">${lift?'1RM ước tính':'Set tốt nhất'}<small>từ buổi đầu đến buổi cuối</small></th></tr></thead><tbody>${ids.map(row).join('')}
 ${hasV?`<tr class="tt"><td>Tổng volume (kg)</td>${tv.map((v,i)=>`<td${cl(i)}><span class="v">${v?fmtVol(v):'–'}</span></td>`).join('')}<td class="r"><div class="tr">${spark(tv,84)}<div></div></div></td></tr>`:''}</tbody></table></div></div>`}

/* ---------- 6. Bảng dữ liệu ---------- */
/* cột: khoá, tên, cách hiện (có = cột số, canh phải) */
const nf=v=>v?fmtVol(v):'–',nd=v=>v?fx(r1(v)):'–',ck=v=>v?fmtClock(v):'–',nk=v=>v?fx(v):'–';
const COL={wk:[['d','Ngày'],['h','Giờ'],['w','Buổi'],['min','Thời gian',v=>durS(v*6e4)],['x','Số bài',nf],['s','Set',nf],['r','Reps',nf],['v','Volume (kg)',nf],['p','Kỷ lục',nf]],
 ex:[['d','Ngày'],['w','Buổi'],['x','Bài tập'],['g','Nhóm cơ'],['s','Set',nf],['r','Reps',nf],['kg','Tạ nặng nhất (kg)',nk],['e','1RM (kg)',nd],['v','Volume (kg)',nf],['km','Km',nk],['tm','Thời gian',ck]],
 set:[['d','Ngày'],['w','Buổi'],['x','Bài tập'],['g','Nhóm cơ'],['i','Set thứ',nf],['kg','Tạ (kg)',nk],['r','Reps',nf],['e','1RM (kg)',nd],['v','Volume (kg)',nf],['km','Km',nk],['tm','Thời gian',ck]]};
const drOf=()=>COL[S.dr]?S.dr:'set',dpOf=()=>S.dp==null?90:S.dp;
function rows(){const q=norm(S.dq),a=dpOf()?Date.now()-dpOf()*DMS:0,m=drOf(),o=[];
 for(const w of D.workouts){if(w.start<a)continue;const wq=!q||norm(w.name).includes(q),L=exs(w).filter(e=>{const x=exOf(e.id);return work(e.sets).length&&(!S.dg||x.group===S.dg)&&(wq||norm(x.name).includes(q))});if(!L.length)continue;
  const r={id:w.id,d:w.start,w:w.name};
  if(m==='wk'){const B=L.map(e=>best(e.sets));o.push(Object.assign(r,{h:hm(w.start),min:wMin(w),x:L.length,s:sum(L,e=>work(e.sets).length),r:sum(B,b=>b.tr),v:sum(B,b=>b.tv),p:sum(L,e=>prsOf(w,e.id).length)}));continue}
  for(const e of L){const x=exOf(e.id),ws=work(e.sets),n={x:x.name,g:x.group};
   if(m==='ex'){const b=best(ws);o.push(Object.assign({},r,n,{s:ws.length,r:b.tr,kg:b.mw,e:b.e1,v:b.tv,km:b.tk,tm:b.tt}))}
   else ws.forEach((s,i)=>{const kg=+s.w||0,rp=+s.r||0;o.push(Object.assign({},r,n,{i:i+1,s:1,kg,r:rp,e:kg?epley(kg,rp):0,v:kg*rp,km:+s.km||0,tm:+s.tm||0}))})}}
 const k=S.dk||'d',d=S.dd||-1;if(k!=='d'||d>0)o.sort((p,q)=>(typeof p[k]==='string'?p[k].localeCompare(q[k],'vi'):p[k]-q[k])*d);return o}
/* cột km / thời gian của set chỉ hiện khi có số liệu, để bảng tạ không thừa cột trống */
const cols=r=>COL[drOf()].filter(([k])=>k!=='km'&&k!=='tm'||r.some(x=>x[k]));
function table(){const el=$('#p-dw');if(!el)return;if(!COL[drOf()].some(c=>c[0]===(S.dk||'d'))){S.dk='d';S.dd=-1}
 const r=rows(),C=cols(r),sk=S.dk||'d',up=(S.dd||-1)>0,lim=S.dl||60;
 $('#p-ds').innerHTML=`<b>${fmtVol(r.length)}</b> dòng · <b>${fmtVol(sum(r,x=>x.s))}</b> set · <b>${fmtVol(sum(r,x=>x.v))}</b> kg`;
 el.innerHTML=r.length?`<table class="dtb"><thead><tr>${C.map(([k,l,f])=>`<th class="${f?'r':''}${sk===k?' s':''}" ${sk===k?`aria-sort="${up?'ascending':'descending'}"`:''}><button data-act="p-sort" data-k="${k}">${l}${sk===k?up?' ▲':' ▼':''}</button></th>`).join('')}</tr></thead><tbody>${r.slice(0,lim).map(x=>`<tr>${C.map(([k,,f])=>k==='d'?`<td><button data-act="wopen" data-id="${esc(x.id)}">${fmtDate(x.d)}</button></td>`:f?`<td class="r">${f(x[k])}</td>`:`<td title="${esc(x[k])}">${esc(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>${r.length>lim?`<button class="btn sm" data-act="p-more">Hiện thêm ${fmtVol(Math.min(120,r.length-lim))} dòng</button>`:''}`:'<p class="empty">Không có dòng nào khớp bộ lọc.</p>'}
function vData(){if(!D.workouts.length)return EMPTY;
 return `<div class="fl"><input class="field" id="p-dq" type="search" placeholder="Tìm bài tập hoặc tên buổi" aria-label="Tìm bài tập hoặc tên buổi" value="${esc(S.dq)}" autocomplete="off"><select class="field" id="p-dg" aria-label="Nhóm cơ"><option value="">Mọi nhóm cơ</option>${GROUPS.map(g=>`<option ${S.dg===g?'selected':''}>${g}</option>`).join('')}</select><select class="field" id="p-dp" aria-label="Khoảng thời gian">${[[30,'30 ngày qua'],[90,'3 tháng qua'],[365,'1 năm qua'],[0,'Tất cả']].map(([k,l])=>`<option value="${k}" ${dpOf()===k?'selected':''}>${l}</option>`).join('')}</select><div class="seg" role="group" aria-label="Mỗi dòng là một">${opts([['wk','Theo buổi'],['ex','Theo bài'],['set','Theo set']],'p-row',drOf())}</div><p id="p-ds"></p></div><div class="dw" id="p-dw" data-p="dw"></div>`}
/* CSV cùng kiểu với file mẫu số đo: UTF-8 có BOM, dấu phẩy ngăn cột, dấu chấm thập phân; số để thô để Excel / Power BI đọc được.
   Tên bắt đầu bằng = + - @ được thêm dấu ' để Excel không hiểu thành công thức */
function csv(){const r=rows();if(!r.length)return toast('Không có dòng nào để tải');const C=cols(r),UN={min:'Thời gian (phút)',tm:'Thời gian (giây)'};
 const q=v=>{let s=String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s},val=(x,k)=>k==='d'?ymd(new Date(x.d)):typeof x[k]==='number'?String(Math.round(x[k]*100)/100):q(x[k]);
 saveFile('ggym-'+{wk:'buoi',ex:'bai',set:'set'}[drOf()]+'-'+ymd(new Date())+'.csv','\ufeff'+[C.map(([k,l])=>q(UN[k]||l)),...r.map(x=>C.map(([k])=>val(x,k)))].map(l=>l.join(',')).join('\r\n')+'\r\n','text/csv',matchMedia('(pointer:fine)').matches)}

/* ---------- khung: thanh view, vẽ lại giữ nguyên chỗ cuộn và ô đang chọn ---------- */
const CTL={log:()=>`<span class="k"><b>${D.workouts.length}</b>buổi</span><span class="k"><b>${D.workouts.filter(w=>w.start>Date.now()-30*DMS).length}</b>trong 30 ngày</span><span class="k"><b>${weekStreak()}</b>tuần liên tiếp</span>`,
 stats:()=>`<div class="seg">${opts([30,90,365].map(k=>[k,SP[k]]),'sp',spOf())}</div>`,
 year:()=>{const [a,b]=years(),y=yrOf();return `<button class="icon" data-act="p-yr" data-d="-1" ${y>a?'':'disabled'} aria-label="Năm trước">${ICON.back}</button><span class="yr">${y}</span><button class="icon fwd" data-act="p-yr" data-d="1" ${y<b?'':'disabled'} aria-label="Năm sau">${ICON.back}</button>`},
 muscle:()=>`<div class="seg">${opts([[8,'8 tuần'],[16,'16 tuần'],[26,'26 tuần']],'p-mw',S.mw||16)}</div>`,
 cmp:()=>{const c=cnOf();return `<select class="field" id="p-cn" aria-label="Tên buổi tập">${names().map(x=>`<option value="${esc(x.k)}" ${x.k===c?'selected':''}>${esc(x.l)} (${x.n})</option>`).join('')}</select><div class="seg">${opts([['all','Mọi set'],['top','Set tốt nhất'],['vol','Volume']],'p-cc',S.cc||'all')}</div>`},
 data:()=>`<button class="btn sm" data-act="p-csv">Tải CSV</button>`};
const VF={log:vLog,stats:vStats,year:vYear,muscle:vMuscle,cmp:vCmp,data:vData};
/* các tab có giao diện PC. t: tên; act: hành động đổi view; vs / cur: danh sách view và view đang mở; vf: hàm vẽ từng view;
   ctl: phần điều khiển bên phải; n: số mục dữ liệu; sel: mục đang chọn trong danh sách; pre / post: trước và sau khi thay HTML */
const SC={history:{t:'Lịch sử',act:'hv',vs:VS,cur,vf:VF,ctl:CTL,n:()=>D.workouts.length,sel:v=>v==='log'?S.wid:null,post:v=>{if(v==='data')table();draw()},draw}};
const has=t=>!!SC[t];
let lastV='',lastW=null;
function mount(){const sc=SC[S.tab],v=sc.cur(),root=$('#view'),keep=lastV===S.tab+v&&$('.pb',root),pos={},ae=document.activeElement;
 if(keep){$$('[data-p]',root).forEach(e=>pos[e.dataset.p]=[e.scrollTop,e.scrollLeft]);pos.pb=[keep.scrollTop,0]}
 const fk=ae&&root.contains(ae)?{id:ae.id,d:Object.assign({},ae.dataset),s:ae.matches('input')?[ae.selectionStart,ae.selectionEnd]:null}:null;
 if(sc.pre)sc.pre(root);
 const h=sc.vf[v]();
 root.innerHTML=`<header class="ph"><h1>${sc.t}</h1><div class="seg">${opts(sc.vs,sc.act,v)}</div>${sc.n()?`<div class="ctl">${sc.ctl[v]()}</div>`:''}</header><div class="pb v-${v}">${h}</div>`;
 tipOff();sc.post(v);
 const sel=sc.sel(v),nw=sel!=null&&lastW!==sel;if(nw){lastW=sel;delete pos.det}
 for(const k in pos){const e=k==='pb'?$('.pb',root):$(`[data-p="${k}"]`,root);if(e){e.scrollTop=pos[k][0];e.scrollLeft=pos[k][1]}}
 if(nw){const e=$('.wr.on',root);if(e)e.scrollIntoView({block:'nearest'})}
 if(fk){const e=fk.id?document.getElementById(fk.id):fk.d.act&&$$('[data-act]',root).find(x=>['act','k','id','d','g'].every(p=>x.dataset[p]===fk.d[p]));
  if(e){e.focus({preventScroll:true});if(fk.s)try{e.setSelectionRange(fk.s[0],fk.s[1])}catch(x){}}}
 lastV=S.tab+v}
function draw(){const v=cur();
 if(v==='log'){const w=S.wid&&findW(S.wid);if(!w)return;const l=same(w).reverse(),i=l.indexOf(w),a=Math.max(0,Math.min(i-8,l.length-12)),c=l.slice(a,a+12),m=sameM(l);
  bars($('#p-same'),c.map(x=>({id:x.id,l:dm(x.start),k:fmtDate(x.start),v:SM[m].f(x)})),{hi:c.indexOf(w),t:m==='vol'?kk:SM.dur.t,u:SM[m].u,a:SM[m].l+' các buổi '+w.name})}
 if(v==='stats'){const m=SM[S.sm||'vol'],p=statBuckets(spOf());bars($('#p-stat'),p,{hi:p.length-1,t:m===SM.vol?kk:m.t,u:m.u,a:'Biểu đồ '+m.l})}}
const shown=()=>document.body.classList.contains('pch');

/* mở một buổi từ bất kỳ view nào: chuyển sang Buổi tập và chọn buổi đó */
function open(w){S.tab='history';S.wid=w.id;S.hm=mKey(w.start);S.hv='log';render()}
const again=(k,v)=>{S[k]=v;render()};
const acts={
 'p-cmp':()=>{const w=findW(S.wid);if(w)S.cn=norm(w.name);again('hv','cmp')},
 'p-yr':d=>again('yr',yrOf()+ +d.d),
 'p-yg':d=>again('yg',d.g),
 'p-mon':d=>{S.hm=+d.k;again('hv','log')},
 'p-mw':d=>again('mw',+d.k),
 'p-mc':d=>again('mg',{g:d.g,a:+d.k}),
 'p-cc':d=>again('cc',d.k),
 'p-row':d=>{S.dl=0;again('dr',d.k)},
 'p-sort':d=>{const t=typeof(rows()[0]||{})[d.k]==='string';if((S.dk||'d')===d.k)S.dd=-(S.dd||-1);else{S.dk=d.k;S.dd=t?1:-1}table();const b=$(`#p-dw [data-k="${d.k}"]`);if(b)b.focus()},
 'p-more':()=>{S.dl=(S.dl||60)+120;table()},
 'p-csv':()=>csv()};

/* ---------- sự kiện riêng của PC ---------- */
document.addEventListener('input',e=>{if(e.target.id==='p-dq'){S.dq=e.target.value;S.dl=0;table()}});
document.addEventListener('change',e=>{const i=e.target.id,v=e.target.value;if(i==='p-dg'||i==='p-dp'){if(i==='p-dg')S.dg=v;else S.dp=+v;S.dl=0;table()}else if(i==='p-cn')again('cn',v)});
/* ↑ ↓ chuyển buổi trong view Buổi tập; đang ở phần chi tiết, ô nhập hay hộp thoại thì để phím cuộn như thường */
document.addEventListener('keydown',e=>{if(!shown()||S.tab!=='history'||cur()!=='log'||!/^Arrow(Up|Down)$/.test(e.key)||e.ctrlKey||e.metaKey||e.altKey||$('#sheet.open')||e.target.closest('input,select,.det'))return;
 const i=D.workouts.findIndex(w=>w.id===S.wid),w=D.workouts[i+(e.key==='ArrowDown'?1:-1)];if(i>=0&&w){e.preventDefault();open(w)}});
let tip=null;const tipOff=()=>{if(tip)tip.hidden=true};
const tipOn=(el,x,y)=>{if(!tip){tip=document.createElement('div');tip.id='tip';document.body.appendChild(tip)}
 tip.textContent=el.dataset.tip;tip.hidden=false;const r=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-r.width-8,x-r.width/2))+'px';tip.style.top=(y-r.height-14<8?y+20:y-r.height-14)+'px'};
document.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||!shown())return tipOff();const t=e.target.closest&&e.target.closest('[data-tip]');t?tipOn(t,e.clientX,e.clientY):tipOff()});
document.addEventListener('focusin',e=>{const t=shown()&&e.target.closest('[data-tip]');if(t&&t.matches(':focus-visible')){const r=t.getBoundingClientRect();tipOn(t,r.left+r.width/2,r.top)}});
document.addEventListener('focusout',tipOff);
document.addEventListener('scroll',tipOff,true);
/* kéo cửa sổ qua mốc 1024px: đổi giữa giao diện PC và điện thoại; đổi bề rộng: vẽ lại biểu đồ, số cột */
const flip=()=>{if(has(S.tab)&&!S.view)render()};
if(MQ.addEventListener)MQ.addEventListener('change',flip);
let rw=innerWidth,rt=0;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if(!shown())return;if(innerWidth!==rw){rw=innerWidth;mount()}else SC[S.tab].draw()},120)});
return{on,has,mount,open,acts,SC,shown,h:{sum,opts,spark,kk,axTop,again}}})();
