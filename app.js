/* Experience layer: visual/game state never enters the assessment model. */
const $ = id => document.getElementById(id);
const chapters = ['表达与逻辑', '建构与执行', '动力与状态', '信心与探究'];
const dimensionDescriptions = {
  g1: '如何理解文字、抓住重点，把自己的想法讲清楚。',
  g2: '如何理清条件、发现规则，一步步展开推理。',
  g3: '如何整理分散信息，在图形和框架中建立联系。',
  g4: '如何把知道的方法，落实为稳定、完整的行动。',
  g5: '如何找到开始的理由，持续朝着小目标前进。',
  g6: '如何感受压力，以及状态如何影响日常学习。',
  g7: '如何看待自己的进步，在遇到困难后再次尝试。',
  g8: '如何发现细节、提出问题，用证据验证想法。'
};
const gameInfo = {
  odd: { name: '找不同', stamp: '发现一处不同', symbol: '◔', number: '01' },
  memory: { name: '亮灯回声', stamp: '接住三步回声', symbol: '✦', number: '02' },
  slide: { name: '三块归位', stamp: '拼好一幅顺序', symbol: '▦', number: '03' }
};
let idx = 0, answers = Array(questions.length).fill(null), visitedBreaks = new Set();
let playEnabled = true, finishTimer = null, currentView = 'intro', reportScores = null;
let game = null, gameEpoch = 0, gameTimers = [], gameAnimations = [], gamePreview = false;
const earnedGames = new Set();
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let motionOverride = false, reducedMotion = motionPreference.matches;
let pageMotion = null, questionMotion = null, feedbackMotion = null, orbMedia = null, heroArrived = false;
const motion = () => !reducedMotion && window.gsap ? window.gsap : null;
if (window.gsap && window.Flip) gsap.registerPlugin(Flip);

function announce(text) { $('liveStatus').textContent = text; }
function endAnimation(animation) { if (animation) { animation.progress(1); animation.kill(); } }
function settlePageMotion() {
  endAnimation(pageMotion); endAnimation(questionMotion); endAnimation(feedbackMotion);
  pageMotion = null; questionMotion = null; feedbackMotion = null;
}
function syncMotion() {
  reducedMotion = motionPreference.matches || motionOverride;
  document.documentElement.dataset.motion = reducedMotion ? 'off' : 'on';
  $('motionToggle').setAttribute('aria-pressed', String(reducedMotion));
  $('motionToggle').setAttribute('aria-label', reducedMotion ? '切换为动效模式' : '切换为静态模式');
  $('motionLabel').textContent = motionPreference.matches ? '跟随系统静态' : reducedMotion ? '静态模式' : '动效开启';
  $('motionToggle').disabled = motionPreference.matches;
  if (reducedMotion) { settlePageMotion(); clearGameAnimations(); }
  setupOrbMotion();
}
function toggleMotion() {
  if (motionPreference.matches) return;
  motionOverride = !motionOverride; syncMotion();
  announce(reducedMotion ? '已切换为静态模式，互动功能可正常使用。' : '已开启动效。');
}
motionPreference.addEventListener('change', syncMotion);

function setupOrbMotion() {
  if (orbMedia) { orbMedia.revert(); orbMedia = null; }
  const g = motion();
  if (!g || currentView !== 'intro') return;
  orbMedia = g.matchMedia();
  orbMedia.add('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
    const visual = $('heroVisual'), parallax = $('orbParallax');
    const xTo = g.quickTo(parallax, 'x', {duration: .65, ease: 'power3.out'});
    const yTo = g.quickTo(parallax, 'y', {duration: .65, ease: 'power3.out'});
    const move = event => {
      const box = visual.getBoundingClientRect();
      if (!box.width || !box.height) return;
      xTo(((event.clientX - box.left) / box.width - .5) * 15);
      yTo(((event.clientY - box.top) / box.height - .5) * 15);
    };
    const leave = () => { xTo(0); yTo(0); };
    visual.addEventListener('pointermove', move); visual.addEventListener('pointerleave', leave);
    return () => { visual.removeEventListener('pointermove', move); visual.removeEventListener('pointerleave', leave); };
  });
}
function initDimensions() {
  const coordinates = [[50,12],[78,25],[86,50],[78,75],[50,87],[22,75],[14,50],[22,25]];
  $('dimensionNodes').innerHTML = Object.keys(dims).map((key, i) => `<button type="button" class="dimension-node" style="--x:${coordinates[i][0]}%;--y:${coordinates[i][1]}%" data-dimension="${key}" aria-pressed="false" onclick="selectDimension('${key}')"><span class="node-dot" aria-hidden="true"></span>${dims[key].short}</button>`).join('');
}
function selectDimension(key) {
  if (!dims[key]) return;
  document.querySelectorAll('.dimension-node').forEach(node => node.setAttribute('aria-pressed', String(node.dataset.dimension === key)));
  $('coreTitle').textContent = dims[key].short;
  $('coreSubtitle').textContent = `探索维度 ${String(Object.keys(dims).indexOf(key) + 1).padStart(2,'0')}`;
  $('dimensionName').textContent = dims[key].name;
  $('dimensionDescription').textContent = dimensionDescriptions[key];
  const g = motion();
  if (g) {
    endAnimation(feedbackMotion);
    feedbackMotion = g.fromTo($('heroCore'), {scale: .96}, {scale: 1, duration: .45, ease: 'back.out(1.5)', overwrite: true, clearProps: 'transform'});
  }
}
function animateQuestion() {
  endAnimation(questionMotion); questionMotion = null;
  const g = motion(); if (!g) return;
  questionMotion = g.timeline({defaults: {ease: 'power3.out', duration: .35}})
    .from($('qText'), {opacity: 0, y: 10, clearProps: 'opacity,transform'}, 0)
    .from(document.querySelectorAll('#answers .answer'), {opacity: 0, x: 12, stagger: .025, clearProps: 'opacity,transform'}, .04);
}
function animateView(id) {
  const g = motion(); if (!g) return;
  if (id === 'intro' && !heroArrived) {
    heroArrived = true;
    pageMotion = g.timeline({defaults: {duration: .65, ease: 'power3.out'}})
      .from($('introTitle'), {y: 18, opacity: 0, clearProps: 'opacity,transform'}, 0)
      .from(document.querySelector('.hero .lead'), {y: 10, opacity: 0, clearProps: 'opacity,transform'}, .08)
      .from($('heroCore'), {scale: .84, opacity: 0, clearProps: 'opacity,transform'}, .08)
      .from(document.querySelectorAll('.dimension-node'), {scale: .9, opacity: 0, stagger: .025, clearProps: 'opacity,transform'}, .14);
  } else if (id === 'test') animateQuestion();
  else if (id === 'profile') pageMotion = g.from(document.querySelector('.profile-panel'), {x: 18, opacity: 0, duration: .45, ease: 'power3.out', clearProps: 'opacity,transform'});
  else if (id === 'interlude') {
    pageMotion = g.timeline({defaults: {duration: .4, ease: 'power3.out'}})
      .from($('breakTitle'), {y: 9, opacity: 0, clearProps: 'opacity,transform'}, 0)
      .from(document.querySelector('.game-frame'), {y: 12, opacity: 0, clearProps: 'opacity,transform'}, .03);
  } else if (id === 'result') {
    pageMotion = g.timeline({defaults: {duration: .6, ease: 'power3.out'}})
      .from(document.querySelector('.result-hero'), {y: 14, opacity: 0, clearProps: 'opacity,transform'}, 0)
      .from(document.querySelector('#radar polygon:last-of-type'), {scale: .55, opacity: 0, svgOrigin: '190 185', clearProps: 'opacity,transform'}, .1)
      .from(document.querySelectorAll('.mini-bar i'), {scaleX: 0, duration: .7, stagger: .035, clearProps: 'transform'}, .18);
  }
}
function go(id) {
  if (!$(id) || !$(id).classList.contains('view')) return;
  settlePageMotion();
  if (currentView === 'loading' && id !== 'loading' && id !== 'result') { clearTimeout(finishTimer); finishTimer = null; }
  if (id !== 'interlude') clearGame();
  currentView = id;
  document.body.classList.toggle('home-mode', id === 'intro');
  document.querySelectorAll('.view').forEach(view => {
    const active = view.id === id; view.classList.toggle('active', active); view.setAttribute('aria-hidden', String(!active));
  });
  scrollTo({top: 0, behavior: 'instant'});
  const heading = $(id).querySelector('[tabindex="-1"]');
  if (heading) heading.focus({preventScroll: true});
  setupOrbMotion(); animateView(id);
  updateResume();
}
function brandHome(event) { event.preventDefault(); go('intro'); return false; }
function updateResume() {
  const hasAnswers = answers.some(value => value !== null);
  let button = $('resumeButton');
  if (!button) {
    button = document.createElement('button'); button.type = 'button'; button.id = 'resumeButton'; button.className = 'resume-button';
    button.addEventListener('click', resumeTest); document.querySelector('.hero-copy').appendChild(button);
  }
  button.hidden = !hasAnswers;
  button.textContent = `继续本次探索（${answers.filter(value => value !== null).length} / 24）`;
}
function resumeTest() {
  gamePreview = false;
  if (answers.every(value => value !== null)) { renderResult(scores()); go('result'); }
  else { renderQuestion(); go('test'); }
}
$('profileForm').addEventListener('submit', event => { event.preventDefault(); startTest(); });
function startTest() {
  const name = $('name'), grade = $('grade');
  name.removeAttribute('aria-invalid'); grade.removeAttribute('aria-invalid');
  if (!name.value.trim()) { $('formError').textContent = '请填写孩子称呼，昵称即可。'; name.setAttribute('aria-invalid','true'); name.focus(); return; }
  if (!grade.value) { $('formError').textContent = '请选择孩子当前的学段。'; grade.setAttribute('aria-invalid','true'); grade.focus(); return; }
  $('formError').textContent = ''; clearTimeout(finishTimer); finishTimer = null;
  playEnabled = $('playBreaks').checked; idx = 0; answers.fill(null); visitedBreaks.clear(); earnedGames.clear(); gamePreview = false; reportScores = null;
  renderQuestion(); go('test');
}
function updateProgress() {
  const done = answers.filter(value => value !== null).length;
  $('progressText').textContent = `${done} / 24`;
  $('progressTrack').setAttribute('aria-valuenow', String(done));
  $('progressTrack').setAttribute('aria-valuetext', `已回答 ${done} 题，共 24 题`);
  $('progressTrack').innerHTML = questions.map((_, i) => `<span aria-hidden="true" class="progress-segment ${answers[i] !== null ? 'done' : i === idx ? 'current' : ''}"></span>`).join('');
  const chapter = Math.floor(idx / 6);
  $('chapterMap').innerHTML = chapters.map((name, i) => {
    const count = answers.slice(i * 6, i * 6 + 6).filter(value => value !== null).length;
    return `<li class="${i === chapter ? 'active' : count === 6 ? 'done' : ''}" ${i === chapter ? 'aria-current="step"' : ''} aria-label="第 ${i+1} 段，${name}，已回答 ${count} 题，共 6 题"><span aria-hidden="true">${count === 6 && i !== chapter ? '✓' : String(i+1).padStart(2,'0')}</span><div>${name}<small>${count} / 6 题</small></div></li>`;
  }).join('');
}
function renderQuestion() {
  endAnimation(questionMotion); endAnimation(feedbackMotion); questionMotion = null; feedbackMotion = null;
  const chapter = Math.floor(idx / 6);
  $('qNumber').textContent = String(idx+1).padStart(2,'0');
  $('chapterLabel').textContent = `第 ${chapter+1} 段 / 共 4 段`;
  $('questionContext').textContent = chapters[chapter];
  $('chapterQuestionCount').textContent = `本段 ${idx % 6 + 1} / 6`;
  $('qText').textContent = $('observer').value.startsWith('学生') ? questions[idx][1].replaceAll('孩子','我') : questions[idx][1];
  $('journeyOrbit').style.setProperty('--angle', `${idx / questions.length * 360}deg`);
  $('prevBtn').disabled = idx === 0; $('nextBtn').textContent = idx === 23 ? '生成学习画像' : '下一题';
  $('nextBtn').disabled = answers[idx] === null;
  $('answers').innerHTML = labels.map((label, i) => `<button type="button" class="answer ${answers[idx] === i+1 ? 'selected' : ''}" aria-pressed="${answers[idx] === i+1}" onclick="choose(${i+1})"><kbd aria-hidden="true">${i+1}</kbd><span>${label}</span><span class="answer-marker" aria-hidden="true"><i></i><i></i><i></i></span><span class="choice-check" aria-hidden="true">✓</span></button>`).join('');
  $('qNote').textContent = '选中后点击下一题，随时可以返回修改。';
  updateProgress();
  if (currentView === 'test') animateQuestion();
}
function choose(value) {
  if (currentView !== 'test' || !Number.isInteger(value) || value < 1 || value > 5) return;
  answers[idx] = value;
  document.querySelectorAll('#answers .answer').forEach((button, i) => {
    button.classList.toggle('selected', i+1 === value); button.setAttribute('aria-pressed', String(i+1 === value));
  });
  $('nextBtn').disabled = false; updateProgress();
  $('qNote').textContent = `已选：${labels[value-1]}。点击下一题继续。`;
  announce(`已选择${labels[value-1]}`);
  const g = motion(), check = document.querySelector('#answers .selected .choice-check');
  if (g && check) {
    endAnimation(feedbackMotion);
    feedbackMotion = g.fromTo(check, {scale: .65}, {scale: 1, duration: .28, ease: 'back.out(2)', overwrite: true, clearProps: 'transform'});
  }
}
function prevQuestion() {
  if (currentView !== 'test' || idx === 0) return;
  idx--; renderQuestion(); $('qText').focus({preventScroll: true});
}
function nextQuestion() {
  if (currentView !== 'test' || answers[idx] === null) return;
  if (idx === 23) { finish(); return; }
  idx++;
  if (playEnabled && idx % 6 === 0 && !visitedBreaks.has(idx)) { visitedBreaks.add(idx); startBreak(); return; }
  renderQuestion(); $('qText').focus({preventScroll: true});
}
addEventListener('keydown', event => {
  if (event.key === 'Escape' && currentView === 'interlude' && gamePreview) { event.preventDefault(); continueBreak(); return; }
  if (currentView !== 'test' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input,select,textarea,[contenteditable=true]')) return;
  const control = event.target.closest('button,a,summary');
  if (/^[1-5]$/.test(event.key)) { event.preventDefault(); choose(Number(event.key)); }
  else if (event.key === 'Enter' && !control) { event.preventDefault(); nextQuestion(); }
  else if (event.key === 'ArrowLeft' && !control) { event.preventDefault(); prevQuestion(); }
});

function clearGameTimers() { gameTimers.forEach(clearTimeout); gameTimers = []; gameEpoch++; }
function clearGameAnimations() { gameAnimations.forEach(endAnimation); gameAnimations = []; }
function clearGame() { clearGameTimers(); clearGameAnimations(); game = null; }
function gameLater(fn, delay) {
  const epoch = gameEpoch;
  const timer = setTimeout(() => {
    gameTimers = gameTimers.filter(item => item !== timer);
    if (epoch === gameEpoch && game && currentView === 'interlude') fn();
  }, delay);
  gameTimers.push(timer);
}
function gameTween(animation) { gameAnimations.push(animation); return animation; }
function shuffled(values) {
  const out = values.slice();
  for (let i = out.length-1; i > 0; i--) { const j = Math.floor(Math.random() * (i+1)); [out[i],out[j]] = [out[j],out[i]]; }
  return out;
}
function setGameStatus(text) { const status = $('gameStatus'); if (status) status.textContent = text; }
function previewGame(kind) { if (!gameInfo[kind]) return; startBreak(kind, true); }
function startBreak(kind, preview = false) {
  settlePageMotion(); clearGame(); gamePreview = preview;
  kind = kind || (idx === 6 ? 'odd' : idx === 12 ? 'memory' : 'slide');
  if (!gameInfo[kind]) return;
  $('breakTag').textContent = preview ? '互动试玩 · 不计分' : `已完成 ${idx} / 24 题 · 不计分互动`;
  $('breakContinue').hidden = true; $('skipBreak').hidden = false;
  $('skipBreak').textContent = preview ? '返回首页' : '跳过，继续测评';
  $('gamePreviewNav').hidden = !preview;
  document.querySelectorAll('.game-tabs button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.game === kind)));
  $('gameFrameTitle').textContent = `探索间奏 ${gameInfo[kind].number} / 03`;
  $('breakEmblem').textContent = gameInfo[kind].symbol;
  $('gameStage').setAttribute('data-kind', kind);
  game = {kind, phase: 'ready'};
  if (kind === 'odd') initOdd(); else if (kind === 'memory') initMemory(); else initSlide();
  renderBreakPassport(); go('interlude');
}
function renderBreakPassport() {
  $('breakPassport').innerHTML = gamePreview ? '<span>三种互动都可以试玩；按 Esc 返回首页。</span>' : `<div class="passport-mini" aria-hidden="true">${Object.keys(gameInfo).map(kind => `<i class="${earnedGames.has(kind) ? 'earned' : ''}">${earnedGames.has(kind) ? '✓' : gameInfo[kind].symbol}</i>`).join('')}</div><span>本次互动纪念 · ${earnedGames.size} / 3</span>`;
}
function initOdd() {
  game.target = Math.floor(Math.random() * 12); game.direction = Math.random() < .5 ? 0 : 180; game.misses = 0;
  $('breakTitle').innerHTML = '眼力热身，<br>找到一个不同。';
  $('breakDescription').innerHTML = '12 个圆环里，有一个缺口方向不同。<br>看一眼，再轻轻点出它。';
  const normal = game.direction === 0 ? '上' : '下', different = game.direction === 0 ? '右' : '左';
  $('gameStage').innerHTML = `<p class="game-kicker">找不同 · 发现一处小变化</p><div class="odd-grid" role="group" aria-label="12个圆环，找出缺口方向不同的一个">${Array.from({length:12}, (_, i) => `<button type="button" id="oddCell${i}" class="odd-cell" onclick="pickOdd(${i})" aria-label="第 ${i+1} 格，缺口朝${i === game.target ? different : normal}"><span aria-hidden="true" class="odd-glyph" style="transform:rotate(${game.direction+(i === game.target ? 90 : 0)}deg)"></span></button>`).join('')}</div><button type="button" class="game-action secondary" onclick="hintOdd()">给我一个提示</button><p class="game-status" id="gameStatus" role="status" aria-live="polite">留意圆环缺口的方向。</p>`;
}
function pickOdd(i) {
  if (!game || game.kind !== 'odd' || game.phase === 'resolving' || currentView !== 'interlude' || !Number.isInteger(i) || i < 0 || i > 11) return;
  const cell = $(`oddCell${i}`), g = motion();
  if (i === game.target) {
    game.phase = 'resolving'; cell.classList.add('found'); setGameStatus('发现了！这个缺口换了方向。');
    if (g) gameTween(g.fromTo(cell, {scale: 1}, {scale: 1.09, repeat: 1, yoyo: true, duration: .16, ease: 'power2.out', clearProps: 'transform'}));
    gameLater(() => completeBreak('眼力在线！','那个不一样的缺口，被你发现了。'), reducedMotion ? 0 : 390);
    return;
  }
  game.misses++; cell.classList.add('miss');
  if (g) gameTween(g.timeline().to(cell,{x:-3,duration:.07}).to(cell,{x:3,duration:.1}).to(cell,{x:0,duration:.1,clearProps:'transform'}));
  gameLater(() => cell.classList.remove('miss'), 350);
  setGameStatus('这个方向和大多数一样，再看看缺口。'); if (game.misses >= 2) hintOdd();
}
function hintOdd() {
  if (!game || game.kind !== 'odd' || game.phase === 'resolving') return;
  $(`oddCell${game.target}`).classList.add('hint'); setGameStatus('看一看虚线圈住的这一格，缺口换了方向。');
}
function initMemory() {
  game.sequence = shuffled([0,1,2,3]).slice(0,3); game.input = 0; game.phase = 'ready';
  $('breakTitle').innerHTML = '记住三步，<br>把亮灯顺序点回来。';
  $('breakDescription').innerHTML = '先播放一次，记住三个亮起的位置。<br>然后按同样顺序点回来；随时可以重播。';
  $('gameStage').innerHTML = `<div class="memory-progress" id="memoryProgress" aria-hidden="true"><span>三步回声</span><i></i><i></i><i></i></div><div class="memory-grid" role="group" aria-label="四个灯格，复现三步亮灯顺序">${[0,1,2,3].map(i => `<button type="button" class="memory-pad" id="memoryPad${i}" onclick="pickMemory(${i})" disabled aria-label="${['左上','右上','左下','右下'][i]} ${i+1} 号灯"><span>${i+1}</span><small id="memoryStep${i}" aria-hidden="true"></small></button>`).join('')}</div><div class="game-controls"><button type="button" class="game-action" id="memoryPlay" onclick="playMemory()">播放顺序</button><button type="button" class="game-action secondary" id="memoryHint" onclick="hintMemory()">看顺序提示</button></div><p class="sequence-hint" id="sequenceHint" hidden></p><p class="game-status" id="gameStatus" role="status" aria-live="polite">准备好后，点“播放顺序”。</p>`;
}
function updateMemoryProgress() {
  document.querySelectorAll('#memoryProgress i').forEach((node, i) => node.classList.toggle('done', i < game.input));
}
function playMemory() {
  if (!game || game.kind !== 'memory' || currentView !== 'interlude') return;
  const playbackFocus = document.activeElement === $('memoryPlay');
  clearGameTimers(); clearGameAnimations(); game.phase = 'playing'; game.input = 0; updateMemoryProgress();
  $('memoryPlay').disabled = true; $('memoryPlay').textContent = '正在播放'; $('memoryHint').disabled = true; $('sequenceHint').hidden = true;
  [0,1,2,3].forEach(i => { const pad = $(`memoryPad${i}`); pad.disabled = true; pad.classList.remove('lit','accepted','miss'); $(`memoryStep${i}`).textContent = ''; });
  setGameStatus('看好亮起的位置，先不要点。');
  const on = reducedMotion ? 1000 : 700, gap = 320, lead = 400;
  game.sequence.forEach((cell, step) => {
    gameLater(() => {
      $(`memoryPad${cell}`).classList.add('lit'); $(`memoryStep${cell}`).textContent = `第 ${step+1} 步`;
      setGameStatus(`第 ${step+1} 步：${['左上','右上','左下','右下'][cell]} ${cell+1} 号灯。`);
      const g = motion(); if (g) gameTween(g.fromTo($(`memoryPad${cell}`),{scale:1},{scale:1.035,repeat:1,yoyo:true,duration:.18,ease:'power2.out',clearProps:'transform'}));
    }, lead + step * (on + gap));
    gameLater(() => { $(`memoryPad${cell}`).classList.remove('lit'); $(`memoryStep${cell}`).textContent = ''; }, lead + step * (on + gap) + on);
  });
  gameLater(() => {
    game.phase = 'input'; [0,1,2,3].forEach(i => $(`memoryPad${i}`).disabled = false);
    $('memoryPlay').disabled = false; $('memoryPlay').textContent = '再播放一次'; $('memoryHint').disabled = false;
    setGameStatus('轮到你了：按同样顺序点三下。');
    if (playbackFocus && (document.activeElement === $('memoryPlay') || document.activeElement === document.body)) $('memoryPad0').focus({preventScroll:true});
  }, lead + 3 * (on + gap));
}
function pickMemory(i) {
  if (!game || game.kind !== 'memory' || game.phase !== 'input' || currentView !== 'interlude' || !Number.isInteger(i) || i < 0 || i > 3) return;
  [0,1,2,3].forEach(n => $(`memoryPad${n}`).classList.remove('accepted','miss'));
  if (i !== game.sequence[game.input]) {
    game.input = 0; updateMemoryProgress(); $(`memoryPad${i}`).classList.add('miss');
    setGameStatus('这次顺序有一点不同。可以重播，也可以看提示。'); return;
  }
  game.input++; updateMemoryProgress(); $(`memoryPad${i}`).classList.add('accepted');
  const g = motion(); if (g) gameTween(g.fromTo($(`memoryPad${i}`),{scale:.96},{scale:1,duration:.3,ease:'back.out(2)',overwrite:true,clearProps:'transform'}));
  if (game.input === 3) { completeBreak('三步，全接住了。','小小的亮灯顺序，也能轻松掌握。'); return; }
  setGameStatus(`已接住 ${game.input} / 3 步，继续下一格。`);
}
function hintMemory() {
  if (!game || game.kind !== 'memory' || game.phase === 'playing') return;
  $('sequenceHint').hidden = false; $('sequenceHint').textContent = `提示顺序：${game.sequence.map(n => `${n+1}号`).join(' · ')}`;
  if (game.phase === 'ready') { game.phase = 'input'; [0,1,2,3].forEach(i => $(`memoryPad${i}`).disabled = false); }
  setGameStatus('照着提示点一遍，也算完成这一小关。');
}
function slideNeighbours(blank) { return [0,1,2,3].filter(i => Math.abs(Math.floor(i/2)-Math.floor(blank/2)) + Math.abs(i%2-blank%2) === 1); }
function newSlideBoard() {
  const board = [1,2,3,0]; let previous = -1; const steps = Math.random() < .5 ? 3 : 5;
  for (let j = 0; j < steps; j++) {
    const blank = board.indexOf(0), next = shuffled(slideNeighbours(blank).filter(i => i !== previous))[0];
    [board[blank],board[next]] = [board[next],board[blank]]; previous = blank;
  }
  return board;
}
function initSlide() {
  game.board = newSlideBoard();
  $('breakTitle').innerHTML = '三块归位，<br>让小方格排好队。';
  $('breakDescription').innerHTML = '点击空格旁边的数字，把它移进空位。<br>目标是上排 1、2，下排 3、空格。';
  $('gameStage').innerHTML = '<div class="slide-heading"><p class="game-kicker">三块归位 · 一步步靠近答案</p><div class="slide-target" aria-label="目标排列：上排1、2，下排3、空格"><span>1</span><span>2</span><span>3</span><span class="target-empty" aria-hidden="true"></span></div></div><div class="slide-grid" id="slideGrid" role="group" aria-label="2乘2数字移动拼图"></div><button type="button" class="game-action secondary" onclick="hintSlide()">提示下一步</button><p class="game-status" id="gameStatus" role="status" aria-live="polite">只有空格旁边的数字可以移动。</p>';
  renderSlide();
}
function renderSlide(focusValue) {
  const grid = $('slideGrid'), blank = game.board.indexOf(0), legal = slideNeighbours(blank);
  if (!grid.children.length) {
    [1,2,3].forEach(value => { const tile = document.createElement('button'); tile.type = 'button'; tile.id = `slideTile${value}`; tile.className = 'slide-tile'; tile.textContent = value; tile.dataset.value = value; tile.addEventListener('click', () => { if (game && game.kind === 'slide') moveSlide(game.board.indexOf(value)); }); grid.appendChild(tile); });
    const empty = document.createElement('div'); empty.id = 'slideEmpty'; empty.className = 'slide-empty'; empty.setAttribute('role','img'); empty.setAttribute('aria-label','空位'); empty.innerHTML = '<span>空位</span>'; grid.appendChild(empty);
  }
  game.board.forEach((value, i) => {
    const node = value ? $(`slideTile${value}`) : $('slideEmpty');
    if (value) { node.disabled = !legal.includes(i); node.classList.remove('hint'); node.setAttribute('aria-label', `数字 ${value}，${legal.includes(i) ? '移入空位' : '当前不可移动'}`); }
    grid.appendChild(node);
  });
  if (focusValue) {
    const button = $(`slideTile${focusValue}`);
    if (button && !button.disabled) button.focus({preventScroll:true});
    else $(`slideTile${game.board[legal[0]]}`).focus({preventScroll:true});
  }
}
function moveSlide(i) {
  if (!game || game.kind !== 'slide' || game.phase === 'resolving' || currentView !== 'interlude' || !Number.isInteger(i)) return;
  const blank = game.board.indexOf(0); if (!slideNeighbours(blank).includes(i)) return;
  clearGameAnimations();
  const state = motion() && window.Flip ? Flip.getState(document.querySelectorAll('#slideGrid .slide-tile')) : null;
  const value = game.board[i]; [game.board[blank],game.board[i]] = [game.board[i],game.board[blank]];
  renderSlide(value);
  if (state) gameTween(Flip.from(state,{duration:.34,ease:'power3.inOut',absolute:false,scale:false}));
  if (game.board.join(',') === '1,2,3,0') {
    game.phase = 'resolving'; setGameStatus('都归位了，刚刚好。');
    gameLater(() => completeBreak('三块归位，收工。','每一步小移动，都在靠近答案。'), reducedMotion ? 0 : 430); return;
  }
  setGameStatus('移动成功。再看看下一个空位。');
}
function slideSolution(board) {
  const queue = [{board:board.slice(),path:[]}], seen = new Set([board.join(',')]);
  for (let i = 0; i < queue.length; i++) {
    const item = queue[i]; if (item.board.join(',') === '1,2,3,0') return item.path;
    const blank = item.board.indexOf(0);
    for (const next of slideNeighbours(blank)) {
      const copy = item.board.slice(); [copy[blank],copy[next]] = [copy[next],copy[blank]]; const key = copy.join(',');
      if (!seen.has(key)) { seen.add(key); queue.push({board:copy,path:[...item.path,next]}); }
    }
  }
  return [];
}
function hintSlide() {
  if (!game || game.kind !== 'slide' || game.phase === 'resolving') return;
  const next = slideSolution(game.board)[0]; if (next === undefined) return;
  const value = game.board[next]; [1,2,3].forEach(v => $(`slideTile${v}`).classList.remove('hint'));
  $(`slideTile${value}`).classList.add('hint'); setGameStatus(`试着把数字 ${value} 移进空格。`);
}
function completeBreak(title = '这一小关，完成。', description = '回到真实的日常印象。') {
  if (!game || currentView !== 'interlude') return;
  const kind = game.kind; if (!gamePreview) earnedGames.add(kind);
  clearGame(); renderBreakPassport();
  $('gameStage').innerHTML = `<div class="game-complete"><div class="game-success-orbit" aria-hidden="true">${Array.from({length:8},()=>'<i class="game-success-particle"></i>').join('')}<span class="game-done-mark">✓</span></div><h3>${title}</h3><p>${description}</p><span class="game-stamp-note">${gamePreview ? '试玩完成 · 不计入本次探索记录' : `互动纪念：${gameInfo[kind].stamp} · 与测评分数无关`}</span><button type="button" class="game-action" id="gameDoneContinue" onclick="continueBreak()">${gamePreview ? '返回首页' : '继续测评'}</button></div>`;
  $('breakContinue').hidden = false; $('breakContinue').textContent = gamePreview ? '返回首页' : '继续测评'; $('skipBreak').hidden = true;
  $('gameDoneContinue').focus({preventScroll:true}); announce('小游戏完成，可继续探索。互动不会影响任何分数。');
  const g = motion();
  if (g) {
    const particles = document.querySelectorAll('.game-success-particle');
    gameTween(g.timeline({defaults:{ease:'power3.out'}})
      .from(document.querySelector('.game-done-mark'),{scale:.55,opacity:0,duration:.5,ease:'back.out(1.8)'},0)
      .to(particles,{x:i=>Math.cos(i*Math.PI/4)*64,y:i=>Math.sin(i*Math.PI/4)*64,scale:.6,opacity:0,duration:.75,stagger:.012},.02)
      .from(document.querySelector('.game-complete h3'),{y:8,opacity:0,duration:.4,clearProps:'opacity,transform'},.1));
  }
}
function continueBreak() {
  if (currentView !== 'interlude') return;
  const preview = gamePreview; clearGame(); gamePreview = false;
  if (preview) go('intro'); else { renderQuestion(); go('test'); }
}
function finish() {
  if (answers.some(value => value === null)) return;
  clearTimeout(finishTimer); go('loading');
  finishTimer = setTimeout(() => { finishTimer = null; renderResult(scores()); go('result'); }, reducedMotion ? 0 : 700);
}
function renderResult(s) {
  reportScores = {...s}; renderResultBase(s);
  Array.from($('dimensionList').children).forEach((row, i) => {
    const key = Object.keys(dims)[i], button = document.createElement('button');
    button.type = 'button'; button.className = row.className; button.innerHTML = row.innerHTML; button.dataset.dimension = key;
    button.setAttribute('aria-pressed','false'); button.setAttribute('aria-controls','dimensionInsight');
    button.addEventListener('click', () => inspectResultDimension(key)); row.replaceWith(button);
  });
  $('explorerPassport').innerHTML = `<div class="passport-summary"><span aria-hidden="true">✳</span><div><b>24 个观察，已完成。</b><small>互动纪念只记录体验，不代表能力等级。</small></div></div><div class="passport-badges">${Object.keys(gameInfo).map(kind => `<span class="passport-badge ${earnedGames.has(kind) ? 'earned' : ''}" aria-label="${gameInfo[kind].name}，${earnedGames.has(kind) ? '已完成' : '未参与或已跳过'}"><i aria-hidden="true">${earnedGames.has(kind) ? '✓' : gameInfo[kind].symbol}</i>${gameInfo[kind].name}</span>`).join('')}</div>`;
  $('insightTitle').textContent = '从一个维度，走进真实日常。';
  $('insightText').textContent = '点击上方任一维度，查看可以继续观察或尝试的具体动作。';
}
function inspectResultDimension(key) {
  if (!reportScores || !dims[key]) return;
  document.querySelectorAll('#dimensionList button').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.dimension === key)));
  const needsSupport = support(key, reportScores[key]) >= 2;
  $('insightTitle').textContent = `${dims[key].name} · ${needsSupport ? '可以尝试' : '继续观察'}`;
  $('insightText').textContent = needsSupport ? supportCopy[key] : `${dimensionDescriptions[key]}可以在不同任务和场景中记录具体表现，观察它是否稳定。`;
}
function restart() {
  clearTimeout(finishTimer); finishTimer = null; clearGame();
  answers.fill(null); visitedBreaks.clear(); earnedGames.clear(); reportScores = null; idx = 0; gamePreview = false;
  announce('本次答案已清空，可重新开始探索。'); go('intro');
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && game.kind === 'memory' && game.phase === 'playing') {
    clearGameTimers(); clearGameAnimations(); game.phase = 'ready'; game.input = 0; updateMemoryProgress();
    [0,1,2,3].forEach(i => { $(`memoryPad${i}`).classList.remove('lit','accepted','miss'); $(`memoryPad${i}`).disabled = true; $(`memoryStep${i}`).textContent = ''; });
    $('memoryPlay').disabled = false; $('memoryPlay').textContent = '重新播放'; $('memoryHint').disabled = false;
    setGameStatus('回到这里后，可以重新播放一次亮灯顺序。');
  }
});
addEventListener('beforeprint', settlePageMotion);
addEventListener('pagehide', () => { clearTimeout(finishTimer); clearGame(); settlePageMotion(); if (orbMedia) orbMedia.revert(); });
initDimensions(); syncMotion(); updateResume(); animateView('intro');
