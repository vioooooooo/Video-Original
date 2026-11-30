/* Shared report composition, local canvas rendering and dependency-free ZIP export. */
(function (root) {
  'use strict';
  const C = () => root.Camp399;
  const LEVELS = ['需带做', '提示后能', '可独立'];
  const BEHAVIORS = ['自己找出卡点', '选对下一步', '讲清关键一步'];
  const assessmentText = { passed: '已达标', 'needs-practice': '待复练', pending: '待验收', unconfigured: '标准待确认' };
  const attemptText = attempt => !attempt ? '未验收' : attempt.unconfigured ? '标准待确认' : attempt.passed ? '通过' : '待复练';
  const clone = value => JSON.parse(JSON.stringify(value));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const text = value => String(value ?? '').trim();
  const level = value => value === 0 || value === 1 || value === 2 ? LEVELS[value] : '未观察';
  const observed = observation => (observation?.levels || []).filter(v => v === 0 || v === 1 || v === 2).length;
  const independent = observation => (observation?.levels || []).filter(v => v === 2).length;
  const stateText = observation => observed(observation) ? `独立 ${independent(observation)}／${observed(observation)} 项` : '未观察';
  function plainDate(value) {
    const raw = String(value || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const date = new Date(raw);
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date) : raw.slice(0, 10);
  }
  function stamp(value) {
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return value || '';
    return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  }
  function safeImage(value) { return typeof value === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : ''; }
  function snapshotPayload(camp, student, week, type, asOf, version = 0) {
    const { students, snapshots, ...settings } = camp;
    return clone({ camp: settings, student, week: Number(week), type, asOf, version, generatedAt: new Date().toISOString() });
  }
  function period(camp, week) {
    const dates = C().weekDates(camp, Number(week));
    return `${dates.start} 至 ${dates.end}`;
  }
  function observationTable(before, after, afterName) {
    return { type: 'table', title: '用同样的动作看变化', headings: ['观察动作', '入营起点', afterName], rows: BEHAVIORS.map((name, i) => [name, level(before?.levels?.[i]), level(after?.levels?.[i])]) };
  }
  function noteBlocks(comment, next, fallback) {
    return [
      { type: 'text', title: '老师的观察', body: text(comment) || fallback || '本次尚未填写具体观察。' },
      { type: 'text', title: '下一步只做一件事', body: text(next) || '请训练师结合本次记录，填写一项具体练习。' }
    ];
  }
  function buildModel(payload) {
    const { camp, student, week, type, asOf } = payload;
    const w = camp.weeks.find(v => Number(v.number) === Number(week)) || camp.weeks[Number(week) - 1];
    const s = C().summary(camp, student, Number(week), asOf);
    const rec = student.weeks?.[String(week)] || {};
    const model = {
      kicker: `${camp.isDemo ? '演示数据 · ' : ''}支点学习力 · 高效学习陪跑营 399`,
      title: `${student.name}的个人成长周报`, subtitle: `第${week}周 · ${w?.title || '本周训练'}`,
      meta: [`${student.code} · ${student.grade || '年级未填写'}`, camp.name, period(camp, week), `统计截止 ${asOf}`],
      metrics: [], blocks: [], footer: `仅展示截至 ${asOf} 已确认的记录。${payload.version ? `交付版本 V${payload.version} · ` : '交付预览 · '}生成于 ${stamp(payload.generatedAt)}。`
    };
    if (type === 'welcome') {
      model.title = `${student.name}的30天学习计划`;
      model.subtitle = '每天一个行动，每周一次回看';
      model.meta = [student.code, camp.name, `开营 ${camp.startDate}`, `跟进老师 ${student.teacher || camp.teacher || '待安排'}`];
      model.metrics = [{ label: '训练周期', value: '30天', note: '4个训练周＋2天结营' }, { label: '每周群任务', value: '周一至周四', note: '晚间按群通知提交' }, { label: '集中会议', value: '周六9–11点', note: '腾讯会议，链接见群通知' }];
      model.blocks.push({ type: 'text', title: '这30天要练什么', body: '练习主动找出不会的地方，选对解决动作，再用自己的话讲清关键一步。遇到不会的题，攻关卡先记材料名称、页码和题号；需要深入解决的题，再进入定制卡。' });
      model.blocks.push({ type: 'table', title: '营期路线', headings: ['阶段', '学习重点', '日期'], rows: camp.weeks.slice(0, 4).map(v => [`第${v.number}周`, `${v.title}${v.ready ? '' : '（课程待定稿）'}`, period(camp, v.number)]).concat([['最后2天', '同口径复测、作品整理与结营', `${C().weekDates(camp, 1).graduationStart} 至 ${C().weekDates(camp, 1).graduationEnd}`]]) });
      model.blocks.push({ type: 'list', title: '家长每晚怎么配合', items: ['看群通知：确认今晚要做什么、提交什么。', '让孩子完成练习并讲一讲；打卡照片、文字或语音按要求交到微信。', '老师负责验收。交了任务、知道方法、实际做到，会分别记录。', '每周安排一次5分钟内的1v1视频验收，具体时间由老师单独通知。周六收到个人成长周报。'] });
      model.blocks.push({ type: 'table', title: '我的学习起点', headings: ['观察动作', '入营表现'], rows: BEHAVIORS.map((name, i) => [name, level(student.baseline?.levels?.[i])]) });
      model.blocks.push({ type: 'text', title: '当前最想解决的问题', body: text(student.baseline?.note) || '请与跟进老师一起，聚焦1—2个可观察的行动目标。' });
      return model;
    }
    if (type === 'worksheet') {
      model.title = `${student.name}的方法与练习卡`;
      model.subtitle = `第${week}周 · ${w?.title || '本周训练'}`;
      model.blocks.push({ type: 'text', title: '攻关卡：先把卡点标出来', body: '遇到不会的题，只记材料名称、页码和题号，例如“数学练习册 P18 第4题”。先继续完成其他作业，再挑真正需要攻克的题进入定制卡。攻关卡不用抄整道题。' });
      model.blocks.push({ type: 'worksheet', title: '我的攻关记录', labels: ['材料名称：', '页码与题号：'] });
      model.blocks.push({ type: 'list', title: '定制与费曼：解决后再讲清楚', items: ['选出真正不会的两三题，记录原来卡在哪。', '用课程中的问、想、查解决卡点，记录关键一步。', '用自己的话讲清楚为什么这样做，遇到讲不清的地方再补练。', '当天说、隔天做、三天之后还能说。知道这三个步骤，与某道题实际完成验证，分别记录。'] });
      model.blocks.push({ type: 'worksheet', title: '我的定制记录', labels: ['原来卡在哪：', '我怎么解决：', '关键一步为什么这样做：', '当天说／隔天做／三天后再说的日期与结果：'] });
      model.blocks.push({ type: 'table', title: '作业三级管理', headings: ['这道题的情况', '接下来做什么'], rows: [['一看就会', '选做'], ['想想会', '必做'], ['怎么想都不会', '定制，找出并解决卡点']] });
      model.blocks.push({ type: 'table', title: '本周四晚任务', headings: ['日期', '任务', '提交材料'], rows: (w?.tasks || []).map((task, i) => [C().weekDates(camp, week).tasks[i]?.date || '', task.label, task.submission || '按群通知提交']) });
      if (!w?.ready) model.blocks.push({ type: 'text', title: '课程材料待定稿', body: '本周仅提供通用练习结构。具体任务、选择题与实操标准，待课程负责人确认后执行。' });
      return model;
    }
    if (type === 'graduation') {
      const g = C().graduation(camp, student, asOf);
      model.title = `${student.name}的30天结营成果`;
      model.subtitle = '参与记录、主题验收与同口径前后对照';
      model.meta = [student.code, camp.name, `开营 ${camp.startDate}`, `统计截止 ${asOf}`];
      model.metrics = [{ label: '群任务完成', value: `${g.completed}／${g.planned}次`, note: '同一任务重复提交只计一次' }, { label: '主题验收', value: `${g.weeks.filter(v => v.assessment === 'passed').length}／4项`, note: '各周按本周固定标准判定' }, { label: '单题三步验证', value: `${g.topics.verified}／${g.topics.total}题`, note: '实际完成三步才计入已验证' }];
      model.blocks.push({ type: 'bars', title: '四周参与情况', rows: g.weeks.map((v, i) => ({ label: `第${i + 1}周`, value: v.completed, total: v.planned })) });
      model.blocks.push({ type: 'table', title: '各主题掌握情况', headings: ['训练主题', '首次验收', '当前结果'], rows: g.weeks.map((v, i) => [camp.weeks[i]?.title || `第${i + 1}周`, attemptText(v.firstAttempt), assessmentText[v.assessment] || '待验收']) });
      model.blocks.push(observationTable(g.baseline, g.final, '结营表现'));
      model.blocks.push({ type: 'compare', title: '独立完成的观察项', beforeTitle: '入营', before: stateText(g.baseline), afterTitle: '结营', after: stateText(g.final), note: g.comparable ? '使用相同的三个动作观察。请同时核对材料难度与提示方式。' : '存在未观察项，当前不足以形成完整的同口径进步结论。' });
      if (student.baseline?.note && (!student.baseline.date || student.baseline.date <= asOf)) model.blocks.push({ type: 'text', title: '入营作品与表现说明', body: student.baseline.note });
      if (student.final?.note && (!student.final.date || student.final.date <= asOf)) model.blocks.push({ type: 'text', title: '结营作品与表现说明', body: student.final.note });
      const evidence = camp.weeks.flatMap(v => (student.weeks?.[String(v.number)]?.evidence || []).filter(e => (!e.at || plainDate(e.at) <= asOf) && safeImage(e.dataUrl)).map(e => ({ ...e, caption: `第${v.number}周 · ${e.caption || '代表作品'}` })));
      const beforeImages = evidence.filter(e => e.role === 'baseline'), afterImages = evidence.filter(e => e.role === 'final');
      model.blocks.push({ type: 'comparison-images', title: '入营与结营作品对照', before: beforeImages, after: afterImages });
      const weeklyEvidence = evidence.filter(e => !['baseline', 'final'].includes(e.role));
      if (weeklyEvidence.length) model.blocks.push({ type: 'images', title: '其他代表作品', images: weeklyEvidence });
      model.blocks.push(...noteBlocks(student.final?.comment, student.final?.next, '请结合前后作品，填写实际观察到的变化。'));
      model.blocks.push({ type: 'text', title: '仍需继续练习', body: `还有 ${g.topics.pending} 道定制题未完成三步验证；其中到期待跟进 ${g.topics.due} 题，未到期 ${g.topics.notDue} 题。各主题待验收、标准待确认与待复练，均在上表分别显示。` });
      if (asOf < C().weekDates(camp, 1).graduationEnd) model.blocks.push({ type: 'text', title: '统计范围说明', body: `本营结营日期为 ${C().weekDates(camp, 1).graduationEnd}。当前统计截止日期尚未到结营日，以上为阶段记录。` });
      return model;
    }
    model.metrics = [{ label: '本周打卡', value: `${s.completed}／${s.planned}次`, note: `待补材料 ${s.needsInfo} 次` }, { label: '本周达标', value: assessmentText[s.assessment] || '待验收', note: '选择题与实操分开记录' }, { label: '学习状态', value: stateText(s.state), note: '同一套三个行为观察项' }];
    model.blocks.push({ type: 'table', title: '本周任务与参与', headings: ['日期与任务', '提交状态'], rows: s.checkins.map(v => [`${v.date} · ${v.label}`, ({ submitted: '已完成', 'needs-info': '待补材料', missing: '未提交' })[v.status] || '未提交']).concat([['周六9:00–11:00集中会议', ({ yes: '已参加', no: '未参加', unknown: '未记录' })[s.attendance] || '未记录']]) });
    const first = s.firstAttempt, latest = s.latestAttempt;
    model.blocks.push({ type: 'table', title: '固定题与实操验收', headings: ['记录', '知识选择题', '实操与结论'], rows: first ? [
      ['首次验收', `${first.correct ?? '—'}／${first.total ?? '—'}题`, attemptText(first)],
      ...(latest && latest.id !== first.id ? [['最近补测', `${latest.correct ?? '—'}／${latest.total ?? '—'}题`, attemptText(latest)]] : []),
      ['当前结论', latest ? `${latest.score ?? '—'}%（仅表示本周知识题）` : '未记录', assessmentText[s.assessment] || '待验收']
    ] : [['本周验收', s.knowledgeAttempt ? `${s.knowledge.correct}／${s.knowledge.total}题（仅知识题）` : '尚未记录', assessmentText[s.assessment] || '待验收']] });
    if (s.knowledgeAttempt && (!latest || s.knowledgeAttempt.id !== latest.id)) model.blocks.push({ type: 'text', title: '最近知识题记录', body: `本周知识选择题 ${s.knowledge.correct}／${s.knowledge.total} 题，得分 ${s.knowledge.score}%。这份记录不代替1v1实操验收。` });
    if (latest?.note) model.blocks.push({ type: 'text', title: '验收依据', body: latest.note });
    model.blocks.push(observationTable(student.baseline?.date && student.baseline.date > asOf ? null : student.baseline, s.state, '本周表现'));
    if (s.state?.note) model.blocks.push({ type: 'text', title: '这次观察的具体事例', body: s.state.note });
    model.blocks.push({ type: 'text', title: '定制题的真实验证进度', body: `累计标记 ${s.topics.total} 题，完成三步验证 ${s.topics.verified} 题。到期待跟进 ${s.topics.due} 题，未到期 ${s.topics.notDue} 题。会说出“当天说、隔天做、三天后再说”，不直接计入已验证题数。` });
    if (text(rec.quote)) model.blocks.push({ type: 'text', title: '孩子的一句话', body: rec.quote });
    const evidence = (rec.evidence || []).filter(e => (!e.at || plainDate(e.at) <= asOf) && safeImage(e.dataUrl));
    if (evidence.length) model.blocks.push({ type: 'images', title: '本周代表作品', images: evidence });
    model.blocks.push(...noteBlocks(rec.comment, rec.next, latest?.next ? `验收后的建议：${latest.next}` : '请结合本周表现填写一条有依据的观察。'));
    if (s.warnings?.length) model.blocks.push({ type: 'text', title: '记录说明', body: s.warnings.join('；') });
    return model;
  }
  function blockHTML(b) {
    let body = '';
    if (b.type === 'text') body = `<p class="report-observation">${esc(b.body)}</p>`;
    if (b.type === 'table') body = `<table class="report-table"><thead><tr>${b.headings.map(v => `<th>${esc(v)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(row => `<tr>${row.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    if (b.type === 'list') body = `<ol class="report-list">${b.items.map(v => `<li>${esc(v)}</li>`).join('')}</ol>`;
    if (b.type === 'bars') body = `<div class="report-bars">${b.rows.map(v => `<div class="report-bar-row"><span>${esc(v.label)}</span><div class="report-bar-track"><div class="report-bar-fill" style="width:${Math.max(0, Math.min(100, v.total ? v.value / v.total * 100 : 0))}%"></div></div><span>${v.value}／${v.total}</span></div>`).join('')}</div>`;
    if (b.type === 'compare') body = `<div class="report-compare"><div><h4>${esc(b.beforeTitle)}</h4><strong>${esc(b.before)}</strong></div><div><h4>${esc(b.afterTitle)}</h4><strong>${esc(b.after)}</strong></div></div><p class="report-muted">${esc(b.note)}</p>`;
    if (b.type === 'images') body = `<div class="report-evidence">${b.images.map(v => `<figure><img src="${safeImage(v.dataUrl)}" alt="${esc(v.caption || '代表作品')}" loading="eager"><figcaption>${esc(v.caption || '代表作品')}</figcaption></figure>`).join('')}</div>`;
    if (b.type === 'comparison-images') body = `<div class="report-comparison-images">${[['入营作品', b.before, '尚未选入营作品'], ['结营作品', b.after, '尚未选结营作品']].map(([label, images, missing]) => `<div><h4>${label}</h4>${images.length ? images.map(v => `<figure><img src="${safeImage(v.dataUrl)}" alt="${esc(label + '：' + (v.caption || '代表作品'))}" loading="eager"><figcaption>${esc(v.caption || label)}</figcaption></figure>`).join('') : `<p class="report-missing-evidence">${missing}</p>`}</div>`).join('')}</div><p class="report-muted">作品需使用难度相近的材料、相同的提示与观察标准。普通周任务作品单独展示。</p>`;
    if (b.type === 'worksheet') body = b.labels.map(v => `<p>${esc(v)}</p><div class="report-worksheet"></div>`).join('');
    return `<section><h3>${esc(b.title)}</h3>${body}</section>`;
  }
  function detailHTML(payload) {
    const { camp, student, asOf, type, week } = payload;
    if (!['weekly', 'graduation'].includes(type)) return '';
    const configs = type === 'graduation' ? camp.weeks : camp.weeks.filter(v => Number(v.number) === Number(week));
    const blocks = [];
    configs.forEach(config => {
      const rec = student.weeks?.[String(config.number)] || {};
      const attempts = (rec.attempts || []).filter(v => plainDate(v.at) <= asOf);
      const quizzes = (rec.quizAttempts || []).filter(v => plainDate(v.at) <= asOf);
      blocks.push({ type: 'text', title: `第${config.number}周 · ${config.title}验收依据`, body: config.ready && config.questionConfirmed !== false ? '知识选择题按答案表判分，实操由训练师现场观察。每次验收独立保留。' : '题目或评分标准尚未确认，本周不作正式达标结论。' });
      if (!attempts.length) blocks.push({ type: 'text', title: '验收记录', body: '截至统计日期尚未记录验收。' });
      attempts.forEach((attempt, i) => {
        const cfg = attempt.configSnapshot || config;
        const questions = cfg.questions || config.questions || [];
        const criteria = cfg.criteria || config.criteria || [];
        blocks.push({ type: 'text', title: `${i ? '补测' : '首次'} · ${stamp(attempt.at)}`, body: `知识题 ${attempt.correct ?? '—'}／${attempt.total ?? '—'}；结果 ${attempt.passed ? '通过' : '待复练或待确认'}。${attempt.note ? `老师记录：${attempt.note}` : ''}${attempt.next ? `；下一步：${attempt.next}` : ''}` });
        blocks.push({ type: 'table', title: '知识题作答与依据', headings: ['题目与来源', '作答', '标准答案'], rows: questions.map(q => [`${q.prompt || q.text || ''}${q.source ? `（${q.source}）` : ''}`, attempt.answers?.[q.id] || '未答', q.answer || '未配置']) });
        blocks.push({ type: 'table', title: '实操观察项', headings: ['观察内容', '本次记录'], rows: criteria.map(q => [q.label, attempt.criteria?.[q.id] === true ? '已做到' : '未勾选或尚未做到']) });
      });
      quizzes.forEach((attempt, i) => {
        const cfg = attempt.configSnapshot || config;
        blocks.push({ type: 'text', title: `知识题第${i + 1}次 · ${stamp(attempt.at)}`, body: `知识题 ${attempt.correct ?? '—'}／${attempt.total ?? '—'}。此记录仅反映方法知识，不代替实操验收。` });
        blocks.push({ type: 'table', title: '知识题作答与依据', headings: ['题目与来源', '作答', '标准答案'], rows: (cfg.questions || []).map(q => [`${q.prompt || ''}${q.source ? `（${q.source}）` : ''}`, attempt.answers?.[q.id] || '未答', q.answer || '未配置']) });
      });
    });
    const topics = (student.topics || []).filter(v => !v.startDate || v.startDate <= asOf);
    if (topics.length) blocks.push({ type: 'table', title: '单题验证记录', headings: ['材料与页码题号', '当天说／隔天做／三天后再说', '证据来源'], rows: topics.map(v => { const p = C().topicProgress(v, asOf); return [`${v.material || ''} P${v.page || ''} 第${v.question || ''}题`, p.steps.map(step => `${step.label} ${step.due}：${({ passed: '已完成', due: '到期待跟进', 'not-due': '未到期' })[step.status] || '待记录'}`).join('；'), p.steps.map(step => `${step.label}：${step.source || '未记来源'}${step.note ? `（${step.note}）` : ''}`).join('；')]; }) });
    return `<div class="report-print-details"><h2>验收与记录明细</h2>${blocks.map(blockHTML).join('')}</div>`;
  }
  function html(payload, detailed = false) {
    const m = buildModel(payload);
    return `<article class="delivery-report"><header><p class="report-kicker">${esc(m.kicker)}</p><h2>${esc(m.title)}</h2><p class="report-subtitle">${esc(m.subtitle)}</p><div class="report-meta">${m.meta.map(v => `<span>${esc(v)}</span>`).join('')}</div></header>${m.metrics.length ? `<div class="report-metrics">${m.metrics.map(v => `<div class="report-metric"><span>${esc(v.label)}</span><strong>${esc(v.value)}</strong><small>${esc(v.note)}</small></div>`).join('')}</div>` : ''}${m.blocks.map(blockHTML).join('')}${detailed ? detailHTML(payload) : ''}<footer class="report-footer">${esc(m.footer)}</footer></article>`;
  }
  async function loadImage(value) {
    if (!safeImage(value)) return null;
    return new Promise(resolve => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = value; });
  }
  function wrapped(ctx, value, width) {
    const result = [];
    for (const paragraph of String(value ?? '').split('\n')) {
      if (!paragraph) { result.push(''); continue; }
      let line = '';
      for (const ch of paragraph) {
        if (line && ctx.measureText(line + ch).width > width) { result.push(line); line = ch; } else line += ch;
      }
      result.push(line);
    }
    return result;
  }
  async function canvases(payload) {
    const m = buildModel(payload), width = 1080, margin = 72, inner = width - margin * 2;
    const measure = document.createElement('canvas').getContext('2d');
    const ops = []; let y = 66;
    const font = (size, bold = false) => `${bold ? '700' : '400'} ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    function rect(x, top, w, h, color) { ops.push({ kind: 'rect', x, y: top, w, h, color }); }
    function line(value, size = 26, color = '#304f65', bold = false, x = margin, max = inner, leading = 1.65) {
      measure.font = font(size, bold);
      for (const str of wrapped(measure, value, max)) { ops.push({ kind: 'text', text: str, x, y, size, color, bold, h: size * leading }); y += size * leading; }
    }
    function heading(title) { y += 28; line(title, 31, '#173954', true); y += 8; }
    async function imageEvidence(evidence) {
      const img = await loadImage(evidence.dataUrl);
      if (img) {
        const h = Math.min(780, inner * img.height / img.width), w = h * img.width / img.height;
        ops.push({ kind: 'image', image: img, x: margin + (inner - w) / 2, y, w, h }); y += h + 12;
      } else line('作品图片无法读取，原始记录保留在跟进台。', 23, '#886027');
      line(evidence.caption || '代表作品', 23, '#718390'); y += 16;
    }
    rect(0, 0, width, 12, '#ec762c');
    line(m.kicker, 21, '#b35221', true); y += 16;
    line(m.title, 48, '#173954', true, margin, inner, 1.4); y += 10;
    line(m.subtitle, 28, '#567186'); y += 14;
    m.meta.forEach(v => line(v, 20, '#718492', false, margin, inner, 1.5)); y += 24;
    rect(margin, y, inner, 3, '#173954'); y += 28;
    for (const metric of m.metrics) {
      const top = y; y += 18;
      line(metric.label, 23, '#607d91', false, margin + 22, inner - 44);
      line(metric.value, 39, '#173954', true, margin + 22, inner - 44, 1.45);
      line(metric.note, 21, '#6f8493', false, margin + 22, inner - 44, 1.55);
      y += 18;
      ops.splice(ops.findIndex(o => o.y >= top), 0, { kind: 'rect', x: margin, y: top, w: inner, h: y - top, color: '#f0f5f8' });
      y += 14;
    }
    for (const b of m.blocks) {
      heading(b.title);
      if (b.type === 'text') line(b.body);
      if (b.type === 'list') for (let i = 0; i < b.items.length; i++) { line(`${i + 1}. ${b.items[i]}`); y += 8; }
      if (b.type === 'table') {
        const columns = b.headings.length;
        // One record per line group keeps long Chinese descriptions readable on phones.
        for (const row of b.rows) {
          const top = y;
          line(row[0], 25, '#244b67', true);
          for (let i = 1; i < columns; i++) line(`${b.headings[i]}：${row[i] ?? ''}`, 24, '#506e83', false, margin + 12, inner - 24);
          y += 10; rect(margin, y, inner, 1, '#dfe7ec'); y += 12;
          if (y === top) y += 16;
        }
      }
      if (b.type === 'bars') for (const row of b.rows) {
        line(`${row.label}　${row.value}／${row.total} 次`, 25);
        rect(margin, y + 5, inner, 20, '#eaf0f4'); rect(margin, y + 5, inner * Math.max(0, Math.min(1, row.total ? row.value / row.total : 0)), 20, '#e77736'); y += 44;
      }
      if (b.type === 'compare') {
        line(`${b.beforeTitle}：${b.before}`, 29, '#516d81', true);
        line(`${b.afterTitle}：${b.after}`, 29, '#173954', true);
        line(b.note, 23, '#728592');
      }
      if (b.type === 'images') for (const evidence of b.images) await imageEvidence(evidence);
      if (b.type === 'comparison-images') {
        line('入营作品', 28, '#173954', true);
        if (b.before.length) for (const evidence of b.before) await imageEvidence(evidence); else line('尚未选入营作品', 25, '#718390');
        y += 14; line('结营作品', 28, '#173954', true);
        if (b.after.length) for (const evidence of b.after) await imageEvidence(evidence); else line('尚未选结营作品', 25, '#718390');
        line('请核对材料难度、提示方式与观察标准是否相近。普通周任务作品单独展示。', 22, '#718390');
      }
      if (b.type === 'worksheet') for (const label of b.labels) { line(label); y += 85; rect(margin, y, inner, 1, '#ccd8e0'); y += 20; }
    }
    y += 34; rect(margin, y, inner, 1, '#d8e2e9'); y += 24; line(m.footer, 19, '#7e909d'); y += 45;
    // Browsers cap canvas dimensions. Split at operation boundaries without losing text.
    const ranges = []; let from = 0;
    while (from < y) {
      let to = Math.min(y, from + 12000);
      for (const op of ops) if (op.y < to && op.y + (op.h || 3) > to) to = Math.min(to, op.y);
      if (to <= from + 500) to = Math.min(y, from + 12000);
      ranges.push([from, to]); from = to;
    }
    return ranges.map(([start, end], part) => {
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = Math.ceil(end - start + (part ? 50 : 0));
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.textBaseline = 'top';
      const offset = part ? 50 : 0;
      if (part) { ctx.font = font(20); ctx.fillStyle = '#718390'; ctx.fillText(`${m.title} · 续页 ${part + 1}`, margin, 14); }
      for (const op of ops) {
        if (op.y < start || op.y >= end) continue;
        const top = op.y - start + offset;
        if (op.kind === 'rect') { ctx.fillStyle = op.color; ctx.fillRect(op.x, top, op.w, op.h); }
        if (op.kind === 'text') { ctx.font = font(op.size, op.bold); ctx.fillStyle = op.color; ctx.fillText(op.text, op.x, top); }
        if (op.kind === 'image') ctx.drawImage(op.image, op.x, top, op.w, op.h);
      }
      return canvas;
    });
  }
  const blobFromCanvas = canvas => new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('浏览器无法生成图片，请改用打印PDF。')), 'image/png'));
  async function pngFiles(payload) {
    const pages = await canvases(payload), files = [];
    for (let i = 0; i < pages.length; i++) files.push({ name: `${fileName(payload)}${pages.length > 1 ? `_第${i + 1}张` : ''}.png`, blob: await blobFromCanvas(pages[i]) });
    return files;
  }
  function fileName(payload) {
    const type = { weekly: `第${payload.week}周成长周报`, graduation: '30天结营成果', welcome: '入营说明', worksheet: `第${payload.week}周练习卡` }[payload.type];
    return `${payload.student.code}_${payload.student.name}_${type}_${payload.asOf}${payload.version ? `_V${payload.version}` : ''}`.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 150);
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  function crc32(bytes) { let crc = 0xffffffff; for (const b of bytes) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8); return (crc ^ 0xffffffff) >>> 0; }
  async function zip(files) {
    const encoder = new TextEncoder(), parts = [], central = []; let offset = 0, centralLength = 0;
    for (const file of files) {
      const name = encoder.encode(file.name), bytes = new Uint8Array(await file.blob.arrayBuffer()), crc = crc32(bytes);
      const local = new Uint8Array(30 + name.length), lv = new DataView(local.buffer); lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x800, true); lv.setUint32(14, crc, true); lv.setUint32(18, bytes.length, true); lv.setUint32(22, bytes.length, true); lv.setUint16(26, name.length, true); local.set(name, 30);
      const entry = new Uint8Array(46 + name.length), ev = new DataView(entry.buffer); ev.setUint32(0, 0x02014b50, true); ev.setUint16(4, 20, true); ev.setUint16(6, 20, true); ev.setUint16(8, 0x800, true); ev.setUint32(16, crc, true); ev.setUint32(20, bytes.length, true); ev.setUint32(24, bytes.length, true); ev.setUint16(28, name.length, true); ev.setUint32(42, offset, true); entry.set(name, 46);
      parts.push(local, bytes); central.push(entry); offset += local.length + bytes.length; centralLength += entry.length;
    }
    const end = new Uint8Array(22), view = new DataView(end.buffer); view.setUint32(0, 0x06054b50, true); view.setUint16(8, files.length, true); view.setUint16(10, files.length, true); view.setUint32(12, centralLength, true); view.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }
  root.CampReports = { snapshotPayload, buildModel, html, pngFiles, zip, download, fileName, esc, stamp, level, stateText };
  if (typeof module === 'object' && module.exports) module.exports = root.CampReports;
})(typeof window === 'object' ? window : globalThis);
