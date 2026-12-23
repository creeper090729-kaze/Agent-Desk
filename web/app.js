
'use strict'
const $ = q=>document.querySelector(q)
const esc = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon = n=>'<svg aria-hidden="true"><use href="/icons.svg#'+n+'"/></svg>'
const names = {codex:'Codex',grok:'Grok Build',claude:'Claude Code'}
const logos = {
  codex:'<path fill="none" stroke="#3972fa" stroke-width="2.3" d="M7 20a6 6 0 0 1-2.4-11.5A7.5 7.5 0 0 1 19 8a6.2 6.2 0 0 1-2 12Z"/><path d="m7.5 11 3 2.5-3 2.5m5 0h4" fill="none" stroke="#3972fa" stroke-width="2"/>',
  grok:'<path fill="currentColor" d="M22.4 1 11.7 11.4l4.1-.7L2 23 12.6 8.8l-4.3.9Z"/><path stroke="currentColor" fill="none" stroke-width="2.4" d="M5 17a8.8 8.8 0 0 1 10-13M19 7A8.8 8.8 0 0 1 9 20"/>',
  claude:Array.from({length:13},(_,i)=>'<path fill="#e17b50" transform="rotate('+i*27.69+' 12 12)" d="M11 13 10.2 1 13 0 13.4 13Z"/>').join('')
}
const logo = a=>'<svg class="logo '+a+'" aria-hidden="true" viewBox="0 0 24 24">'+logos[a]+'</svg>'
const btn=(action,label,cls='',v='')=>'<button class="'+cls+'" data-do="'+action+'" data-v="'+esc(v)+'">'+label+'</button>'
const hint = t=>'<kbd>'+esc(t)+'</kbd>'
const badge = t=>'<div class="empty">'+esc(t)+'</div>'
const modal = $('dialog'), panel=$('#modalBody'), menu=$('#menu'), input=$('#input'), space=$('#space'), term=$('#terminal'), view=$('#viewport')
const mobile=matchMedia('(max-width:840px)')
let data={tasks:[],history:[],models:{},agents:{}}, agent=localStorage.agent||'codex', cwd=localStorage.cwd
let current=null, mode='home', model='', filter='', timer, generation=0, version=-1, busy=false, folderPath='', messages=[], seen=''
const drafts=new Map()
const agentOf=()=>current?.agent||agent
const workspace=()=>current?.cwd||cwd
const live=()=>mode==='running' && current?.code===null
const all=()=>[...data.tasks,...data.history]
const key=()=>current?.id||'home'
const attempt=async fn=>{try{await fn()}catch(e){toast(e.message)}}
async function api(op,body={}){
  const r=await fetch('/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-Desk':$('meta[name=desk]').content},body:JSON.stringify(body)})
  if(r.status===403)throw Object.assign(Error(t('服务已重启，请刷新页面')),{reload:true})
  const v=await r.json()
  if(!r.ok)throw Object.assign(Error(t(v.error)||t('操作失败')),{reload:v.error==='终端已断开，请刷新页面'})
  return v
}
function toast(s){
  const t=$('#toast')
  if(modal.open)modal.append(t)
  else document.body.append(t)
  t.textContent=s;t.hidden=false
  clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,3400)
}
function popup(title,body){
  menu.hidden=true
  $('.modalHead strong').textContent=title
  panel.innerHTML=body
  if(!modal.open)modal.showModal()
  panel.querySelector('input')?.focus()
}
function pop(anchor,html){
  const box=anchor.getBoundingClientRect()
  menu.innerHTML=html;menu.hidden=false
  menu.style.left=Math.max(6,Math.min(box.left,innerWidth-menu.offsetWidth-10))+'px'
  menu.style.top=Math.max(6,box.top>menu.offsetHeight+12?box.top-menu.offsetHeight-7:Math.min(innerHeight-menu.offsetHeight-8,box.bottom+7))+'px'
  menu.querySelector('.selected')?.scrollIntoView({block:'nearest'})
}
function date(t){
  const d=new Date(t*1000),today=new Date()
  return d.toDateString()===today.toDateString()?d.toTimeString().slice(0,5):d.getMonth()+1+'/'+d.getDate()
}
function taskTitle(a){
  return a.code!==undefined && a.title===names[a.agent]+' 终端'?names[a.agent]+' '+t('终端'):a.title
}
function row(a){
  const status=a.code===null?'<b class="live" title="'+t('运行中')+'"></b>':'<small>'+(a.code===undefined?date(a.time):t('已结束'))+'</small>'
  return '<button data-do="open" data-v="'+esc(a.id)+'" title="'+esc(taskTitle(a)+'\n'+a.cwd)+'" class="item '+(a.id===current?.id?'selected':'')+'">'+logo(a.agent)+'<span>'+esc(taskTitle(a))+'</span>'+status+'</button>'
}
let historyView=localStorage.historyView==='path'?'path':'recent'
const foldedPaths=new Set()

function groupHistory(records){
  // Records arrive newest first, so each folder and its rows retain recency order.
  const groups=new Map()
  for(const entry of records){
    const raw=entry.cwd||''
    const windows=/^(?:[a-z]:[\\/]|\\\\|\/\/)/i.test(raw)
    const dir=windows?raw.replaceAll('/','\\'):raw
    const path=dir.replace(windows?/\\+$/:/\/+$/,'')||dir
    const id=windows?path.toLowerCase():path
    if(!groups.has(id))groups.set(id,{path:dir,items:[]})
    groups.get(id).items.push(entry)
  }
  return groups
}

function renderHistory(records){
  const tabs=['recent','path'].map((v,i)=>
    '<button data-do="historyView" data-v="'+v+'" aria-pressed="'+(historyView===v)+'">'+
    icon(i?'folder':'clock-3')+t(i?'文件路径':'最近')+'</button>').join('')
  let html='<div class="history-tabs" role="group" aria-label="'+t('历史对话')+'">'+tabs+'</div>'
  if(!records.length)return html+badge(t('暂无历史对话'))
  if(historyView==='recent')return html+records.map(row).join('')
  for(const [id,{path,items}] of groupHistory(records)){
    const open=!foldedPaths.has(id)
    const dir=path||t('未知路径')
    const name=dir.split(/[\\/]/).filter(Boolean).at(-1)||dir
    html+='<button class="path-heading" data-do="fold" data-v="'+esc(id)+'" aria-expanded="'+open+
      '" title="'+esc(dir)+'">'+icon('chevron-right')+icon(open?'folder-open':'folder')+
      '<span><strong>'+esc(name)+'</strong><small dir="auto">'+esc(dir)+'</small></span>'+
      '<small>'+items.length+'</small></button>'
    if(open)html+='<div class="path-rows">'+items.map(row).join('')+'</div>'
  }
  return html
}

function sidebar(){
  const active=data.tasks.filter(a=>a.code===null), done=data.tasks.filter(a=>a.code!==null)
  const hist=data.history.filter(a=>(!filter||a.agent===filter)&&!active.some(b=>b.uid===a.uid))
  const section=(title,items)=>items.length?'<div class="group">'+title+'</div>'+items.map(row).join(''):''
  const html=section(t('运行中')+' · '+active.length,active)+section(t('已结束'),done)+
    '<div class="group">'+t('历史对话')+btn('filter',(names[filter]||'')+icon('list-filter'))+'</div>'+
    renderHistory(hist)
  if(seen!==html){$('#lists').innerHTML=html;seen=html}
  $('#lists [data-do=filter]').title=t('筛选工具')
}
function connection(up){
  $('#connection').textContent=up?t('本地已连接'):t('连接中断')
  $('#connection').className=up?'on':''
}
async function sync(force=false){
  try{
    data=await api('state',{refresh:force});connection(true)
    cwd ||= data.cwd
    sidebar()
  }catch(e){connection(false);if(force)throw e}
}
const effortInput=$('#effort')
const effortNames={'':'默认',none:'关闭推理',minimal:'极低',low:'低',medium:'中',high:'高',xhigh:'超高',max:'最高'}
const resumeEfforts=new Map()
let effortSteps=['']
function effortKey(){
  return 'effort:'+agentOf()+':'+model
}
function previewEffort(){
  const value=effortSteps[Number(effortInput.value)]||''
  const label=t(effortNames[value])
  $('#effort-value').textContent=label
  effortInput.setAttribute('aria-valuetext',label)
  const min=Number(effortInput.min), span=Number(effortInput.max)-min
  effortInput.style.setProperty('--fill',(span?100*(Number(effortInput.value)-min)/span:0)+'%')
  $('#effort-control').title=t('推理强度')+' · '+label+'  Alt + E'+(live()?'\n'+t('请求的档位，以终端反馈为准'):'')
  return value
}
function renderEffort(){
  const options=data.efforts?.[agentOf()]||{}
  const activeModel=model||current?.model||''
  const levels=Object.hasOwn(options,activeModel)?options[activeModel]:options['']
  effortSteps=['',...(levels||[])]
  const selected=mode==='home'?localStorage[effortKey()]:
    mode==='reading'?resumeEfforts.get(key()):current.effort
  const index=Math.max(0,effortSteps.indexOf(selected))
  // The default position omits the startup override. Never send a made-up reset command.
  effortInput.min=live()&&index?1:0
  effortInput.max=effortSteps.length-1
  effortInput.disabled=effortInput.min===effortInput.max || (busy && !live())
  effortInput.value=index
  previewEffort()
}
effortInput.onfocus=()=>menu.hidden=true
effortInput.oninput=previewEffort
effortInput.onchange=()=>attempt(async()=>{
  const value=previewEffort()
  if(mode==='home')localStorage[effortKey()]=value
  else if(mode==='reading')resumeEfforts.set(key(),value)
  else if(live()&&value){
    const task=current
    try{
      await send('effort',value)
      task.effort=value
      if(current===task)toast(t('已发送推理强度指令')+' · '+t(effortNames[value]))
    }finally{
      if(current===task && effortSteps[Number(effortInput.value)]===value)renderEffort()
    }
  }
})

function paint(){
  space.className=mode+(mode==='running'&&!live()?' ended':'')
  const dir=workspace()||''
  $('#folder').innerHTML=icon('folder')+'<span>'+esc(dir.split(/[\\/]/).filter(Boolean).at(-1)||dir)+'</span>'+icon('chevron-down')
  $('#folder').title=dir
  $('#agents').innerHTML=Object.entries(names).map(([k,n])=>btn('agent',logo(k)+n,agent===k?'active':'',k)).join('')
  const modelName=mode==='running'?t('切换模型'):model||(mode==='reading'&&current.model)||t('默认模型')
  $('#model').innerHTML=icon('cpu')+'<span>'+esc(modelName)+'</span>'+icon('chevron-down')
  renderEffort()
  input.rows=mode==='home'?2:1
  input.placeholder=mode==='home'?t('描述你的任务，或输入 / 使用指令'):mode==='reading'?t('继续对话，或点击上方恢复终端'):t('发送到终端，输入 / 使用指令')
  $('#send').title=mode==='reading'?t('恢复并发送')+'  Enter':t('发送')+'  Enter'
  if(current){
    const action=mode==='reading'?btn('resume',icon('play')+t('恢复终端'),'primary'):
      live()?btn('stop',icon('square')+t('结束'),'danger'):btn('dismiss',icon('x')+t('关闭'))
    $('#taskbar').innerHTML=logo(current.agent)+'<strong>'+esc(taskTitle(current))+'</strong><div class="spacer"></div><small>'+
      (mode==='reading'?names[current.agent]:live()?t('终端运行中'):t('已结束')+' · '+current.code)+'</small>'+action
  }
  sidebar()
}
function fitInput(){
  input.style.height='auto'
  input.style.height=input.scrollHeight+'px'
}
function enter(next=null){
  drafts.set(key(),input.value)
  generation++;current=next;version=-1
  mode=!next?'home':next.code===undefined?'reading':'running'
  model=mode==='home'?localStorage['model-'+agent]||'':''
  menu.hidden=true;modal.close()
  if(mobile.matches)document.body.classList.add('collapsed')
  input.value=drafts.get(key())||''
  term.replaceChildren();$('#conversation').replaceChildren();messages=[]
  paint();fitInput()
  if(mode==='running'){
    term.focus()
    if(live())resize()
    poll(generation)
  }else if(mode==='reading')attempt(()=>loadChat(next))
  else input.focus()
}
async function loadChat(a){
  const convo=$('#conversation')
  convo.innerHTML=badge(t('正在读取对话…'))
  const list=await api('history',{history:a.id})
  if(current!==a)return
  messages=list
  convo.innerHTML=list.map((m,i)=>'<div class="chat '+m.role+'">'+(m.role==='user'?'':'<label>'+logo(a.agent)+names[a.agent]+btn('copy',icon('copy'),'',i)+'</label>')+'<p>'+esc(m.text)+'</p></div>').join('')||badge(t('未找到可展示的消息，可直接恢复终端。'))
  convo.scrollTop=convo.scrollHeight
}
function sizes(){
  const canvas=document.createElement('canvas').getContext('2d')
  canvas.font='14px Consolas, "Courier New", monospace'
  return {cols:Math.floor((view.clientWidth-32)/canvas.measureText('0').width),rows:Math.floor((view.clientHeight-30)/20)}
}
function resize(){
  if(live())attempt(()=>api('resize',{id:key(),...sizes()}))
}
let resizeTimer
new ResizeObserver(()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(resize,100)}).observe(view)
function screen(s){
  const bottom=version===-1 || view.scrollHeight-view.clientHeight-view.scrollTop<36
  const html=s.scroll.concat(s.lines).map(line=>line.map(([style,text])=>{
    if(!style)return esc(text)
    const [fg,bg,bold]=style.split(',')
    return '<span style="'+(fg?'color:#'+fg+';':'')+(bg?'background:#'+bg+';':'')+(bold==='1'?'font-weight:600':'')+'">'+esc(text)+'</span>'
  }).join('')||' ').join('\n')
  term.innerHTML=html+(s.cursor&&s.code===null?'<b style="left:'+s.cursor[0]+'ch;top:'+(s.scroll.length+s.cursor[1])*20+'px"></b>':'')
  if(bottom)view.scrollTop=view.scrollHeight
}
async function poll(g){
  if(g!==generation)return
  try{
    const s=await api('screen',{id:key(),version})
    if(g!==generation)return
    if(s.lines){screen(s);version=s.version}
    if(s.code!==null){
      current.code=s.code;paint();sync(true).catch(()=>{})
      return
    }
  }catch(e){if(g!==generation)return;connection(false);if(e.reload){toast(e.message);return}}
  setTimeout(()=>poll(g),document.hidden?1200:160)
}
function unavailable(a){
  popup(names[a]+' · '+t('未安装'),'<p>'+t('请安装 CLI 并登录，然后重启 Agent Desk。已有对话仍可查看。')+'</p>'+btn('close',t('知道了'),'primary'))
}
async function start(text=''){
  if(busy)return
  if(!data.agents[agentOf()])return unavailable(agentOf())
  const g=generation
  busy=true;$('#send').disabled=true;effortInput.disabled=true
  try{
    const t=await api('start',{agent:agentOf(),model,effort:previewEffort(),cwd:workspace(),text,history:mode==='reading'?key():null})
    if(g===generation){
      if(text)input.value=''
      data.tasks.unshift(t)
      enter(t)
    }
    await sync()
  }finally{busy=false;$('#send').disabled=false;renderEffort()}
}
let queue=Promise.resolve()
function send(op,text){
  const id=key()
  queue=queue.catch(()=>{}).then(()=>api(op,{id,text}))
  return queue
}
async function submit(){
  if(busy)return
  const text=input.value.trim()
  if(!text||text==='/')return text?commands():input.focus()
  menu.hidden=true
  if(mode!=='running')return start(text)
  if(!live())return
  const g=generation
  busy=true
  try{
    await send('send',text)
    if(g===generation){input.value='';fitInput();input.focus()}
  }finally{busy=false;if(!live())renderEffort()}
}

function models(){
  if(live())return slash('model')
  if(mode==='running')return
  const items=[...new Set(['',...(data.models[agentOf()]||[]),model])]
  pop($('#model'),'<div class="group">'+names[agentOf()]+'</div>'+items.map(m=>btn('choose','<span class="truncate">'+esc(m||(mode==='reading'?t('沿用原模型'):t('默认模型')))+'</span>'+(model===m?'<div class="spacer"></div>'+icon('check'):''),model===m?'selected':'',m)).join('')+btn('custom',icon('plus')+t('自定义模型')))
}
function choose(m){
  model=m
  if(mode==='home')localStorage['model-'+agent]=m
  paint();input.focus()
}
function commands(){
  if(mode==='running'&&!live())return
  const list=live()?[
    ['model',t('切换模型'),'Alt M','cpu'],['compact',t('压缩上下文'),'Alt C','minimize-2'],
    agentOf()==='codex'?['status',t('会话状态'),'/status','circle-gauge']:['context',t('上下文用量'),'/context','chart-pie'],
    ['interrupt',t('中断当前操作'),'Ctrl C','square']
  ]:[['model',t('选择模型'),'Alt M','cpu'],['terminal',mode==='reading'?t('恢复终端'):t('打开终端'),'Alt T','terminal'],['folder',t('工作目录'),'Alt O','folder'],['search',t('搜索对话'),'Ctrl K','search']]
  pop($('#commands'),list.map(([id,label,keys,ic])=>btn(id,icon(ic)+label+hint(keys))).join(''))
}
async function slash(name){
  if(!live())return toast(t('请先打开或恢复终端'))
  if(input.value==='/')input.value=''
  term.focus()
  await send('send','/'+name)
}
async function browse(path=workspace()){
  const d=await api('browse',{path})
  folderPath=d.path
  const folders=btn('browse',icon('arrow-left')+t('上一级'),'row',d.parent)+d.folders.map(n=>btn('browse',icon('folder')+'<span class="truncate">'+esc(n)+'</span>','row',d.path+(d.path.endsWith(d.sep)?'':d.sep)+n)).join('')
  popup(t('选择工作目录'),'<input id="path" aria-label="'+t('目录路径')+'" value="'+esc(d.path)+'"><div>'+d.drives.map(drive=>btn('browse',esc(drive),'',drive)).join('')+'</div><div class="results">'+folders+'</div><div class="foot">'+btn('close',t('取消'))+btn('use',t('选择此目录'),'primary')+'</div>')
  $('#path').onkeydown=e=>{if(e.key==='Enter')attempt(()=>browse(e.target.value))}
}
function search(){
  popup(t('搜索对话'),'<input id="query" placeholder="'+t('搜索标题、工具或工作目录')+'"><div class="results"></div>')
  const update=()=>{
    const q=$('#query').value.toLowerCase()
    $('.results').innerHTML=all().filter(a=>[names[a.agent],taskTitle(a),a.cwd].join(' ').toLowerCase().includes(q)).map(row).join('')||badge(t('没有匹配的会话'))
  }
  $('#query').oninput=update
  $('#query').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('.results button')?.click()}
  update()
}
function settings(){
  const items=Object.entries(names).map(([k,n])=>'<div class="row">'+logo(k)+n+'<small>'+(data.agents[k]?t('已检测到'):t('未检测到'))+'</small></div>').join('')
  const selector='<label class="row">'+t('语言')+'<select id="language">'+Object.entries(languages).map(([code,name])=>'<option lang="'+code+'" value="'+code+'" '+(code===locale?'selected':'')+'>'+name+'</option>').join('')+'</select></label>'
  popup(t('设置'),selector+items+'<p>'+t('直接使用各 CLI 的本机登录、配置与权限。历史来自本机的会话文件，关闭浏览器不会结束任务。')+'</p>'+btn('refresh',icon('refresh-cw')+t('重新检测并刷新历史'),'row')+btn('theme',icon('moon')+t('切换明暗主题'),'row')+btn('shortcuts',icon('keyboard')+t('快捷键'),'row'))
  $('#language').onchange=e=>{
    locale=localStorage.language=e.target.value
    translatePage()
    connection($('#connection').classList.contains('on'))
    paint()
    fitInput()
    settings()
    $('#language').focus()
  }
}
function shortcuts(){return [
  ['new',t('新建任务'),'Alt N'],['search',t('搜索对话'),'Ctrl K'],['model',t('切换模型'),'Alt M'],['compact',t('压缩上下文（终端内）'),'Alt C'],
  ['effort',t('推理强度'),'Alt E'],['commands',t('快捷指令'),'Alt /'],['terminal',t('打开、恢复或聚焦终端'),'Alt T'],['folder',t('工作目录'),'Alt O'],['focus',t('聚焦输入框'),'Alt I'],
  ['sidebar',t('切换侧栏'),'Alt B'],['shortcuts',t('查看快捷键'),'Alt K'],['',t('发送 / 换行'),'Enter / Shift Enter'],['',t('切换工具（新任务）'),'Alt 1 / 2 / 3']
]}
function theme(dark){
  document.body.classList.toggle('dark',dark)
  localStorage.theme=dark?'dark':'light'
  $('#theme').innerHTML=icon(dark?'sun':'moon')
}
const templates=()=>({review:t('请审查当前工作目录中的代码变更，按严重程度列出潜在问题和改进建议。'),fix:t('请帮我定位并修复以下问题：')+'\n',explain:t('请阅读当前项目，介绍主要功能、目录结构、技术栈和本地运行步骤。')})
async function action(id,v,el){
  if(id!=='commands' && input.value==='/'){input.value='';fitInput()}
  menu.hidden=true
  if(templates()[id]){
    input.value+=templates()[id];fitInput();input.focus()
    return
  }
  switch(id){
    case 'sidebar':document.body.classList.toggle('collapsed');break
    case 'new':enter();input.value='';fitInput();break
    case 'agent':
      if(mode!=='home'||!names[v])return
      agent=localStorage.agent=v;choose(localStorage['model-'+v]||'')
      if(!data.agents[v])unavailable(v)
      break
    case 'folder':
      if(mode==='running')return popup(t('工作目录'),'<p>'+esc(workspace())+'</p>'+btn('here',t('在此新建任务'),'primary'))
      try{await browse()}catch{await browse(data.cwd)}
      break
    case 'here':cwd=localStorage.cwd=workspace();enter();break
    case 'browse':return browse(v)
    case 'use':{
      const dir=$('#path').value
      const chosen=dir===folderPath?dir:(await api('browse',{path:dir})).path
      if(mode==='reading')current={...current,cwd:chosen}
      else cwd=localStorage.cwd=chosen
      modal.close();paint();break
    }
    case 'terminal':case 'resume':
      if(mode==='running')term.focus()
      else await start()
      break
    case 'send':return submit()
    case 'model':return models()
    case 'choose':return choose(v)
    case 'custom':
      popup(t('自定义模型'),'<input id="custom" placeholder="'+t('输入 CLI 支持的模型 ID')+'" maxlength="128"><div class="foot">'+btn('apply',t('使用模型'),'primary')+'</div>')
      $('#custom').onkeydown=e=>{if(e.key==='Enter')attempt(()=>action('apply'))}
      break
    case 'apply':{
      const m=$('#custom').value.trim()
      if(!/^[\w][\w.:/\[\]-]{0,127}$/.test(m))return toast(t('请填写有效的模型 ID'))
      modal.close();choose(m);break
    }
    case 'commands':return commands()
    case 'compact':case 'status':case 'context':return slash(id)
    case 'key':
      term.focus()
      return send('key',{up:'\x1b[A',down:'\x1b[B',enter:'\r',esc:'\x1b'}[v])
    case 'interrupt':term.focus();return send('key','\x03')
    case 'stop':
      popup(t('结束当前终端？'),'<p>'+t('正在执行的任务会被中断，CLI 已保存的历史对话会保留。')+'</p><div class="foot">'+btn('close',t('取消'))+btn('kill',t('结束终端'),'danger')+'</div>');break
    case 'kill':modal.close();await api('stop',{id:key()});break
    case 'dismiss':await api('dismiss',{id:key()});enter();await sync(true);break
    case 'copy':await navigator.clipboard.writeText(messages[Number(v)].text);toast(t('已复制'));break
    case 'effort':effortInput.focus();break
    case 'historyView':
      historyView=localStorage.historyView=v
      sidebar()
      $('#lists [aria-pressed="true"]').focus({preventScroll:true})
      break
    case 'fold':
      if(foldedPaths.has(v))foldedPaths.delete(v)
      else foldedPaths.add(v)
      sidebar()
      Array.from(document.querySelectorAll('.path-heading')).find(b=>b.dataset.v===v)?.focus({preventScroll:true})
      break
    case 'filter':
      pop(el,[['',t('全部工具')],...Object.entries(names)].map(([k,n])=>btn('filterBy',(k?logo(k):icon('layers'))+n+(filter===k?'<div class="spacer"></div>'+icon('check'):''),'',k)).join(''));break
    case 'filterBy':filter=v;sidebar();break
    case 'open':enter(all().find(a=>a.id===v));break
    case 'settings':return settings()
    case 'refresh':await sync(true);settings();toast(t('已更新'));break
    case 'theme':theme(!document.body.classList.contains('dark'));break
    case 'shortcuts':popup(t('快捷键'),shortcuts().map(([,n,k])=>'<div class="row">'+n+hint(k)+'</div>').join(''));break
    case 'search':return search()
    case 'close':modal.close();break
    case 'focus':input.focus();break
  }
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-do]')
  if(el)attempt(()=>action(el.dataset.do,el.dataset.v,el))
  else if(!menu.contains(e.target))menu.hidden=true
  if(e.target===$('#shade'))document.body.classList.add('collapsed')
  if(e.target===modal){
    const r=modal.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()
  }
})
document.addEventListener('keydown',e=>{
  if(modal.open||e.isComposing)return
  if(!menu.hidden&&['ArrowDown','ArrowUp','Escape'].includes(e.key)){
    e.preventDefault()
    if(e.key==='Escape'){menu.hidden=true;if(input.value==='/')input.value='';input.focus();return}
    const items=[...menu.querySelectorAll('button')]
    const index=items.indexOf(document.activeElement)
    items[(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus()
    return
  }
  const code=e.code==='Slash'?'/':e.code.replace(/^(Key|Digit)/,'')
  const act=shortcuts().find(([,,k])=>k===(e.altKey?'Alt ':e.ctrlKey||e.metaKey?'Ctrl ':'')+code)
  if(act&&act[0]){e.preventDefault();attempt(()=>action(act[0]));return}
  if(e.altKey&&/^[123]$/.test(code)){e.preventDefault();attempt(()=>action('agent',Object.keys(names)[Number(code)-1]));return}
  if(e.target===input&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();attempt(submit);return}
  if(e.target===term&&live()){
    if((e.ctrlKey||e.metaKey)&&(e.key==='v'||e.key==='c'&&String(window.getSelection())))return
    const keys={Enter:'\r',ArrowUp:'\x1b[A',ArrowDown:'\x1b[B',ArrowRight:'\x1b[C',ArrowLeft:'\x1b[D',Escape:'\x1b',Backspace:'\x7f',Delete:'\x1b[3~',Home:'\x1b[H',End:'\x1b[F',Tab:e.shiftKey?'\x1b[Z':'\t',PageUp:'\x1b[5~',PageDown:'\x1b[6~'}
    const value=keys[e.key]||(e.key.length===1?(e.ctrlKey?String.fromCharCode(e.key.toUpperCase().charCodeAt(0)&31):e.key):'')
    if(value){e.preventDefault();attempt(()=>send('key',value))}
  }
})
term.onpaste=e=>{
  e.preventDefault()
  input.value+=e.clipboardData.getData('text');input.focus();fitInput()
}
input.oninput=()=>{fitInput();if(input.value==='/')commands();else menu.hidden=true}
window.onresize=()=>menu.hidden=true
for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
document.body.classList.toggle('collapsed',mobile.matches)
mobile.onchange=()=>document.body.classList.toggle('collapsed',mobile.matches)
theme(localStorage.theme==='dark')
attempt(async()=>{
  await sync(true)
  space.className='home'
  model=localStorage['model-'+agent]||''
  paint()
})
setInterval(()=>{if(!document.hidden)sync()},6500)

