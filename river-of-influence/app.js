(() => {
'use strict';
const $=id=>document.getElementById(id), D=RIVER_DATA, C=RIVER_CONTENT, R=RIVER, rows=D.entries;
const G=RIVER_GEOMETRY;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=r=>C.aliases[r.name]||(G.members(r).length===1?memberName(r):r.name);
const display=label=>C.aliases[label]||label;
const memberName=(r,i)=>display(G.members(r)[i||0]||r.name);
const typeset=s=>esc(s).replace(/([\u3400-\u9fff])([a-zA-Z0-9])/g,'$1 $2').replace(/([a-zA-Z0-9])([\u3400-\u9fff])/g,'$1 $2');
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const featured=RIVER_GEOMETRY.special;
const initial=[481,1172,2001];
const lanes=['领袖与变革者','商业与巨擘','艺术与文化','偶像与英雄','先驱与创新','思想与科学','未细分及其他'];
const specials=featured.map(id=>rows[id]);
const withItems=t=>({...t,items:t.parts.map(p=>rows[p.id])});
const guided=C.routes.map(withItems),letters=C.pairs.map(withItems);
const localPhotos=new Set([...guided,...letters].flatMap(t=>t.items.map(r=>r.id)));
const topicBy=id=>guided.find(t=>t.id===id);
const selectedPair=s=>letters.find(p=>p.parts[0].id===Number(s.pair))||letters[0];
const readingGroup=s=>s.route==='letters'?selectedPair(s):topicBy(s.route);
const historyByKey=new Map();
for(const r of rows){if(!historyByKey.has(r.key))historyByKey.set(r.key,[]);historyByKey.get(r.key).push(r)}
function photo(r,hero=false,defer=false){
  const short=r.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('');
  const src=featured[r.year-2004]===r.id?'art/years/'+r.year+'.webp':localPhotos.has(r.id)?'art/topics/'+r.id+'.webp':r.portrait;
  return '<span class="portrait" aria-hidden="true">'+esc(short)+'<img alt="" data-photo="'+r.id+'" loading="'+(hero?'eager':'lazy')+'" decoding="async" '+(defer?'data-':'')+'src="'+esc(src)+'"></span>';
}
document.addEventListener('error',e=>{if(e.target.matches?.('.portrait img'))e.target.remove()},true);
function pin(r,extra=false){
  const title=r.id===481?'乔布斯':r.id===1172?'泰勒·斯威夫特':name(r);
  return '<button class="pin" data-at="'+r.year+'" data-person="'+r.id+'" aria-label="'+esc(name(r))+'，'+r.year+' 年"><i class="stem"></i>'+photo(r,!extra,extra)+'<span class="lettering"><strong>'+esc(title)+'</strong><time>'+r.year+'</time></span></button>';
}
function pins(){
  const ids=initialIdsForSize(),container=$('river-labels');
  const order=[...ids,...[2017,2013,2020,2005,2010,2026,2022,2007,2018,2011,2014,2023,2004,2006,2009,2012,2016,2019,2021,2025,2015,2024,2008]
    .map(y=>featured[y-2004]).filter(id=>!ids.includes(id))];
  container.innerHTML=order.map((id,i)=>pin(entry(id),i>=ids.length)).join('');
  for(const b of [...container.children].slice(ids.length)){
    b.dataset.extra='';b.classList.add('away');
  }
}
let years='';
for(let y=2000;y<=2026;y++){
  const major=[2000,2004,2008,2012,2016,2020,2024,2026].includes(y);
  years+='<button class="'+(major?'major ':'')+(y<2004?'gap':'')+'" aria-label="'+y+(y<2004?' 年，无年度主榜':' 年名单')+'" aria-pressed="false" data-year="'+y+'"><span>'+y+'</span></button>';
}
$('timeline').innerHTML=years;

const plain=s=>s.normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[\s·.\-]/g,'');
let corpus;
const searchIndex=()=>rows.map(r=>plain([r.name,name(r),r.summary,r.by,display(r.by),C.details[r.id],G.members(r).map(display).join(" "),r.year,r.category,lanes[r.lane]].join(' ')));
const count=n=>n.toLocaleString('en-US');
const entry=id=>rows[Number(id)];
const oneYear=y=>rows.filter(r=>r.year===y);
const meta=y=>D.years.find(d=>d.year===y);
const link=(url,label)=>'<a class="source" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>';
const yearSelect=(value,all)=>'<label class="select"><select id="archive-year" aria-label="选择年份">'+(all?'<option value="">全部年份</option>':'')+
 Array.from({length:27},(_,i)=>2026-i).map(y=>'<option value="'+y+'" '+(Number(value)===y?'selected':'')+'>'+y+' 年'+(y<2004?' · 暂无主榜':'')+'</option>').join('')+'</select>'+icon('down')+'</label>';
const laneSelect=value=>'<label class="select"><select id="archive-lane" aria-label="筛选分类"><option value="">全部分类</option>'+
  lanes.map((l,i)=>'<option value="'+i+'" '+(String(i)===String(value)?'selected':'')+'>'+l+'</option>').join('')+'</select>'+icon('down')+'</label>';
function row(r,more=''){
  return '<button class="person-row" '+(more||'data-person="'+r.id+'"')+'>'+photo(r)+
   '<span class="row-copy"><span class="row-title"><strong>'+esc(name(r))+'</strong><time>'+r.year+'</time></span><span class="row-summary">'+typeset(r.summary)+'</span></span></button>';
}
let state={mode:'home'},stack=[],list=[],hover=null,openedBy=null,depth=0;
const reader=$('reader'),article=$('article'),timeline=$('timeline'),intro=$('intro'),topics=$('topics');
const useKeys=()=>document.body.classList.contains('keyboard');
function results(s){
  const words=(s.q||'').trim().split(/\s+/).map(plain).filter(Boolean);
  if(words.length)corpus??=searchIndex();
  const subset=rows.filter((r,i)=>(!s.year||r.year===+s.year)&&
    (s.lane==null||s.lane===''||+s.lane===r.lane)&&words.every(q=>corpus[i].includes(q)));
  return s.year?subset:subset.reverse();
}
function matches(){
  list=results(state);
  $('archive-count').textContent=count(list.length)+' 条记录';
  const all=$('load-more'),limit=state.limit||100;
  $('archive-results').innerHTML=list.length?list.slice(0,limit).map(r=>row(r)).join(''):
    '<div class="empty"><p>没有找到匹配的记录。</p><p>试试英文名、作品名，或放宽年份和分类。</p><button class="line-link" data-action="clear">清除筛选</button></div>';
  all.hidden=limit>=list.length;
  all.textContent='再看 '+Math.min(100,list.length-limit)+' 条';
}
function collection(){
  const browse=state.mode==='year',y=Number(state.year);
  if(browse&&y<2004){
    return '<h2>'+y+' 年</h2><div class="filter-row">'+yearSelect(y,false)+'</div><p class="intro-text">这一年没有 TIME100 年度主榜。2004 年，《时代》开始按年度发布这份名单。</p><button class="primary" data-year="2004">查看 2004 年名单</button>';
  }
  const reprints=browse?oneYear(y).filter(r=>historyByKey.get(r.key)[0].year<y).length:0;
  const title=browse?'<h2>'+y+' 年度名单</h2><p class="list-note">'+(reprints?'其中 '+reprints+' 条记录的署名曾经入选。':'')+link(meta(y).url,'TIME 年度原榜')+'</p>':'<h2>搜索人物</h2>';
  return title+'<div class="filters"><label class="searchbox">'+icon('search')+'<input id="archive-query" type="search" autocomplete="off" aria-label="搜索姓名、事迹或撰文者" placeholder="输入姓名、事迹或撰文者" value="'+esc(state.q)+'"></label>'+
    '<div class="filter-row">'+yearSelect(y,!browse)+laneSelect(state.lane)+'<output id="archive-count" aria-live="polite"></output></div></div>'+
    '<div id="archive-results"></div><button id="load-more" class="line-link" data-action="more"></button>';
}
const sections=[...guided,{id:'letters',label:'互写评语'}];
const number=i=>String(i+1).padStart(2,'0');
function excerpt(p,r){
  return '<blockquote lang="en" cite="'+esc(r.url)+'">“'+esc(p.quote)+'”</blockquote>';
}
function topicPart(p,i){
  const r=entry(p.id),who=p.who||name(r);
  const data='data-step="'+i+'"';
  return '<article class="passage" style="--index:'+i+'">'+
    '<button class="topic-person" '+data+' title="在河上查看 '+esc(who)+'">'+photo(r,true)+
      '<span><time>'+r.year+'</time><strong>'+esc(who)+'</strong>'+
      '<span class="signature" title="'+esc(r.by)+'">撰文　'+esc(display(r.by))+'</span></span></button>'+
    '<p>'+esc(p.body)+'</p>'+excerpt(p,r)+
    '<div class="passage-links"><a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(r.name)+' 的 TIME 原文">TIME 原文'+icon('source-link')+'</a>'+
    (p.source?link(p.source,p.sourceName):'')+
    '<button '+data+' aria-label="在河上查看 '+r.year+' 年的'+esc(who)+'">在河上看'+icon('next')+'</button></div></article>';
}
function linkedReadings(s,r){
  if(s.mode==='route'||s.mode==='themes'){
    const t=readingGroup(s);
    return t.items.map((item,i)=>({id:item.id,year:item.year,member:i===s.index?s.member:t.parts[i]?.member||0,
      caption:t.parts[i]?.who||name(item)}));
  }
  const same=r&&s.mode==='person'?historyByKey.get(r.key):[];
  return same.length>1?same.map(item=>({id:item.id,year:item.year,member:s.member||0})):[];
}
function topicMap(s){
  const joined=linkedReadings(s);
  const pins=joined.map(link=>{
    const l=R.course(link.year).find(p=>p.id===link.id&&p.member===link.member);
    const p=G.point(l.date,false,l.u);
    return '<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="41"></circle>';
  });
  return '<button class="issue-map" data-map="true" title="在全景中标出 '+joined.map(x=>x.year).join('、')+' 年">'+
    '<svg aria-hidden="true" viewBox="182 235 1615 670"><path d="'+R.regionPath(2004,2027,false)+'"></path>'+pins.join('')+'</svg>'+
    '<span>在全景里对照'+icon('next')+'</span></button>';
}
function themeSpread(s){
  const exchange=s.route==='letters',t=readingGroup(s);
  const k=sections.findIndex(a=>a.id===s.route),i=letters.indexOf(t);
  const next=sections[(k+1)%sections.length];
  const heading=esc(t.title).split(/(?<=，)/).map(s=>'<span>'+s+'</span>').join('');
  const tabs=sections.map((item,index)=>'<button data-topic="'+item.id+'"'+
    (index===k?' aria-current="true"':'')+'><small>'+(index===guided.length?icon('book'):number(index))+'</small>'+esc(item.label)+'</button>').join('');
  const chooser=exchange?'<div class="correspondents"><button data-flip="-1" aria-label="上一组">'+icon('prev')+'</button>'+
    '<label class="select"><select aria-label="选一组互写评语的署名" id="pair-choice">'+C.pairs.map((pair,index)=>
      '<option value="'+pair.parts[0].id+'"'+(i===index?' selected':'')+'>'+number(index)+'　'+esc(pair.label)+'</option>').join('')+
      '</select>'+icon('down')+'</label><button data-flip="1" aria-label="下一组">'+icon('next')+'</button></div>':'';
  const gap=entry(t.parts.at(-1).id).year-entry(t.parts[0].id).year;
  const lead=t.lead||'相隔 '+gap+' 年，撰文人和入选者换了位置。';
  return '<div class="edition'+(exchange?' exchange':'')+(t.parts.length===2?' duet':'')+'">'+
    '<nav class="topic-index" aria-label="专题目录">'+tabs+'</nav>'+
    '<div class="spread-title"><div><h2 id="issue-name" tabindex="-1">'+heading+'</h2>'+
      '<p>'+esc(lead)+'</p></div>'+chooser+topicMap(s)+'</div>'+
    '<div class="passages">'+t.parts.map(topicPart).join('')+'</div>'+
    '<div class="edition-end">'+(exchange?'<p>共 '+letters.length+' 对。按不同年份互换的完整英文署名查找，联名不拆分。</p>':
      '<button data-topic="letters">'+icon('book')+'读一读 '+letters.length+' 对互写的评语</button>')+
      '<button data-topic="'+next.id+'">下一组　'+esc(next.label)+icon('next')+'</button></div></div>';
}
function showTopics(s,restore,initial){
  const was=document.activeElement,focus=was?.id;
  topics.innerHTML=themeSpread(s);
  topics.scrollTop=s.scroll||0;
  const to=restore?.map&&topics.querySelector('[data-map]')||restore?.marker&&topics.querySelector('[data-person="'+restore.marker+'"]')||
    restore?.step!=null&&topics.querySelector('[data-step="'+restore.step+'"]')||
    focus==='pair-choice'&&$('pair-choice')||
    was?.dataset?.flip&&topics.querySelector('[data-flip="'+was.dataset.flip+'"]')||
    topics.querySelector('[aria-current]');
  if(!initial)to?.focus({preventScroll:true});
  if(!initial&&!restore&&!useKeys()&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.body.classList.contains('still')){
    const frames=topics.querySelectorAll('.spread-title,.passage');
    frames.forEach((el,i)=>el.animate([{opacity:.3,transform:'translateY(9px)'},{opacity:1,transform:'translateY(0)'}],
      {duration:330,delay:i*46,easing:'cubic-bezier(.22,.8,.22,1)',fill:'backwards'}));
  }
}
// On a spread the subject of one article often signs another one. Let the
// two names respond together and show where the active article sits.
function traceByline(node){
  const page=node?.closest?.('.passage');
  const parts=[...topics.querySelectorAll('.passage')],index=parts.indexOf(page);
  const set=readingGroup(state);
  if(!set)return;
  const circles=topics.querySelectorAll('.issue-map circle');
  const current=set.items[index];
  parts.forEach((el,i)=>{
    const r=set.items[i];
    circles[i].classList.toggle('lit',index===i);
    el.querySelector('.signature').classList.toggle('lit',!!current&&
      (current.name===r.by||G.members(current).includes(r.by)));
    el.querySelector('strong').classList.toggle('lit',!!current&&
      (i===index||current.by===r.name||G.members(r).includes(current.by)));
  });
}
topics.addEventListener('pointerover',e=>{
  if(e.pointerType==='mouse'&&e.target.closest('.passage')!==e.relatedTarget?.closest?.('.passage'))traceByline(e.target);
});
topics.addEventListener('pointerleave',()=>traceByline(null));
topics.addEventListener('focusin',e=>{if(useKeys())traceByline(e.target)});
topics.addEventListener('focusout',e=>{if(!topics.contains(e.relatedTarget))traceByline(null)});
function openTopic(route=guided[0].id,pair){
  if(state.mode==='themes'&&state.route===route&&!pair){
    topics.scrollTop=0;hideMenu();return;
  }
  if(current(state)&&stack.at(-1)?.s.route===route&&stack.at(-1).s.mode==='themes'){
    returnOne();return;
  }
  const inside=state.mode==='themes';
  show({mode:'themes',route,pair},{push:!inside,keep:inside});
}
function openStep(route,index,map=false){
  const part=readingGroup(state).parts[index];
  show({mode:'route',route,pair:state.pair,index,member:part?.member||0},{push:true,map});
}
function flipPair(dir){
  const n=letters.length,i=letters.indexOf(selectedPair(state));
  openTopic('letters',letters[(i+dir+n)%n].parts[0].id);
}
topics.addEventListener('change',e=>{if(e.target.id==='pair-choice')openTopic('letters',+e.target.value)});
function sources(){
  return '<h2>关于时代之河</h2><div class="prose">'+
    '<p>这是一份独立整理的《时代》全球百大影响力人物年鉴，收录 2004 至 2026 年的 23 届 TIME100 年度主榜，共 '+count(rows.length)+' 条记录。资料核对至 '+esc(D.checked.replaceAll('-','.'))+'。</p>'+
    '<h3>画面设置</h3><button class="simple-mode" data-action="simple" aria-pressed="'+Valley.manual+'">轻量画面<span>'+(Valley.manual?'已开启':'已关闭')+'</span></button>'+
    '<p>轻量画面降低绘图分辨率，使用平面山水，保留所有人物、河岸和动效。手动设置保存在当前浏览器。也可以'+link('?lite=1','在新窗口试用轻量画面')+'，不改变原来的设置。</p>'+
    '<p>年度名单包含联名、乐队和组织，同一个人也可能多次入选。每条记录对应一篇文章，不能直接当作人数。'+link('https://time.com/article/2026/04/15/time100-how-we-chose/','TIME 的选榜说明')+'</p>'+
    '<h3>怎样读这条河</h3><p>远处是 2004 年，近处是 2026 年。水面上的 '+count(R.total)+' 个光点按入选年份排列。具名联名的每人一处，共用一篇文章。只写集体名称的保留一个光点。同一人在不同年份入选，会分别出现在对应的河段。点击年份，镜头就会推近这一段河湾。</p>'+
    '<p>点右上角的小河图“对照全景”，能看见它在整条河的位置。也可以在图上点另一段河面，直接靠近那一年。点亮某个人，莲灯周围每一圈涟漪对应同一署名的一次入选，漾完后会从头开始。竖屏阅读时，点“展开河面”可以收起正文，方便点选挨得近的光。点其他光可以直接换人。“沿河探索”每年选读一篇。亮度、头像大小和位置都不表示排名。2000 至 2003 年没有年度主榜，时间轴保留了这四年。'+link('https://content.time.com/time/press_releases/article/0,8599,1047355,00.html','年度榜单沿革')+'</p>'+
    '<p>“历次入选”只连接能确认是同一署名的记录，联名与个人分开统计。主题阅读由本站选编，英文短句摘自每篇对应的 TIME 原文。互写评语按入选者与撰文者的完整英文署名在不同年份互换匹配，联名不拆分。入选年份有时晚于事迹发生的年份。</p>'+
    '<h3>资料与配图</h3><p>姓名、分类、作者和配图来自 TIME 人物文章，配图包括当年的照片、合影和插画。中文事迹按当年文章整理，补充出处列在人物下方。图片无法加载时显示姓名首字母。</p>'+
    '<p>搜索中的七类按相近的原榜分类归并，详情保留原分类。名单剔除了导言、读者投票、重复迁移文章和商业合作内容，保留了 2012 年的 Rogues 类别。入选也包括造成负面影响的人物。</p>'+
    '<p>本站与 TIME 无隶属关系。配图与文章版权归原权利人。题字使用马善政楷书。全景以生成式绘图为底，山脊笔触、水流和近景三维山水由代码绘制。</p>'+
    '<a class="line-link" href="time100-records.json" download>下载全部记录与年度来源（JSON）</a>'+
    '<h3>各年 TIME 主榜</h3><div class="sources">'+D.years.map(d=>link(d.url,d.year+' · '+d.count+' 条')).join('')+'</div></div>';
}
function current(s){
  if(s.mode==='journey')return specials[s.year-2004];
  if(s.mode==='route')return readingGroup(s)?.items[s.index];
  if(s.mode==='person')return entry(s.id);
}
function collectionFor(s,r){
  if(s.mode==='journey')return specials;
  if(s.mode==='route')return readingGroup(s).items;
  if(s.origin==='river')return R.course(r.year);
  if(s.ids)return s.ids.map(entry);
  if(s.origin==='people'||s.origin==='year')return results(s.filter);
  return oneYear(r.year);
}
function historyHTML(r){
  const same=historyByKey.get(r.key);
  if(same.length===1)return '';
  const others=same.filter(x=>x.id!==r.id).sort((a,b)=>Math.abs(a.year-r.year)-Math.abs(b.year-r.year));
  return '<section class="history"><h3>历次入选 <small>共 '+same.length+' 次</small></h3>'+
    (same.length>3?'<div class="repeat-years">'+same.map(x=>'<button data-compare="'+x.id+'" aria-pressed="'+(x.id===r.id)+'" class="'+(x.id===r.id?'active':'')+'">'+x.year+'</button>').join('')+'</div>':'')+
    '<div class="compare-list">'+others.slice(0,2).sort((a,b)=>a.year-b.year).map(x=>'<button class="comparison" data-compare="'+x.id+'"><time>'+x.year+'</time><span>'+typeset(x.summary)+'</span>'+icon('next')+'</button>').join('')+'</div></section>';
}
function companions(r){
  const signed=rows.filter(x=>x.by===r.name&&x.id!==r.id).sort((a,b)=>Math.abs(a.year-r.year)-Math.abs(b.year-r.year));
  if(signed.length)return '<section class="history"><h3>为谁写过入选评语</h3>'+signed.slice(0,2).map(x=>row(x)).join('')+'</section>';
  const nearby=oneYear(r.year).filter(x=>x.id!==r.id&&x.lane===r.lane);
  if(!nearby.length)return '';
  const offset=Math.max(0,nearby.findIndex(x=>x.id>r.id));
  const peers=nearby.slice(offset).concat(nearby.slice(0,offset)).slice(0,2);
  return '<section class="history"><h3>同年入选 <small>'+esc(lanes[r.lane])+'</small></h3>'+peers.map(x=>row(x)).join('')+'</section>';
}
function joint(r){
  const members=G.members(r);
  if(members.length===1)return '';
  return '<div class="joint">共同入选'+members.map((label,i)=>i===(state.member||0)?'':'<button data-member="'+i+'">'+esc(display(label))+'</button>').join('')+'</div>';
}
function positionInList(s,r){
  return list.findIndex(x=>x.id===r.id&&(s.origin!=='river'||x.member===(s.member||0)));
}
function story(){
  const s=state,r=current(s),t=readingGroup(s);
  list=collectionFor(s,r);
  const idx=positionInList(s,r);
  let unit=s.mode==='journey'||s.origin==='compare'?'年':t?'篇':'位';
  $('person-prev').disabled=idx<=0;
  $('person-next').disabled=idx>=list.length-1;
  $('person-prev').querySelector('span').textContent='上一'+unit;
  $('person-next').querySelector('span').textContent='下一'+unit;
  $('person-counter').textContent=(idx+1)+' / '+list.length;
  $('steps').setAttribute('aria-label',s.mode==='journey'?'逐年阅读':t?t.title:s.origin==='river'?'沿这一年的水流切换人物':s.origin==='people'?'切换搜索结果':'切换人物');
  const label=G.members(r)[s.member||0]||G.members(r)[0],title=esc(display(label)),english=display(label)!==label?'<p class="en-name" lang="en">'+esc(label)+'</p>':'';
  const related=guided.find(g=>g.items.some(x=>x.id===r.id));
  const pair=letters.find(g=>g.items.some(x=>x.id===r.id));
  return '<article class="story" data-id="'+r.id+'">'+
    '<div class="person-hero">'+photo(r,true)+'<div><div class="dateline"><time>'+r.year+'</time><i></i><span>'+esc(lanes[r.lane])+'</span></div><h2 class="'+(display(label).length>14?'long-name':'')+'">'+title+'</h2>'+english+'</div></div>'+
    joint(r)+'<p class="person-summary">'+typeset(r.summary)+'</p>'+
    (C.details?.[r.id]?'<p class="detail-text">'+typeset(C.details[r.id])+'</p>':'')+
    '<div class="byline">'+link(r.url,'TIME 原文')+(r.by?' <span>撰文　'+esc(r.by)+'</span>':'')+'</div>'+
    (t?.parts[s.index]?'<div class="route-context">'+excerpt(t.parts[s.index],r)+'</div>':'')+historyHTML(r)+(!t&&historyByKey.get(r.key).length===1?companions(r):'')+
    '<div class="more-actions"><button data-year="'+r.year+'">'+icon('list')+r.year+' 年完整名单</button>'+
    (related?'<button data-topic="'+related.id+'">'+icon('book')+esc(related.title)+'</button>':'')+
    (pair?'<button data-topic="letters" data-pair="'+pair.parts[0].id+'">'+icon('book')+'两人如何为对方撰文</button>':'')+'</div>'+
    '<details class="notes"><summary>原榜分类与资料出处</summary><p>'+r.year+' · '+esc(r.category)+'</p>'+
    (r.portraitCredit?'<p>配图　'+esc(r.portraitCredit)+'</p>':'')+
    '<p>'+link(r.url,r.name+' · TIME')+'</p>'+
    (r.summarySources||[]).map(url=>'<p>'+link(url,'补充来源 · '+new URL(url).hostname)+'</p>').join('')+
    '</details></article>';
}
const labels={home:'河流全景',themes:'主题阅读',year:'年度名单',people:'搜索结果',sources:'关于',journey:'沿河探索',person:'人物详情',route:'主题故事'};
function activeTitle(s){
  if(s.mode==='route')return readingGroup(s).title;
  if(s.mode==='themes')return s.route==='letters'?'互写评语':topicBy(s.route).label+' · 主题阅读';
  if(s.mode==='year')return s.year+' 年名单';
  if(s.mode==='person')return memberName(current(s),s.member);
  return labels[s.mode];
}
function context(s){
  if(s.mode==='journey')return '沿河探索 · 每年一人';
  if(s.mode==='route')return activeTitle(s);
  if(s.mode==='person')return {river:'同年人物',compare:'历次入选',random:'随机阅读',people:'搜索结果',year:'年度名单'}[s.origin]||'人物详情';
  return labels[s.mode];
}
function markTimeline(y,r){
  const same=state.mode==='route'?readingGroup(state).items:r&&state.mode!=='journey'?historyByKey.get(r.key):[];
  for(const n of timeline.children){
    const active=+n.dataset.year===y;
    n.setAttribute('aria-pressed',String(active));
    const year=+n.dataset.year,linked=!active&&same.some(x=>x.year===year);
    n.classList.toggle('linked',linked);
    if(year>=2004)n.setAttribute('aria-label',state.mode==='journey'?year+' 年，'+name(specials[year-2004]):linked?name(same.find(x=>x.year===year))+'，'+year+' 年入选记录':year+' 年名单');
  }
  const indicator=$('current-year');
  indicator.hidden=!y;
  if(y){
    indicator.style.left=((y-2000+.5)/27*100)+'%';indicator.textContent=y;
    const track=$('history-line');
    track.hidden=same.length<2;
    if(same.length>=2){
      track.style.left=((same[0].year-2000+.5)/27*100)+'%';
      track.style.width=((same.at(-1).year-same[0].year)/27*100)+'%';
    }
  }else $('history-line').hidden=true;
}
function stateURL(s){
  const u=new URL(location.href),p=new URLSearchParams();
  if(!Valley.manual&&u.searchParams.get('lite')==='1')u.searchParams.delete('lite');
  if(s.mode!=='home'){
    p.set('view',s.mode);
    if(s.mode==='themes'||s.mode==='route')p.set('topic',s.route);
    if(s.mode==='route'){p.set('step',s.index+1);p.set('id',current(s).id)}
    if(s.route==='letters')p.set('pair',selectedPair(s).parts[0].id);
    if(s.mode==='person')p.set('id',s.id);
    if(s.member||s.mode==='route'&&readingGroup(s).parts[s.index]?.member)p.set('member',s.member||0);
    if(s.year)p.set('year',s.year);
    if(s.q)p.set('q',s.q);
    if(s.lane!==undefined&&s.lane!=='')p.set('lane',s.lane);
  }
  u.hash=p.toString();return u;
}
function parse(){
  const p=new URLSearchParams(location.hash.slice(1)),mode=p.get('view');
  const y=Number(p.get('year')),year=Number.isInteger(y)&&y>=2000&&y<=2026?y:0;
  const lane=/^[0-6]$/.test(p.get('lane'))?p.get('lane'):'',q=p.get('q')||'';
  if(mode==='person'&&/^\d+$/.test(p.get('id'))&&entry(p.get('id'))){
    const id=Number(p.get('id')),member=Number(p.get('member'));
    return {mode,id,member:Number.isInteger(member)&&G.members(entry(id))[member]?member:0};
  }
  const route=p.get('topic'),pair=Number(p.get('pair')),t=readingGroup({route,pair});
  if(mode==='themes')return {mode,route:t?route:guided[0].id,pair};
  if(mode==='route'&&t){
    // A v8 bookmark named a step only. Keep it pointing to its original profile.
    const archived={machines:[39,705,1872,2001,2162],life:[1105,1734,2167],planet:[362,1506,1787,2161,2217],
      attention:[76,45,658,1876,2160],voice:[700,977,1455,2155,2193],now:[2162,2167,2218,2161,2213]};
    const id=p.has('id')?Number(p.get('id')):archived[route]?.[Number(p.get('step'))-1];
    let index=t.items.findIndex(x=>x.id===id);
    if(index===-1&&entry(id))return {mode:'person',id};
    if(index===-1)index=0;
    const m=Number(p.get('member'));
    const member=p.has('member')&&Number.isInteger(m)&&G.members(t.items[index])[m]?m:t.parts[index]?.member||0;
    return {mode,route,pair,index,member};
  }
  if(mode==='journey')return {mode,year:Math.max(year,2004)};
  if(mode==='year'||mode==='people')return {mode,year:year||(mode==='year'?2026:''),lane,q};
  if(mode==='sources')return{mode};
  return {mode:'home'};
}

function hideMenu(){
  $('main-nav').classList.remove('open');$('menu').setAttribute('aria-expanded','false');
  $('menu').querySelector('use').setAttribute('href','#menu-icon');
}
function save(){
  state.scroll=(state.mode==='themes'?topics:article).scrollTop;
  return {s:state,view:R.camera,marker:document.activeElement?.dataset?.person,step:document.activeElement?.dataset?.step,map:document.activeElement?.dataset?.map};
}
function show(next,{push=false,restore=null,keep=false,initial=false,replay=false,map=false}={}){
  const was=state,home=next.mode==='home',wasHome=was.mode==='home',r=current(next),y=r?.year||Number(next.year)||null;
  if(!initial&&!replay){
    if(wasHome&&!home){openedBy=document.activeElement;homeView=R.camera}
    const enter=!home&&(wasHome||push&&stack.length<12);
    if(enter){
      const old=save();
      history.replaceState({depth,stack,old},'',stateURL(was));
      if(!wasHome)stack.push(old);
      depth++;
    }else if(!keep&&!restore)stack=[];
    history[enter?'pushState':'replaceState']({depth,stack,old:{s:next}},'',stateURL(next));
  }
  state=next;
  hideMenu();clearPreview();
  const mode=state.mode;
  const nav=mode==='route'?'themes':mode==='person'&&state.origin==='people'?'people':mode==='journey'||mode==='person'?'year':mode;
  document.querySelectorAll('header [data-go]').forEach(n=>n.dataset.go===nav?n.setAttribute('aria-current','page'):n.removeAttribute('aria-current'));
  document.body.dataset.mode=mode;
  const spread=mode==='themes';
  document.body.classList.toggle('reading',!home&&!spread);
  topics.hidden=!spread;
  if(!spread&&was.mode==='themes')topics.replaceChildren();
  const flight=y>=2004||R.approach>0;
  if(home||y<2004)intro.hidden=!home;
  if(!home||!flight)reader.hidden=home||spread;
  if(!home)reader.inert=false;
  if(!home||!flight)$('steps').hidden=!r;
  if(spread){
    gsap.killTweensOf([reader,article]);gsap.set([reader,article],{clearProps:'transform,opacity'});
    article.replaceChildren();intro.hidden=true;
    showTopics(state,restore,initial);
  }else if(!home){
    const back=stack.at(-1);
    $('back').querySelector('span').textContent=back?.s.mode==='themes'?'主题阅读':back?activeTitle(back.s):mode==='route'?'主题阅读':'河流全景';
    $('back').title=back?'返回'+activeTitle(back.s):mode==='route'?'返回主题阅读':'返回全景';
    const sceneTitle=context(state);
    $('reader-title').textContent=sceneTitle;
    if(mode==='route')$('reader-title').dataset.brief=state.route==='letters'?'互写评语':topicBy(state.route).label;
    else delete $('reader-title').dataset.brief;
    $('reader-title').hidden=!r||sceneTitle===$('back').textContent.trim();
    const prevFocus=document.activeElement;
    article.innerHTML=r?story():mode==='sources'?sources():collection();
    if($('archive-results'))matches();
    article.scrollTop=state.scroll||0;
    const stepFocused=$('steps').contains(prevFocus)&&!prevFocus.disabled;
    if(restore&&restore.marker&&article.querySelector('[data-person="'+restore.marker+'"]')){
      article.querySelector('[data-person="'+restore.marker+'"]').focus({preventScroll:true});
    }else if(!restore&&mode==='people')$('archive-query').focus({preventScroll:true});
    else if(!stepFocused&&(!timeline.contains(prevFocus)||!useKeys())&&!initial)$('dismiss').focus({preventScroll:true});
    if(!useKeys()&&!document.body.classList.contains('still')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!initial){
      if(wasHome&&!flight)gsap.fromTo(reader,{opacity:0,y:10},{opacity:1,y:0,duration:.33,ease:'power3.out',overwrite:true});
      else if(!wasHome&&!keep)gsap.fromTo(article,{opacity:.45,y:5},{opacity:1,y:0,duration:.2,ease:'power3.out',overwrite:true});
    }
  }else{
    gsap.killTweensOf([reader,article]);gsap.set([reader,article],{clearProps:'transform,opacity'});
    if(!flight)article.replaceChildren();
  }
  markTimeline(y,r);
  if(home)pins();
  else if(!wasHome||y<2004||R.paused||useKeys())$('river-labels').replaceChildren();
  $('river-labels').inert=!home;
  R.view(mode,y,restore?.view||(home&&!initial&&homeView?homeView:null),r?.id,state.member,linkedReadings(state,r),map);
  if(home&&!initial){
    const newPin=openedBy?.dataset.person&&$('river-labels').querySelector('[data-person="'+openedBy.dataset.person+'"]');
    const visible=openedBy?.getClientRects().length&&openedBy.isConnected;
    const origin=newPin||(visible?openedBy:$('home'));
    const focus=()=>{if(state.mode==='home')(origin.classList.contains('away')?$('home'):origin).focus({preventScroll:true})};
    if(newPin&&newPin.classList.contains('away')&&!useKeys())setTimeout(focus,380);else focus();
  }
  $('status').textContent=r?r.year+' '+memberName(r,state.member)+'。'+r.summary:activeTitle(state);
  document.title=(home?'时代之河 · TIME100 人物年鉴':(r?r.year+' '+memberName(r,state.member):activeTitle(state))+' · 时代之河');

}
let homeView=null,closing=false;
function initialIdsForSize(){
  if(innerWidth<=innerHeight&&innerHeight<740)return [977,1506];
  if(innerWidth<=innerHeight&&innerWidth/innerHeight>.62)return [481,1172,1506];
  return initial;
}
function returnOne(){
  if(depth&&stack.length)history.back();
  else if(state.mode==='route')show({mode:'themes',route:state.route,pair:state.pair});
  else closeAll();
}
function closeAll(reset=false){
  if(reset)homeView={x:0,y:0,zoom:1};
  if(depth){closing=true;history.go(-depth);return}
  show({mode:'home'});
}
function peoplePerson(id){
  if(current(state)){show({mode:'person',id},{push:true});return}
  if(state.mode==='home'){show({mode:'person',origin:'river',id});return}
  show({mode:'person',origin:state.mode,id,filter:{year:state.year,lane:state.lane,q:state.q}},{push:true});
}
function random(){
  const ids=[],pool=rows.map(r=>r.id);
  for(let j=0;j<23;j++)ids.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
  show({mode:'person',origin:'random',ids,id:ids[0]});
}
function step(dir){
  const r=current(state);if(!r)return;
  const i=positionInList(state,r)+dir;
  if(!list[i])return;
  const s={...state,scroll:0,member:0};
  if(state.mode==='journey')s.year=list[i].year;
  else if(state.mode==='route'){s.index=i;s.member=readingGroup(s).parts[i]?.member||0}
  else {s.id=list[i].id;s.member=list[i].member||0}
  show(s,{keep:true});
}
function compare(id){
  const r=entry(id);
  if(current(state)?.key!==r.key||current(state).id===id)return;
  if(state.mode==='person'&&state.origin!=='river'&&list.some(x=>x.id===id)){
    show({...state,id,member:0},{keep:true});
  }else{
    show({mode:'person',origin:'compare',id,ids:historyByKey.get(r.key).map(x=>x.id)},{push:true});
  }
}
function chooseYear(y,drill=false){
  if(!drill&&state.mode==='journey'&&y>=2004){
    show({mode:'journey',year:y},{keep:true});return;
  }
  if(!drill&&state.mode==='route'){
    const i=list.findIndex(x=>x.year===y);
    if(i!==-1){
      if(i!==state.index)step(i-state.index);
      else if(R.comparing)R.compareMap(false);
      return;
    }
  }
  if(!drill&&current(state)){
    const same=historyByKey.get(current(state).key).find(r=>r.year===y);
    if(same&&current(state).year!==y){compare(same.id);return}
  }
  show({mode:'year',year:y,q:'',lane:''},{push:drill&&state.mode!=='year'});
}
const go={
  home:()=>closeAll(true),people:()=>show({mode:'people',year:'',lane:'',q:''}),
  year:()=>chooseYear(current(state)?.year||Number(state.year)||2026,true),
  themes:()=>openTopic(state.route,state.pair),sources:()=>show({mode:'sources'}),random,
  journey:()=>show({mode:'journey',year:2004})
};
$('home').onclick=e=>{e.preventDefault();closeAll(true)};
$('menu').onclick=()=>{
  const open=$('main-nav').classList.toggle('open');
  $('menu').setAttribute('aria-expanded',String(open));$('menu').querySelector('use').setAttribute('href',open?'#close':'#menu-icon');
};
$('dismiss').onclick=()=>closeAll();
$('back').onclick=returnOne;
$('person-prev').onclick=()=>step(-1);
$('person-next').onclick=()=>step(1);
document.addEventListener('click',e=>{
  const el=e.target.closest('button');
  if(!el)return;
  const d=el.dataset;
  if(d.go)go[d.go]();
  else if(d.person!==undefined)peoplePerson(Number(d.person));
  else if(d.member!==undefined)show(state.mode==='person'||state.mode==='route'?{...state,member:+d.member,scroll:0}:{mode:'person',id:current(state).id,member:+d.member},{keep:true});
  else if(d.year&&!timeline.contains(el))chooseYear(+d.year,true);
  else if(d.compare!==undefined)compare(+d.compare);
  else if(d.topic)openTopic(d.topic,Number(d.pair)||undefined);
  else if(d.flip)flipPair(+d.flip);
  else if(d.map)openStep(state.route,0,true);
  else if(d.step!==undefined)openStep(state.route,+d.step);
  else if(d.action==='simple'){
    Valley.simple(!Valley.manual);R.resize(true);
    el.setAttribute('aria-pressed',String(Valley.manual));
    el.querySelector('span').textContent=Valley.manual?'已开启':'已关闭';
  }else if(d.action==='more'){
    state.limit=(state.limit||100)+100;
    matches();article.querySelectorAll('.person-row')[state.limit-100]?.focus();
  }else if(d.action==='clear')show({...state,q:'',year:state.mode==='year'?state.year:'',lane:'',scroll:0},{keep:true});
});
article.addEventListener('input',e=>{
  if(e.target.id!=='archive-query')return;
  state.q=e.target.value;
  state.limit=100;matches();article.scrollTop=0;
  history.replaceState({depth,stack,old:{s:state}},'',stateURL(state));
});
article.addEventListener('change',e=>{
  if(e.target.id==='archive-year'){
    state.year=e.target.value;show({...state,scroll:0,limit:100},{keep:true});
    $('archive-year')?.focus({preventScroll:true});
  }else if(e.target.id==='archive-lane'){
    state.lane=e.target.value;state.limit=100;matches();article.scrollTop=0;history.replaceState({depth,stack,old:{s:state}},'',stateURL(state));
  }
});
// Keep a preview attached to the portrait without moving any hit targets.
const tooltip=$('preview'),markers=$('river-labels');
let photoTimer;
function previewPhoto(node,item,content){
  const local=localPhotos.has(item.id)||featured.includes(item.id);
  node.innerHTML=photo(item,true,!local)+content;
  if(!local)photoTimer=setTimeout(()=>{
    const img=node.querySelector('img[data-src]');
    if(img&&!node.hidden&&Number(img.dataset.photo)===item.id)img.src=img.dataset.src;
  },145);
}
function waterPreview(p){
  clearTimeout(photoTimer);
  const note=$('stream-note'),r=current(state);
  tooltip.hidden=true;
  if(!$('current').hidden){
    if(R.comparing){
      const y=p?.year||R.points[0].year,group=linkedReadings(state,r);
      const label=group.find(x=>x.year===y);
      const summary=state.mode==='route'?'点年份，读这一组的 '+group.length+' 篇文章':
        group.length?'点年份，比较 '+group.length+' 次入选':'点一段河面，靠近那一年的光';
      note.innerHTML='<span><strong>'+y+' 年　'+(label?esc(memberName(entry(label.id),label.member)):R.course(y).length+' 个光点')+'</strong><span class="note-summary">'+summary+'</span><span class="note-lane">点年份靠近</span></span>';
      return;
    }
    if(p){
      const candidate=entry(p.id);
      previewPhoto(note,candidate,'<span><strong>'+(candidate.year!==R.points[0]?.year?candidate.year+'　':'')+esc(memberName(candidate,p.member))+'</strong><span class="note-summary">'+typeset(candidate.summary)+'</span><span class="note-lane">'+esc(lanes[candidate.lane])+'</span></span>');
    }else{
      const times=r?historyByKey.get(r.key).length:0;
      note.innerHTML=r?photo(r,true)+'<span><strong>'+esc(memberName(r,state.member))+'</strong><span class="note-summary">'+(times>1?'入选 '+times+' 次，灯下漾开 '+times+' 圈涟漪':'移到光点上预览，点击切换人物')+'</span><span class="note-lane">点光换人</span></span>':'点亮星光，读这一年的故事';
    }
    return;
  }
  if(!p)return;
  const item=entry(p.id);
  previewPhoto(tooltip,item,'<span class="row-copy"><b>'+esc(memberName(item,p.member))+'　'+item.year+'</b>'+typeset(item.summary)+'</span>');
  tooltip.hidden=false;
  const w=tooltip.offsetWidth,h=tooltip.offsetHeight;
  tooltip.style.left=G.clamp(p.x-w/2,14,innerWidth-w-14)+'px';
  tooltip.style.top=G.clamp(p.y-h>95?p.y-h-23:p.y+24,6,innerHeight-h-6)+'px';
}
window.addEventListener('river-hover',e=>waterPreview(e.detail));
window.addEventListener('river-select',e=>{
  const {id,member}=e.detail;
  if(current(state)?.id===id&&(state.member||0)===member)return;
  const fromList=state.mode==='year'||state.mode==='people';
  show({mode:'person',origin:'river',id,member},{keep:!fromList,push:fromList});
});
$('year-back').onclick=()=>chooseYear(R.points[0].year-1);
$('year-forward').onclick=()=>chooseYear(R.points[0].year+1);
$('year-list').onclick=()=>chooseYear(R.points[0].year,true);
function peek(button){
  if(!button||button.classList.contains('away'))return;
  const box=button.getBoundingClientRect();
  const r=entry(button.dataset.person),same=historyByKey.get(r.key);
  const other=same.filter(item=>item.id!==r.id);
  tooltip.innerHTML=typeset(r.summary)+(other.length?
    '<span class="also">另 '+other.length+' 次入选　'+other.map(item=>item.year).join(' · ')+'</span>':'');
  R.highlight(r.year,other);
  tooltip.hidden=false;
  const w=tooltip.offsetWidth,h=tooltip.offsetHeight;
  tooltip.style.left=G.clamp((box.left+box.right-w)/2,14,innerWidth-w-14)+'px';
  tooltip.style.top=G.clamp(box.top-h>94?box.top-h-13:box.bottom+12,6,innerHeight-h-6)+'px';
}
markers.addEventListener('pointerover',e=>{
  const pin=e.target.closest('.pin');
  if(e.pointerType==='mouse'&&!pin?.contains(e.relatedTarget))peek(pin);
});
markers.addEventListener('focusin',e=>{if(useKeys())peek(e.target.closest('.pin'))});
function clearPin(){
  if(state.mode!=='home')return;
  tooltip.hidden=true;R.highlight(null);
}
markers.addEventListener('pointerout',e=>{if(!e.target.closest('.pin')?.contains(e.relatedTarget))clearPin()});
markers.addEventListener('focusout',clearPin);
// Constrain a swipe to the story body. Vertical scroll always wins on diagonals.
let swipe=null;
article.addEventListener('touchstart',e=>{
  swipe=e.touches.length===1&&current(state)&&!e.target.closest('button,summary,a')?e.touches[0]:null;
},{passive:true});
article.addEventListener('touchcancel',()=>swipe=null);
article.addEventListener('touchend',e=>{
  if(!swipe)return;
  const dx=e.changedTouches[0].clientX-swipe.clientX,dy=e.changedTouches[0].clientY-swipe.clientY;
  swipe=null;
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.8)step(dx<0?1:-1);
});
const byId=id=>document.querySelector('#timeline [data-year="'+id+'"]');
function preview(y){
  if(hover===y)return;
  const b=byId(y);if(!b)return;
  hover=y;
  const tip=$('hover-year'),rect=b.getBoundingClientRect();
  tip.hidden=false;
  const label=y<2004?'无年度主榜':state.mode==='journey'?name(specials[y-2004]):b.classList.contains('linked')?name(state.mode==='route'?list.find(x=>x.year===y):current(state)):meta(y).count+' 条记录';
  tip.textContent=y+'  ·  '+label;
  const pad=tip.offsetWidth/2+7;
  tip.style.left=G.clamp(rect.left+rect.width/2,pad,innerWidth-pad)+'px';
  tip.style.top=rect.top-42+'px';R.highlight(y>=2004?y:null);
}
function clearPreview(){hover=null;$('hover-year').hidden=true;R.highlight(null)}
let scrubbing=null;
function scrubYear(e){
  const rect=timeline.getBoundingClientRect();
  return 2000+G.clamp(Math.floor((e.clientX-rect.left)/rect.width*27),0,26);
}
timeline.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  scrubbing=scrubYear(e);timeline.setPointerCapture(e.pointerId);preview(scrubbing);
});
timeline.addEventListener('pointermove',e=>{
  const y=scrubYear(e);
  if(scrubbing!==null)scrubbing=y;
  if(scrubbing||e.pointerType==='mouse')preview(y);
});
timeline.addEventListener('pointerup',()=>{if(!scrubbing)return;const y=scrubbing;scrubbing=null;chooseYear(y)});
timeline.addEventListener('pointercancel',()=>{scrubbing=null;clearPreview()});
timeline.addEventListener('pointerleave',()=>{if(!scrubbing)clearPreview()});
timeline.addEventListener('click',e=>{if(e.detail===0&&e.target.closest('[data-year]'))chooseYear(+e.target.closest('[data-year]').dataset.year)});
timeline.addEventListener('focusin',e=>{if(useKeys())preview(+e.target.dataset.year)});
timeline.addEventListener('focusout',clearPreview);
document.addEventListener('pointerdown',e=>{
  document.body.classList.remove('keyboard');
  if(!e.target.closest('header')&&$('main-nav').classList.contains('open'))hideMenu();
},true);
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
  document.body.classList.add('keyboard');
  if(e.key==='Escape'){
    if(document.body.classList.contains('immersive')){immersive(false);return}
    if(!tooltip.hidden){clearPin();tooltip.hidden=true;return}
    if(R.comparing||R.enlarged){R.compareMap(false);return}
    if($('main-nav').classList.contains('open')){hideMenu();$('menu').focus()}
    else if(state.mode!=='home')returnOne();else R.move({x:0,y:0,zoom:1});
    return;
  }
  if(e.target.matches('select,input,textarea'))return;
  if(e.key==='/'){e.preventDefault();go.people();return}
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  const dir=e.key==='ArrowLeft'?-1:1;
  if(timeline.contains(e.target)){
    e.preventDefault();byId(+e.target.dataset.year+dir)?.focus();
  }else if(current(state)){e.preventDefault();step(dir)}
  else if(state.mode==='themes'){
    e.preventDefault();
    if(e.target.closest('.correspondents'))flipPair(dir);
    else openTopic(sections[(sections.findIndex(t=>t.id===state.route)+dir+sections.length)%sections.length].id);
  }
});
window.addEventListener('river-dismiss',()=>closeAll());
window.addEventListener('river-mapyear',e=>chooseYear(e.detail));
window.addEventListener('popstate',e=>{
  if(closing){
    closing=false;depth=0;stack=[];show({mode:'home'});return;
  }
  const saved=e.state?.old,next=saved?.s||parse();
  depth=e.state?.depth||0;stack=e.state?.stack||[];
  show(next,{replay:true,restore:next.mode==='home'?null:saved});
});
const screen=$('experience'),toggle=$('fullscreen');
const full=()=>document.fullscreenElement||document.webkitFullscreenElement;
const request=screen.requestFullscreen||screen.webkitRequestFullscreen;
const leave=document.exitFullscreen||document.webkitExitFullscreen;
let hintTimer;
function immersive(on){
  document.body.classList.toggle('immersive',on);
  const hint=$('screen-hint');clearTimeout(hintTimer);
  hint.hidden=!on;
  if(on)hintTimer=setTimeout(()=>hint.hidden=true,5000);
  refit();
}
toggle.onclick=async()=>{
  if(document.body.classList.contains('immersive')){immersive(false);return}
  try{
    if(full())await leave.call(document);
    else if(request&&leave)await request.call(screen);
    else immersive(true);
  }catch{if(!full())immersive(true)}
};
function refit(){
  const focused=document.body.classList.contains('immersive');
  toggle.querySelector('use').setAttribute('href',full()||focused?'#restore':'#full');
  toggle.title=focused?'退出沉浸模式':full()?'退出全屏':'切换全屏';
  toggle.setAttribute('aria-pressed',String(!!full()||focused));
  toggle.setAttribute('aria-label',toggle.title);
  requestAnimationFrame(()=>R.resize(true));
}
document.addEventListener('fullscreenchange',refit);
document.addEventListener('webkitfullscreenchange',refit);
new ResizeObserver(R.resize).observe(screen);
window.addEventListener('resize',()=>{
  if(innerWidth<=850||innerHeight>=innerWidth)immersive(false);
  if(state.mode==='home'){pins();R.layout()}else homeView=null;
});
const prior=history.state;
depth=prior?.depth||0;stack=prior?.stack||[];
show({...prior?.old?.s,...parse()},{initial:true});
document.fonts.ready.then(R.layout);
})();
