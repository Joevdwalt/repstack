const $=s=>document.querySelector(s), main=$('#main'), modal=$('#modal')
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function nextSet(name,index,templateSet){
  const previous=last(name)
  const values=previous[index] ?? templateSet ?? previous.at(-1)
  return {kg:values?.kg ?? '',reps:values?.reps ?? '',done:false}
}
const exercise=name=>({name,sets:[nextSet(name,0)]})
const fresh=()=>({title:'Early Morning Workout',start:Date.now(),ex:[exercise('Ab Wheel')],rest:0})
const key='setbook.workouts.v1'
let state=JSON.parse(localStorage.getItem(key)||'null')||{logs:[]}
state.session ??= null
if(!state.manualStart){
  const session=state.session
  const first=session?.ex[0]
  const set=first?.sets[0]
  if(session?.title==='Early Morning Workout' && !session.rest && session.ex.length===1 &&
    first.name==='Ab Wheel' && first.sets.length===1 && !set.done && set.kg==='' && set.reps===''){
    state.session=null
  }
  state.manualStart=true
}
state.templates ??= []
state.timerSettings ??= {seconds:120,enabled:true,trigger:'exercise'}
localStorage.setItem(key,JSON.stringify(state))
const cloudSync=createCloudSync(()=>structuredClone(state), remote=>{
  state=remote
  localStorage.setItem(key,JSON.stringify(state))
  draw()
})
const save=()=>{
  const snapshot=JSON.stringify(state)
  if(snapshot===localStorage.getItem(key))return
  localStorage.setItem(key,snapshot)
  cloudSync.changed()
}
let page='workout'
const clock=v=>Math.floor(v/60)+':'+String(v%60).padStart(2,'0')
const date=v=>new Date(v).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
const all=s=>s.ex.flatMap(e=>e.sets)
const button=(act,label,cls='outline')=>`<button type="button" class="${cls}" data-act="${act}">${label}</button>`
function last(name){
  for(const log of state.logs){
    const exercise=log.ex.find(entry=>entry.name.toLowerCase()===name.toLowerCase())
    if(exercise)return exercise.sets
  }
  return []
}
function format(set){return Number(set.kg)?set.kg+' kg × '+set.reps:set.reps+' reps'}
function card(exercise,index){
  const prior=last(exercise.name)
  return `<article class="card exercise-card" data-ex="${index}">
    <div class="heading"><h3>${esc(exercise.name)}</h3>${button('remove','Remove','quiet')}</div>
    <ol class="set-list">${exercise.sets.map((set,i)=>{
      const name=esc(exercise.name)+' set '+(i+1)
      return `<li class="set-row" data-set="${i}">
        <div class="set-info"><strong>Set ${i+1}</strong><span class="muted">${prior[i]?'Previous · '+esc(format(prior[i])):'No previous set'}</span></div>
        <div class="set-fields">
          <label>Weight (kg)<input type="number" inputmode="decimal" min="0" step="any" data-field="kg" aria-label="${name} weight (kg)" value="${esc(set.kg)}" placeholder="–"${set.done?' disabled':''}></label>
          <label>Reps<input type="number" inputmode="numeric" min="1" step="1" data-field="reps" aria-label="${name} reps" value="${esc(set.reps)}" placeholder="–"${set.done?' disabled':''}></label>
          <button type="button" class="check" data-act="check" aria-label="Complete ${name}" aria-pressed="${set.done}"><span aria-hidden="true">✓</span></button>
        </div>
        <button type="button" class="quiet edit-set" data-act="edit-set" aria-label="Edit ${name}">Edit</button>
      </li>`
    }).join('')}</ol>
    ${button('set','+ Add set','outline add-set')}
  </article>`
}
function titleBlock(title,description=''){
  return `<section class="page-title"><h1>${esc(title)}</h1>${description?`<p>${description}</p>`:''}</section>`
}
function draw(){
  cancelRestMotion()
  const session=state.session
  for(const tab of ['workout','history','templates','settings']){
    const control=$(tab==='workout'?'#active':'#'+tab)
    if(page===tab)control.setAttribute('aria-current','page')
    else control.removeAttribute('aria-current')
  }
  if(page==='settings')return drawSettings()
  if(page==='templates')return drawTemplates()
  if(page==='history')return drawHistory()
  if(!session){
    const recent=state.logs[0]
    main.innerHTML=`<section class="hero"><div class="hero-content">
      <h1>Workout log</h1><p>Start a session to log your sets.</p>
      <div class="actions">${button('new','Start workout','solid')}${button('browse-templates','Choose template')}</div>
    </div></section>${recent?`<section class="card recent">
      <div><h2>Last workout</h2><p>${esc(recent.title)} · ${date(recent.start)}</p></div>
      ${button('view-history','View history')}</section>`:''}`
    return
  }
  main.innerHTML=`<section class="session-header">
    ${titleBlock(session.title,date(session.start)+' · <span id="elapsed"></span>')}
    <div class="completion"><div id="progress-ring" class="progress-ring" aria-hidden="true"><strong id="progress-count"></strong></div>
      <span id="progress-title">Completed sets</span><progress class="sr-only" id="set-progress" aria-labelledby="progress-title"></progress></div>
  </section>
  <div class="layout">
    <div class="rest-slot"><section class="card rest">
      <div><h2>Rest timer</h2><div id="timer" class="time" role="timer"></div></div>${button('timer','Start timer')}
    </section><span class="sr-only" id="rest-status" role="status"></span></div>
    <section class="exercise-list"><div class="heading"><h2>Exercises</h2>${button('exercise','+ Add exercise')}</div>
      ${session.ex.map(card).join('')||'<p class="muted">Add an exercise to log your sets.</p>'}
    </section>
    <section class="card summary">
      <h2>Session summary</h2><div class="stat">Exercises <strong>${session.ex.length}</strong></div>
      <div class="stat">Training volume <strong id="volume"></strong></div>
      ${button('finish','Finish workout','solid')}${button('save-template','Save as template')}
      <div class="actions">${button('rename','Rename workout','quiet')}${button('cancel','Cancel workout','quiet')}</div>
    </section>
  </div>`
  updateProgress()
  tick(false)
}
function drawHistory(){
  const active=state.session
  main.innerHTML=titleBlock('Workout history',state.logs.length+' saved sessions')+
    `<section class="card history"><div class="heading"><h2>Sessions</h2>
      ${button(active?'resume':'new',active?'Resume workout':'Start workout','solid')}</div>
      ${state.logs.map((log,index)=>`<details data-log="${index}">
        <summary>${esc(log.title)} <span class="muted">· ${date(log.start)}</span></summary>
        <p>${clock(Math.floor((log.end-log.start)/1000))} duration</p>
        ${log.ex.map(exercise=>`<p><strong>${esc(exercise.name)}</strong><br>${exercise.sets.map(set=>esc(format(set))).join(' &nbsp;·&nbsp; ')}</p>`).join('')}
        ${button('save-template','Save as template')}</details>`).join('')||'<p>Your finished workouts will appear here.</p>'}
    </section>`
}
function updateProgress(){
  const sets=all(state.session)
  const done=sets.filter(set=>set.done)
  const progress=$('#set-progress')
  progress.max=sets.length||1
  progress.value=done.length
  progress.setAttribute('aria-valuetext',done.length+' of '+sets.length+' sets')
  $('#progress-count').textContent=done.length+'/'+sets.length
  $('#progress-ring').style.setProperty('--completion',(done.length/progress.max*100)+'%')
  $('#volume').textContent=done.reduce((sum,set)=>sum+set.kg*set.reps,0).toLocaleString()+' kg'
}
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
const mobileLayout=window.matchMedia('(max-width: 800px)')
let restMotion

function cancelRestMotion(){
  restMotion?.cancel()
  restMotion=undefined
}

function moveRestPanel(rest,from,running){
  const to=rest.getBoundingClientRect()
  const viewport=window.visualViewport
  const top=viewport?.offsetTop??0
  const bottom=top+(viewport?.height??window.innerHeight)
  const visible=rect=>rect.top<bottom && rect.bottom>top
  if(!visible(to))return

  if(visible(from)){
    restMotion=rest.animate([
      {transform:'translate('+ (from.left-to.left) +'px, '+ (from.top-to.top) +'px)'},
      {transform:'translate(0, 0)'}
    ],{duration:240,easing:'cubic-bezier(.2,.75,.25,1)'})
  }else if(running){
    restMotion=rest.animate([
      {transform:'translateY(12px)',opacity:.7},
      {transform:'translateY(0)',opacity:1}
    ],{duration:180,easing:'ease-out'})
  }
}

function tick(announce=true){
  const session=state.session, elapsed=$('#elapsed')
  if(!session||!elapsed)return
  elapsed.textContent=clock(Math.max(0,Math.floor((Date.now()-session.start)/1000)))+' elapsed'
  const remaining=Math.max(0,Math.ceil((session.rest-Date.now())/1000))
  const rest=$('.rest'), running=remaining>0
  const changed=running!==rest.classList.contains('is-running')
  const from=changed && announce && mobileLayout.matches && !reduceMotion.matches &&
    typeof rest.animate==='function' ? rest.getBoundingClientRect() : null

  if(changed){
    cancelRestMotion()
    rest.classList.toggle('is-running',running)
    if(announce){
      $('#rest-status').textContent=running?'Rest timer started':session.rest?'Rest complete':'Rest skipped'
    }
  }
  $('#timer').textContent=clock(remaining||(session.rest?0:state.timerSettings.seconds))
  const timerButton=$('[data-act="timer"]'), label=running?'Skip rest':'Start timer'
  if(timerButton.textContent!==label)timerButton.textContent=label
  if(from)moveRestPanel(rest,from,running)
}

function dialog(html){
  const content=$('#content')
  content.innerHTML=html
  content.querySelector('h2').id='modal-title'
  modal.showModal()
}
function commit(){save();draw()}
function redrawExercise(index,focusSet){
  save()
  $('[data-ex="'+index+'"]').outerHTML=card(state.session.ex[index],index)
  updateProgress()
  const panel=$('[data-ex="'+index+'"]')
  const target=panel.querySelector('[data-set="'+focusSet+'"] [data-act="edit-set"]')||
    panel.querySelector('[data-act="set"]')
  target.focus({preventScroll:true})
}
$('#active').onclick=()=>{page='workout';draw()};$('#history').onclick=()=>{page='history';draw()}
document.addEventListener('input',ev=>{const t=ev.target;if(t.dataset.field){state.session.ex[t.closest('[data-ex]').dataset.ex].sets[t.closest('[data-set]').dataset.set][t.dataset.field]=t.value;save()}})
const names=['Ab Wheel','Bench Press','Squat','Deadlift','Lat Pulldown','Shoulder Press','Seated Row','Biceps Curl']
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,s=state.session,i=Number(b.closest('[data-ex]')?.dataset.ex),e=s?.ex[i]
if(a==='save-template'){
  const record=b.closest('[data-log]')
  promptTemplate(record ? state.logs[Number(record.dataset.log)] : s)
  return
}
if(a==='use-template'){
  const routine=state.templates[Number(b.closest('[data-template]').dataset.template)]
  const start=()=>{
    state.session={title:routine.title,start:Date.now(),rest:0,ex:routine.ex.map(e=>({name:e.name,sets:e.sets.map((t,index)=>nextSet(e.name,index,t))}))}
    page='workout'
    commit()
  }
  if(s){
    dialog('<h2>Replace active workout?</h2><p>Starting this template will discard your current session.</p><button class="outline" id="keep">Keep workout</button> <button class="solid" id="replace">Start template</button>')
    $('#keep').onclick=()=>modal.close()
    $('#replace').onclick=()=>{modal.close();start()}
  }else start()
  return
}
if(a==='browse-templates')page='templates'
if(a==='view-history')page='history'
if(a==='new' && !s){state.session=fresh();page='workout'}
if(a==='resume')page='workout'
if(a==='edit-set'){
  const index=Number(b.closest('[data-set]').dataset.set), set=e.sets[index]
  dialog('<h2>Edit set '+(index+1)+'</h2><p>'+esc(e.name)+'</p><form id="edit-reps"><label>Reps<input type="number" inputmode="numeric" min="1" step="1" '+(set.done?'required ':'')+'value="'+esc(set.reps)+'"></label><div class="row"><button type="button" id="remove-set" class="outline">Remove set</button><button class="solid">Save reps</button></div></form>')
  $('#edit-reps').onsubmit=event=>{
    event.preventDefault()
    set.reps=event.target.querySelector('input').value
    modal.close()
    redrawExercise(i,index)
  }
  $('#remove-set').onclick=()=>{
    e.sets.splice(index,1)
    modal.close()
    redrawExercise(i,Math.min(index,e.sets.length-1))
  }
  return
}
if(a==='set'){
  e.sets.push(nextSet(e.name,e.sets.length))
  redrawExercise(i,-1)
  return
}
if(a==='check'){const r=b.closest('[data-set]'),t=e.sets[r.dataset.set];if(!t.done){for(const el of r.querySelectorAll('input')){if(!el.checkValidity()||(el.dataset.field==='reps'&&!el.value)){el.focus();el.setCustomValidity('Enter a valid '+(el.dataset.field==='reps'?'rep count':'weight')+'.');el.reportValidity();el.setCustomValidity('');return}}}
t.done=!t.done
if(t.done && state.timerSettings.enabled && (state.timerSettings.trigger==='set' || e.sets.every(set=>set.done))){
  s.rest=Date.now()+state.timerSettings.seconds*1000
}
b.setAttribute('aria-pressed',t.done)
if(t.done && !reduceMotion.matches){
  r.classList.add('just-completed')
}else{
  r.classList.remove('just-completed')
}
for(const field of r.querySelectorAll('input'))field.disabled=t.done
save()
updateProgress()
tick()
return
}
if(a==='timer'){
  s.rest=s.rest>Date.now()?0:Date.now()+state.timerSettings.seconds*1000
  save()
  tick()
  return
}
if(a==='exercise'||a==='rename'){dialog('<h2>'+(a==='exercise'?'Add exercise':'Rename workout')+'</h2><form id="entry"><input required maxlength="80" aria-label="Name" placeholder="Exercise name" value="'+(a==='rename'?esc(s.title):'')+'">'+(a==='exercise'?'<div class="choices">'+names.map(n=>'<button type="button" data-name="'+n+'">'+n+'</button>').join('')+'</div>':'')+'<button class="solid">'+(a==='exercise'?'Add exercise':'Save name')+'</button></form>');const form=$('#entry');form.onclick=event=>{if(event.target.dataset.name){form.querySelector('input').value=event.target.dataset.name;form.requestSubmit()}};form.onsubmit=event=>{event.preventDefault();const n=form.querySelector('input').value.trim();if(!n)return;if(a==='exercise')s.ex.push(exercise(n));else s.title=n;modal.close();commit()};form.querySelector('input').focus();return}
if(['cancel','finish','remove'].includes(a)){const count=all(s).filter(t=>t.done).length;if(a==='finish'&&!count){dialog('<h2>No completed sets yet</h2><p>Enter your reps and tick a set to save it in your workout.</p>');return}dialog('<h2>'+({finish:'Finish workout?',cancel:'Cancel workout?',remove:'Remove exercise?'})[a]+'</h2><p>'+({finish:'Save '+count+' completed set'+(count===1?'':'s')+' to your history. Unchecked sets are left out.',cancel:'Discard this session and its sets?',remove:'Remove '+esc(e?.name||'')+' and its sets from this session?'})[a]+'</p><button id="confirm" class="solid">'+({finish:'Save workout',cancel:'Discard session',remove:'Remove exercise'})[a]+'</button>');$('#confirm').onclick=()=>{if(a==='remove')s.ex.splice(i,1);else{if(a==='finish')state.logs.unshift({...s,end:Date.now(),ex:s.ex.map(x=>({...x,sets:x.sets.filter(t=>t.done)})).filter(x=>x.sets.length)});state.session=null;page='history'}modal.close();commit()};return}
commit()})
function copyRoutine(record){
  return record.ex.map(exercise=>({
    name:exercise.name,
    sets:exercise.sets.map(set=>({kg:set.kg,reps:set.reps,done:false}))
  }))
}
function promptTemplate(record){
  if(!record.ex.length){dialog('<h2>Add an exercise first</h2>');return}
  dialog('<h2>Save as template</h2><form id="template-form"><label>Template name<input required maxlength="80" value="'+esc(record.title)+'"></label><button class="solid">Save template</button></form>')
  const form=$('#template-form'), input=form.querySelector('input')
  input.focus()
  input.select()
  form.onsubmit=event=>{
    event.preventDefault()
    const title=input.value.trim()
    if(!title){input.focus();return}
    state.templates.unshift({title,ex:copyRoutine(record)})
    modal.close()
    page='templates'
    commit()
  }
}
function drawTemplates(){
  main.innerHTML=titleBlock('Workout templates')+'<section class="template-list">'+
    (state.templates.length?state.templates.map((routine,index)=>
      '<article class="card" data-template="'+index+'"><h2>'+esc(routine.title)+'</h2><ul>'+
      routine.ex.map(ex=>'<li>'+esc(ex.name)+' · '+ex.sets.length+' sets</li>').join('')+
      '</ul>'+button('use-template','Start workout','solid')+'</article>'
    ).join(''):'<div class="card"><h2>No templates yet</h2><p>Choose “Save as template” in your active workout or open a finished workout in History.</p></div>')+'</section>'
}
function drawSettings(){
  const prefs=state.timerSettings
  main.innerHTML=titleBlock('Settings')+'<form id="timer-settings" class="card prefs"><h2>Rest timer</h2><label>Default duration (seconds)<input name="seconds" required type="number" min="1" step="1" inputmode="numeric" value="'+prefs.seconds+'"></label><label class="switch"><input name="enabled" type="checkbox" '+(prefs.enabled?'checked':'')+'> Start rest automatically</label><label>Start the timer after<select name="trigger"><option value="exercise">All sets of an exercise</option><option value="set">Each completed set</option></select></label><button class="solid">Save settings</button> <span role="status" id="saved"></span></form>'
  main.insertAdjacentHTML('beforeend','<section id="cloud-sync" class="card prefs"></section>')
  cloudSync.render()
  const form=$('#timer-settings'), fields=form.elements
  fields.trigger.value=prefs.trigger
  fields.trigger.disabled=!prefs.enabled
  form.oninput=()=>{fields.trigger.disabled=!fields.enabled.checked;$('#saved').textContent=''}
  form.onsubmit=event=>{
    event.preventDefault()
    const seconds=fields.seconds.valueAsNumber
    if(!Number.isSafeInteger(seconds)||seconds<1)return
    state.timerSettings={seconds,enabled:fields.enabled.checked,trigger:fields.trigger.value}
    save()
    $('#saved').textContent='Settings saved'
  }
}
$('#settings').onclick=()=>{page='settings';draw()}
document.querySelector('.dock').addEventListener('click',()=>window.scrollTo(0,0))
$('#templates').onclick=()=>{page='templates';draw()}
function clearSetHighlight(event){
  if(event.animationName==='set-confirmed')event.target.classList.remove('just-completed')
}
main.addEventListener('animationend',clearSetHighlight)
main.addEventListener('animationcancel',clearSetHighlight)
reduceMotion.addEventListener('change',cancelRestMotion)
window.addEventListener('resize',cancelRestMotion)

const viewport=window.visualViewport
function positionMobileControls(){
  const editing=document.activeElement.matches('input, textarea')
  const inset=editing&&viewport.scale===1 ? Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop) : 0
  document.documentElement.style.setProperty('--keyboard-inset',inset+'px')
}
if(viewport){
  viewport.addEventListener('resize',()=>{
    cancelRestMotion()
    positionMobileControls()
  })
  viewport.addEventListener('scroll',positionMobileControls)
  document.addEventListener('focusin',positionMobileControls)
  document.addEventListener('focusout',()=>requestAnimationFrame(positionMobileControls))
}
draw();setInterval(()=>tick(),1000);cloudSync.sync()
