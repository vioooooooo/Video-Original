(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Camp399 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const STORAGE_KEY = 'pivotstudy.camp399.v1';
  const STORAGE_FORMAT = 'camp399-image-pool-v1';
  const IMAGE_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const MAX_BACKUP_BYTES = 60 * 1024 * 1024;
  const LEVELS = ['需带做', '提示后能', '可独立'];
  const OBSERVATIONS = ['自己找出卡点', '选对下一步', '讲清关键一步'];
  const STEP_NAMES = { say: '当天说', do: '隔天做', resay: '三天后再说' };
  const DAY = 86400000;
  const clone = value => JSON.parse(JSON.stringify(value));
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const uid = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'c399-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  const now = () => new Date().toISOString();
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function touch(object) { object.updatedAt = now(); return object; }
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const time = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
  }
  function dateOnly(value) {
    const raw = String(value || '');
    if (validDate(raw)) return raw;
    if (!/^\d{4}-\d{2}-\d{2}T/.test(raw)) return '';
    if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)) return validDate(raw.slice(0, 10)) ? raw.slice(0, 10) : '';
    const parsed = new Date(raw);
    if (!Number.isFinite(parsed.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(parsed);
  }
  function attemptTime(value) {
    const raw = String(value || '');
    const normalized = validDate(raw) ? raw + 'T00:00:00+08:00' : raw && !/(Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw + '+08:00' : raw;
    const parsed = Date.parse(normalized);
    return Number.isFinite(parsed) ? parsed : -Infinity;
  }
  function addDays(date, days) {
    if (!validDate(date)) throw new Error('日期格式应为 YYYY-MM-DD，且必须是真实日期。');
    return new Date(Date.parse(date + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);
  }
  function nextMonday(date = today()) { const day = new Date(date + 'T00:00:00Z').getUTCDay(); return addDays(date, (8 - day) % 7); }
  function emptyState() { return { schemaVersion: 1, camps: [] }; }
  function observation(overrides = {}) { return { levels: [null, null, null], note: '', date: '', ...clone(overrides) }; }
  function newWeekRecord() {
    return { checkins: {}, attendance: 'unknown', attempts: [], quizAttempts: [], state: observation(), comment: '', next: '', evidence: [], quote: '' };
  }
  function weekRecord(student, week) {
    student.weeks ||= {};
    const key = String(typeof week === 'object' ? week.number : week);
    student.weeks[key] ||= newWeekRecord();
    const record = student.weeks[key];
    for (const [name, value] of Object.entries(newWeekRecord())) if (record[name] === undefined) record[name] = value;
    return record;
  }
  function createStudent(overrides = {}) {
    return { id: uid(), code: '', name: '', grade: '', group: '', teacher: '', baseline: observation(), final: observation(), weeks: {}, topics: [], updatedAt: now(), ...clone(overrides) };
  }
  function question(id, prompt, options, answer, source) { return { id, prompt, options, answer, source }; }
  function defaults() {
    const titles = ['定制与费曼', '高效作业与三级管理', '上课应用', '应试应用'];
    const tasks = [
      [['找出真正不会的题', '攻关卡只写材料、页码和题号；选两三题进入定制卡。'], ['用问、想、查解决', '拍定制卡，并用自己的话说明关键一步。'], ['费曼讲解', '选一道真实题，讲清卡点、解决方法和每一步的理由。'], ['独立验证', '按到期日期完成隔天做或三天后再说，提交简短回执。']],
      [['拆分任务，做好两个一', '把作业拆成小目标，做到桌面单一、任务专一。'], ['专注练习与作业分类', '选专注方法练习；用三级管理判断真实作业题。'], ['定制与讲解', '拍定制卡并选题讲解；没有定制题时可讲当天知识点。'], ['独立执行与复盘', '独立执行一次作业流程，说明一处卡点和下一步。']],
      [['待配置周一任务', '课程尚未定稿，请负责人填写。'], ['待配置周二任务', '课程尚未定稿，请负责人填写。'], ['待配置周三任务', '课程尚未定稿，请负责人填写。'], ['待配置周四任务', '课程尚未定稿，请负责人填写。']],
      [['待配置周一任务', '课程尚未定稿，请负责人填写。'], ['待配置周二任务', '课程尚未定稿，请负责人填写。'], ['待配置周三任务', '课程尚未定稿，请负责人填写。'], ['待配置周四任务', '课程尚未定稿，请负责人填写。']]
    ];
    const weeks = titles.map((title, index) => ({
      number: index + 1, title, ready: index < 2, questionConfirmed: false, passScore: 100,
      draftNote: index < 2 ? '选择题由原达标题改编，需负责人确认选项与通过标准后启用。' : '本周课程与验收标准待定稿。',
      tasks: tasks[index].map(([label, submission], i) => ({ id: 'd' + (i + 1), label, submission })),
      questions: [], criteria: [], originalQuestions: []
    }));
    weeks[0].questions = [
      question('w1q1', '一件事要想确定性做出结果，需要哪两个要素？', ['流程与标准', '题量与速度', '听懂与抄完'], 'A', '第1周原题1'),
      question('w1q2', '“学”的动作针对哪部分内容，标准是什么？', ['会的内容，反复抄写', '不会的内容，定制两三题', '全部内容，每题都做'], 'B', '第1周原题3、4'),
      question('w1q3', '“习”的动作针对哪一部分内容？', ['只针对不会的内容', '只针对考试错题', '会的内容'], 'C', '第1周原题6'),
      question('w1q4', '怎样验证一道题是真的会了？', ['看懂答案就算会', '当天说、隔天做、三天之后还能说', '当天照着做对一次'], 'B', '第1周原题7、10'),
      question('w1q5', '遇到定制下来的不会的题，可以怎样解决？', ['跳过后不再看', '只背最后答案', '问、想、查，再梳理逻辑并验证'], 'C', '第1周原题9')
    ];
    weeks[0].criteria = [
      { id: 'w1c1', label: '拿出一道真实题，指出原来不会的地方' },
      { id: 'w1c2', label: '用自己的话讲清解决过程与关键一步的理由' },
      { id: 'w1c3', label: '说清问、想、查的实际使用及后续验证安排' }
    ];
    weeks[0].originalQuestions = [
      ['1', '一件事要想确定性做出结果，决于哪两个要素？', '流程+标准（流程是做事情的步骤，标准是每个步骤都有指标）'],
      ['2', '学习是一件事吗？这件事有哪两个动作组成？', '是的。学的动作和习的动作。'],
      ['3', '学针对的是哪一部分内容？', '不会的内容。'],
      ['4', '学的动作标准是什么？', '把不会的定制两三题。'],
      ['5', '为什么要定制不会的内容？', '不会的=提分点。'],
      ['6', '习针对的是哪一部分内容？', '会的内容。'],
      ['7', '怎么确定你是真的会了？', '当天说，隔天做，三天之后还能说。'],
      ['8', '平常在学校里做的是学的动作多，还是习的动作多？', '原题答案：学的动作多。此题用于课堂引导，不作为个体统计证据。'],
      ['9', '定制下来的不会的题有哪些方法解决，怎么证明真会？', '问、想、查；梳理逻辑、每一步说明白，再做三步验证。'],
      ['10', '听懂做对是真的会了吗？', '不是或不一定。需完成三步验证。']
    ].map(([id, prompt, answer]) => ({ id, prompt, answer }));
    weeks[1].questions = [
      question('w2q1', '作业很多的时候，首先可以怎么做？', ['不分任务一直做', '用拆分法，把任务拆成小目标', '只挑最容易的题做'], 'B', '第2周原题1、2'),
      question('w2q2', '作业前要做好哪“两个一”？', ['桌面单一、任务专一', '一本练习册、一支笔', '一小时、一口气'], 'A', '第2周原题3'),
      question('w2q3', '下列哪组是原课程的四种专注训练方法？', ['快读、速写、背诵、默写', '看视频、听音乐、聊天、走动', '慢动作、深呼吸、转小球、摸硬币'], 'C', '第2周原题4'),
      question('w2q4', '按本课程原题，哪类题可放在精力不强时做，也是要做对并说明白的重点？', ['一看就会', '想想也会', '咋想不会'], 'B', '第2周原题7、8；沿用原文答案'),
      question('w2q5', '判断一道题确实不会时，原题给出的思考时间是？', ['小学五六分钟，初高中八分钟', '所有年级一分钟', '不设时间，一直想'], 'A', '第2周原题9'),
      question('w2q6', '对“咋想不会”的题，应该怎样处理？', ['直接抄答案后结束', '当作已经会了', '先记攻关卡，作业后问、想、查，再说明白并做出来'], 'C', '第2周原题10')
    ];
    weeks[1].criteria = [
      { id: 'w2c1', label: '实际演示两种专注练习，动作与注意过程可观察' },
      { id: 'w2c2', label: '对一道真实作业题做三级判断并说明理由' },
      { id: 'w2c3', label: '说清该题下一步：选做、重点说明或攻关后定制' }
    ];
    weeks[1].originalQuestions = [
      ['1', '作业很多的时候，我们怎么办？', '拆分法，把任务拆分成小目标。'],
      ['2', '你能接受一组拆分几道题？', '因人而异，提示不要超过十个。'],
      ['3', '作业前要做好哪两个一？', '桌面单一，任务专一。'],
      ['4', '四种常用的专注训练方法是什么？', '慢动作法、深呼吸法、转小球法、摸硬币法。'],
      ['5', '请演示两种专注训练方法。', '做对即可；建议录屏观察专注过程。'],
      ['6', '三级管理指哪三级？', '一看就会、想想也会、咋想不会。'],
      ['7', '哪类题可以放在精力不强的时候做？', '想想也会（沿用原文）。'],
      ['8', '哪类题是作业重点，不仅做对还要说明白？', '想想也会。'],
      ['9', '多长时间可以判断是真的不会？', '小学生五六分钟，初高中八分钟。'],
      ['10', '对于咋想不会的题怎么办？', '先放入攻关卡，作业后问、想、查，把它说明白、做出来。']
    ].map(([id, prompt, answer]) => ({ id, prompt, answer }));
    return weeks;
  }
  function createCamp(overrides = {}) {
    return { id: uid(), name: '399高效学习陪跑营', startDate: nextMonday(), teacher: '', group: '', updatedAt: now(), weeks: defaults(), students: [], snapshots: [], ...clone(overrides) };
  }
  function getWeek(camp, number) {
    const config = camp.weeks.find(w => Number(w.number) === Number(number));
    if (!config) throw new Error('未找到第' + number + '周配置。');
    return config;
  }
  function weekDates(camp, number) {
    const week = Number(typeof number === 'object' ? number.number : number);
    if (!Number.isInteger(week) || week < 1 || week > 5) throw new Error('阶段应为1至5。');
    const start = addDays(camp.startDate, (week - 1) * 7);
    const end = addDays(start, week === 5 ? 1 : 6);
    const startDay = new Date(start + 'T00:00:00Z').getUTCDay();
    const warning = new Date(camp.startDate + 'T00:00:00Z').getUTCDay() !== 1 ? '开营日不是周一；群任务按本阶段内实际周一至周四排定，请核对。' : '';
    const config = week < 5 ? getWeek(camp, week) : { tasks: [] };
    return {
      start, end, warning,
      tasks: config.tasks.map((task, index) => {
        const weekday = index + 1;
        return { id: task.id, label: task.label, weekday, date: addDays(start, (weekday - startDay + 7) % 7) };
      }),
      meeting: week < 5 ? addDays(start, (6 - startDay + 7) % 7) : '',
      graduationStart: addDays(camp.startDate, 28), graduationEnd: addDays(camp.startDate, 29)
    };
  }
  function grade(config, answers = {}, criteria = {}) {
    const questions = Array.isArray(config.questions) ? config.questions : [];
    const required = Array.isArray(config.criteria) ? config.criteria : [];
    const total = questions.length;
    const correct = questions.filter(q => String(answers[q.id] || '').toUpperCase() === q.answer).length;
    const answered = questions.filter(q => typeof answers[q.id] === 'string' && /^[A-Z]$/i.test(answers[q.id]) && answers[q.id].toUpperCase().charCodeAt(0) - 65 < q.options.length).length;
    const score = total ? Math.round(correct / total * 100) : null;
    const unconfigured = !config.ready || config.questionConfirmed !== true || !total || !required.length || questions.some(q => !q.answer || !q.options?.length);
    const knowledgePassed = !unconfigured && answered === total && score >= Number(config.passScore ?? 100);
    const practicePassed = !unconfigured && required.every(c => criteria[c.id] === true);
    return { score, correct, total, answered, knowledgePassed, practicePassed, passed: knowledgePassed && practicePassed, unconfigured, answers: clone(answers), criteria: clone(criteria), configSnapshot: clone(config) };
  }
  function topicProgress(topic, asOf = today()) {
    const cutoff = dateOnly(asOf) || today();
    if (!validDate(topic.startDate)) return { verified: false, steps: [], due: 0, notDue: 0, invalid: ['缺少有效定制日期'], nextDue: '' };
    let predecessorPassed = true, predecessorDate = '';
    const invalid = [];
    const steps = Object.entries(STEP_NAMES).map(([key, label], index) => {
      const due = addDays(topic.startDate, [0, 1, 3][index]);
      const value = topic.steps?.[key] || {};
      const date = dateOnly(value.date);
      const requestedPass = value.status === 'passed';
      const ownPass = requestedPass && !!date && date >= due && date <= cutoff && (key !== 'say' || date === topic.startDate) && (!predecessorDate || date > predecessorDate);
      const passed = predecessorPassed && ownPass;
      if (requestedPass && !ownPass) invalid.push(label + '的日期未满足验证标准');
      if (requestedPass && !predecessorPassed) invalid.push(label + '缺少已完成的前置步骤');
      predecessorPassed = passed;
      predecessorDate = passed ? date : '';
      return { key, label, due, date: date || '', source: String(value.source || ''), note: String(value.note || ''), status: passed ? 'passed' : due > cutoff ? 'not-due' : 'due' };
    });
    return { verified: steps.every(s => s.status === 'passed'), steps, due: steps.filter(s => s.status === 'due').length, notDue: steps.filter(s => s.status === 'not-due').length, invalid, nextDue: steps.find(s => s.status !== 'passed')?.due || '' };
  }
  function topicSummary(student, asOf) {
    const cutoff = dateOnly(asOf) || today();
    const raw = (student.topics || []).filter(topic => validDate(topic.startDate) && topic.startDate <= cutoff).map(topic => ({ topic, ...topicProgress(topic, cutoff) }));
    const unique = new Map();
    const identity = topic => {
      const material = String(topic.material || '').trim().toLowerCase().replace(/\s+/g, '');
      const page = String(topic.page || '').trim().toLowerCase().replace(/^(p\.?|第)/, '').replace(/页$/, '').replace(/\s+/g, '');
      const question = String(topic.question || '').trim().toLowerCase().replace(/^第/, '').replace(/题$/, '').replace(/\s+/g, '');
      return material && page && question ? [material, page, question].join('|') : 'id:' + topic.id;
    };
    for (const item of raw) {
      const key = identity(item.topic); const existing = unique.get(key);
      const rank = value => (value.verified ? 100 : 0) + value.steps.filter(step => step.status === 'passed').length;
      if (!existing || rank(item) > rank(existing)) unique.set(key, item);
    }
    const items = [...unique.values()];
    return { total: items.length, rawTotal: raw.length, duplicates: raw.length - items.length, verified: items.filter(x => x.verified).length, pending: items.filter(x => !x.verified).length, due: items.filter(x => !x.verified && x.due > 0).length, notDue: items.filter(x => !x.verified && !x.due && x.notDue > 0).length, items };
  }
  function summary(camp, student, number, asOf = today()) {
    const config = getWeek(camp, number);
    const record = student.weeks?.[String(number)] || newWeekRecord();
    const cutoff = dateOnly(asOf) || today();
    const dates = weekDates(camp, number);
    const checkins = dates.tasks.map(task => {
      const value = record.checkins?.[task.id] || {};
      const date = dateOnly(value.date) || task.date;
      const future = date > cutoff;
      return { ...task, status: future ? 'missing' : value.status || 'missing', note: String(value.note || ''), submittedDate: date, future, updatedAt: value.updatedAt || '' };
    });
    const attempts = (record.attempts || []).filter(a => a.kind !== 'quiz' && dateOnly(a.at) && dateOnly(a.at) <= cutoff).sort((a, b) => attemptTime(a.at) - attemptTime(b.at));
    const quizAttempts = (record.quizAttempts || []).filter(a => dateOnly(a.at) && dateOnly(a.at) <= cutoff).sort((a, b) => attemptTime(a.at) - attemptTime(b.at));
    const latestAttempt = attempts.at(-1) || null;
    const firstAttempt = attempts[0] || null;
    const knowledgeAttempt = [...attempts, ...quizAttempts].sort((a, b) => attemptTime(a.at) - attemptTime(b.at)).at(-1) || null;
    const unconfigured = !config.ready || config.questionConfirmed !== true || !config.questions.length || !config.criteria.length;
    let assessment = 'pending';
    if (latestAttempt) assessment = latestAttempt.unconfigured ? 'unconfigured' : latestAttempt.passed ? 'passed' : 'needs-practice';
    else if (unconfigured) assessment = 'unconfigured';
    const observed = (value, fallback) => value && (!dateOnly(value.date) || dateOnly(value.date) <= cutoff) ? value : fallback;
    const knowledge = knowledgeAttempt ? { score: knowledgeAttempt.score, correct: knowledgeAttempt.correct, total: knowledgeAttempt.total, status: knowledgeAttempt.unconfigured ? 'unconfigured' : knowledgeAttempt.knowledgePassed ? 'passed' : 'needs-practice' } : { score: null, correct: 0, total: config.questions.length, status: unconfigured ? 'unconfigured' : 'pending' };
    const criteriaList = latestAttempt?.configSnapshot?.criteria || config.criteria;
    const practice = latestAttempt ? { passed: criteriaList.filter(c => latestAttempt.criteria?.[c.id] === true).length, total: criteriaList.length, status: latestAttempt.unconfigured ? 'unconfigured' : latestAttempt.practicePassed ? 'passed' : 'needs-practice' } : { passed: 0, total: criteriaList.length, status: unconfigured ? 'unconfigured' : 'pending' };
    const warnings = [];
    if (dates.warning) warnings.push(dates.warning);
    if (unconfigured) warnings.push(latestAttempt ? '当前验收规则尚未确认，已有验收保留当时标准与判定' : '本周验收规则尚未确认');
    if (!(student.baseline?.levels || []).some(v => v !== null && v !== undefined)) warnings.push('入营未观察');
    return {
      week: Number(number), title: config.title, completed: checkins.filter(c => c.status === 'submitted').length, planned: config.tasks.length,
      needsInfo: checkins.filter(c => c.status === 'needs-info').length, checkins, attendance: dates.meeting > cutoff ? 'unknown' : record.attendance || 'unknown',
      latestAttempt, firstAttempt, attempts, quizAttempts, knowledgeAttempt, assessment, knowledge, practice,
      state: observed(record.state, observation()), comment: record.comment || '', next: record.next || '', quote: record.quote || '', evidence: clone(record.evidence || []),
      topics: topicSummary(student, cutoff), warnings
    };
  }
  function graduation(camp, student, asOf = today()) {
    const weeks = [1, 2, 3, 4].map(n => summary(camp, student, n, asOf));
    const baseline = clone(student.baseline || observation());
    const final = clone(student.final || observation());
    const cutoff = dateOnly(asOf) || today();
    if (dateOnly(baseline.date) > cutoff) baseline.levels = [null, null, null];
    if (dateOnly(final.date) > cutoff) final.levels = [null, null, null];
    const validLevel = level => [0, 1, 2].includes(level);
    const comparableItems = OBSERVATIONS.map((label, i) => ({ label, before: baseline.levels?.[i] ?? null, after: final.levels?.[i] ?? null, comparable: validLevel(baseline.levels?.[i]) && validLevel(final.levels?.[i]) }));
    const comparable = comparableItems.every(x => x.comparable);
    return { weeks, completed: weeks.reduce((n, w) => n + w.completed, 0), planned: weeks.reduce((n, w) => n + w.planned, 0),
      baseline, final, baselineIndependent: (baseline.levels || []).filter(v => v === 2).length, finalIndependent: (final.levels || []).filter(v => v === 2).length,
      baselineObserved: (baseline.levels || []).filter(validLevel).length, finalObserved: (final.levels || []).filter(validLevel).length,
      comparable, comparableItems, topics: topicSummary(student, cutoff), warnings: comparable ? [] : ['缺少同口径前后观察；未观察项不计作0分，不计算提升幅度。'] };
  }
  const row = (line, index, status, message, extra = {}) => ({ line, lineNumber: index + 1, status, message, ...extra });
  function inputLines(text) { return String(text || '').split(/\r?\n/).map((line, index) => ({ line: line.trim(), index })).filter(x => x.line); }
  function normalizeCode(code) { return String(code || '').trim().replace(/^#/, '').toUpperCase(); }
  function splitColumns(line) {
    if (/[\t|｜]/.test(line)) return line.split(/[\t|｜]/).map(x => x.trim());
    if (/[，,]/.test(line)) return line.split(/[，,]/).map(x => x.trim());
    return line.split(/\s+/).map(x => x.trim());
  }
  function parseRoster(text, camp) {
    const seen = new Set();
    return inputLines(text).map(({ line, index }) => {
      const values = splitColumns(line);
      if (/^(学员码|学号|编号)$/i.test(values[0])) return row(line, index, 'duplicate', '表头，已跳过');
      const [rawCode, name, gradeText = '', group = camp?.group || '', teacher = camp?.teacher || ''] = values;
      const code = normalizeCode(rawCode);
      if (!code || !name || values.length < 2 || values.length > 5 || code.length > 40 || name.length > 60 || /[<>]/.test(code)) return row(line, index, 'error', '请按“学员码 姓名 年级 分组 老师”填写，前两项必填。', { reason: 'invalid' });
      if (seen.has(code)) return row(line, index, 'error', '本次名单学员码重复，请核对。', { reason: 'conflict' });
      seen.add(code);
      const existing = (camp?.students || []).find(s => normalizeCode(s.code) === code);
      if (existing) return row(line, index, existing.name === name ? 'duplicate' : 'error', existing.name === name ? '已存在该学员，未重复添加。' : '学员码已属于另一姓名。', { reason: 'conflict', studentId: existing.id });
      return row(line, index, 'ready', '可新增', { student: createStudent({ code, name, grade: gradeText, group, teacher }) });
    });
  }
  function findStudent(line, camp) {
    const students = camp.students || [];
    const cleaned = String(line).replace(/^\[?\d{4}[-/]\d{1,2}[-/]\d{1,2}[^\]|｜]*[\]|｜]\s*/, '');
    const token = cleaned.match(/^#?([^\s|｜:：,，]+)/)?.[1] || '';
    const codeMatches = students.filter(s => normalizeCode(s.code) === normalizeCode(token));
    if (codeMatches.length === 1) return { student: codeMatches[0], rest: cleaned.slice(cleaned.indexOf(token) + token.length).replace(/^[\s|｜:：,，]+/, '') };
    if (codeMatches.length > 1) return { error: '同一学员码对应多人，请先修复名单。', reason: 'conflict' };
    const nameMatches = students.filter(s => s.name === token);
    if (nameMatches.length === 1) return { student: nameMatches[0], rest: cleaned.slice(cleaned.indexOf(token) + token.length).replace(/^[\s|｜:：,，]+/, '') };
    if (nameMatches.length > 1) return { error: '姓名重名，请使用准确的学员码。', reason: 'conflict' };
    return { error: '无法识别学员，请使用“#学员码｜回执”或唯一姓名。', reason: 'unknown' };
  }
  function parseCheckins(text, camp, week, taskId, date = today()) {
    const config = getWeek(camp, week);
    if (!config.tasks.some(t => t.id === taskId)) throw new Error('请选择本周任务。');
    if (!validDate(date)) throw new Error('请选择有效的打卡归属日期。');
    const seen = new Set();
    return inputLines(text).map(({ line, index }) => {
      const found = findStudent(line, camp);
      if (!found.student) return row(line, index, 'error', found.error, { reason: found.reason });
      const studentId = found.student.id;
      if (!found.rest) return row(line, index, 'error', '缺少回执内容，请补充作品位置或完成说明。', { reason: 'invalid', studentId });
      if (seen.has(studentId)) return row(line, index, 'duplicate', '同一批次同一任务的重复回执，未重复计数。', { studentId });
      seen.add(studentId);
      const existing = found.student.weeks?.[String(week)]?.checkins?.[taskId];
      if (existing?.status === 'submitted') return row(line, index, 'duplicate', '该任务已有完成记录；如需修改，请在学员页调整。', { studentId });
      const needsInfo = /未完成|未交|未提交|缺材料|待补|补充材料|请假|没完成|还没/.test(found.rest);
      return row(line, index, 'ready', needsInfo ? '将记为待补充，不计完成' : '可归档', { studentId, taskId, checkin: { status: needsInfo ? 'needs-info' : 'submitted', note: found.rest, date, updatedAt: now() } });
    });
  }
  function parseAnswers(text, camp, week) {
    const config = getWeek(camp, week);
    const seen = new Set();
    return inputLines(text).map(({ line, index }) => {
      const found = findStudent(line, camp);
      if (!found.student) return row(line, index, 'error', found.error, { reason: found.reason });
      const studentId = found.student.id;
      if (seen.has(studentId)) return row(line, index, 'duplicate', '本批次同一学员有多份答案，请单独核对。', { studentId });
      seen.add(studentId);
      const answers = {};
      const pairs = [...found.rest.toUpperCase().matchAll(/(\d+)\s*[:：.、]?\s*([A-Z])/g)];
      if (!pairs.length || !config.questions.length) return row(line, index, 'error', '请按“学员码｜1B 2A 3C”填写，且先配置题库。', { reason: 'invalid', studentId });
      let error = '';
      for (const pair of pairs) {
        const q = config.questions[Number(pair[1]) - 1];
        if (!q) { error = '存在超出本周题量的题号。'; break; }
        if (answers[q.id]) { error = '同一题出现两个答案。'; break; }
        if (pair[2].charCodeAt(0) - 65 >= q.options.length) { error = '存在无效选项。'; break; }
        answers[q.id] = pair[2];
      }
      if (!error && Object.keys(answers).length !== config.questions.length) error = '答案数量不完整，请补齐本周全部选择题。';
      const residual = found.rest.toUpperCase().replace(/\d+\s*[:：.、]?\s*[A-Z]/g, '').replace(/[\s|｜,，;；。]+/g, '');
      if (!error && residual) error = '答案中混有无法识别的文字，请仅保留题号和选项。';
      if (error) return row(line, index, 'error', error, { reason: 'invalid', studentId });
      const result = grade(config, answers, {});
      return row(line, index, 'ready', result.unconfigured ? '可记录选择题结果；题库尚未确认，不能判为达标。' : '可自动判选择题；实操仍待老师验收。', { studentId, answers, result });
    });
  }
  function stable(value) {
    if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
    if (isObject(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
    return JSON.stringify(value);
  }
  function validateBackup(data) {
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch (_) { throw new Error('备份不是有效的 JSON。'); } }
    if (isObject(data) && Array.isArray(data.students) && data.id && !data.camps) data = { schemaVersion: 1, camps: [data] };
    if (!isObject(data) || data.schemaVersion !== 1 || !Array.isArray(data.camps)) throw new Error('请选择399工具导出的版本1备份。');
    const serialized = JSON.stringify(data);
    if (serialized.length > MAX_BACKUP_BYTES) throw new Error('备份超过60 MB，请按营期或小组分开导出。');
    const source = clone(data);
    const unsafeKeys = value => {
      if (!value || typeof value !== 'object') return false;
      return Object.keys(value).some(key => ['__proto__', 'constructor', 'prototype'].includes(key) || unsafeKeys(value[key]));
    };
    if (unsafeKeys(source)) throw new Error('备份包含不安全的对象字段。');
    const validateObservation = value => {
      if (!isObject(value) || !Array.isArray(value.levels) || value.levels.length !== 3 || value.levels.some(level => level !== null && ![0, 1, 2].includes(level)) || (value.date && !validDate(value.date))) throw new Error('观察记录必须使用三个固定项目及未观察、带做、提示、独立四种状态。');
    };
    if (source.camps.length > 200) throw new Error('营期数量超出限制。');
    const ids = new Set();
    for (const camp of source.camps) {
      if (!isObject(camp) || !camp.id || typeof camp.id !== 'string' || typeof camp.name !== 'string' || !validDate(camp.startDate) || !Array.isArray(camp.weeks) || !Array.isArray(camp.students)) throw new Error('营期结构或开营日期无效。');
      if (ids.has(camp.id)) throw new Error('备份中营期编号重复。');
      ids.add(camp.id);
      if (camp.students.length > 10000) throw new Error('单营学员数量超出限制。');
      const studentIds = new Set(); const studentCodes = new Set();
      for (const student of camp.students) {
        if (!isObject(student) || typeof student.id !== 'string' || typeof student.code !== 'string' || typeof student.name !== 'string' || !student.code || !student.name) throw new Error('学员缺少编号、学员码或姓名。');
        if (studentIds.has(student.id) || studentCodes.has(normalizeCode(student.code))) throw new Error('备份中的学员编号或学员码重复。');
        studentIds.add(student.id); studentCodes.add(normalizeCode(student.code));
        if (student.weeks !== undefined && !isObject(student.weeks)) throw new Error('学员周记录无效。');
        if (student.topics !== undefined && !Array.isArray(student.topics)) throw new Error('定制题记录无效。');
        student.weeks ||= {}; student.topics ||= []; student.baseline ||= observation(); student.final ||= observation();
        validateObservation(student.baseline); validateObservation(student.final);
        for (const topic of student.topics) {
          if (!isObject(topic) || typeof topic.id !== 'string' || !validDate(topic.startDate) || !isObject(topic.steps) || ['material', 'page', 'question'].some(key => typeof topic[key] !== 'string')) throw new Error('定制题的材料、页码、题号、日期或三步记录无效。');
          for (const step of Object.values(topic.steps)) if (!isObject(step) || !['passed', 'pending'].includes(step.status) || (step.date && !validDate(step.date))) throw new Error('定制题验证步骤或实际日期无效。');
        }
        for (const record of Object.values(student.weeks)) {
          if (!isObject(record) || (record.checkins !== undefined && !isObject(record.checkins)) || (record.attempts !== undefined && !Array.isArray(record.attempts)) || (record.quizAttempts !== undefined && !Array.isArray(record.quizAttempts)) || (record.evidence !== undefined && !Array.isArray(record.evidence))) throw new Error('学员周记录字段格式无效。');
          if (record.state !== undefined) validateObservation(record.state);
          for (const value of Object.values(record.checkins || {})) if (!isObject(value) || !['submitted', 'needs-info', 'missing'].includes(value.status) || (value.date && !validDate(value.date))) throw new Error('打卡状态或归属日期无效。');
          for (const attempt of [...(record.attempts || []), ...(record.quizAttempts || [])]) if (!isObject(attempt) || typeof attempt.id !== 'string' || !dateOnly(attempt.at) || !isObject(attempt.answers) || !isObject(attempt.criteria)) throw new Error('验收记录缺少编号、实际日期、答案或评分依据。');
          for (const evidence of record.evidence || []) {
            if (!isObject(evidence) || typeof evidence.dataUrl !== 'string' || !IMAGE_PATTERN.test(evidence.dataUrl) || evidence.dataUrl.length > 8 * 1024 * 1024) throw new Error('证据图片格式无效或单张超过6 MB。');
          }
        }
      }
      const weekNumbers = new Set();
      for (const week of camp.weeks) {
        if (!isObject(week) || ![1, 2, 3, 4].includes(Number(week.number)) || weekNumbers.has(Number(week.number)) || !Array.isArray(week.tasks) || !Array.isArray(week.questions) || !Array.isArray(week.criteria)) throw new Error('每周任务或题库结构无效。');
        if (typeof week.title !== 'string' || !Number.isFinite(Number(week.passScore ?? 100)) || Number(week.passScore ?? 100) < 0 || Number(week.passScore ?? 100) > 100) throw new Error('主题名称或选择题通过分数无效。');
        weekNumbers.add(Number(week.number));
        for (const list of [week.tasks, week.questions, week.criteria]) {
          const itemIds = new Set();
          for (const item of list) {
            if (!isObject(item) || typeof item.id !== 'string' || !item.id || itemIds.has(item.id) || ['__proto__', 'constructor', 'prototype'].includes(item.id)) throw new Error('任务或题目编号无效或重复。');
            itemIds.add(item.id);
          }
        }
        if (week.tasks.length !== 4) throw new Error('每周应配置四个群任务。');
        for (const task of week.tasks) if (typeof task.label !== 'string' || (task.submission !== undefined && typeof task.submission !== 'string')) throw new Error('群任务名称或提交说明无效。');
        for (const criterion of week.criteria) if (typeof criterion.label !== 'string') throw new Error('实操评分点无效。');
        for (const q of week.questions) if (typeof q.prompt !== 'string' || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 26 || q.options.some(option => typeof option !== 'string' || !option.trim()) || !/^[A-Z]$/.test(q.answer) || q.answer.charCodeAt(0) - 65 >= q.options.length) throw new Error('选择题题干、选项或答案格式无效。');
      }
      if (weekNumbers.size !== 4) throw new Error('备份缺少四周配置。');
      camp.snapshots ||= [];
      if (!Array.isArray(camp.snapshots)) throw new Error('报告版本记录无效。');
      for (const snap of camp.snapshots) if (!isObject(snap) || typeof snap.id !== 'string') throw new Error('报告版本编号无效。');
    }
    return source;
  }
  function exportBackup(value) {
    const state = value?.camps ? value : { schemaVersion: 1, camps: [value] };
    return { ...validateBackup(state), exportedAt: now(), tool: 'PivotStudy Camp399' };
  }
  function configOf(camp) {
    const result = clone(camp);
    delete result.students; delete result.snapshots; delete result.updatedAt;
    return result;
  }
  function studentForComparison(student) {
    const normalized = clone(student);
    // Opening a student creates an empty week record for the editor. Compare
    // those missing/default records equally without changing either backup.
    for (let week = 1; week <= 4; week++) weekRecord(normalized, week);
    return normalized;
  }
  function planMerge(local, incoming) {
    const base = validateBackup(local); const input = validateBackup(incoming);
    const additions = []; const conflicts = []; let unchanged = 0;
    for (const source of input.camps) {
      const target = base.camps.find(c => c.id === source.id);
      if (!target) { additions.push({ kind: 'camp', campId: source.id, incoming: clone(source), label: source.name }); continue; }
      if (stable(configOf(target)) !== stable(configOf(source))) conflicts.push({ id: 'config:' + source.id, campId: source.id, kind: 'config', label: source.name + '：营期或题库配置', local: configOf(target), incoming: configOf(source) });
      for (const student of source.students) {
        const existing = target.students.find(s => s.id === student.id || normalizeCode(s.code) === normalizeCode(student.code));
        if (!existing) { additions.push({ kind: 'student', campId: source.id, incoming: clone(student), label: student.code + ' ' + student.name }); continue; }
        if (stable(studentForComparison(existing)) === stable(studentForComparison(student))) { unchanged++; continue; }
        conflicts.push({ id: 'student:' + source.id + ':' + existing.id, campId: source.id, studentId: existing.id, kind: 'student', label: student.code + ' ' + student.name, local: clone(existing), incoming: clone(student) });
      }
      for (const snap of source.snapshots || []) {
        const existing = target.snapshots.find(s => s.id === snap.id);
        if (!existing) additions.push({ kind: 'snapshot', campId: source.id, incoming: clone(snap), label: snap.id });
        else if (stable(existing) === stable(snap)) unchanged++;
        else conflicts.push({ id: 'snapshot:' + source.id + ':' + snap.id, campId: source.id, kind: 'snapshot', label: '报告版本 ' + snap.id, local: clone(existing), incoming: clone(snap) });
      }
    }
    return { base, incoming: input, additions, conflicts, unchanged };
  }
  function applyMerge(plan, choices = {}) {
    const result = validateBackup(plan.base);
    for (const addition of plan.additions) {
      if (addition.kind === 'camp') { if (!result.camps.some(c => c.id === addition.campId)) result.camps.push(clone(addition.incoming)); continue; }
      const camp = result.camps.find(c => c.id === addition.campId);
      if (!camp) continue;
      const field = addition.kind === 'student' ? 'students' : 'snapshots';
      if (!camp[field].some(item => item.id === addition.incoming.id)) camp[field].push(clone(addition.incoming));
    }
    for (const conflict of plan.conflicts) {
      if (choices[conflict.id] !== 'incoming') continue;
      const camp = result.camps.find(c => c.id === conflict.campId);
      if (!camp) continue;
      if (conflict.kind === 'config') { const students = camp.students; const snapshots = camp.snapshots; Object.assign(camp, clone(conflict.incoming), { students, snapshots }); }
      else {
        const field = conflict.kind === 'student' ? 'students' : 'snapshots';
        const index = camp[field].findIndex(item => item.id === (conflict.studentId || conflict.local.id));
        const replacement = clone(conflict.incoming);
        if (conflict.kind === 'student' && replacement.id !== conflict.studentId) {
          const incomingId = replacement.id; replacement.id = conflict.studentId;
          for (const snapshot of camp.snapshots) if (snapshot.studentId === incomingId) snapshot.studentId = replacement.id;
        }
        if (index >= 0) camp[field][index] = replacement;
      }
      touch(camp);
    }
    return validateBackup(result);
  }
  function storageEnvelope(state) {
    const images = [], indices = new Map();
    function pack(value, key) {
      if (key === 'dataUrl' && typeof value === 'string' && IMAGE_PATTERN.test(value)) {
        let index = indices.get(value);
        if (index === undefined) { index = images.length; images.push(value); indices.set(value, index); }
        return { imageRef: index };
      }
      if (Array.isArray(value)) return value.map(item => pack(item, ''));
      if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, pack(item, name)]));
      return value;
    }
    return { storageFormat: STORAGE_FORMAT, state: pack(state, ''), images };
  }
  function restoreStoredState(value) {
    if (!isObject(value) || value.storageFormat !== STORAGE_FORMAT) return value;
    if (!isObject(value.state) || !Array.isArray(value.images) || value.images.length > 10000) throw new Error('本机图片池结构无效。');
    let poolLength = 0;
    for (const image of value.images) {
      if (typeof image !== 'string' || !IMAGE_PATTERN.test(image) || image.length > 8 * 1024 * 1024) throw new Error('本机图片池包含无效图片。');
      poolLength += image.length;
      if (poolLength > MAX_BACKUP_BYTES) throw new Error('本机图片池超过大小限制。');
    }
    let expandedLength = JSON.stringify(value.state).length;
    if (expandedLength > MAX_BACKUP_BYTES) throw new Error('本机记录超过大小限制。');
    function restore(item, key) {
      if (key === 'dataUrl' && isObject(item)) {
        if (Object.keys(item).length !== 1 || !Object.hasOwn(item, 'imageRef') || !Number.isInteger(item.imageRef) || item.imageRef < 0 || item.imageRef >= value.images.length) throw new Error('本机图片引用无效，原始记录未改动。');
        const image = value.images[item.imageRef];
        expandedLength += image.length - JSON.stringify(item).length;
        if (expandedLength > MAX_BACKUP_BYTES) throw new Error('图片恢复后的备份超过60 MB。');
        return image;
      }
      if (Array.isArray(item)) return item.map(child => restore(child, ''));
      if (isObject(item)) return Object.fromEntries(Object.entries(item).map(([name, child]) => [name, restore(child, name)]));
      return item;
    }
    return restore(value.state, '');
  }
  function load(storage) {
    try {
      const selected = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!selected) return { state: emptyState(), error: '浏览器本地存储不可用，请使用 JSON 备份保存。' };
      const raw = selected.getItem(STORAGE_KEY);
      return { state: raw ? validateBackup(restoreStoredState(JSON.parse(raw))) : emptyState(), error: '' };
    } catch (error) { return { state: emptyState(), error: '本机记录读取失败，原始存储未改动。请先导出或恢复备份。' + error.message }; }
  }
  function save(state, storage) {
    try {
      const selected = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!selected) throw new Error('浏览器本地存储不可用');
      const data = validateBackup(state);
      selected.setItem(STORAGE_KEY, JSON.stringify(storageEnvelope(data)));
      return { ok: true, error: '' };
    } catch (error) { return { ok: false, error: '未能保存到本机，请立即导出 JSON 备份。' + error.message }; }
  }
  return { STORAGE_KEY, LEVELS, OBSERVATIONS, STEP_NAMES, emptyState, createCamp, createStudent, weekRecord, weekDates, summary, graduation,
    parseRoster, parseCheckins, parseAnswers, grade, topicProgress, exportBackup, validateBackup, planMerge, applyMerge, load, save,
    uid, today, esc, touch, addDays, nextMonday, validDate, clone };
});
