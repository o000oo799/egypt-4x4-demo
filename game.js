'use strict';

const config = {
  initialBalance: 10_000,
  reminderEvery: 5,
  stakes: [100, 500, 1000, 2000],
  payouts: new Map([[4,[0,0,0,0,0.1,0.2]],[5,[0.3,0.5,0.7,0.9,1.1,1.3]],[6,[1.5,1.7,1.9,2,2.2,2.4]],[7,[3,3.5,4,4.5,5,5.5]],[8,[6,7,8,9,10,11]],[9,[12,14,16,18,20,22]],[10,[25,29,33,37,41,45]],[11,[55,60,65,70,75,80]],[12,[125,150,175,200,225,250]],[13,[500,650,800,950,1100,1250]],[14,[1500,2000,2500,3000,3500,4000]],[15,[4500,5000,5500,6000,6500,7000]],[16,[7500,8000,8500,9000,9500,9999]]]),
};
const stage = document.querySelector('#stage');
const panel = document.querySelector('#panel');
const panelContent = document.querySelector('#panel-content');
const controls = document.querySelector('#controls');
const values = document.querySelector('#values');
const topPanel = document.querySelector('#top-panel');
const field = document.querySelector('#field');
const money = amount => new Intl.NumberFormat('ru-RU').format(amount) + ' ₽';
const state = {
  stakeIndex: 2,
  balance: config.initialBalance,
  history: [],
  round: null,
  rolling: false,
  showingResult: false,
  viewedRoll: 0,
  autoRemaining: 0,
  sound: false,
};
let audio;
let currentPanel = '';

function place(element, x, y, width, height) {
  element.classList.add('rect');
  element.style.left = 100 * x / 1080 + '%';
  element.style.top = 100 * y / 1920 + '%';
  element.style.width = 100 * width / 1080 + '%';
  element.style.height = 100 * height / 1920 + '%';
  return element;
}

function addButton(action, label, box, options = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.action = action;
  button.className = 'hit ' + (options.className || '');
  button.setAttribute('aria-label', label);
  if (options.label) button.textContent = options.label;
  if (options.node) button.dataset.nodeId = options.node;
  const parent = options.parent ?? controls;
  parent.append(place(button, ...box));
  return button;
}

function addValue(className, box, parent = values) {
  const value = document.createElement('span');
  value.className = 'value ' + className;
  parent.append(place(value, ...box));
  return value;
}

const stake = addValue('', [122, 1550, 119, 50]);
const balance = addValue('', [657, 1550, 165, 50]);
addValue('balance-label', [657, 1510, 164, 33]).textContent = 'ДЕМО-БАЛАНС';
const coefficient = addValue('', [280, 427, 101, 55], topPanel);
const status = addValue('status', [467, 380, 177, 42], topPanel);
const platePreview = addValue('plate-preview', [502, 426, 102, 48], topPanel);
platePreview.setAttribute('role', 'img');
const dieFaces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

function showDice(total) {
  platePreview.hidden = total === undefined;
  if (total === undefined) return;
  const faces = [total];
  platePreview.textContent = faces.map(face => dieFaces[face - 1]).join('');
  platePreview.setAttribute('aria-label', 'Кубики: ' + faces.join(' + '));
}
addButton('payouts', 'Таблица выплат', [354, 378, 52, 48], { node: '48:1609', parent: topPanel });
const previous = addButton('previous', 'Предыдущий бросок', [438, 422, 51, 57], { node: '48:1609', parent: topPanel });
const next = addButton('next', 'Следующий бросок', [620, 422, 53, 57], { node: '48:1609', parent: topPanel });
addButton('menu', 'Меню', [28, 1507, 91, 87], { node: '48:1642' });
const increase = addButton('increase', 'Увеличить ставку', [243, 1505, 54, 48], { node: '48:1642' });
const decrease = addButton('decrease', 'Уменьшить ставку', [243, 1554, 54, 48], { node: '48:1642' });
const chips = config.stakes.map((amount, index) => {
  const button = addButton('chip', 'Ставка ' + money(amount),
    [300 + (index % 2) * 76, 1508 + Math.floor(index / 2) * 48, 74, 42],
    { label: String(amount), className: 'chip', node: '48:1669' });
  button.dataset.index = index;
  return button;
});
const play = addButton('play', 'Ставка — начать раунд', [469, 1469, 169, 169], { node: '54:1394' });
addButton('wallet', 'Демо-баланс', [829, 1512, 76, 82], { node: '74:3343' });
const auto = addButton('auto', 'Автоигра', [914, 1516, 73, 74], {
  node: '74:3333', className: 'utility',
});
const full = addButton('full', 'Полный экран', [990, 1512, 64, 84], { node: '48:1642' });

const columns = [[193, 178], [368, 177], [543, 175], [716, 178]];
const rows = [[626, 178], [812, 179], [999, 181], [1189, 181]];
const outsidePlates = document.querySelector('#outside-plates');
const winRoute = document.querySelector('#win-route');
const tiles = Array.from({ length: 16 }, (_, index) => {
  const row = Math.floor(index / 4);
  const column = index % 4;
  const [x, width] = columns[column];
  const [y, height] = rows[row];
  const cutout = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
  cutout.setAttribute('cx', x + width / 2);
  cutout.setAttribute('cy', y + height / 2);
  cutout.setAttribute('rx', width / 2);
  cutout.setAttribute('ry', height / 2);
  cutout.setAttribute('fill', 'black');
  outsidePlates.append(cutout);
  const holder = place(document.createElement('div'), x, y, width, height);
  holder.classList.add('tile-seat');
  const back = document.createElement('img');
  back.className = 'turn-back';
  back.src = 'def_pl.png';
  back.alt = '';
  const face = document.createElement('img');
  face.className = 'tile-face arriving';
  face.src = 'def_pl.png';
  face.alt = '';
  holder.append(back, face);
  field.append(holder);
  const button = addButton('inspect', 'Ячейка ' + (index + 1), [x + 7, y + 7, width - 14, height - 14]);
  button.dataset.index = index;
  return { face, button, cutout };
});

function stakeAmount() {
  return config.stakes[state.stakeIndex];
}

// Within each row the path is monotone. A link to the next occupied row
// stays between the two rows, so it cannot cross another segment.
function winningPath(rolls, match) {
  const points = [];
  let reverse = false;
  for (const [row, [top, height]] of rows.entries()) {
    const winners = columns.filter((_, col) => rolls[row * columns.length + col] === match);
    if (!winners.length) continue;
    if (reverse) winners.reverse();
    for (const [left, width] of winners) {
      points.push([left + width / 2, top + height / 2]);
    }
    reverse = !reverse;
  }
  return points.length ? 'M' + points.map(point => point.join(' ')).join(' L') : '';
}

function refresh() {
  const round = state.round;
  const selected = round?.rolls[state.viewedRoll];
  const locked = state.rolling || state.showingResult || state.autoRemaining > 0;
  stake.textContent = money(stakeAmount());
  balance.textContent = money(state.balance);
  coefficient.textContent = round && !state.rolling ? String(round.multiplier) : '0.0';
  status.textContent = state.rolling ? 'Ячейка ' + (state.viewedRoll + 1) + ' / 16'
    : round ? (round.payout ? 'Выплата ' + money(round.payout) : 'Без выплаты') : 'Игра не начата';
  showDice(selected);
  previous.disabled = !round || state.rolling || state.viewedRoll === 0;
  next.disabled = !round || state.rolling || state.viewedRoll === round.rolls.length - 1;
  increase.disabled = locked || state.stakeIndex === config.stakes.length - 1;
  decrease.disabled = locked || state.stakeIndex === 0;
  play.disabled = locked;
  chips.forEach((button, index) => {
    button.disabled = locked;
    button.setAttribute('aria-pressed', index === state.stakeIndex);
  });
  auto.setAttribute('aria-pressed', state.autoRemaining > 0);
  winRoute.setAttribute('d', round?.multiplier > 0 && !state.rolling
    ? winningPath(round.rolls, round.match) : '');
  tiles.forEach((tile, index) => {
    const revealed = Boolean(round && index < round.rolls.length);
    tile.button.disabled = !revealed || state.rolling;
    tile.button.setAttribute('aria-label', revealed ? 'Ячейка ' + (index + 1) + ', число ' + round.rolls[index] : 'Ячейка ' + (index + 1));
    tile.face.classList.toggle('inspected', revealed && !state.rolling && index === state.viewedRoll);
    const winner = revealed && !state.rolling && round.multiplier > 0 && round.rolls[index] === round.match;
    tile.face.classList.toggle('match', winner);
    tile.cutout.style.display = winner ? '' : 'none';
  });
}

function setTile(index, roll, turn = false) {
  const { face } = tiles[index];
  face.classList.remove('arriving');
  face.parentElement.classList.toggle('turning', turn);
  face.src = roll === undefined
    ? 'def_pl.png'
    : 'plate_' + String(roll).padStart(2, '0') + '.png';
  face.classList.toggle('revealed', roll !== undefined);
}

function playTone(frequency) {
  if (!state.sound || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state !== 'running') return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(.035, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .12);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + .13);
}

// Motion and tint keyframes from the win/loss clips in the Spine 4.3 export.
async function playResultEffect(outcome) {
  const effect = document.querySelector('#result-effect');
  effect.dataset.outcome = outcome;
  effect.removeAttribute('hidden');
  // The new export spans 40 frames at 30 fps.
  const timing = { duration: 40 * 1000 / 30, fill: 'both' };
  const [easeIn, easeOut] = outcome === 'win'
    ? ['cubic-bezier(0.107111, 0.687549, 0.660606, 1)', 'cubic-bezier(0.333333, 0, 0.67933, 0.073356)']
    : ['cubic-bezier(0.107463, 0.687549, 0.65949, 1)', 'cubic-bezier(0.33443, 0, 0.678275, 0.073356)'];
  const travel = document.querySelector('#girl-travel').animate([
    { offset: 0, transform: 'translateX(0px)', easing: easeIn },
    { offset: 11 / 40, transform: 'translateX(-1578.5697px)' },
    { offset: 32 / 40, transform: 'translateX(-1578.5697px)', easing: easeOut },
    { offset: 1, transform: 'translateX(0px)' },
  ], timing);
  const tint = document.querySelector('#girl-tint').animate([
    { offset: 0, opacity: 0, transform: 'translate(0px,0px)' },
    { offset: 10 / 40, opacity: 0 },
    { offset: 14 / 40, opacity: 1, transform: 'translate(0px,0px)' },
    { offset: 21 / 40, transform: 'translate(-39.21664px,68.3138px)' },
    { offset: 27 / 40, transform: 'translate(13.979584px,15.117516px)' },
    { offset: 37 / 40, transform: 'translate(77.81485px,78.95326px)' },
    { offset: 1, opacity: 1, transform: 'translate(77.81485px,78.95326px)' },
  ], timing);
  try {
    await Promise.all([travel.finished, tint.finished]);
  } finally {
    effect.setAttribute('hidden', '');
    travel.cancel();
    tint.cancel();
  }
}

async function settle(round) {
  const frequencies = new Map();
  for (const number of round.rolls) {
    frequencies.set(number, (frequencies.get(number) ?? 0) + 1);
  }
  const multiplierFor = ([value, count]) => config.payouts.get(count)?.[value - 1] ?? 0;
  const [match, count] = [...frequencies].sort((a, b) => multiplierFor(b) - multiplierFor(a) || b[1] - a[1] || b[0] - a[0])[0];
  round.match = match;
  round.count = count;
  round.multiplier = config.payouts.get(count)?.[match - 1] ?? 0;
  round.payout = Math.round(round.stake * round.multiplier);
  state.balance += round.payout;
  state.history.unshift(round);
  state.rolling = false;
  state.showingResult = true;
  refresh();
  playTone(round.payout ? 660 : 240);
  document.querySelector('#announcement').textContent = status.textContent;
  try {
    await playResultEffect(round.payout > 0 ? 'win' : 'loss');
  } finally {
    state.showingResult = false;
    refresh();
  }

  if (state.history.length % config.reminderEvery === 0) {
    state.autoRemaining = 0;
    refresh();
    openPanel('reminder');
  } else if (state.autoRemaining > 0) {
    setTimeout(() => {
      if (state.autoRemaining && !panel.open) startRound();
    }, 0);
  }
}

async function startRound() {
  if (state.rolling || state.showingResult) return;
  const round = { stake: stakeAmount(), rolls: [] };
  if (round.stake > state.balance) {
    state.autoRemaining = 0;
    refresh();
    openPanel('wallet', true);
    return;
  }
  state.autoRemaining = Math.max(0, state.autoRemaining - 1);
  state.rolling = true;
  state.balance -= round.stake;
  state.round = round;
  state.viewedRoll = 0;
  tiles.forEach((_, index) => setTile(index));
  refresh();
  playTone(330);
  for (let index = 0; index < tiles.length; index += 1) {
    await new Promise(resolve => setTimeout(resolve, 62));
    const roll = 1 + Math.floor(Math.random() * 6);
    round.rolls.push(roll);
    state.viewedRoll = index;
    setTile(index, roll, true);
    refresh();
  }
  state.viewedRoll = 0;
  await settle(round);
}

function panelButton(action, title, primary = false) {
  return '<button class="panel-button' + (primary ? ' primary' : '') + '" data-action="' + action + '">' + title + '</button>';
}

function openPanel(name, insufficient = false) {
  if (name !== 'auto') {
    state.autoRemaining = 0;
    refresh();
  }
  const history = state.history.map((round, index) =>
    panelButton('history-' + index, 'Раунд ' + (state.history.length - index) +
      ' · ' + money(round.stake) + ' → ' + money(round.payout))).join('');
  const payouts = [...config.payouts].map(([count, multiplier]) =>
    '<tr><td>' + count + '</td>' + multiplier.map(value => '<td>' + (value ? value.toLocaleString('ru-RU') : '—') + '</td>').join('') + '</tr>').join('');
  const screens = {
    payouts: ['Таблица выплат', '<p>Для расчёта выбирается наибольший коэффициент из всех выпавших значений кубика. Выплата равна ставке, умноженной на этот коэффициент.</p><table><thead><tr><th rowspan="2">Количество совпадений</th><th colspan="6">Значения кубика</th></tr><tr><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th></tr></thead><tbody>' + payouts + '</tbody></table>'],
    menu: ['Меню', panelButton('rules', 'Правила игры') + panelButton('training', 'Обучение') +
      panelButton('history', 'История') + panelButton('wallet', 'Демо-баланс') +
      panelButton('sound', 'Звук: ' + (state.sound ? 'вкл.' : 'выкл.'))],
    rules: ['Правила игры', '<h3>1. Условие выигрыша</h3><p>Ставка выигрывает, если хотя бы одно значение от 1 до 4 выпадает пять или более раз либо значение 5 или 6 выпадает четыре или более раз.</p><h3>2. Порядок игры</h3><p>Чтобы сделать ставку, выберите её сумму и нажмите кнопку «Ставка».</p><p>В каждом раунде учитываются результаты 8 бросков двух кубиков на турнирах по нардам. Каждый бросок даёт два значения. Всего на игровом поле последовательно отображаются 16 значений. Раунд завершается после отображения всех значений.</p><h3>3. Расчёт выигрыша</h3><p>По завершении раунда система подсчитывает, сколько раз выпало каждое значение кубика от 1 до 6, и определяет соответствующие коэффициенты по таблице «Совпадения». Если выигрышным условиям соответствуют несколько значений кубика, для расчёта выигрыша выбирается наибольший коэффициент. Коэффициенты не суммируются.</p><p>Сумма выигрыша равна сумме ставки, умноженной на наибольший коэффициент. При равных коэффициентах выбирается значение с большим количеством совпадений, а при равном количестве совпадений — большее значение кубика.</p><p>Например, если значение 6 выпало 12 раз, этому количеству соответствует коэффициент 250, сумма выигрыша равна сумме ставки, умноженной на 250.</p><p>Если каждое значение кубиков от 1 до 4 выпало не более четырех раз, а для значения кубиков 5 и 6 не более трех, ставка проигрывает.</p><h3>4. Источник результатов</h3><p>Для расчёта ставок используются результаты бросков кубиков, зафиксированные во время матчей турниров Федерации нард России.</p><h3>5. Возврат ставки и история раундов</h3><p>При прекращении передачи данных о бросках, приостановке или отмене матча сумма ставки возвращается автоматически.</p><p>Результаты прошедших раундов доступны в разделе «История».</p><p><strong>Демоверсия:</strong> броски моделируются случайно, подключение к турнирам и автоматический возврат при остановке реального матча не реализованы. Средства виртуальные.</p>' + panelButton('payouts', 'Совпадения')],
    training: ['Обучение', '<ol><li>Выберите сумму ставки.</li><li>Нажмите «Ставка», чтобы открыть 16 значений от 1 до 6 (8 пар кубиков).</li><li>После раунда выберите ячейку или используйте стрелки, чтобы посмотреть выпавшее число.</li></ol>' + panelButton('close', 'Понятно', true)],
    history: ['История демо', history || '<p>Завершённых раундов пока нет.</p>'],
    wallet: ['Демо-баланс', (insufficient ? '<p>Для этой ставки не хватает средств.</p>' : '') +
      '<p>Доступно ' + money(state.balance) + ' виртуальных средств.</p>' +
      (state.rolling ? '' : panelButton('reset', 'Восстановить до ' + money(config.initialBalance), true))],
    auto: ['Автоигра', '<p>Запустить серию виртуальных раундов с текущей ставкой ' + money(stakeAmount()) + '?</p>' +
      panelButton('auto-3', '3 раунда', true) + panelButton('auto-5', '5 раундов')],
    reminder: ['Продолжить демо?', '<p>Можно сыграть ещё или открыть экран перехода в режим «На деньги».</p>' +
      panelButton('close', 'Продолжить демо', true) + panelButton('money', 'На деньги')],
    money: ['Войдите, чтобы играть на деньги', '<p>Это автономное демо. Для авторизации и игры на деньги требуется подключение к игровой платформе.</p>' +
      panelButton('close', 'Продолжить демо', true)],
    home: ['Египет 4×4', panelButton('close', 'Вернуться к игре', true) + panelButton('rules', 'Правила игры')],
  };
  currentPanel = name;
  document.querySelector('#panel-title').textContent = screens[name][0];
  panelContent.innerHTML = screens[name][1];
  if (!panel.open) panel.showModal();
  panel.querySelector('button').focus();
}

function viewRound(round) {
  state.round = round;
  state.viewedRoll = 0;
  round.rolls.forEach((roll, index) => setTile(index, roll));
  refresh();
}

stage.addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, index } = button.dataset;
  switch (action) {
    case 'increase': state.stakeIndex += 1; break;
    case 'decrease': state.stakeIndex -= 1; break;
    case 'chip': state.stakeIndex = Number(index); break;
    case 'play': startRound(); return;
    case 'previous': state.viewedRoll -= 1; break;
    case 'next': state.viewedRoll += 1; break;
    case 'inspect': state.viewedRoll = Number(index); break;
    case 'close': panel.close(); return;
    case 'demo': if (panel.open) panel.close(); return;
    case 'wallet': openPanel('wallet'); return;
    case 'reset':
      if (state.rolling) return;
      state.balance = config.initialBalance;
      panel.close();
      break;
    case 'auto':
      if (state.autoRemaining) state.autoRemaining = 0;
      else if (!state.rolling && !state.showingResult) openPanel('auto');
      break;
    case 'auto-3':
    case 'auto-5':
      if (state.rolling || currentPanel !== 'auto') return;
      state.autoRemaining = Number(action.slice(-1));
      panel.close();
      startRound();
      return;
    case 'full':
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await stage.requestFullscreen();
      } catch {
        document.querySelector('#announcement').textContent = 'Полный экран недоступен в этом браузере.';
      }
      return;
    case 'sound':
      state.sound = !state.sound;
      if (state.sound && window.AudioContext) {
        audio ??= new AudioContext();
        await audio.resume();
        playTone(440);
      }
      openPanel('menu');
      return;
    default:
      if (action.startsWith('history-')) {
        if (state.rolling) return;
        const round = state.history[Number(action.slice(8))];
        if (round) viewRound(round);
        panel.close();
      } else {
        openPanel(action);
      }
      return;
  }
  refresh();
});

document.addEventListener('fullscreenchange', () => {
  full.setAttribute('aria-label', document.fullscreenElement ? 'Выйти из полного экрана' : 'Полный экран');
});
refresh();
