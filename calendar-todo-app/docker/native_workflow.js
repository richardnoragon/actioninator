// Debug-only native acceptance probe, injected only in an isolated verification run.
(async () => {
  if (window.__actioninatorNativeProbe) return;
  window.__actioninatorNativeProbe = true;
  const wait = async (get, description) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const result = get();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    throw new Error(`Native probe timed out: ${description}`);
  };
  const button = (text, root = document) =>
    Array.from(root?.querySelectorAll("button") || []).find(
      (b) => b.textContent.trim() === text && !b.disabled,
    );
  const set = (element, value) => {
    const prototype =
      element instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(
      element,
      value,
    );
    element.dispatchEvent(
      new Event(element instanceof HTMLSelectElement ? "change" : "input", {
        bubbles: true,
      }),
    );
  };
  // Exercise the actual IPC bridge after the real task/project UI workflows.
  const invokeNative = (cmd,args={}) => new Promise((resolve,reject) => {
    const ids=crypto.getRandomValues(new Uint32Array(2));
    const cleanup=()=>{Reflect.deleteProperty(window,`_${ids[0]}`);Reflect.deleteProperty(window,`_${ids[1]}`);};
    Object.defineProperty(window,`_${ids[0]}`,{configurable:true,value:value=>{cleanup();resolve(value);}});
    Object.defineProperty(window,`_${ids[1]}`,{configurable:true,value:error=>{cleanup();reject(error);}});
    window.__TAURI_IPC__({cmd,callback:ids[0],error:ids[1],...args});
  });
  const check=(condition,message)=>{if(!condition)throw new Error(message);};
  const dialog = () => document.querySelector('[role="dialog"]');
  const createProject = async (name) => {
    (await wait(() => button("Create project"), "project action")).click();
    const box = await wait(dialog, "project dialog");
    set(box.querySelector("input"), name);
    (await wait(() => button("Save", box), "project save")).click();
    await wait(
      () => !dialog() && document.querySelector(`[aria-label="${name} board"]`),
      "saved project",
    );
  };
  const card = (project) =>
    document.querySelector(
      `article[aria-label="Native acceptance task, ${project}"]`,
    );
  try {
    await wait(
      () => button("Skip introduction") || button("Create project"),
      "onboarding or task controls",
    );
    const skip = button("Skip introduction");
    if (skip) skip.click();
    await createProject("Probe Alpha");
    await createProject("Probe Beta");
    button("Create task").click();
    const box = await wait(dialog, "task dialog");
    set(box.querySelector("input"), "Native acceptance task");
    (await wait(() => button("Save task", box), "task save")).click();
    const standalone = await wait(
      () => !dialog() && card("Unassigned"),
      "standalone task",
    );
    button("Add to project", standalone).click();
    (
      await wait(() => button("Add membership", dialog()), "initial membership")
    ).click();
    const alpha = await wait(
      () => !dialog() && card("Probe Alpha"),
      "Alpha membership",
    );
    button("Add to project", alpha).click();
    const membership = await wait(dialog, "Beta membership dialog");
    // Destination defaults to the other project; choose a newly mapped status column.
    set(membership.querySelectorAll("select")[1], "new");
    const columnName = await wait(
      () => membership.querySelector("input"),
      "custom column name",
    );
    set(columnName, "Native review");
    set(membership.querySelectorAll("select")[2], "IN_PROGRESS");
    (
      await wait(() => button("Add membership", membership), "Beta save")
    ).click();
    await wait(
      () => card("Probe Beta")?.textContent.includes("In Progress"),
      "Beta independent status",
    );
    const completion = card("Probe Alpha").querySelector(
      'input[type="checkbox"]',
    );
    await wait(() => !completion.disabled, "completion action");
    completion.click();
    await wait(
      () =>
        card("Probe Alpha").querySelector('input[type="checkbox"]').checked &&
        !card("Probe Alpha").querySelector('input[type="checkbox"]').disabled,
      "Alpha completion",
    );
    if (card("Probe Beta").querySelector('input[type="checkbox"]').checked)
      throw new Error("Alpha completion affected Beta");
    (await wait(() => button("Help"), "Help menu")).click();
    (await wait(() => button("Search Help"), "Search Help action")).click();
    const help = await wait(
      () => document.querySelector(".assistance-dialog"),
      "searchable help",
    );
    set(help.querySelector("input"), "backup");
    const articleButton = await wait(
      () =>
        Array.from(help.querySelectorAll("nav button")).find(
          (b) =>
            b.querySelector("strong")?.textContent === "Backups and recovery",
        ),
      "backup help result",
    );
    articleButton.click();
    await wait(
      () =>
        help.querySelector("article h3")?.textContent ===
        "Backups and recovery",
      "local help article",
    );
    button("Close help", help).click();
    const workspace=await invokeNative('get_task_workspace');
    const shared=workspace.tasks.find(task=>task.title==='Native acceptance task');
    const series=await invokeNative('save_calendar_event',{
      event:{title:'Native named-zone series',start_time:'2026-03-28T09:00:00+01:00',end_time:'2026-03-28T10:00:00+01:00'},
      rule:{frequency:'DAILY',interval:1,end_occurrences:3,timezone:'Europe/Berlin',gap_policy:'skip',fold_policy:'first',duration_mode:'wall_clock'}
    });
    let occurrences=await invokeNative('get_events_in_range',{start:'2026-03-28T00:00:00Z',end:'2026-04-01T00:00:00Z'});
    check(occurrences.length===3 && occurrences[1].start_time==='2026-03-29T09:00:00+02:00','Native named timezone expansion');
    await invokeNative('create_event_exception',{exception:{event_id:series,original_date:occurrences[1].original_start_time,is_cancelled:true}});
    occurrences=await invokeNative('get_events_in_range',{start:'2026-03-28T00:00:00Z',end:'2026-04-01T00:00:00Z'});
    check(occurrences.length===2,'Native cancellation');
    const note=await invokeNative('create_note',{note:{title:'Native linked note',content:'# Native note body'}});
    await invokeNative('link_note',{link:{note_id:note,entity_type:'task',entity_id:shared.id}});
    check((await invokeNative('get_notes_for_entity',{entityType:'task',entityId:shared.id})).some(n=>n.id===note),'Native shared task note');
    check((await invokeNative('search_notes',{query:'linked'})).some(n=>n.id===note),'Native indexed note title search');
    const exported=await invokeNative('export_content');
    const imported=await invokeNative('import_content',{jsonData:exported});
    check(imported.notes_added===0 && imported.categories_added===0,'Native repeatable content import');
    const person=await invokeNative('create_participant',{participant:{name:'Native participant',email:'native@example.test'}});
    await invokeNative('add_participant_to_event',{eventId:series,participantId:person});
    check((await invokeNative('get_event_participants',{eventId:series})).some(p=>p.id===person),'Native participant link');
    const timer=await invokeNative('start_timer',{entry:{item_type:'TASK',item_id:shared.id,start_time:'2026-11-13T09:00:00Z',timer_type:'MANUAL'}});
    await invokeNative('stop_timer',{id:timer,endTime:'2026-11-13T09:30:00Z'});
    check((await invokeNative('get_time_entries',{item_type:'TASK',item_id:shared.id})).some(e=>e.duration_seconds===1800),'Native timer report');
    const trigger='2020-01-01T12:00:00Z';
    const reminder=await invokeNative('create_reminder',{reminder:{item_type:'TASK',item_id:shared.id,trigger_time:trigger,offset_description:'Native probe',is_dismissed:false}});
    check((await invokeNative('get_pending_reminders')).some(r=>r.id===reminder),'Native persistent reminder inbox');
    await invokeNative('dismiss_reminder',{id:reminder,triggerTime:trigger});
    check(!(await invokeNative('get_pending_reminders')).some(r=>r.id===reminder),'Native reminder dismissal');
    const feed=await invokeNative('create_holiday_feed',{feed:{url:'http://127.0.0.1:18765/valid.ics',name:'Native fixture feed',is_visible:true}});
    await invokeNative('sync_holiday_feed',{id:feed});
    const feedRange={start:'2026-10-04T00:00:00Z',end:'2026-10-05T00:00:00Z'};
    check((await invokeNative('get_events_in_range',feedRange)).some(e=>e.title==='Native holiday'),'Native feed synchronization');
    const feedRecord=(await invokeNative('get_holiday_feeds')).find(f=>f.id===feed);
    await invokeNative('update_holiday_feed',{feed:{...feedRecord,url:'http://127.0.0.1:18765/unsupported.ics'}});
    let rejected=false;try{await invokeNative('sync_holiday_feed',{id:feed});}catch{rejected=true;}
    check(rejected && (await invokeNative('get_events_in_range',feedRange)).some(e=>e.title==='Native holiday'),'Unsupported feed retains existing events');
    await invokeNative('update_holiday_feed',{feed:{...feedRecord,is_visible:false}});
    check(!(await invokeNative('get_events_in_range',feedRange)).some(e=>e.title==='Native holiday'),'Native feed visibility');
    await createProject("NATIVE_WORKFLOW_PASS");
  } catch (error) {
    console.error("Native acceptance probe failed", error);
  }
})();
