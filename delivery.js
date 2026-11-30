(function () {
  'use strict';
  const C = window.Camp399, R = window.CampReports, $ = id => document.getElementById(id);
  if (!C || !R) { $('delivery-alert').hidden = false; $('delivery-alert').textContent = '页面文件不完整，请将 core.js、reports.js 与本页放在同一目录后重新打开。'; return; }
  let loaded = C.load(), state = loaded.state, readError = loaded.error, demoState = null;
  let lastPersisted = JSON.stringify(state), storageChangedWhileBusy = false, unsavedConflict = false;
  let campId = '', studentId = '', savedPayload = null, busy = false, previewTimer = 0, toastTimer = 0, invalidLinkedStudent = false;
  const activeState = () => demoState || state;
  const currentCamp = () => activeState().camps.find(v => v.id === campId);
  const currentStudent = () => currentCamp()?.students.find(v => v.id === studentId);
  const currentWeek = () => Number($('week-select').value);
  const currentType = () => $('type-select').value;
  $('asof-input').value = C.today();
  function alert(message) { $('delivery-alert').hidden = !message; $('delivery-alert').textContent = message || ''; }
  function toast(message) { $('delivery-toast').textContent = message; $('delivery-toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('delivery-toast').classList.remove('visible'), 3800); }
  function persist() {
    if (demoState) return true;
    if (readError) { alert('本机原始记录读取失败，当前不覆盖原始记录。请先恢复有效备份，或前往跟进台处理。' + readError); return false; }
    const latest = C.load();
    if (!latest.error && JSON.stringify(latest.state) !== lastPersisted) {
      unsavedConflict = true;
      alert('另一窗口已有新记录，本次编辑暂未覆盖保存。请先导出当前备份，再刷新并合并，避免覆盖其他老师的记录。');
      return false;
    }
    const result = C.save(state); if (result.ok) { lastPersisted = JSON.stringify(state); unsavedConflict = false; } alert(result.ok ? '' : result.error); return result.ok;
  }
  function fillSelect(select, entries, selected, empty) {
    select.innerHTML = entries.length ? entries.map(v => `<option value="${R.esc(v.id)}">${R.esc(v.label)}</option>`).join('') : `<option value="">${R.esc(empty)}</option>`;
    if (entries.some(v => v.id === selected)) select.value = selected;
    return select.value;
  }
  function updateSelectors() {
    campId = fillSelect($('camp-select'), activeState().camps.map(v => ({ id: v.id, label: v.name + (v.group ? ` · ${v.group}` : '') })), campId, '请先建营或导入小组文件');
    const camp = currentCamp();
    const studentEntries = (camp?.students || []).map(v => ({ id: v.id, label: `${v.code} · ${v.name}${v.group ? ` · ${v.group}` : ''}` }));
    if (invalidLinkedStudent) studentEntries.unshift({ id: '', label: '链接中的学员未找到，请重新选择' });
    studentId = fillSelect($('student-select'), studentEntries, studentId, '还没有学员');
    if (camp) for (const option of $('week-select').options) { const week = camp.weeks.find(v => Number(v.number) === Number(option.value)); if (week) option.textContent = `第${week.number}周 · ${week.title}${week.ready ? '' : '（待定稿）'}`; }
    $('demo-notice').hidden = !demoState;
    $('import-button').disabled = !!demoState || busy; $('backup-button').disabled = !!demoState || busy;
    loadComments(); render();
  }
  function loadComments() {
    const student = currentStudent(), type = currentType();
    $('week-field').hidden = ['graduation', 'welcome'].includes(type);
    $('comment-panel').hidden = !['weekly', 'graduation'].includes(type) || !student;
    if (!student) { $('comment-input').value = ''; $('next-input').value = ''; return; }
    const rec = type === 'graduation' ? student.final : C.weekRecord(student, currentWeek());
    $('comment-input').value = rec.comment || ''; $('next-input').value = rec.next || '';
  }
  function saveComments() {
    const student = currentStudent(); if (!student || !['weekly', 'graduation'].includes(currentType())) return;
    const rec = currentType() === 'graduation' ? student.final : C.weekRecord(student, currentWeek());
    rec.comment = $('comment-input').value; rec.next = $('next-input').value; rec.commentUpdatedAt = new Date().toISOString(); C.touch(student); C.touch(currentCamp()); persist(); savedPayload = null;
    clearTimeout(previewTimer); previewTimer = setTimeout(render, 250);
  }
  function payload() {
    const camp = currentCamp(), student = currentStudent();
    if (!camp || !student) throw Error('请先选择一位学员。');
    const date = $('asof-input').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date + 'T00:00:00Z'))) throw Error('请填写有效的统计截止日期。');
    return R.snapshotPayload(camp, student, currentWeek(), currentType(), date);
  }
  function render() {
    const camp = currentCamp(), student = currentStudent();
    const available = !!camp && !!student;
    ['png-button', 'batch-button', 'print-button', 'history-button', 'draft-button'].forEach(id => $(id).disabled = !available || busy);
    ['camp-select', 'student-select', 'type-select', 'week-select', 'asof-input', 'comment-input', 'next-input'].forEach(id => $(id).disabled = busy);
    $('import-button').disabled = !!demoState || busy; $('backup-button').disabled = !!demoState || busy;
    if (!available) {
      $('report-preview').innerHTML = `<div class="delivery-empty"><h2>${camp ? '先添加本组学员' : '从一份小组记录开始'}</h2><p>训练师在陪跑跟进台录入，负责人在这里合并小组文件、核对并生成个人报告。</p><div class="delivery-empty-actions"><a href="index.html"><button type="button" class="delivery-primary">前往陪跑跟进台</button></a><button type="button" id="empty-import">导入小组文件</button><button type="button" id="load-demo">查看演示</button></div><p class="delivery-note">记录保存在当前浏览器。换设备前，请导出 JSON 备份。</p></div>`;
      $('empty-import')?.addEventListener('click', () => $('import-files').click()); $('load-demo')?.addEventListener('click', loadDemo);
      $('preview-label').textContent = '家长交付预览'; return;
    }
    try {
      const p = savedPayload || payload();
      $('report-preview').innerHTML = R.html(p);
      $('preview-label').textContent = savedPayload ? `正在回看 V${savedPayload.version} · ${R.stamp(savedPayload.generatedAt)}` : `${student.name} · 交付预览`;
    } catch (error) { alert(error.message); }
  }
  function newSnapshot(p) {
    const camp = currentCamp();
    const previous = (camp.snapshots || []).filter(v => v.studentId === p.student.id && v.type === p.type && Number(v.week) === Number(p.week));
    const version = Math.max(0, ...previous.map(v => Number(v.version) || 0)) + 1;
    p.version = version;
    return { id: C.uid(), studentId: p.student.id, week: p.week, type: p.type, version, at: p.generatedAt, payload: p };
  }
  function commitSnapshots(snapshots) {
    if (unsavedConflict) throw Error('本页有尚未合并的编辑，请先导出当前备份，再刷新合并。');
    const selectedCampId = campId;
    if (!demoState) {
      const latest = C.load();
      if (latest.error) { alert(latest.error); return false; }
      state = latest.state; lastPersisted = JSON.stringify(state);
    }
    const camp = activeState().camps.find(v => v.id === selectedCampId);
    if (!camp) throw Error('营期在另一窗口已移除，报告未写入本机。请保留已生成的文件。');
    camp.snapshots ||= []; camp.snapshots.push(...snapshots.filter(v => !camp.snapshots.some(old => old.id === v.id))); C.touch(camp); return persist();
  }
  async function working(operation) {
    if (busy) return; busy = true; render();
    try { await operation(); } catch (error) { alert(error.message || '生成失败，请检查记录后重试。'); }
    finally {
      busy = false;
      if (storageChangedWhileBusy && !demoState && !unsavedConflict) {
        storageChangedWhileBusy = false;
        const fresh = C.load(); if (!fresh.error) { state = fresh.state; lastPersisted = JSON.stringify(state); }
      }
      render();
    }
  }
  async function exportPNG(batch) {
    await working(async () => {
      const camp = currentCamp(); if (!camp) return;
      if (unsavedConflict) throw Error('本页有尚未合并的编辑，请先导出当前备份，再刷新合并。');
      payload();
      const selected = batch ? camp.students : [currentStudent()]; if (!selected.length) throw Error('本营尚无学员。');
      if (!batch && savedPayload) {
        $('export-status').textContent = '正在重新下载已生成版本，不增加新版本…';
        const files = await R.pngFiles(savedPayload); if (files.length === 1) R.download(files[0].blob, files[0].name); else R.download(await R.zip(files), `${R.fileName(savedPayload)}.zip`);
        $('export-status').textContent = `已重新下载 V${savedPayload.version}，历史内容保持原样。`; return;
      }
      const files = [], snapshots = [];
      for (let i = 0; i < selected.length; i++) {
        $('export-status').textContent = `正在生成 ${i + 1}／${selected.length}：${selected[i].name}`;
        const p = R.snapshotPayload(camp, selected[i], currentWeek(), currentType(), $('asof-input').value);
        const snap = newSnapshot(p); snapshots.push(snap); files.push(...await R.pngFiles(p));
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      const archive = batch || files.length > 1 ? await R.zip(files) : null;
      commitSnapshots(snapshots);
      if (archive) R.download(archive, `${camp.name}_${currentType() === 'graduation' ? '结营成果' : currentType() === 'weekly' ? `第${currentWeek()}周周报` : '交付材料'}_${$('asof-input').value}.zip`.replace(/[\\/:*?"<>|]/g, '_'));
      else R.download(files[0].blob, files[0].name);
      $('export-status').textContent = `已生成 ${selected.length} 位学员的${files.length}张图片${archive ? '，并打包为ZIP' : ''}。请核对后通过微信发送。`;
      toast(`已生成${selected.length}份个人交付，并保存版本。`);
    });
  }
  async function printReport() {
    await working(async () => {
      const p = savedPayload || payload();
      const snapshot = savedPayload ? null : newSnapshot(p);
      $('delivery-print-root').innerHTML = R.html(p, true);
      await Promise.all(Array.from($('delivery-print-root').querySelectorAll('img')).map(img => img.decode?.().catch(() => {})));
      if (snapshot) commitSnapshots([snapshot]);
      document.title = R.fileName(p);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      window.print();
      $('export-status').textContent = '已生成详细报告版本。在打印窗口选择“另存为 PDF”。';
    });
  }
  function showDialog(html) { $('dialog-content').innerHTML = html; if (!$('delivery-dialog').open) $('delivery-dialog').showModal(); }
  $('dialog-close').addEventListener('click', () => $('delivery-dialog').close());
  $('delivery-dialog').addEventListener('click', event => { if (event.target === $('delivery-dialog')) $('delivery-dialog').close(); });
  function history() {
    const camp = currentCamp(), student = currentStudent(); if (!student) return;
    const snapshots = (camp.snapshots || []).filter(v => v.studentId === student.id).sort((a, b) => b.at.localeCompare(a.at));
    showDialog(`<h2>${R.esc(student.name)}的已生成版本</h2><p class="delivery-note">生成后保存当时的数据。后续补测不会改动旧版本。可回看、重新下载，回到实时预览后可生成新版本。</p><div class="delivery-history"><button type="button" data-live>回到实时预览</button>${snapshots.length ? snapshots.map(v => `<button type="button" data-snapshot="${R.esc(v.id)}">${R.esc(({ weekly: `第${v.week}周周报`, graduation: '结营成果', welcome: '入营说明', worksheet: `第${v.week}周练习卡` })[v.type] || v.type)} · V${v.version}<small>截止 ${R.esc(v.payload.asOf)} · 生成 ${R.esc(R.stamp(v.at))}</small></button>`).join('') : '<p class="delivery-note">尚未生成报告。</p>'}</div>`);
    $('dialog-content').querySelector('[data-live]').addEventListener('click', () => { savedPayload = null; render(); $('delivery-dialog').close(); });
    $('dialog-content').querySelectorAll('[data-snapshot]').forEach(button => button.addEventListener('click', () => { const snap = snapshots.find(v => v.id === button.dataset.snapshot); if (!snap?.payload) return; savedPayload = JSON.parse(JSON.stringify(snap.payload)); render(); $('delivery-dialog').close(); toast(`正在回看V${snap.version}。`); }));
  }
  function conflictDescription(conflict) {
    if (conflict.kind === 'student') {
      const brief = student => `${student?.code || ''} ${student?.name || ''} · 更新 ${R.stamp(student?.updatedAt)}`;
      return `<p>本机：${R.esc(brief(conflict.local))}<br>导入：${R.esc(brief(conflict.incoming))}</p><details><summary>查看两份完整记录</summary><h3>本机记录</h3><pre style="white-space:pre-wrap;max-height:250px;overflow:auto;font-size:12px">${R.esc(JSON.stringify(conflict.local, null, 2))}</pre><h3>导入记录</h3><pre style="white-space:pre-wrap;max-height:250px;overflow:auto;font-size:12px">${R.esc(JSON.stringify(conflict.incoming, null, 2))}</pre></details>`;
    }
    return `<p>同一${conflict.kind === 'config' ? '营期的配置' : '报告版本'}存在不同内容，请核对后选择。</p><details><summary>比较内容</summary><pre style="white-space:pre-wrap;max-height:250px;overflow:auto;font-size:12px">本机：${R.esc(JSON.stringify(conflict.local, null, 2))}\n导入：${R.esc(JSON.stringify(conflict.incoming, null, 2))}</pre></details>`;
  }
  async function resolvePlan(plan, fileName) {
    if (!plan.conflicts.length) return C.applyMerge(plan, {});
    return new Promise(resolve => {
      showDialog(`<h2>核对合并冲突</h2><p class="delivery-note">文件：${R.esc(fileName)}。完全相同的记录会跳过；有差异的记录由你逐项决定。取消会跳过整个文件。</p>${plan.conflicts.map((conflict, i) => `<div class="delivery-conflict"><strong>${R.esc(conflict.label || `冲突${i + 1}`)}</strong>${conflictDescription(conflict)}<label><input type="radio" name="conflict-${i}" value="local" checked>保留本机</label><label><input type="radio" name="conflict-${i}" value="incoming">使用导入</label></div>`).join('')}<div class="delivery-actions" style="margin-top:20px"><button type="button" id="confirm-merge" class="delivery-primary">按以上选择合并</button></div>`);
      let settled = false;
      const finish = value => { if (settled) return; settled = true; $('delivery-dialog').removeEventListener('close', close); resolve(value); };
      const close = () => finish(null); $('delivery-dialog').addEventListener('close', close);
      $('confirm-merge').addEventListener('click', () => { const choices = {}; plan.conflicts.forEach((conflict, i) => choices[conflict.id] = $('dialog-content').querySelector(`input[name="conflict-${i}"]:checked`).value); const result = C.applyMerge(plan, choices); finish(result); $('delivery-dialog').close(); });
    });
  }
  async function importFiles(files) {
    if (demoState || busy) return;
    await working(async () => {
      const summaries = [];
      for (const file of files) {
        if (file.size > 64 * 1024 * 1024) { summaries.push(`${file.name}：超过64MB，未导入`); continue; }
        try {
          const incoming = C.validateBackup(JSON.parse(await file.text())), plan = C.planMerge(state, incoming);
          const merged = await resolvePlan(plan, file.name);
          if (!merged) { summaries.push(`${file.name}：已取消`); continue; }
          state = merged; readError = '';
          // The import dialog can remain open while another window changes records.
          // Preserve the reviewed source locally and stop if the saved base changed.
          if (!persist()) throw Error('合并结果尚未覆盖另一窗口的新记录，请先导出当前备份');
          summaries.push(`${file.name}：新增${plan.additions.length}项，相同${plan.unchanged}项，核对冲突${plan.conflicts.length}项`);
        } catch (error) { summaries.push(`${file.name}：${error.message}，未导入`); }
      }
      savedPayload = null; updateSelectors();
      showDialog(`<h2>小组文件导入结果</h2><ul class="report-list">${summaries.map(v => `<li>${R.esc(v)}</li>`).join('')}</ul><p class="delivery-note">合并后建议立即导出一份负责人备份。相同文件重复导入不会重复统计学员或打卡。</p>`);
    });
  }
  function draftComment() {
    const camp = currentCamp(), student = currentStudent(); if (!student) return;
    if ($('comment-input').value.trim()) {
      showDialog('<h2>保留已写点评</h2><p>已有点评会保留。下面是根据记录生成的草稿，可选择复制使用。</p><textarea id="draft-text" style="width:100%;min-height:180px;margin-top:16px"></textarea>');
      $('draft-text').value = makeDraft(camp, student); $('draft-text').focus(); $('draft-text').select(); return;
    }
    $('comment-input').value = makeDraft(camp, student); saveComments(); toast('草稿已填入，请核对具体事例。');
  }
  function makeDraft(camp, student) {
    const asOf = $('asof-input').value;
    if (currentType() === 'graduation') {
      const g = C.graduation(camp, student, asOf);
      return `截至${asOf}，${student.name}完成${g.completed}/${g.planned}次群任务，${g.weeks.filter(v => v.assessment === 'passed').length}个主题已验收通过。单题三步验证完成${g.topics.verified}/${g.topics.total}题。入营${R.stateText(g.baseline)}，结营${R.stateText(g.final)}。${g.comparable ? '请补充一条前后作品中的具体变化。' : '存在未观察项，请补齐观察后再判断变化。'}`;
    }
    const s = C.summary(camp, student, currentWeek(), asOf);
    return `本周${student.name}完成${s.completed}/${s.planned}次群任务。${({ passed: '本周固定题与实操验收已通过。', 'needs-practice': '本周验收后仍需复练。', pending: '本周尚待完成验收。', unconfigured: '本周验收标准尚待确认，暂不作达标结论。' })[s.assessment] || ''}本周${R.stateText(s.state)}。${s.state?.note ? `观察到：${s.state.note}` : '请补充一个实际观察到的事例。'}`;
  }
  function backup() {
    if (demoState) return;
    if (readError) { alert('原始记录读取失败，无法生成完整备份。请先前往跟进台恢复有效数据。'); return; }
    R.download(new Blob([JSON.stringify(C.exportBackup(state), null, 2)], { type: 'application/json;charset=utf-8' }), `399负责人备份_${C.today()}.json`); toast('已导出负责人备份。');
  }
  function loadDemo() {
    const camp = C.createCamp({ name: '示例营 · 数据仅作演示', startDate: '2026-11-02', teacher: '示例老师', group: '示例组', isDemo: true });
    camp.weeks[0].questionConfirmed = true; camp.weeks[1].questionConfirmed = true;
    const student = C.createStudent({ code: 'DEMO01', name: '小禾（示例）', grade: '五年级', teacher: '示例老师', group: '示例组', baseline: { levels: [1, 0, 1], date: '2026-11-02', note: '需要提醒后才能标出不会的题，面对卡点会先等家长讲。' }, final: { levels: [2, 2, 2], date: '2026-11-22', note: '本次同类题观察中，能自主标记卡点、选择动作并讲清理由。', comment: '这是演示内容，仅用于体验报告。', next: '继续用一张真实定制卡做三步验证。' } });
    for (let number = 1; number <= 2; number++) {
      const rec = C.weekRecord(student, number), config = camp.weeks[number - 1], dates = C.weekDates(camp, number);
      config.tasks.forEach((task, i) => rec.checkins[task.id] = { status: i === 3 && number === 1 ? 'missing' : 'submitted', date: dates.tasks[i].date, note: '示例打卡', updatedAt: dates.tasks[i].date + 'T12:00:00Z' });
      rec.attendance = 'yes'; rec.state = { levels: number === 1 ? [2, 1, 1] : [2, 2, 1], date: dates.meeting, note: number === 1 ? '本周能自己标出两道不会的题，讲解关键一步仍需追问。' : '能自行用三级管理判断作业题，解释理由时需要一次提示。' };
      rec.comment = '可以自己找出卡点，并愿意讲出来。请继续观察隔天独立完成的情况。'; rec.next = '选择一道真实题，完成到期的复讲。'; rec.quote = '我知道哪一步不会了。';
      const answers = Object.fromEntries(config.questions.map(q => [q.id, q.answer])), criteria = Object.fromEntries(config.criteria.map(q => [q.id, true]));
      rec.attempts.push({ ...C.grade(config, answers, criteria), id: C.uid(), at: dates.meeting + 'T02:30:00Z', kind: 'first', note: '示例：现场拿真实题讲清卡点和关键一步。', next: rec.next });
    }
    student.topics.push({ id: C.uid(), material: '示例数学练习册', page: '18', question: '4', startDate: '2026-11-03', steps: { say: { status: 'passed', date: '2026-11-03', source: '老师连线', note: '说明关键一步' }, do: { status: 'passed', date: '2026-11-04', source: '家庭回执', note: '独立做出' }, resay: { status: 'passed', date: '2026-11-06', source: '老师抽查', note: '能再次说清' } }, updatedAt: '2026-11-06T12:00:00Z' });
    camp.students.push(student); demoState = { schemaVersion: 1, camps: [camp] }; campId = camp.id; studentId = student.id; savedPayload = null; invalidLinkedStudent = false; $('asof-input').value = '2026-11-22'; updateSelectors(); toast('已进入独立演示，不改动真实记录。');
  }
  function applyHashSelection() {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const linkedCampId = params.get('camp'), linkedStudentId = params.get('student'), linkedWeek = Number(params.get('week'));
    if (!linkedCampId && !linkedStudentId && !params.has('week')) return;
    let selectedCamp = linkedCampId ? activeState().camps.find(v => v.id === linkedCampId) : null;
    if (!linkedCampId && linkedStudentId) {
      const matches = activeState().camps.filter(v => v.students.some(student => student.id === linkedStudentId));
      if (matches.length === 1) selectedCamp = matches[0];
    }
    invalidLinkedStudent = false;
    if (selectedCamp) {
      campId = selectedCamp.id;
      if (linkedStudentId) {
        const selectedStudent = selectedCamp.students.find(v => v.id === linkedStudentId);
        studentId = selectedStudent?.id || ''; invalidLinkedStudent = !selectedStudent;
        if (invalidLinkedStudent) alert('链接中的学员不属于所选营期，或本机尚未导入该学员。请重新选择，或导入对应小组备份。');
      }
    } else if (linkedCampId || linkedStudentId) {
      campId = ''; studentId = ''; invalidLinkedStudent = true;
      alert('本机尚未找到链接中的营期或学员。请导入对应小组备份后再选择。');
    }
    if (linkedWeek === 5) { $('type-select').value = 'graduation'; $('week-select').value = '4'; }
    else if (Number.isInteger(linkedWeek) && linkedWeek >= 1 && linkedWeek <= 4) { $('type-select').value = 'weekly'; $('week-select').value = String(linkedWeek); }
    savedPayload = null;
  }
  $('camp-select').addEventListener('change', () => { campId = $('camp-select').value; studentId = ''; invalidLinkedStudent = false; savedPayload = null; updateSelectors(); });
  $('student-select').addEventListener('change', () => { studentId = $('student-select').value; invalidLinkedStudent = false; savedPayload = null; loadComments(); render(); });
  ['type-select', 'week-select'].forEach(id => $(id).addEventListener('change', () => { savedPayload = null; loadComments(); render(); }));
  $('asof-input').addEventListener('change', () => { savedPayload = null; render(); });
  ['comment-input', 'next-input'].forEach(id => $(id).addEventListener('input', saveComments));
  $('draft-button').addEventListener('click', draftComment);
  $('png-button').addEventListener('click', () => exportPNG(false)); $('batch-button').addEventListener('click', () => exportPNG(true));
  $('print-button').addEventListener('click', printReport); $('history-button').addEventListener('click', history);
  $('import-button').addEventListener('click', () => $('import-files').click()); $('backup-button').addEventListener('click', backup);
  $('import-files').addEventListener('change', event => { const files = Array.from(event.target.files); event.target.value = ''; if (files.length) importFiles(files); });
  $('exit-demo').addEventListener('click', () => { demoState = null; campId = ''; studentId = ''; savedPayload = null; invalidLinkedStudent = false; $('asof-input').value = C.today(); applyHashSelection(); updateSelectors(); });
  window.addEventListener('hashchange', () => { if (busy) { toast('报告生成中，请完成后重新打开学员链接。'); return; } applyHashSelection(); updateSelectors(); });
  window.addEventListener('afterprint', () => { document.title = '399交付生成器 · 支点学习力'; });
  window.addEventListener('storage', event => { if (event.key !== C.STORAGE_KEY || demoState) return; if (unsavedConflict) { alert('另一窗口有新记录；本页未保存的编辑仍保留。请先导出当前备份，再刷新并合并。'); return; } if (busy) { storageChangedWhileBusy = true; return; } loaded = C.load(); if (loaded.error) { alert(loaded.error); return; } state = loaded.state; lastPersisted = JSON.stringify(state); savedPayload = null; updateSelectors(); toast('已同步同浏览器跟进台的最新记录。'); });
  window.CampDelivery = { getState: () => JSON.parse(JSON.stringify(activeState())), getPayload: () => savedPayload || payload(), loadDemo, render };
  alert(readError); applyHashSelection(); updateSelectors();
})();
