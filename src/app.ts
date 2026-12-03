import { createCloudSync } from './cloud-sync/cloud-sync.js'
import { requireAccount, type User } from './auth/auth.js'
import { requireElement } from './shared/elements.js'
import { loadWorkout } from './shared/workout-storage.js'
import { moveControls, moveItem } from './workout/reorder.js'
import { createCollapsibleMotion } from './workout/collapsible.js'
import { createRestTimer, REST_CLOCK } from './rest-timer/rest-timer.js'
import { startTopography } from './background/topography.js'
import { isTimerTrigger, type Exercise, type Routine, type Session, type WorkoutSet, type WorkoutSnapshot } from './shared/workouts.js'

const main=requireElement('#main',HTMLElement)
// A decorative background must never prevent signing in or logging a workout.
try { startTopography() } catch (error) { console.warn('Background unavailable',error) }
void requireAccount((user,importLocal)=>{
  const storageKey='setbook.workouts.account.'+user.id
  if(importLocal && localStorage.getItem(storageKey)===null){
    const previous=loadWorkout(localStorage)
    if(!previous){
      main.innerHTML='<section class="card" role="alert"><h1>Could not load workouts</h1><p>Your saved workout data is still on this device. Reload to continue without importing it.</p></section>'
      return
    }
    localStorage.setItem(storageKey,JSON.stringify(previous))
  }
  const savedWorkout=loadWorkout(localStorage,storageKey)
  if(savedWorkout) startApp(savedWorkout,user,storageKey)
  else main.innerHTML='<section class="card" role="alert"><h1>Could not load workouts</h1><p>Your saved workout data is still on this device.</p></section>'
})

function startApp(state: WorkoutSnapshot,user: User,storageKey: string){
  const revealedExercises=new WeakSet<Exercise>()
  const $=(selector: string)=>requireElement(selector,HTMLElement)
  const modal=requireElement('#modal',HTMLDialogElement)
  const esc=(v: unknown)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] ?? c))
  function nextSet(name: string,index: number,templateSet?: WorkoutSet): WorkoutSet{
    const previous=last(name)
    const values=previous[index] ?? templateSet ?? previous.at(-1)
    return {kg:values?.kg ?? '',reps:values?.reps ?? '',done:false}
  }
  const exercise=(name: string): Exercise=>({name,sets:[nextSet(name,0)]})
  const fresh=(): Session=>({title:'Early Morning Workout',start:Date.now(),ex:[],rest:0})
  const cloudSync=createCloudSync(user,()=>structuredClone(state), remote=>{
    localStorage.setItem(storageKey,JSON.stringify(remote))
    state=remote
    draw()
  })
  const save=()=>{
    const snapshot=JSON.stringify(state)
    if(snapshot===localStorage.getItem(storageKey))return
    localStorage.setItem(storageKey,snapshot)
    cloudSync.changed()
  }
  let page='workout'
  const clock=(v: number)=>Math.floor(v/60)+':'+String(v%60).padStart(2,'0')
  const date=(v: number)=>new Date(v).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
  const all=(s: Routine)=>s.ex.flatMap(e=>e.sets)
  const button=(act: string,label: string,cls='outline')=>`<button type="button" class="${cls}" data-act="${act}">${label}</button>`
  function last(name: string): WorkoutSet[]{
    for(const log of state.logs){
      const exercise=log.ex.find(entry=>entry.name.toLowerCase()===name.toLowerCase())
      if(exercise)return exercise.sets
    }
    return []
  }
  function format(set: WorkoutSet){return Number(set.kg)?set.kg+' kg × '+set.reps:set.reps+' reps'}
  function card(exercise: Exercise,index: number){
    const prior=last(exercise.name)
    return `<article class="card exercise-card" data-ex="${index}">
      <div class="heading"><h3><button type="button" class="exercise-toggle" data-act="toggle-exercise" aria-expanded="${!exercise.collapsed}" aria-controls="exercise-sets-${index}" aria-label="${exercise.collapsed?'Expand':'Collapse'} ${esc(exercise.name)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg><span class="exercise-label"><span>${esc(exercise.name)}</span><span class="exercise-overview"${exercise.collapsed?'':' hidden'}>${exercise.sets.filter(set=>set.done).length} of ${exercise.sets.length} sets completed</span></span></button></h3>
        <details class="action-menu exercise-options"><summary aria-label="Actions for ${esc(exercise.name)}" title="Exercise actions"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg></summary><div class="action-menu-panel exercise-actions">${moveControls('exercise',index,state.session?.ex.length ?? 0)}<button type="button" class="exercise-remove" data-act="remove" aria-label="Remove ${esc(exercise.name)}" title="Remove exercise"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/></svg></button></div></details>
      </div>
      <div id="exercise-sets-${index}" class="exercise-details" data-state="${exercise.collapsed?'closed':'open'}"${exercise.collapsed?' hidden inert':''}>
      <ol class="set-list">${exercise.sets.map((set,i)=>{
        const name=esc(exercise.name)+' set '+(i+1)
        return `<li class="set-row" data-set="${i}">
          <div class="set-info"><strong>Set ${i+1}</strong><span class="muted">${prior[i]?'Previous · '+esc(format(prior[i])):'No previous set'}</span></div>
          <div class="set-fields">
            <label>Weight (kg)<input type="number" inputmode="decimal" min="0" step="any" data-field="kg" aria-label="${name} weight (kg)" value="${esc(set.kg)}" placeholder="–"${set.done?' disabled':''}></label>
            <label>Reps<input type="number" inputmode="numeric" min="1" step="1" data-field="reps" aria-label="${name} reps" value="${esc(set.reps)}" placeholder="–"${set.done?' disabled':''}></label>
            <button type="button" class="check" data-act="check" aria-label="Complete ${name}" aria-pressed="${set.done}"><span aria-hidden="true">✓</span></button>
          </div>
          <div class="set-actions">${moveControls('set',i,exercise.sets.length)}<button type="button" class="quiet edit-set" data-act="edit-set" aria-label="Edit ${name}">Edit</button></div>
        </li>`
      }).join('')}</ol>
      ${button('set','+ Add set','outline add-set')}
      </div>
    </article>`
  }
  function titleBlock(title: string,description=''){
    return `<section class="page-title"><h1>${esc(title)}</h1>${description?`<p>${description}</p>`:''}</section>`
  }
  function setExerciseCollapsed(entry: Exercise,index: number,collapsed: boolean){
    entry.collapsed=collapsed
    const panel=$('[data-ex="'+index+'"]')
    const toggle=requireElement('[data-act="toggle-exercise"]',HTMLButtonElement,panel)
    collapsibleMotion.setOpen(requireElement('#exercise-sets-'+index,HTMLElement,panel),!collapsed,toggle)
    const overview=requireElement('.exercise-overview',HTMLElement,panel)
    overview.textContent=entry.sets.filter(set=>set.done).length+' of '+entry.sets.length+' sets completed'
    collapsibleMotion.setOpen(overview,collapsed)
    toggle.setAttribute('aria-expanded',String(!collapsed))
    toggle.setAttribute('aria-label',(collapsed?'Expand ':'Collapse ')+entry.name)
  }
  function draw(){
    restTimer.refresh()
    collapsibleMotion.finishAll()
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
      <div class="session-actions">
        ${button('finish','Finish workout','solid')}
        ${REST_CLOCK}
        <details class="action-menu workout-options"><summary class="outline">More<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><div class="action-menu-panel">${button('save-template','Save as template')}${button('rename','Rename workout','quiet')}${button('cancel','Cancel workout','quiet')}</div></details>
      </div>
    </section>
    <div class="layout">
      <section class="exercise-list" aria-label="Workout exercises"><div class="exercise-toolbar">
        ${session.ex.length?`<div class="exercise-group-controls">
          <button type="button" class="quiet exercise-group-button" data-act="expand-all" title="Expand all exercises"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m8 7 4-4 4 4M12 3v6M4 12h16m-12 5 4 4 4-4M12 15v6"/></svg><span>Expand all</span></button>
          <button type="button" class="quiet exercise-group-button" data-act="collapse-all" title="Collapse all exercises"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m8 4 4 4 4-4M12 2v6M4 12h16m-12 8 4-4 4 4M12 16v6"/></svg><span>Collapse all</span></button>
        </div>`:''}
        <div class="exercise-add-top">${button('exercise','+ Add exercise')}</div>
        </div>
        ${session.ex.map(card).join('')||'<p class="muted">Add an exercise to log your sets.</p>'}
        <div class="mobile-workout-actions">${button('exercise','+ Add exercise','solid')}</div>
      </section>
    </div>`
    session.ex.forEach((entry,index)=>{
      if(!entry.collapsed && !revealedExercises.has(entry)){
        const panel=$('[data-ex="'+index+'"]')
        collapsibleMotion.reveal(requireElement('#exercise-sets-'+index,HTMLElement,panel),requireElement('[data-act="toggle-exercise"]',HTMLButtonElement,panel))
      }
      revealedExercises.add(entry)
    })
    updateProgress()
    tick()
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
    if(!state.session)return
    const sets=all(state.session)
    const done=sets.filter(set=>set.done)
    const progress=requireElement('#set-progress',HTMLProgressElement)
    progress.max=sets.length||1
    progress.value=done.length
    progress.setAttribute('aria-valuetext',done.length+' of '+sets.length+' sets')
    $('#progress-count').textContent=done.length+'/'+sets.length
    $('#progress-ring').style.setProperty('--completion',(done.length/progress.max*100)+'%')
  }
  const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
  const collapsibleMotion=createCollapsibleMotion(reduceMotion)
  const restTimer=createRestTimer({
    getSession:()=>state.session,
    getDuration:()=>state.timerSettings.seconds,
    setDuration:seconds=>{state.timerSettings.seconds=seconds},
    save,
  })

  function tick(){
    restTimer.refresh()
    const session=state.session, elapsed=document.querySelector('#elapsed')
    if(!session||!elapsed)return
    elapsed.textContent=clock(Math.max(0,Math.floor((Date.now()-session.start)/1000)))+' elapsed'
  }

  function dialog(html: string){
    const content=$('#content')
    content.innerHTML=html
    requireElement('h2',HTMLHeadingElement,content).id='modal-title'
    modal.showModal()
  }
  function commit(){save();draw()}
  function redrawExercise(index: number,exercise: Exercise,focusSet: number,focusAction='edit-set'){
    collapsibleMotion.finishAll()
    save()
    $('[data-ex="'+index+'"]').outerHTML=card(exercise,index)
    updateProgress()
    const panel=$('[data-ex="'+index+'"]')
    const row=panel.querySelector('[data-set="'+focusSet+'"]')
    const target=row?.querySelector<HTMLButtonElement>('[data-act="'+focusAction+'"]:not(:disabled)') ??
      row?.querySelector<HTMLButtonElement>('.reorder-button:not(:disabled), [data-act="edit-set"]') ??
      requireElement('[data-act="set"]',HTMLButtonElement,panel)
    target.focus({preventScroll:true})
  }
  $('#active').onclick=()=>{page='workout';draw()};$('#history').onclick=()=>{page='history';draw()}
  document.addEventListener('input',event=>{
    const input=event.target
    if(!(input instanceof HTMLInputElement))return
    const field=input.dataset.field
    if(field!=='kg' && field!=='reps')return
    const set=state.session?.ex[closestIndex(input,'ex')]?.sets[closestIndex(input,'set')]
    if(!set)return
    set[field]=input.value
    save()
  })
  const names=['Ab Wheel','Bench Press','Squat','Deadlift','Lat Pulldown','Shoulder Press','Seated Row','Biceps Curl']

  function closestIndex(element: Element,key: 'ex' | 'set' | 'log' | 'template'){
    return Number(element.closest<HTMLElement>('[data-'+key+']')?.dataset[key])
  }

  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return
    const menu=main.querySelector<HTMLDetailsElement>('.action-menu[open]')
    if(!menu)return
    event.preventDefault()
    menu.open=false
    requireElement('summary',HTMLElement,menu).focus({preventScroll:true})
  })
  document.addEventListener('toggle',event=>{
    const menu=event.target
    if(!(menu instanceof HTMLDetailsElement) || !menu.matches('.action-menu') || !menu.open || !main.contains(menu))return
    main.querySelectorAll<HTMLDetailsElement>('.action-menu[open]').forEach(other=>{
      if(other!==menu)other.open=false
    })
    requireElement('.action-menu-panel',HTMLElement,menu).scrollIntoView({block:'nearest'})
  },true)

  document.addEventListener('click',event=>{
    if(!(event.target instanceof Element))return
    const currentMenu=event.target.closest<HTMLDetailsElement>('.action-menu')
    main.querySelectorAll<HTMLDetailsElement>('.action-menu[open]').forEach(menu=>{
      if(menu!==currentMenu)menu.open=false
    })
    const control=event.target.closest<HTMLElement>('[data-act]')
    if(!control)return
    if(currentMenu)currentMenu.open=false
    restTimer.enableSound()
    const action=control.dataset.act
    const session=state.session

    if(action==='save-template'){
      const record=control.closest('[data-log]') ? state.logs[closestIndex(control,'log')] : session
      if(record)promptTemplate(record)
      return
    }
    if(action==='delete-template'){
      const routine=state.templates[closestIndex(control,'template')]
      if(!routine)return
      dialog('<h2>Delete template?</h2><p>Delete “'+esc(routine.title)+'” from your saved templates?</p><div class="actions"><button type="button" class="outline" id="keep-template">Cancel</button><button type="button" class="solid" id="delete-template">Delete template</button></div>')
      $('#keep-template').onclick=()=>modal.close()
      $('#keep-template').focus()
      $('#delete-template').onclick=()=>{
        const index=state.templates.indexOf(routine)
        if(index!==-1)state.templates.splice(index,1)
        modal.close()
        page='templates'
        commit()
      }
      return
    }
    if(action==='use-template'){
      const routine=state.templates[closestIndex(control,'template')]
      if(!routine)return
      const start=()=>{
        state.session={title:routine.title,start:Date.now(),rest:0,ex:routine.ex.map(e=>({
          name:e.name,sets:e.sets.map((set,index)=>nextSet(e.name,index,set))
        }))}
        page='workout'
        commit()
      }
      if(session){
        dialog('<h2>Replace active workout?</h2><p>Starting this template will discard your current session.</p><button class="outline" id="keep">Keep workout</button> <button class="solid" id="replace">Start template</button>')
        $('#keep').onclick=()=>modal.close()
        $('#replace').onclick=()=>{modal.close();start()}
      }else start()
      return
    }
    if(action==='browse-templates')page='templates'
    if(action==='view-history')page='history'
    if(action==='new' && !session){state.session=fresh();page='workout'}
    if(action==='resume')page='workout'
    if(!session){commit();return}

    if(action==='expand-all' || action==='collapse-all'){
      session.ex.forEach((entry,index)=>setExerciseCollapsed(entry,index,action==='collapse-all'))
      save()
      return
    }
    if(action==='rest-open'){
      restTimer.open()
      return
    }

    const exerciseIndex=closestIndex(control,'ex')
    const entry=session.ex[exerciseIndex]
    if(action==='toggle-exercise' && entry){
      setExerciseCollapsed(entry,exerciseIndex,!entry.collapsed)
      save()
      return
    }
    if((action==='exercise-up' || action==='exercise-down') && entry){
      const direction=action==='exercise-up'?-1:1
      if(!moveItem(session.ex,exerciseIndex,direction))return
      commit()
      const panel=$('[data-ex="'+(exerciseIndex+direction)+'"]')
      requireElement('.exercise-options',HTMLDetailsElement,panel).open=true
      const target=panel.querySelector<HTMLButtonElement>('[data-act="'+action+'"]:not(:disabled)') ??
        requireElement('.reorder-button:not(:disabled)',HTMLButtonElement,panel)
      target.focus({preventScroll:true})
      panel.scrollIntoView({block:'nearest'})
      return
    }
    if((action==='set-up' || action==='set-down') && entry){
      const index=closestIndex(control,'set'), direction=action==='set-up'?-1:1
      if(!moveItem(entry.sets,index,direction))return
      redrawExercise(exerciseIndex,entry,index+direction,action)
      $('[data-ex="'+exerciseIndex+'"] [data-set="'+(index+direction)+'"]').scrollIntoView({block:'nearest'})
      return
    }
    if(action==='edit-set' && entry){
      const index=closestIndex(control,'set'), set=entry.sets[index]
      if(!set)return
      dialog('<h2>Edit set '+(index+1)+'</h2><p>'+esc(entry.name)+'</p><form id="edit-reps"><label>Reps<input type="number" inputmode="numeric" min="1" step="1" '+(set.done?'required ':'')+'value="'+esc(set.reps)+'"></label><div class="row"><button type="button" id="remove-set" class="outline">Remove set</button><button class="solid">Save reps</button></div></form>')
      const form=requireElement('#edit-reps',HTMLFormElement)
      form.onsubmit=event=>{
        event.preventDefault()
        set.reps=requireElement('input',HTMLInputElement,form).value
        modal.close()
        redrawExercise(exerciseIndex,entry,index)
      }
      $('#remove-set').onclick=()=>{
        entry.sets.splice(index,1)
        modal.close()
        redrawExercise(exerciseIndex,entry,Math.min(index,entry.sets.length-1))
      }
      return
    }
    if(action==='set' && entry){
      const previous=entry.sets.at(-1)
      entry.sets.push(previous && previous.kg!=='' && previous.reps!==''
        ? {kg:previous.kg,reps:previous.reps,done:false}
        : nextSet(entry.name,entry.sets.length))
      redrawExercise(exerciseIndex,entry,-1)
      return
    }
    if(action==='check' && entry){
      const row=control.closest('[data-set]')
      const set=entry.sets[closestIndex(control,'set')]
      if(!row || !set)return
      const fields=row.querySelectorAll('input')
      if(!set.done){
        for(const field of fields){
          if(!field.checkValidity() || (field.dataset.field==='reps' && !field.value)){
            field.focus()
            field.setCustomValidity('Enter a valid '+(field.dataset.field==='reps'?'rep count':'weight')+'.')
            field.reportValidity()
            field.setCustomValidity('')
            return
          }
        }
      }
      set.done=!set.done
      const startRest=set.done && state.timerSettings.enabled && (state.timerSettings.trigger==='set' || entry.sets.every(set=>set.done))
      control.setAttribute('aria-pressed',String(set.done))
      row.classList.toggle('just-completed',set.done && !reduceMotion.matches)
      for(const field of fields)field.disabled=set.done
      if(startRest)restTimer.start()
      else save()
      updateProgress()
      tick()
      return
    }
    if(action==='exercise' || action==='rename'){
      const adding=action==='exercise'
      dialog('<h2>'+(adding?'Add exercise':'Rename workout')+'</h2><form id="entry"><input required maxlength="80" aria-label="Name" placeholder="Exercise name" value="'+(adding?'':esc(session.title))+'">'+(adding?'<div class="choices">'+names.map(name=>'<button type="button" data-name="'+name+'">'+name+'</button>').join('')+'</div>':'')+'<button class="solid">'+(adding?'Add exercise':'Save name')+'</button></form>')
      const form=requireElement('#entry',HTMLFormElement)
      const input=requireElement('input',HTMLInputElement,form)
      form.onclick=event=>{
        if(event.target instanceof HTMLButtonElement && event.target.dataset.name){
          input.value=event.target.dataset.name
          form.requestSubmit()
        }
      }
      form.onsubmit=event=>{
        event.preventDefault()
        const name=input.value.trim()
        if(!name)return
        if(adding)session.ex.push(exercise(name))
        else session.title=name
        modal.close()
        commit()
      }
      input.focus()
      return
    }
    if(action==='cancel' || action==='finish' || action==='remove'){
      const count=all(session).filter(set=>set.done).length
      if(action==='finish' && !count){
        dialog('<h2>No completed sets yet</h2><p>Enter your reps and tick a set to save it in your workout.</p>')
        return
      }
      const title={finish:'Finish workout?',cancel:'Cancel workout?',remove:'Remove exercise?'}[action]
      const message={
        finish:'Save '+count+' completed set'+(count===1?'':'s')+' to your history. Unchecked sets are left out.',
        cancel:'Discard this session and its sets?',
        remove:'Remove '+esc(entry?.name||'')+' and its sets from this session?'
      }[action]
      const label={finish:'Save workout',cancel:'Discard session',remove:'Remove exercise'}[action]
      dialog('<h2>'+title+'</h2><p>'+message+'</p><button id="confirm" class="solid">'+label+'</button>')
      $('#confirm').onclick=()=>{
        if(action==='remove')session.ex.splice(exerciseIndex,1)
        else{
          if(action==='finish'){
            const completed=session.ex.map(entry=>({...entry,sets:entry.sets.filter(set=>set.done)}))
            state.logs.unshift({...session,end:Date.now(),ex:completed.filter(entry=>entry.sets.length)})
          }
          state.session=null
          page='workout'
        }
        modal.close()
        commit()
        if(action!=='remove')window.scrollTo(0,0)
      }
      return
    }
    commit()
  })
  function copyRoutine(record: Routine){
    return record.ex.map(exercise=>({
      name:exercise.name,
      sets:exercise.sets.map(set=>({kg:set.kg,reps:set.reps,done:false}))
    }))
  }
  function promptTemplate(record: Routine){
    if(!record.ex.length){dialog('<h2>Add an exercise first</h2>');return}
    dialog('<h2>Save as template</h2><form id="template-form"><label>Template name<input required maxlength="80" value="'+esc(record.title)+'"></label><button class="solid">Save template</button></form>')
    const form=requireElement('#template-form',HTMLFormElement), input=requireElement('input',HTMLInputElement,form)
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
        '</ul><div class="actions">'+button('use-template','Start workout','solid')+button('delete-template','Delete template')+'</div></article>'
      ).join(''):'<div class="card"><h2>No templates yet</h2><p>Choose “Save as template” in your active workout or open a finished workout in History.</p></div>')+'</section>'
  }
  function drawSettings(){
    const prefs=state.timerSettings
    main.innerHTML=titleBlock('Settings')+'<form id="timer-settings" class="card prefs"><h2>Rest timer</h2><label>Default duration (seconds)<input name="seconds" required type="number" min="1" step="1" inputmode="numeric" value="'+prefs.seconds+'"></label><label class="switch"><input name="enabled" type="checkbox" '+(prefs.enabled?'checked':'')+'> Start rest automatically</label><label>Start the timer after<select name="trigger"><option value="exercise">All sets of an exercise</option><option value="set">Each completed set</option></select></label><button class="solid">Save settings</button> <span role="status" id="saved"></span></form>'
    main.insertAdjacentHTML('beforeend','<section id="cloud-sync" class="card prefs"></section>')
    cloudSync.render()
    const form=requireElement('#timer-settings',HTMLFormElement)
    const duration=requireElement('[name="seconds"]',HTMLInputElement,form)
    const enabled=requireElement('[name="enabled"]',HTMLInputElement,form)
    const trigger=requireElement('[name="trigger"]',HTMLSelectElement,form)
    trigger.value=prefs.trigger
    trigger.disabled=!enabled.checked
    form.oninput=()=>{trigger.disabled=!enabled.checked;$('#saved').textContent=''}
    form.onsubmit=event=>{
      event.preventDefault()
      const seconds=duration.valueAsNumber
      if(!Number.isSafeInteger(seconds)||seconds<1||!isTimerTrigger(trigger.value))return
      state.timerSettings={seconds,enabled:enabled.checked,trigger:trigger.value}
      save()
      $('#saved').textContent='Settings saved'
    }
  }
  $('#settings').onclick=()=>{page='settings';draw()}
  $('.dock').addEventListener('click',()=>window.scrollTo(0,0))
  $('#templates').onclick=()=>{page='templates';draw()}
  function clearSetHighlight(event: AnimationEvent){
    if(event.animationName==='set-confirmed' && event.target instanceof Element)event.target.classList.remove('just-completed')
  }
  main.addEventListener('animationend',clearSetHighlight)
  main.addEventListener('animationcancel',clearSetHighlight)

  const viewport=window.visualViewport
  function positionMobileControls(){
    if(!viewport)return
    const editing=document.activeElement?.matches('input, textarea')
    const inset=editing&&viewport.scale===1 ? Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop) : 0
    document.documentElement.style.setProperty('--keyboard-inset',inset+'px')
  }
  if(viewport){
    viewport.addEventListener('resize',()=>{
      positionMobileControls()
    })
    viewport.addEventListener('scroll',positionMobileControls)
    document.addEventListener('focusin',positionMobileControls)
    document.addEventListener('focusout',()=>requestAnimationFrame(positionMobileControls))
  }
  draw();setInterval(()=>tick(),1000);cloudSync.sync()
}
