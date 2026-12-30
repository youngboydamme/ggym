// GGym — giao diện PC của tab Cơ thể (cửa sổ từ 1024px): 5 chế độ xem, dùng chung khung với js/pc.js. Điện thoại không chạy phần này.
/* Dùng lại chỉ số (BM), form ghi (bodyForm), cách định dạng và tô màu (bmFmt, bmDelta) của app; chỉ khác cách bày.
   S.bv = view đang mở, S.bid = lần đo đang chọn, S.bm = chỉ số đang vẽ (dùng chung với điện thoại), S.br = khoảng thời gian (ngày, 0 = tất cả) */
(()=>{
const {opts,spark,kk,again}=PC.h,DMS=864e5;
const VS=[['now','Tổng quan'],['multi','Biểu đồ'],['seg','Từng vùng'],['cmp','So sánh lần đo'],['data','Bảng số đo']];
const cur=()=>VS.some(v=>v[0]===S.bv)?S.bv:'now';
const EMPTY='<p class="empty">Chưa có số đo nào.<br>Ghi lần đầu ở Tổng quan, hoặc nhập từ Excel / CSV.</p>';

/* ---------- tiện ích ---------- */
const asc=()=>D.body.slice().sort((a,b)=>a.d-b.d); // cũ → mới
const val=(m,v)=>bmFmt(m,v)+(m.u==='%'?'%':m.u?' '+m.u:'');
const dy=t=>dm(t)+(new Date(t).getFullYear()!==new Date().getFullYear()?'/'+String(new Date(t).getFullYear()).slice(2):'');
const avail=(s,g)=>BM.filter(m=>g.includes(m.g)&&s.some(b=>b[m.k]));
const pick=s=>{const l=avail(s,['main','comp','tape']);if(!l.some(m=>m.k===S.bm))S.bm=(l[0]||BMK.kg).k;return BMK[S.bm]};
/* khối mỡ: lấy trên phiếu, không có thì tính từ cân nặng và % mỡ */
const fat=b=>b.fm||(b.kg&&b.bf?b.kg*b.bf/100:0);
const wks=(a,b)=>{const w=Math.round((b-a)/(7*DMS));return w>=1?w+' tuần':Math.max(1,Math.round((b-a)/DMS))+' ngày'};
const tags=b=>(isIB(b)?' <em class="ib">InBody</em>':'')+(hasTape(b)?' <em class="ib tp">Vòng</em>':'');
const range=s=>{const x1=Math.max(Date.now(),s[s.length-1].d),f=s[0].d,r=S.br||0;return[r?Math.max(f,x1-r*DMS):f,x1]};
const RG=()=>`<div class="seg" role="group" aria-label="Khoảng thời gian">${opts([[90,'3 tháng'],[180,'6 tháng'],[365,'1 năm'],[0,'Tất cả']],'pb-r',S.br||0)}</div>`;

/* ---------- biểu đồ đường: trục thời gian thật; rê chuột xem số, các biểu đồ cùng view chạy theo nhau ---------- */
let CH=[];
/* mốc trục dọc: số tròn, ít nhất 2 mốc nếu được; ok(v) bỏ mốc lẻ hơn cách làm tròn của chỉ số */
const ticks=(lo,hi,n,ok)=>{let o=[];for(let i=0;i<3&&o.length<2;i++,n*=1.7){const raw=(hi-lo)/n,p=Math.pow(10,Math.floor(Math.log10(raw))),st=[1,2,5,10].find(k=>k*p>=raw*.999)*p,q=[];for(let v=Math.ceil(lo/st-1e-9)*st;v<=hi+1e-9;v+=st)q.push(Math.round(v*1e4)/1e4||0);const f=q.filter(ok);if(f.length>o.length)o=f}return o};
/* mốc trục ngang: ngắn thì theo ngày, dài thì theo tháng; tháng 1 ghi năm */
function xticks(x0,x1,w){const o=[],days=(x1-x0)/DMS;
 if(days<=62){const st=[1,2,3,5,7,14,21,31].find(k=>w/(days/k||1)>=54)||31;for(let d=new Date(x1),i=0;+d>=x0&&i<70;d.setDate(d.getDate()-st),i++)o.push([+d,dm(+d)]);return o.reverse()}
 const st=[1,2,3,6,12,24].find(k=>w/(days/30.4/k)>=44)||24,d=new Date(x0);d.setHours(0,0,0,0);d.setDate(1);d.setMonth(d.getMonth()+1);
 for(;+d<=x1;d.setMonth(d.getMonth()+1)){const m=d.getFullYear()*12+d.getMonth();if(m%st===0)o.push([+d,d.getMonth()?'Th '+(d.getMonth()+1):String(d.getFullYear())])}return o}
function line(el,pts,o){if(!el)return;const w=el.clientWidth,h=el.clientHeight;if(!w||!h||!pts.length)return;
 const P={l:o.big?46:40,r:14,t:10,b:22},ys=pts.map(p=>p.y),mn=Math.min(...ys),mx=Math.max(...ys),pd=(mx-mn)*.12||mx*.03||1;
 let lo=o.bar?0:Math.max(0,mn-pd),hi=o.bar?mx*1.05||1:mx+pd;const [x0,x1]=o.x,X=t=>P.l+(t-x0)/((x1-x0)||1)*(w-P.l-P.r),Y=v=>P.t+(1-(v-lo)/(hi-lo))*(h-P.t-P.b),y0=h-P.b;let s='';
 for(const t of ticks(lo,hi,o.big?5:3,v=>!o.m||Math.abs(bmRound(o.m,v)-v)<1e-6))s+=`<line x1="${P.l}" x2="${w-P.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${P.l-8}" y="${Y(t)+4}" text-anchor="end" font-size="12" fill="var(--mute)">${o.t(t)}</text>`;
 for(const [t,l] of xticks(x0,x1,w-P.l-P.r)){const x=X(t);if(x<P.l+8||x>w-P.r+2)continue;s+=`<text x="${x+16>w?w:x}" y="${h-5}" text-anchor="${x+16>w?'end':'middle'}" font-size="12" fill="var(--mute)" ${/^\d{4}$/.test(l)?'font-weight="700"':''}>${l}</text>`}
 if(o.bar){const b=Math.max(2,(w-P.l-P.r)/((x1-x0)/(7*DMS)||1)*.7);for(const p of pts)if(p.y>0){const a=Math.max(P.l,X(p.x)-b/2),y=Math.min(Y(p.y),y0-2),r=Math.min(3,b/2,y0-y);s+=`<path d="M${a} ${y0}V${y+r}Q${a} ${y} ${a+r} ${y}H${a+b-r}Q${a+b} ${y} ${a+b} ${y+r}V${y0}Z" fill="var(--red)" fill-opacity=".55"/>`}}
 else{s+=`<path d="${pts.map((p,i)=>(i?'L':'M')+X(p.x).toFixed(1)+' '+Y(p.y).toFixed(1)).join('')}" fill="none" stroke="var(--red)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  if(pts.length<=(w-60)/14)s+=pts.map(p=>`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="3" fill="var(--card)" stroke="var(--red)" stroke-width="2"/>`).join('');
  const p=o.sel?pts.filter(p=>p.x<=o.sel).pop():pts[pts.length-1];if(p)s+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${o.big?6:4.5}" fill="var(--red)" stroke="var(--card)" stroke-width="2"/>`}
 el.innerHTML=`<svg width="${w}" height="${h}" role="img" aria-label="${esc(o.a)}">${s}<g class="hv"></g><rect class="hit" x="0" y="0" width="${w}" height="${h}"/></svg>`;
 const c={el,pts,o,X,Y,P,y0,hv:$('.hv',el),hit:$('.hit',el)};CH.push(c);
 const time=e=>x0+(e.clientX-el.getBoundingClientRect().left-P.l)/(w-P.l-P.r)*(x1-x0),near=t=>pts.reduce((a,p)=>Math.abs(p.x-t)<Math.abs(a.x-t)?p:a);
 el.onpointermove=e=>{const p=near(time(e));CH.forEach(k=>mark(k,p.x));if(o.tip)c.hit.dataset.tip=o.tip(p)};
 el.onpointerleave=()=>CH.forEach(k=>mark(k,null));
 if(o.click)el.onclick=e=>o.click(near(time(e)))}
/* đường gióng tại thời điểm t; mỗi biểu đồ hiện số gần nhất tính đến lúc đó */
function mark(c,t){const b=c.o.lab,p=t==null?null:c.pts.filter(p=>p.x<=t+DMS/2).pop();
 c.hv.innerHTML=t==null?'':`<line x1="${c.X(t)}" x2="${c.X(t)}" y1="${c.P.t}" y2="${c.y0}" stroke="var(--ink)" stroke-opacity=".35"/>`+(p?`<circle cx="${c.X(p.x)}" cy="${c.Y(p.y)}" r="5" fill="var(--ink)" stroke="var(--card)" stroke-width="2"/>`:'');
 if(b)b.innerHTML=t==null?c.o.lab0:p?`<b>${c.o.v(p.y)}</b><span>${dy(p.x)}</span>`:'<b>–</b><span>&nbsp;</span>'}

/* ---------- 1. Tổng quan: form ghi, danh sách lần đo, chi tiết lần đo đang chọn ---------- */
let selI=0;
const form=s=>`<div class="bf"><div class="ch"><h2>Ghi số đo</h2><button class="link" data-act="pb-clr">Xoá trắng</button></div>${bodyForm(s)}</div>`;
function vNow(){const s=asc(),nw=s.slice().reverse();
 if(!s.length)return `<div class="pane side" data-p="side">${form(s)}</div><p class="empty">Chưa có số đo nào.<br>Điền cân nặng rồi bấm Ghi số đo, hoặc nhập từ Excel / CSV.</p>`;
 /* lần đo đang chọn vừa bị xoá: chọn lần kế bên */
 if(!nw.some(b=>b.id===S.bid))S.bid=nw[S.bid?Math.min(selI,nw.length-1):0].id;selI=nw.findIndex(b=>b.id===S.bid);
 let l='',lm=null,pk=0;const cnt=new Map(),pw=new Map();for(const b of s)if(b.kg){pw.set(b,pk);pk=b.kg}for(const b of nw)cnt.set(mKey(b.d),(cnt.get(mKey(b.d))||0)+1);
 nw.forEach(b=>{const k=mKey(b.d),d=new Date(b.d);if(k!==lm){lm=k;l+=`<p class="wk-l"><span>Tháng ${k%12+1}, ${Math.floor(k/12)}</span><span>${cnt.get(k)} lần</span></p>`}
  const p=pw.get(b),sub=[b.bf?fx(b.bf)+'% mỡ':'',b.smm?fx(b.smm)+' kg cơ':'',!b.bf&&!b.smm&&b.c_waist?'eo '+fx(b.c_waist)+' cm':''].filter(Boolean).join(' · ');
  l+=`<button class="wr ${b.id===S.bid?'on':''}" data-act="body-open" data-id="${esc(b.id)}" aria-pressed="${b.id===S.bid}"><span class="dt">${DAY[d.getDay()]}<b>${d.getDate()}</b></span><span><strong>${b.kg?fx(b.kg)+' kg':'Số đo'}${tags(b)}</strong><small>${sub||'&nbsp;'}</small></span><span class="pr">${p?bmDelta(BMK.kg,b.kg-p):''}</span></button>`});
 return `<div class="pane side" data-p="side">${form(s)}<div class="pane lst" data-p="list">${l}</div></div><div class="pane det" data-p="det">${detail(nw[selI],s)}</div>`}
function detail(b,s){const t=b.d,h=k=>s.filter(x=>x[k]&&x.d<=t),m=pick(s),mh=h(m.k);
 const T=['kg','bf','smm','fm'].concat(BM.filter(x=>x.g!=='seg').map(x=>x.k)).filter((k,i,a)=>a.indexOf(k)===i&&h(k).length).slice(0,4);
 const tile=k=>{const x=BMK[k],l=h(k),c=l[l.length-1],p=l[l.length-2];return `<button class="${m.k===k?'on':''}" data-act="bm" data-k="${k}" aria-pressed="${m.k===k}"><b>${bmFmt(x,c[k])}</b><span>${x.u==='%'?'% mỡ':(x.u?x.u+' ':'')+x.l.toLowerCase()}</span><em>${p?bmDelta(x,c[k]-p[k])+` <span>so với ${dy(p.d)}</span>`:c.d!==t?`<span>đo ${dy(c.d)}</span>`:'&nbsp;'}</em></button>`};
 const ago=mh.filter(x=>x.d<=t-30*DMS).pop()||mh[0],c=mh[mh.length-1],G=[['Cân nặng và thành phần',avail(s,['main','comp'])],['Số đo các vòng',avail(s,['tape'])]];
 const tb=(ti,ms)=>{const r=ms.map(x=>[x,h(x.k)]).filter(x=>x[1].length);if(!r.length)return '';
  return `<div class="card"><div class="ch"><h2>${ti}</h2></div><table class="pt bt"><thead><tr><th>Chỉ số</th><th class="r">${dy(t)}</th><th class="r">Lần trước</th><th class="r">Lần đầu</th><th class="r"></th></tr></thead><tbody>${r.map(([x,l])=>{const c=l[l.length-1],p=l[l.length-2],f=l[0];
   return `<tr><td>${x.l}${unit(x)?` <small class="un">${x.u}</small>`:''}${c.d!==t?`<small class="lt">đo ${dy(c.d)}</small>`:''}</td><td class="r"><span class="v">${bmFmt(x,c[x.k])}</span></td><td class="r">${p?bmDelta(x,c[x.k]-p[x.k]):'<span class="mute">–</span>'}</td><td class="r">${l.length>1?bmDelta(x,c[x.k]-f[x.k]):'<span class="mute">–</span>'}</td><td class="r">${spark(l.slice(-14).map(y=>y[x.k]),84,26)}</td></tr>`}).join('')}</tbody></table></div>`};
 const tbs=G.map(([ti,ms])=>tb(ti,ms)).filter(Boolean);
 return `<div class="wdh"><div><h2>${DAYF[new Date(t).getDay()]}, ${dm(t)}/${new Date(t).getFullYear()}${tags(b)}</h2><p>${b.id===s[s.length-1].id?'Lần đo mới nhất':`Lần đo thứ ${s.indexOf(b)+1} trong ${s.length} lần`}</p></div><span class="wb"><button class="btn" data-act="body-edit" data-id="${esc(b.id)}">Sửa</button><button class="btn danger" data-act="pb-del" data-id="${esc(b.id)}">Xoá</button></span></div>
 <div class="t4">${T.map(tile).join('')}</div>
 <div class="two bx2"><div class="card"><div class="ch"><select class="field" id="pb-bm" aria-label="Chỉ số trên biểu đồ">${G.map(([ti,ms])=>ms.length?`<optgroup label="${ti}">${ms.map(x=>`<option value="${x.k}" ${x.k===m.k?'selected':''}>${x.l}${unit(x)?' ('+x.u+')':''}</option>`).join('')}</optgroup>`:'').join('')}</select>${RG()}</div>
  <p class="say">${c?mh.length>1?`30 ngày: ${bmDelta(m,c[m.k]-ago[m.k])} · từ lần đầu ${dy(mh[0].d)}: ${bmDelta(m,c[m.k]-mh[0][m.k])}`:s.filter(x=>x[m.k]).length>1?'Lần đầu đo chỉ số này':'Mới đo một lần':`Chưa đo ${m.l.toLowerCase()} trước ngày này`}</p><div class="pbar" id="pb-main"></div></div><div class="card">${why(s,t)}</div></div>
 ${tbs.length?`<div class="${tbs.length>1?'two eq':'one'}">${tbs.join('')}</div>`:''}`}
/* cân nặng đổi do mỡ hay do phần nạc: nạc = cân nặng − khối mỡ */
function why(s,t){const l=s.filter(b=>b.kg&&fat(b)&&b.d<=t),c=l[l.length-1],H='<div class="ch"><h2>Cân nặng đổi do đâu</h2></div>';
 if(l.length<2)return H+`<p class="mute" style="margin:0;font-size:14px">${c&&s.some(b=>b.kg&&fat(b)&&b.d>t)?'Đây là lần đầu có đủ cân nặng và mỡ, chưa có lần nào trước đó để so.':'Cần hai lần đo có cả cân nặng và % mỡ (hoặc khối mỡ) để biết phần tăng giảm là mỡ hay nạc.'}</p>`;
 const B=l.length>2?[l[l.length-2],l[0]]:[l[0]],R=B.map(a=>{const f=fat(c)-fat(a),k=c.kg-a.kg;return{a,r:[['Mỡ',f,-1],['Nạc',k-f,1],['Cân nặng',k,0]]}}),mx=Math.max(.1,...R.flatMap(x=>x.r.map(y=>Math.abs(y[1])))),f=R[R.length-1],mo=(c.d-f.a.d)/(30.4*DMS);
 return H+R.map(({a,r})=>`<p class="lbl">${a===l[0]?'Từ lần đầu':'Từ lần trước'}, ${dy(a.d)} (${wks(a.d,c.d)})</p><div class="dvg">${r.map(([n,v,g])=>{const q=Math.abs(v)/mx*50,z=r1(v);return `<span>${n}</span><div><i class="${!g||!z?'':(v>0)===(g>0)?'g':'b'}" style="width:${q}%;${v<0?'right':'left'}:50%"></i></div><b>${z>0?'+':z<0?'−':''}${fx(Math.abs(z))}</b>`}).join('')}</div>`).join('')+`<p class="mute">Đơn vị kg. Nạc gồm cơ, nước và xương.${mo>=1?` Trung bình mỗi tháng: mỡ ${sg1(f.r[0][1]/mo)} kg, nạc ${sg1(f.r[1][1]/mo)} kg.`:''}</p>`}
const sg1=v=>{const z=r1(v);return(z>0?'+':z<0?'−':'')+fx(Math.abs(z))};

/* ---------- 2. Biểu đồ: mọi chỉ số chung một trục thời gian, kèm volume tập ---------- */
const weeks=(x0,x1)=>{const o=[];if(!D.workouts.length)return o;for(let d=startOfWeek(new Date(x0));+d<=x1;d.setDate(d.getDate()+7)){const a=+d,b=new Date(a);b.setDate(b.getDate()+7);o.push({x:a+3.5*DMS,a,y:0,b:+b})}
 for(const w of D.workouts){const k=o.find(k=>w.start>=k.a&&w.start<k.b);if(k)k.y+=wVol(w)}return o};
let MU=[];
function vMulti(){const s=asc();if(!s.length)return EMPTY;const x=range(s);MU=[];
 const card=m=>{const l=s.filter(b=>b[m.k]&&b.d>=x[0]);if(!l.length)return '';const c=l[l.length-1],lab=`<b>${val(m,c[m.k])}</b><span>${l.length>1?bmDelta(m,c[m.k]-l[0][m.k]):'&nbsp;'}</span>`;
  MU.push({id:'pb-'+m.k,pts:l.map(b=>({x:b.d,y:b[m.k]})),o:{x,m,t:v=>bmFmt(m,v),v:v=>val(m,v),lab0:lab,a:'Biểu đồ '+m.l}});
  return `<div class="card bx" data-act="pb-m" data-k="${m.k}" role="button" tabindex="0" aria-label="${m.l}, ${val(m,c[m.k])}"><div class="ch"><h2>${m.l}</h2><div class="bv">${lab}</div></div><div class="pbar" id="pb-${m.k}"></div></div>`};
 const g=(t,g,x='')=>{const h=avail(s,g).map(card).join('')+x;return h?`<p class="lbl">${t}</p><div class="mg3">${h}</div>`:''};
 let v='';const wk=weeks(x[0],x[1]);if(wk.some(k=>k.y)){const l=wk[wk.length-1],lab=`<b>${fmtVol(l.y)} kg</b><span>tuần này</span>`;MU.push({id:'pb-vol',pts:wk,o:{x,bar:1,t:kk,v:y=>fmtVol(y)+' kg',lab0:lab,a:'Volume tập mỗi tuần'}});
  v=`<div class="card bx" data-act="pb-vol" role="button" tabindex="0"><div class="ch"><h2>Volume tập mỗi tuần</h2><div class="bv">${lab}</div></div><div class="pbar" id="pb-vol"></div></div>`}
 return (g(v?'Cân nặng, thành phần và tập luyện':'Cân nặng và thành phần',['main','comp'],v)+g('Số đo các vòng',['tape']))||'<p class="empty">Khoảng thời gian này chưa có số đo nào.</p>'}

/* ---------- 3. Từng vùng: hình người nhìn từ phía sau (trái hình = trái cơ thể) ---------- */
const TR='M84 74Q120 62 156 74Q167 78 164 98L154 168Q152 190 158 212Q159 222 150 226Q120 234 90 226Q81 222 82 212Q88 190 86 168L76 98Q73 78 84 74Z';
const LIMB={la:['M58 94L48 152L38 212',21],ra:['M182 94L192 152L202 212',21],ll:['M102 244L98 312L96 378',30],rl:['M138 244L142 312L144 378',30]};
const body=(c,over='')=>`<circle cx="120" cy="34" r="22" fill="var(--card2)"/><path d="${TR}" fill="${c('tr')}" stroke="var(--card)" stroke-width="4" paint-order="stroke"/>${Object.keys(LIMB).map(k=>`<path d="${LIMB[k][0]}" fill="none" stroke="var(--card)" stroke-width="${LIMB[k][1]+6}" stroke-linecap="round" stroke-linejoin="round"/><path d="${LIMB[k][0]}" fill="none" stroke="${c(k)}" stroke-width="${LIMB[k][1]}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}${over}`;
const fig=(svg,L,R)=>{const col=l=>l.map(([y,h])=>`<div style="top:${y}px">${h}</div>`).join('');return `<div class="fg"><div class="fl-l">${col(L)}</div><svg width="240" height="404" viewBox="0 0 240 404" aria-hidden="true">${svg}</svg><div class="fl-r">${col(R)}</div></div>`};
/* bậc màu theo % so với mức chuẩn in trên phiếu InBody */
const BIN={ln:[90,100,110.05],ft:[80,160.05,240.05]},BL={ln:['dưới 90%','90–99%','100–110%','trên 110%'],ft:['dưới 80%','80–160%','161–240%','trên 240%']};
const bin=(kd,p)=>p?1+BIN[kd].filter(x=>p>=x).length:0;
const base=(l,k)=>S.bb==='first'?(l.length>1?l[0]:null):l[l.length-2]||null;
function vSeg(){const s=asc();if(!s.length)return EMPTY;
 const kd=S.bk==='ft'?'ft':'ln',sg=s.filter(b=>SEGS.some(([g])=>b[kd+'_'+g]||b[kd+'_'+g+'_p'])),tp=s.filter(hasTape),bn=S.bb==='first'?'lần đầu':'lần trước';let a,b;
 if(sg.length){const c=sg[sg.length-1],p=base(sg),cl=g=>{const n=bin(kd,c[kd+'_'+g+'_p']);return n?`var(--m${n})`:'var(--line)'};
  const lb=g=>{const k=kd+'_'+g,v=c[k],q=c[k+'_p'];return `<span>${SEGS.find(x=>x[0]===g)[2]}</span><b>${v?fx(bmRound(BMK[k],v))+' kg':'–'}</b><small>${q?fx(r1(q))+'%':''} ${p&&p[k]&&v?bmDelta(BMK[k],v-p[k]):''}</small>`};
  const tv=c[kd+'_tr'],tq=c[kd+'_tr_p'],dt=p&&p[kd+'_tr']&&tv?bmRound(BMK[kd+'_tr'],tv-p[kd+'_tr']):0,ink=bin(kd,tq)>2?'var(--mi)':'var(--ink)';
  const ld='M0 142H38M240 142H202M0 312H83M240 312H157';
  a=`<div class="ch"><h2>${kd==='ln'?'Nạc':'Mỡ'} từng vùng</h2><p>${fmtDate(c.d)}${p?', so với '+dy(p.d):''}</p></div>`+fig(`<path d="${ld}" stroke="var(--line)" stroke-width="1.5"/>`+body(cl,`<g text-anchor="middle" fill="${ink}"><text x="120" y="112" font-size="13">Thân</text><text x="120" y="138" class="fv">${tv?fx(bmRound(BMK[kd+'_tr'],tv)):'–'}</text><text x="120" y="156" font-size="13">${tq?fx(r1(tq))+'%':''}</text>${dt?`<text x="120" y="174" font-size="13" font-weight="600">${dt>0?'▲':'▼'} ${fx(Math.abs(dt))}</text>`:''}</g>`),[[112,lb('la')],[282,lb('ll')]],[[112,lb('ra')],[282,lb('rl')]])+
   (SEGS.some(([g])=>c[kd+'_'+g+'_p'])?`<div class="mxl">${BL[kd].map((t,i)=>`<span><i style="background:var(--m${i+1})"></i>${t}</span>`).join('')}</div><p class="mute">Số % là so với mức chuẩn in trên phiếu InBody.</p>`:'')}
 else a=`<div class="ch"><h2>${kd==='ln'?'Nạc':'Mỡ'} từng vùng</h2></div><p class="empty">Chưa có số nạc / mỡ từng vùng.<br>Khi ghi số đo, mở Chỉ số InBody rồi Nạc / mỡ từng vùng.</p>`;
 if(tp.length){const lb=k=>{const l=s.filter(x=>x[k]),n=BMK[k].l.replace(/^Vòng (.)/,(_,c)=>c.toUpperCase());if(!l.length)return `<span>${n}</span><b>–</b>`;const c=l[l.length-1],p=base(l);return `<span>${n}</span><b>${val(BMK[k],c[k])}</b><small>${p?bmDelta(BMK[k],c[k]-p[k]):c.d!==tp[tp.length-1].d?'đo '+dy(c.d):''}</small>`};
  const ld='M0 58L50 86M240 58L163 112M0 146L43 130M240 146L197 130M0 234L30 234L87 172M240 234L210 234L158 214M0 322L86 270M240 322L154 270',bd='M52 86Q120 74 188 86M78 112Q120 120 162 112M88 172Q120 179 152 172M83 212Q120 220 157 212M42 128L63 132M198 128L177 132M86 270Q101 275 115 270M125 270Q139 275 154 270';
  b=`<div class="ch"><h2>Số đo các vòng</h2><p>${fmtDate(tp[tp.length-1].d)}, so với ${bn}</p></div>`+fig(`<path d="${ld}" fill="none" stroke="var(--line)" stroke-width="1.5"/>`+body(()=>'var(--card2)',`<path d="${bd}" fill="none" stroke="var(--red)" stroke-width="3" stroke-linecap="round"/>`),[[28,lb('c_shld')],[116,lb('c_arm_l')],[204,lb('c_waist')],[292,lb('c_thigh_l')]],[[28,lb('c_chest')],[116,lb('c_arm_r')],[204,lb('c_hip')],[292,lb('c_thigh_r')]]);
  const w=s.filter(x=>x.c_waist&&x.c_hip),q=x=>fx(Math.round(x.c_waist/x.c_hip*100)/100);if(w.length)b+=`<p class="mute">Tỉ lệ eo / hông: <b>${q(w[w.length-1])}</b>${w.length>1?`, lần đầu ${q(w[0])}`:''}. Hình nhìn từ phía sau, bên trái hình là bên trái cơ thể.</p>`}
 else b=`<div class="ch"><h2>Số đo các vòng</h2></div><p class="empty">Chưa có số đo vòng nào.<br>Khi ghi số đo, mở Số đo các vòng (cm).</p>`;
 return `<div class="two eq sgf"><div class="card">${a}</div><div class="card">${b}</div></div><div class="two eq">${bal(s)}${trend(s)}</div>`}
/* cân đối trái / phải: lần đo gần nhất có đủ hai bên */
function bal(s){const P=[['Nạc tay','ln_la','ln_ra'],['Nạc chân','ln_ll','ln_rl'],['Vòng bắp tay','c_arm_l','c_arm_r'],['Vòng đùi','c_thigh_l','c_thigh_r']].map(([n,a,b])=>[n,a,b,s.filter(x=>x[a]&&x[b]).pop()]).filter(x=>x[3]);if(!P.length)return '';
 return `<div class="card"><div class="ch"><h2>Cân đối trái / phải</h2><p>lần đo gần nhất</p></div><div class="blc"><span></span><span class="r">Trái</span><span></span><span>Phải</span><span></span>${P.map(([n,a,b,c])=>{const x=c[a],y=c[b],mx=Math.max(x,y),d=Math.round(Math.abs(x-y)/mx*1000)/10;
  return `<span>${n}</span><b class="r">${val(BMK[a],x)}</b><div class="bb"><i style="width:${x/mx*50}%"></i><i class="p" style="width:${y/mx*50}%"></i></div><b>${val(BMK[b],y)}</b><small>${d<.1?'bằng nhau':`${x>y?'trái':'phải'} hơn ${fx(d)}%${d>=6?', lệch rõ':''}`}</small>`}).join('')}</div></div>`}
function trend(s){const c=(k)=>{const l=s.filter(b=>b[k]);if(!l.length)return '<td class="r"><span class="mute">–</span></td>';const v=l.map(b=>b[k]);return `<td><div class="tr">${spark(v.slice(-14),84,26)}<div><span class="v">${fx(bmRound(BMK[k],v[v.length-1]))}</span><small class="lt">${v.length>1?bmDelta(BMK[k],v[v.length-1]-v[0]):'&nbsp;'}</small></div></div></td>`};
 const r=SEGS.filter(([g])=>s.some(b=>b['ln_'+g]||b['ft_'+g]));if(!r.length)return '';
 return `<div class="card"><div class="ch"><h2>Từ lần đo đầu đến nay</h2></div><table class="pt ct"><thead><tr><th>Vùng</th><th class="r">Nạc (kg)</th><th class="r">Mỡ (kg)</th></tr></thead><tbody>${r.map(([g,,n])=>`<tr><td>${n}</td>${c('ln_'+g)}${c('ft_'+g)}</tr>`).join('')}</tbody></table></div>`}

/* ---------- 4. So sánh lần đo ---------- */
const KF={all:['Mọi lần đo',()=>true],ib:['Phiếu InBody',isIB],tape:['Đo vòng',hasTape]};
const kinds=()=>Object.keys(KF).filter(k=>D.body.some(KF[k][1])),kf=()=>kinds().includes(S.bf)?S.bf:kinds().includes('ib')?'ib':'all';
function vCmp(){const s=asc();if(!s.length)return EMPTY;
 const W=innerWidth,n=W>=1700?8:W>=1400?6:W>=1200?5:4,cs=s.filter(KF[kf()][1]).slice(-n),last=cs.length-1,cl=i=>i===last?' class="cur"':'';
 const row=m=>{const f=cs.filter(b=>b[m.k]);return `<tr><td>${m.l}${unit(m)?` <small class="un">${m.u}</small>`:''}</td>${cs.map((b,i)=>{if(!b[m.k])return `<td${cl(i)}><span class="mute">–</span></td>`;const p=cs.slice(0,i).filter(x=>x[m.k]).pop();return `<td${cl(i)}><span class="v">${bmFmt(m,b[m.k])}</span><small class="lt">${p?bmDelta(m,b[m.k]-p[m.k]):'&nbsp;'}</small></td>`}).join('')}<td class="r"><div class="tr">${spark(f.map(b=>b[m.k]),84,26)}<div>${f.length>1?bmDelta(m,f[f.length-1][m.k]-f[0][m.k]):'<span class="mute">–</span>'}</div></div></td></tr>`};
 const G=[['Cân nặng và thành phần',['main','comp']],['Số đo các vòng',['tape']],['Nạc / mỡ từng vùng',['seg']]].map(([t,g])=>[t,avail(cs,g).filter(m=>!m.k.endsWith('_p'))]).filter(x=>x[1].length);
 return `<div class="card"><div class="ch"><h2>${cs.length>1?cs.length+' lần gần nhất':'Lần đo '+fmtDate(cs[0].d)}</h2><p>${cs.length>1?'Dòng nhỏ là thay đổi so với lần liền trước. Xanh là theo hướng tốt.':'Mới có một lần đo, chưa có gì để so sánh'}</p></div><div class="cw" data-p="cmp"><table class="pt ct"><thead><tr><th>Chỉ số</th>${cs.map((b,i)=>`<th${cl(i)}><button data-act="body-open" data-id="${esc(b.id)}">${fmtDate(b.d)}</button><small>${i?wks(cs[i-1].d,b.d)+' sau':'&nbsp;'}</small></th>`).join('')}<th class="r">Thay đổi<small>từ cột đầu đến cột cuối</small></th></tr></thead>${G.map(([t,ms])=>`<tbody><tr class="gh"><td colspan="${cs.length+2}">${t}</td></tr>${ms.map(row).join('')}</tbody>`).join('')}</table></div></div>`}

/* ---------- 5. Bảng số đo ---------- */
const TG={main:['Cân nặng, InBody',['main','comp']],tape:['Các vòng',['tape']],seg:['Từng vùng',['seg']]};
const tgs=()=>Object.keys(TG).filter(k=>avail(D.body,TG[k][1]).length),tg=()=>tgs().includes(S.bg)?S.bg:tgs()[0]||'main';
const name=m=>m.l+(m.u?` (${m.u})`:''),unit=m=>m.l.includes('%')?'':m.u; // tên cột giống file mẫu; trên màn hình không lặp lại dấu %
const bcols=()=>avail(D.body,TG[tg()][1]);
const rows=C=>{const k=S.bs||'d',d=S.bsd||-1,l=asc().filter(b=>C.some(m=>b[m.k]));return k==='d'?(d<0?l.reverse():l):l.sort((a,b)=>!a[k]-!b[k]||(a[k]-b[k])*d)}; // ô trống luôn ở cuối
function vData(){if(!D.body.length)return EMPTY;const C=bcols();if(S.bs&&S.bs!=='d'&&!C.some(m=>m.k===S.bs)){S.bs='d';S.bsd=-1}
 const r=rows(C),k=S.bs||'d',up=(S.bsd||-1)>0,lim=S.bl||100,th=(c,l,r)=>`<th class="${r?'r':''}${k===c?' s':''}" ${k===c?`aria-sort="${up?'ascending':'descending'}"`:''}><button data-act="pb-sort" data-k="${c}">${l}${k===c?up?' ▲':' ▼':''}</button></th>`;
 return `<div class="fl"><div class="seg" role="group" aria-label="Nhóm chỉ số">${opts(tgs().map(x=>[x,TG[x][0]]),'pb-g',tg())}</div><p><b>${r.length}</b> lần đo</p></div><div class="dw" data-p="dw"><table class="dtb bdt"><thead><tr>${th('d','Ngày')}${C.map(m=>th(m.k,unit(m)?name(m):m.l,1)).join('')}</tr></thead><tbody>${r.slice(0,lim).map(b=>`<tr><td><button data-act="body-open" data-id="${esc(b.id)}">${fmtDate(b.d)}</button></td>${C.map(m=>`<td class="r">${b[m.k]?bmFmt(m,b[m.k]):'<span class="mute">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table>${r.length>lim?`<button class="btn sm" data-act="pb-more">Hiện thêm ${Math.min(200,r.length-lim)} dòng</button>`:''}</div>`}
/* CSV đủ mọi chỉ số, tên cột giống file mẫu nên nhập lại được vào app */
function csv(){const s=asc();if(!s.length)return toast('Chưa có số đo để tải');const C=avail(s,['main','comp','tape','seg']);
 saveFile('ggym-so-do-'+ymd(new Date())+'.csv','\ufeff'+[['Ngày',...C.map(name)],...s.map(b=>[ymd(new Date(b.d)),...C.map(m=>b[m.k]?String(Math.round(b[m.k]*100)/100):'')])].map(l=>l.join(',')).join('\r\n')+'\r\n','text/csv',matchMedia('(pointer:fine)').matches)}

/* ---------- vẽ biểu đồ, giữ số đang gõ dở trong form ---------- */
function draw(){CH=[];const v=cur(),s=asc();if(!s.length)return;
 if(v==='now'){const m=pick(s),b=D.body.find(b=>b.id===S.bid),x=range(s),l=s.filter(y=>y[m.k]&&y.d>=x[0]);
  if(!l.length){const e=$('#pb-main');if(e)e.innerHTML='<p class="empty">Khoảng thời gian này chưa có số đo.</p>';return}
  line($('#pb-main'),l.map(y=>({x:y.d,y:y[m.k],id:y.id})),{x,m,big:1,sel:b?b.d:0,t:y=>bmFmt(m,y),a:'Biểu đồ '+m.l,click:p=>{S.bid=p.id;render()},
   tip:p=>{const i=l.findIndex(y=>y.id===p.id),q=l[i-1],d=q?bmRound(m,p.y-q[m.k]):0;return fmtDate(p.x)+'\n'+val(m,p.y)+(q?`\n${d>0?'+':d<0?'−':''}${bmFmt(m,Math.abs(d))} so với ${dy(q.d)}`:'')}})}
 if(v==='multi')for(const c of MU){const e=$('#'+c.id);if(e)line(e,c.pts,Object.assign({},c.o,{lab:$('.bv',e.parentElement)}))}}
const inputs=()=>$$('.bform input',$('#view'));
/* S.bdr: số đang gõ dở {mã ô: giá trị}; 0 = vừa ghi xong, để trống form */
const pre=()=>{if(S.bdr===0){S.bdr=null;return}const l=inputs();if(!l.length)return;const o={};let any=false;for(const i of l){o[i.id]=i.value;if(i.value&&i.id!=='bd')any=true}S.bdr=any?o:null};
const post=()=>{if(S.bdr)for(const i of inputs())if(S.bdr[i.id]!=null)i.value=S.bdr[i.id];draw()};
const days=t=>{const a=new Date(t),b=new Date();a.setHours(0,0,0,0);b.setHours(0,0,0,0);return Math.round((b-a)/DMS)};
const CTL={now:()=>{const s=asc(),d=days(s[s.length-1].d),n=s.filter(isIB).length;return `<span class="k"><b>${s.length}</b>lần đo</span>${n?`<span class="k"><b>${n}</b>phiếu InBody</span>`:''}<span class="k">${d>0?`<b>${d}</b>ngày từ lần cuối`:'đã đo hôm nay'}</span>`},
 multi:RG,
 seg:()=>`<div class="seg">${opts([['ln','Nạc'],['ft','Mỡ']],'pb-k',S.bk==='ft'?'ft':'ln')}</div><div class="seg">${opts([['prev','So lần trước'],['first','So lần đầu']],'pb-b',S.bb==='first'?'first':'prev')}</div>`,
 cmp:()=>`<div class="seg">${opts(kinds().map(k=>[k,KF[k][0]]),'pb-f',kf())}</div>`,
 data:()=>'<button class="btn sm" data-act="pb-csv">Tải CSV</button>'};
PC.SC.body={t:'Cơ thể',act:'pb-v',vs:VS,cur,vf:{now:vNow,multi:vMulti,seg:vSeg,cmp:vCmp,data:vData},ctl:CTL,n:()=>D.body.length,sel:v=>v==='now'?S.bid:null,pre,post,draw};

/* mở một lần đo từ bất kỳ view nào */
PC.body=b=>{S.bid=b.id;S.bv='now';render()};
/* sau khi bấm Sửa: đưa form vào tầm nhìn, con trỏ ở ô có số đầu tiên */
PC.toForm=()=>{const p=$('[data-p=side]');if(p)p.scrollTop=0;const i=inputs().find(i=>i.value&&i.id!=='bd');if(i){i.focus({preventScroll:true});i.select()}};
Object.assign(PC.acts,{
 'pb-v':d=>{again('bv',d.k)},
 'pb-r':d=>again('br',+d.k),
 'pb-m':d=>{S.bm=d.k;again('bv','now')},
 'pb-vol':()=>{S.tab='history';again('hv','stats')},
 'pb-k':d=>again('bk',d.k),
 'pb-b':d=>again('bb',d.k),
 'pb-f':d=>again('bf',d.k),
 'pb-g':d=>{S.bl=0;again('bg',d.k)},
 'pb-sort':d=>{if((S.bs||'d')===d.k)S.bsd=-(S.bsd||-1);else{S.bs=d.k;S.bsd=-1}render()},
 'pb-more':()=>again('bl',(S.bl||100)+200),
 'pb-csv':()=>csv(),
 'pb-clr':()=>{S.bdr=0;render()},
 'pb-del':d=>{const b=D.body.find(b=>b.id===d.id);if(b)confirmSheet(`Xoá lần đo ${fmtDate(b.d)}?`,'Xoá lần đo',()=>A['body-del'](d))}});
document.addEventListener('change',e=>{if(e.target.id==='pb-bm')again('bm',e.target.value)});
const here=()=>PC.shown()&&S.tab==='body';
/* Enter trong form = Ghi số đo; ↑ ↓ chuyển lần đo ở Tổng quan */
document.addEventListener('keydown',e=>{if(!here()||$('#sheet.open'))return;
 if(e.key==='Enter'&&e.target.matches('.bform input')){e.preventDefault();A['body-add']();return}
 if(cur()!=='now'||!/^Arrow(Up|Down)$/.test(e.key)||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,select,summary,.det'))return;
 const l=asc().reverse(),b=l[l.findIndex(b=>b.id===S.bid)+(e.key==='ArrowDown'?1:-1)];if(b){e.preventDefault();S.bid=b.id;render()}});
})();
