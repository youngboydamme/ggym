// GGym — tab Nhóm: vài người bạn cùng theo dõi tuần tập
/* ---------- dữ liệu nhóm ----------
   Dữ liệu tập gốc của mỗi người vẫn kín (ggym_items). Ở trong nhóm thì app gửi bản tóm tắt từng buổi (gPost)
   kể từ tuần vào nhóm; cân nặng, số đo và từng set không gửi. Mọi việc đi qua các hàm ggym_group_* trong supabase/ggym.sql.
   Lần tải gần nhất được giữ trong localStorage 'ggym.group' để mở tab là thấy ngay, kể cả khi offline;
   không nằm trong D nên không lẫn vào bản sao lưu hay dữ liệu đồng bộ. */
const GKEY='ggym.group';
let GC=null,gBusy=null,gErr='',gSeq=0,gActing=false;const gPend={};
/* chỉ dùng bản lưu của đúng tài khoản đang đăng nhập */
function gCache(){const a=getAuth();if(!a)return null;if(!GC)try{GC=JSON.parse(localStorage.getItem(GKEY)||'null')}catch(e){}return GC&&GC.uid===a.uid&&GC.d?GC:null}
function gStore(uid,d){for(const k in gPend)gMark(d,k,gPend[k]);GC={uid,at:Date.now(),d};gKeep()}
function gKeep(){try{localStorage.setItem(GKEY,JSON.stringify(GC))}catch(e){}}
function gClear(){GC=null;gErr='';try{localStorage.removeItem(GKEY)}catch(e){}}
const gRpc=(fn,body)=>sbFetch('/rest/v1/rpc/ggym_group_'+fn,{method:'POST',body:JSON.stringify(body||{})});

/* tóm tắt 1 buổi để gửi lên nhóm; mỗi bài lấy 1 kỷ lục, tối đa 3 bài */
const GPR={'1RM ước tính':'1RM ','Set volume tốt nhất':'1 set '};
function gPrs(w){const m=new Map();for(const p of w.prs||[])if(!m.has(p.exId))m.set(p.exId,{n:exOf(p.exId).name,v:(GPR[p.k]||'')+p.v});return[...m.values()].slice(0,3)}
const gPost=w=>({id:w.id,u:Math.round(+w.u||0),name:w.name,day:ymd(new Date(w.start)),start:Math.round(w.start),mins:Math.max(0,Math.round((w.end-w.start)/60000)),sets:wSets(w),npr:(w.prs||[]).length,prs:gPrs(w)});
const gMe=d=>d.members.find(m=>m.id===d.me);
/* so buổi trên máy với buổi đang có trên server (d.mine: id → u). Chỉ xoá buổi có trong D.del, để máy chưa tải đủ dữ liệu không xoá nhầm */
function gDiff(d){if(!d.group||!D.sync||D.sync.uid!==d.me)return{items:[],gone:[]};const t0=+startOfWeek(gMe(d).joined),now=Date.now();
 return{items:D.workouts.filter(w=>w.start>=t0&&w.start<=now&&(d.mine[w.id]==null||Math.round(+w.u||0)>d.mine[w.id])).map(gPost),gone:Object.keys(d.mine).filter(id=>D.del[id])}}
const gGet=()=>{const d=startOfWeek(new Date());d.setDate(d.getDate()-7);return gRpc('get',{since:ymd(d)})};
/* tải nhóm, gửi các buổi mới / đã sửa / đã xoá rồi tải lại nếu có gửi */
function groupSync(){if(gBusy)return gBusy;
 gBusy=(async()=>{const a=getAuth();if(!a||!cloudCfg())return;
  try{await token();const had=gCache();let d,s;
   for(let i=0;i<3;i++){s=gSeq;d=await gGet();const x=gDiff(d);
    if(x.items.length||x.gone.length){for(let j=0;j===0||j<x.items.length;j+=200)await gRpc('post',{items:x.items.slice(j,j+200),gone:j?[]:x.gone});d=await gGet()}
    if(s===gSeq)break} // vừa cụng tạ trong lúc tải thì tải lại
   if((getAuth()||{}).uid!==a.uid)return;
   if(had&&had.d.group&&!d.group&&!gActing)toast('Bạn không còn ở trong nhóm '+had.d.group.name);
   gErr='';gStore(a.uid,d)}
  catch(e){gErr=e.status===404||e.code==='PGRST202'?'sql':e.message||'Không tải được nhóm'}
 })().finally(()=>{gBusy=null;gRender()});
 gRender();return gBusy}
/* gọi sau mỗi lần đồng bộ xong: chỉ gọi mạng khi đang xem tab Nhóm, có buổi cần gửi, hoặc bản lưu đã cũ */
function groupAfterSync(){if(gErr==='sql'&&S.tab!=='group')return;const c=gCache(),age=c?Date.now()-c.at:0;
 if(S.tab==='group'||!c||age>864e5)return groupSync();
 if(c.d.group){const x=gDiff(c.d);if(x.items.length||x.gone.length||age>6e5)return groupSync()}}
const gRender=()=>{if(S.tab==='group'&&!S.view)render()};
/* tạo / vào / sửa / rời…: gọi hàm rồi tải lại nhóm. Trả về true nếu xong */
async function gDo(fn,body){if(gActing)return false;if(navigator.onLine===false){toast('Đang offline, thử lại khi có mạng');return false}
 gActing=true;try{await gRpc(fn,body);if(gBusy)await gBusy;gSeq++;await groupSync();return true}catch(e){toast(e.status===404?'Supabase chưa có bảng nhóm':e.message);if(e.status)groupSync();return false}finally{gActing=false}}

/* cụng tạ: đổi ngay trên màn hình, gửi sau; lỗi thì trả lại như cũ */
function gMark(d,key,on){const p=(d.posts||[]).find(x=>x.by+'|'+x.id===key);if(p)p.kudos=p.kudos.filter(x=>x!==d.me).concat(on?[d.me]:[])}
async function gKudos(by,id){const c=gCache(),key=by+'|'+id;if(!c||key in gPend)return;const p=c.d.posts.find(x=>x.by===by&&x.id===id);if(!p)return;
 if(navigator.onLine===false)return toast('Đang offline, thử lại khi có mạng');
 const on=!p.kudos.includes(c.d.me);gPend[key]=on;gMark(c.d,key,on);gRender();
 try{await gRpc('kudos',{member:by,post:id,give:on});delete gPend[key];gSeq++}
 catch(e){delete gPend[key];gSeq++;const n=gCache();if(n)gMark(n.d,key,!on);toast('Chưa cụng tạ được: '+e.message);if(e.status)groupSync()}
 if(GC)gKeep();gRender()}

/* ---------- số liệu ---------- */
/* ngày tập trong tuần của 1 người: dayKey → có kỷ lục hay không. Của mình thì lấy thẳng trên máy để tập xong là thấy */
function gDays(d,m){const mon=+startOfWeek(new Date()),o=new Map(),put=(k,pr)=>o.set(k,o.get(k)||pr);
 if(m.id===d.me)for(const w of D.workouts){if(w.start>=mon)put(dayKey(w.start),!!(w.prs||[]).length)}
 else for(const p of d.posts)if(p.by===m.id){const t=new Date(p.day+'T00:00');if(+t>=mon)put(dayKey(t),p.npr>0)}
 return o}
/* số tuần liên tiếp cả nhóm đều tập ít nhất 1 ngày (tuần này chưa đủ thì tính từ tuần trước).
   Người mới vào được miễn tuần đầu, trừ khi cả nhóm cùng vào tuần đó */
function gStreak(d){const W=new Set(d.weeks.map(w=>w.by+'|'+w.wk)),jw=new Map(d.members.map(m=>[m.id,+startOfWeek(m.joined)]));
 for(const w of D.workouts)if(w.start>=jw.get(d.me))W.add(d.me+'|'+ymd(startOfWeek(w.start)));
 const full=t=>{const old=d.members.filter(m=>jw.get(m.id)<t),l=old.length?old:d.members.filter(m=>jw.get(m.id)<=t);return l.length>0&&l.every(m=>W.has(m.id+'|'+ymd(new Date(t))))};
 const prev=t=>{const x=new Date(t);x.setDate(x.getDate()-7);return+x};
 let t=+startOfWeek(new Date()),n=0;if(!full(t))t=prev(t);while(full(t)){n++;t=prev(t)}return n}
const gCode=c=>c.slice(0,4)+'-'+c.slice(4);
const gGoal0=()=>{const n=new Set(D.routines.flatMap(r=>r.days||[])).size;return n||3};

/* ---------- màn hình ---------- */
const GSHARE='<b>Nhóm thấy:</b> ngày tập, tên buổi, thời lượng, số set, kỷ lục mới.<br><b>Nhóm không thấy:</b> cân nặng, số đo, từng set của bạn.<br><b>Trưởng nhóm thấy thêm:</b> email đăng nhập của bạn.';
function vGroup(){const a=getAuth(),c=gCache(),top=r=>hdr(c&&c.d.group?c.d.group.name:'Nhóm','',r||'');
 if(!cloudCfg()||!a)return top()+`<div class="card"><h3 class="gh">Tập cùng bạn bè</h3><p class="mute">Xem tuần này ai đã tập, ai còn thiếu buổi. Cần đăng nhập để nhận ra nhau.</p><p class="small">${GSHARE}</p><button class="btn red block" data-act="settings">Đăng nhập hoặc tạo tài khoản</button></div>`;
 if(gErr==='sql')return top()+`<div class="card"><h3 class="gh">Supabase chưa có bảng nhóm</h3><p class="mute">Người quản lý app cần chạy lại file <b>supabase/ggym.sql</b> trong Supabase → SQL Editor. Chạy lại không mất dữ liệu.</p><button class="btn block" data-act="g-ref">Thử lại</button></div>`;
 if(!c)return top()+(gErr?`<div class="card"><p class="mute" style="margin:0">${esc(gErr)}</p><button class="btn block" data-act="g-ref">Thử lại</button></div>`:'<p class="empty">Đang tải nhóm…</p>');
 const d=c.d;
 if(!d.group)return top()+`<div class="card"><h3 class="gh">Tập cùng bạn bè</h3><p class="mute">Xem tuần này ai đã tập, ai còn thiếu buổi, và cụng tạ cho nhau.</p><p class="small">${GSHARE}</p><button class="btn red block" data-act="g-form" data-k="join">Nhập mã mời</button><button class="btn block" data-act="g-form" data-k="create">Tạo nhóm mới</button></div>`;
 const now=new Date(),mon=startOfWeek(now),wk=[...Array(7)].map((_,i)=>{const x=new Date(mon);x.setDate(mon.getDate()+i);return x}),tk=dayKey(+now);
 let sum=0,goal=0;
 const ms=d.members.slice().sort((x,y)=>(y.id===d.me)-(x.id===d.me));
 const rows=ms.map(m=>{const dd=gDays(d,m),n=dd.size,ok=n>=m.goal;sum+=Math.min(n,m.goal);goal+=m.goal;
  const nm=m.id===d.me?'Bạn':m.name,on=wk.filter(x=>dd.has(dayKey(+x))).map(x=>DAY[x.getDay()]).join(', ');
  return `<div class="gr${m.id===d.me?' me':''}" role="img" aria-label="${esc(nm)}: ${on?'đã tập '+on:'chưa tập'}, ${n} trên ${m.goal} ngày"><span>${esc(nm)}</span>${wk.map(x=>{const k=dayKey(+x);return `<i class="${dd.has(k)?'on'+(dd.get(k)?' pr':''):''}${k===tk?' td':''}"></i>`}).join('')}<b class="${ok?'ok':''}">${n}/${m.goal}</b></div>`}).join('');
 const st=gStreak(d),nameOf=id=>id===d.me?'Bạn':(d.members.find(m=>m.id===id)||{name:'?'}).name;
 const when=t=>{const k=dayKey(t),y=new Date(now);y.setDate(y.getDate()-1);return k===tk?hm(t):k===dayKey(+y)?'Hôm qua':fmtDate(t)};
 const feed=d.posts.slice(0,20).map(p=>{const mine=p.by===d.me,on=p.kudos.includes(d.me),who=p.kudos.map(nameOf);
  return `<div class="card gpost"><div class="wc-h"><b>${esc(nameOf(p.by))} · ${esc(p.name)}</b><span>${when(p.start)}</span></div><div class="wc-m"><span>${fmtMin(p.mins*60000)}</span><span>${p.sets} set</span>${p.npr?`<span class="pr">${p.npr} kỷ lục</span>`:''}</div>${p.prs.length?`<ul class="gprs">${p.prs.map(r=>`<li><i class="medal"></i><span>${esc(r.n)}</span><b>${esc(r.v)}</b></li>`).join('')}</ul>`:''}${mine&&!who.length?'':`<div class="gk"><small>${who.length?esc(who.join(', '))+' đã cụng tạ':''}</small>${mine?'':`<button class="kd ${on?'on':''}" data-act="g-kd" data-by="${esc(p.by)}" data-id="${esc(p.id)}" aria-pressed="${on}">${ICON.bar} Cụng tạ${who.length?` <b>${who.length}</b>`:''}</button>`}</div>`}</div>`}).join('');
 return top(`<button class="btn sm" data-act="g-inv">Mời</button><button class="icon" data-act="g-set" aria-label="Cài đặt nhóm">${ICON.dots}</button>`)+
 `<section class="week gwk"><div class="wsum"><div><b>${sum}/${goal}</b>mục tiêu cả nhóm tuần này</div><div><b>${st}</b>tuần liền cả nhóm đều tập</div></div>
 <div class="gr dh0" aria-hidden="true"><span></span>${wk.map(x=>`<em class="${dayKey(+x)===tk?'td':''}">${DAY[x.getDay()]}</em>`).join('')}<b></b></div>${rows}
 <div class="leg"><span><i class="gl"></i>Đã tập</span><span><i class="gl pr"></i>Có kỷ lục</span><button class="link gref" data-act="g-ref" ${gBusy?'disabled':''}>${gBusy?'Đang tải…':gErr?'Chưa tải được, thử lại':'Cập nhật lúc '+hm(c.at)}</button></div></section>`+
 (d.members.length<2?`<div class="hint" style="align-items:center"><p>Nhóm mới có mình bạn. Gửi mã <b>${gCode(d.group.code)}</b> cho bạn bè để họ vào.</p><button class="btn red sm" data-act="g-inv">Gửi mã</button></div>`:'')+
 `<h2>Buổi tập gần đây</h2>`+(feed||'<p class="empty">Chưa có buổi nào từ tuần trước đến giờ.<br>Ai tập xong, buổi đó sẽ hiện ở đây.</p>')}

/* ---------- bảng nhập ---------- */
const gGoals=n=>`<p class="lbl">Mục tiêu mỗi tuần (số ngày tập)</p><div class="chips gg" id="g-goal">${[1,2,3,4,5,6,7].map(x=>`<button class="chip ${x===n?'on':''}" data-act="g-goal" data-n="${x}" aria-pressed="${x===n}" aria-label="${x} ngày">${x}</button>`).join('')}</div>`;
function gForm(k){const j=k==='join';S.gg=gGoal0();
 sheet(`<h3>${j?'Vào nhóm':'Tạo nhóm mới'}</h3>${j?`<p class="lbl">Mã mời</p><input id="g-code" class="field big" placeholder="ABCD-EFGH" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Mã mời">`:`<p class="lbl">Tên nhóm</p><input id="g-name" class="field" placeholder="Ví dụ: Hội tạ chiều" maxlength="40" autocomplete="off" aria-label="Tên nhóm">`}
 <p class="lbl">Tên của bạn trong nhóm</p><input id="g-my" class="field" placeholder="Tên bạn bè hay gọi" maxlength="20" autocomplete="off" aria-label="Tên của bạn trong nhóm">${gGoals(S.gg)}
 <p class="mute small" style="margin:16px 0 0">${GSHARE}</p><button class="btn red block" data-act="g-go" data-k="${k}">${j?'Vào nhóm':'Tạo nhóm'}</button>`)}
function gSheet(){const c=gCache();if(!c||!c.d.group)return;const d=c.d,me=gMe(d),own=d.group.owner===d.me;S.gg=me.goal;
 sheet(`<h3>${esc(d.group.name)}</h3><p class="lbl">Mã mời</p><div class="card gcode"><b>${gCode(d.group.code)}</b><button class="btn sm" data-act="g-inv">Gửi</button></div>
 ${own?`<p class="lbl">Tên nhóm</p><input id="g-name" class="field" value="${esc(d.group.name)}" maxlength="40" autocomplete="off" aria-label="Tên nhóm">`:''}
 <p class="lbl">Tên của bạn trong nhóm</p><input id="g-my" class="field" value="${esc(me.name)}" maxlength="20" autocomplete="off" aria-label="Tên của bạn trong nhóm">${gGoals(me.goal)}<button class="btn red block" data-act="g-save">Lưu</button>
 <p class="lbl">Thành viên · ${d.members.length}</p><div class="list" style="margin-top:0">${d.members.map(m=>`<div class="gm"><span>${esc(m.name)}${m.id===d.me?' (bạn)':''}<small>${m.id===d.group.owner?'Trưởng nhóm · ':''}${m.goal} ngày / tuần</small>${m.email?`<small>${esc(m.email)}</small>`:''}</span>${own&&m.id!==d.me?`<button class="link danger" data-act="g-kick" data-id="${esc(m.id)}">Mời ra</button>`:''}</div>`).join('')}</div>
 ${own?'<button class="btn block" data-act="g-recode">Đổi mã mời</button>':''}<button class="btn block danger" style="background:none" data-act="g-leave">Rời nhóm</button>`,'tall')}

/* ---------- hành động (gộp vào A trong main.js) ---------- */
const GA={
 'g-ref':()=>{groupSync()},
 'g-form':d=>gForm(d.k),
 'g-set':()=>gSheet(),
 'g-goal':d=>{S.gg=+d.n;$$('#g-goal .chip').forEach(c=>{const on=+c.dataset.n===S.gg;c.classList.toggle('on',on);c.setAttribute('aria-pressed',on)})},
 'g-go':async(d,b)=>{const j=d.k==='join',my=$('#g-my').value.trim(),x=$(j?'#g-code':'#g-name').value.trim();
  if(j&&x.replace(/[^a-z0-9]/gi,'').length!==8)return toast('Mã mời có 8 ký tự');if(!x)return toast('Nhập tên nhóm');if(!my)return toast('Nhập tên của bạn');
  b.disabled=true;const ok=await gDo(d.k,j?{invite:x,my_name:my,my_goal:S.gg}:{group_name:x,my_name:my,my_goal:S.gg});b.disabled=false;
  if(ok){closeSheet();scrollTo(0,0);const c=gCache();toast(!c||!c.d.group?'Chưa tải được nhóm, thử lại':j?'Đã vào nhóm '+c.d.group.name:'Đã tạo nhóm, gửi mã mời cho bạn bè nhé')}},
 'g-save':async(d,b)=>{const my=$('#g-my').value.trim(),n=$('#g-name'),gn=n?n.value.trim():null;if(!my)return toast('Nhập tên của bạn');if(n&&!gn)return toast('Nhập tên nhóm');
  b.disabled=true;const ok=await gDo('save',{my_name:my,my_goal:S.gg,group_name:gn});b.disabled=false;if(ok){closeSheet();toast('Đã lưu')}},
 'g-inv':async()=>{const c=gCache();if(!c||!c.d.group)return;const url=location.origin+location.pathname.replace(/index\.html$/,''),code=gCode(c.d.group.code),
   text=`Vào nhóm "${c.d.group.name}" trên GGym nhé. Mã mời: ${code} (tab Nhóm → Nhập mã mời). Chưa có app thì mở link này:`;
  try{if(navigator.share){await navigator.share({title:'GGym',text,url});return}}catch(e){if(e&&e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(text+' '+url);toast('Đã chép lời mời, mã '+code)}catch(e){toast('Mã mời: '+code)}},
 'g-recode':()=>confirmSheet('Đổi mã mời? Mã cũ sẽ không vào nhóm được nữa, người đang ở trong nhóm không bị ảnh hưởng.','Đổi mã',async()=>{if(await gDo('recode')){toast('Đã đổi mã mời');gSheet()}}),
 'g-kick':d=>{const c=gCache(),m=c&&c.d.members.find(x=>x.id===d.id);if(!m)return;
  confirmSheet(`Mời <b>${esc(m.name)}</b> ra khỏi nhóm? Các buổi của người này sẽ biến mất khỏi nhóm và mã mời được đổi.`,'Mời ra',async()=>{if(await gDo('recode',{member:d.id})){toast('Đã mời ra, mã mời đã đổi');gSheet()}})},
 'g-leave':()=>confirmSheet('Rời nhóm? Các buổi bạn đã chia sẻ và lượt cụng tạ của bạn sẽ bị xoá khỏi nhóm. Lịch sử tập của bạn vẫn còn nguyên.','Rời nhóm',async()=>{if(await gDo('leave')){scrollTo(0,0);toast('Đã rời nhóm')}}),
 'g-kd':d=>gKudos(d.by,d.id)
};
