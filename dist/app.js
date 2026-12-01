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
const art='<div class="art" aria-hidden="true">'+[1,2,3,4,5,6].map(i=>'<i class="plate p'+i+'"></i>').join('')+'</div>'
const button=(act,label,cls='outline')=>'<button class="'+cls+'" data-act="'+act+'">'+label+'</button>'
function last(name){for(const log of state.logs){const e=log.ex.find(x=>x.name.toLowerCase()===name.toLowerCase());if(e)return e.sets}return []}
function format(t){return (Number(t.kg)?t.kg+' kg × ':'')+t.reps+(Number(t.kg)?'':' reps')}
function card(e,i){const prior=last(e.name)
return '<article class="card" data-ex="'+i+'"><div class="row"><div class="exercise-title"><span class="symbol" aria-hidden="true">◎</span><h3>'+esc(e.name)+'</h3></div>'+button('remove','Remove','quiet tiny')+'</div><table class="tbl"><thead><tr><th>Set</th><th>Previous</th><th>+kg</th><th>Reps</th><th>Done</th><th>Edit</th></tr></thead><tbody>'+e.sets.map((t,j)=>'<tr data-set="'+j+'"><td>'+ (j+1)+'</td><td class="prev">'+(prior[j]?esc(format(prior[j])):'—')+'</td>'+['kg','reps'].map(f=>'<td><input type="number" inputmode="'+(f==='kg'?'decimal':'numeric')+'" min="'+(f==='kg'?0:1)+'" step="'+(f==='kg'?'any':'1')+'" data-field="'+f+'" aria-label="'+esc(e.name)+' set '+(j+1)+' '+f+'" placeholder="–" value="'+esc(t[f])+'" '+(t.done?'disabled':'')+'></td>').join('')+'<td><button aria-label="Toggle set '+(j+1)+' completion" aria-pressed="'+t.done+'" class="check '+(t.done?'yes':'')+'" data-act="check">✓</button></td><td><button class="edit-set" data-act="edit-set" aria-label="Edit set '+(j+1)+'">Edit</button></td></tr>').join('')+'</tbody></table>'+button('set','+ Add set','wide')+'</article>'}
function draw(){const s=state.session, history=page==='history'
for(const tab of ['workout','history','templates','settings']){
  const control=$(tab==='workout'?'#active':'#'+tab)
  control.classList.toggle('on',page===tab)
  if(page===tab)control.setAttribute('aria-current','page')
  else control.removeAttribute('aria-current')
}
if(page==='settings'){drawSettings();return}
if(page==='templates'){drawTemplates();return}
const title=history?'Workout history':s?s.title:'Workout log'
main.innerHTML='<section class="hero"><span class="kicker">'+(history?'Training archive':s?'● Session in progress':'Training journal')+'</span><h1>'+esc(title)+'</h1><span class="meta">'+(history?state.logs.length+' saved sessions':s?date(s.start)+' &nbsp;·&nbsp; <span id="elapsed"></span>':'Start a session to log your sets.')+'</span>'+art+'</section>'
if(!history && !s){
  main.innerHTML+='<section class="card hist"><div class="heading"><h2>Quick start</h2></div>'+button('new','Start workout','solid')+' '+button('browse-templates','Choose template')+'</section>'
  return
}
if(history){main.innerHTML+='<section class="card hist"><div class="heading"><h2>Sessions</h2>'+button(s?'resume':'new',s?'Resume workout':'Start workout','solid')+'</div>'+(state.logs.length?state.logs.map((l,index)=>'<details data-log="'+index+'"><summary>'+esc(l.title)+' · '+date(l.start)+'</summary><p>'+clock(Math.floor((l.end-l.start)/1000))+' duration</p>'+l.ex.map(e=>'<p><b>'+esc(e.name)+'</b><br>'+e.sets.map(t=>esc(format(t))).join(' &nbsp;·&nbsp; ')+'</p>').join('')+button('save-template','Save as template')+'</details>').join(''):'<p>Your finished workouts will appear here.</p>')+'</section>';return}
const sets=all(s),done=sets.filter(t=>t.done)
main.innerHTML+='<div class="layout"><section><div class="heading"><h2>Exercises</h2>'+button('exercise','+ Add exercise','add')+'</div>'+s.ex.map(card).join('')+'</section><aside><section class="card rest"><div class="row"><span class="mini">◴ &nbsp; Rest timer</span><span class="mini">'+clock(state.timerSettings.seconds)+'</span></div><div id="timer" class="time"></div>'+button('timer','Start timer','wide')+'</section><section class="card summary"><div class="row"><h3>Session summary</h3></div><div class="stat">Exercises <b>'+s.ex.length+'</b></div><div class="stat">Completed sets <b>'+done.length+' / '+sets.length+'</b></div><div class="stat">Volume <b>'+done.reduce((a,t)=>a+t.kg*t.reps,0).toLocaleString()+' kg</b></div>'+button('finish','Finish workout','solid')+button('save-template','Save as template','outline save-template')+'</section><div class="row">'+button('rename','Rename workout','quiet')+button('cancel','Cancel workout','quiet')+'</div></aside></div>';tick()}
function tick(){const s=state.session;if(!s||!$('#elapsed'))return;$('#elapsed').textContent=clock(Math.max(0,Math.floor((Date.now()-s.start)/1000)))+' elapsed';const rem=Math.max(0,Math.ceil((s.rest-Date.now())/1000));$('#timer').textContent=clock(rem|| (s.rest?0:state.timerSettings.seconds));$('[data-act="timer"]').textContent=rem?'Skip rest':'Start timer'}
function dialog(html){$('#content').innerHTML=html;modal.showModal()}
function commit(){save();draw()}
$('#active').onclick=()=>{page='workout';draw()};$('#history').onclick=()=>{page='history';draw()}
document.addEventListener('input',ev=>{const t=ev.target;if(t.dataset.field){state.session.ex[t.closest('[data-ex]').dataset.ex].sets[t.closest('tr').dataset.set][t.dataset.field]=t.value;save()}})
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
if(a==='new' && !s){state.session=fresh();page='workout'}
if(a==='resume')page='workout'
if(a==='edit-set'){
  const index=Number(b.closest('tr').dataset.set), set=e.sets[index]
  dialog('<h2>Edit set '+(index+1)+'</h2><p>'+esc(e.name)+'</p><form id="edit-reps"><label>Reps<input type="number" inputmode="numeric" min="1" step="1" '+(set.done?'required ':'')+'value="'+esc(set.reps)+'"></label><div class="row"><button type="button" id="remove-set" class="outline">Remove set</button><button class="solid">Save reps</button></div></form>')
  $('#edit-reps').onsubmit=event=>{
    event.preventDefault()
    set.reps=event.target.querySelector('input').value
    modal.close()
    commit()
  }
  $('#remove-set').onclick=()=>{
    e.sets.splice(index,1)
    modal.close()
    commit()
  }
  return
}
if(a==='set')e.sets.push(nextSet(e.name,e.sets.length))
if(a==='check'){const r=b.closest('tr'),t=e.sets[r.dataset.set];if(!t.done){for(const el of r.querySelectorAll('input')){if(!el.checkValidity()||(el.dataset.field==='reps'&&!el.value)){el.focus();el.setCustomValidity('Enter a valid '+(el.dataset.field==='reps'?'rep count':'weight')+'.');el.reportValidity();el.setCustomValidity('');return}}}
t.done=!t.done
if(t.done && state.timerSettings.enabled && (state.timerSettings.trigger==='set' || e.sets.every(set=>set.done))){
  s.rest=Date.now()+state.timerSettings.seconds*1000
}}
if(a==='timer')s.rest=s.rest>Date.now()?0:Date.now()+state.timerSettings.seconds*1000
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
  main.innerHTML='<section class="hero"><h1>Workout templates</h1>'+art+'</section><section class="hist">'+
    (state.templates.length?state.templates.map((routine,index)=>
      '<article class="card" data-template="'+index+'"><h2>'+esc(routine.title)+'</h2><ul>'+
      routine.ex.map(ex=>'<li>'+esc(ex.name)+' · '+ex.sets.length+' sets</li>').join('')+
      '</ul>'+button('use-template','Start workout','solid')+'</article>'
    ).join(''):'<div class="card"><h2>No templates yet</h2><p>Choose “Save as template” in your active workout or open a finished workout in History.</p></div>')+'</section>'
}
function drawSettings(){
  const prefs=state.timerSettings
  main.innerHTML='<section class="hero"><h1>Settings</h1>'+art+'</section><form id="timer-settings" class="card prefs"><h2>Rest timer</h2><label>Default duration (seconds)<input name="seconds" required type="number" min="1" step="1" inputmode="numeric" value="'+prefs.seconds+'"></label><label class="switch"><input name="enabled" type="checkbox" '+(prefs.enabled?'checked':'')+'> Start rest automatically</label><label>Start the timer after<select name="trigger"><option value="exercise">All sets of an exercise</option><option value="set">Each completed set</option></select></label><button class="solid">Save settings</button> <span role="status" id="saved"></span></form>'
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
draw();setInterval(tick,1000);cloudSync.sync()
