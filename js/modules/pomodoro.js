/* js/modules/pomodoro.js */

import { $, $all, formatTimeDigits, sounds, notifications } from '../utils.js';
import * as storage from '../storage.js';

let timerInterval = null;
let currentMode = 'work'; // 'work', 'short', 'long'
let timerSecondsLeft = 25 * 60;
let totalSessionSeconds = 25 * 60;
let isRunning = false;
let lastTickTime = null; // Used to compute true time deltas (prevents tab sleep drift)
let selectedTaskId = "";

export function initPomodoro() {
  loadTimerDurations();
  setupEventListeners();
  updateTimerDisplay();
  populateTaskSelector();
}

function loadTimerDurations() {
  const settings = storage.getSettings();
  const workMin = settings.pomodoro.work;
  const shortMin = settings.pomodoro.shortBreak;
  const longMin = settings.pomodoro.longBreak;

  // Set buttons description text
  const btns = $all('.timer-mode-btn');
  btns[0].textContent = `Work (${workMin}m)`;
  btns[1].textContent = `Short Break (${shortMin}m)`;
  btns[2].textContent = `Long Break (${longMin}m)`;

  // Update timer initial countdown limit
  if (!isRunning) {
    setMode(currentMode);
  }
}

function setupEventListeners() {
  // Main start buttons
  $('#pomo-play-btn').addEventListener('click', toggleTimer);
  $('#mini-pomo-start').addEventListener('click', toggleTimer);

  // Reset buttons
  $('#pomo-skip-btn').addEventListener('click', skipSession);
  $('#mini-pomo-reset').addEventListener('click', resetTimer);

  // Mode selectors
  $all('.timer-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (isRunning && !confirm('Stop active timer and switch mode?')) return;
      stopTimer();
      setMode(btn.dataset.mode);
    });
  });

  // Settings Modal opener & submit
  $('#pomo-settings-toggle').addEventListener('click', openSettingsModal);
  $('#pomo-settings-form').addEventListener('submit', handleSettingsSubmit);

  // Link Planner Task selection
  $('#pomo-task-select').addEventListener('change', (e) => {
    selectedTaskId = e.target.value;
    updateActiveTaskDisplay();
  });

  // Ambient sound selection chips
  $all('.sound-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      $all('.sound-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      const track = chip.dataset.sound;
      
      const settings = storage.getSettings();
      storage.updateSettings({ ambientSound: track });
      
      if (track === 'none') {
        sounds.stopAmbient();
      } else {
        sounds.playAmbient(track, settings.ambientVolume);
      }
    });
  });

  // Volume slider adjustments
  $('#pomo-sound-volume').addEventListener('input', (e) => {
    const vol = parseFloat(e.target.value);
    sounds.setAmbientVolume(vol);
    storage.updateSettings({ ambientVolume: vol });
  });

  // Load sound configuration from database
  const settings = storage.getSettings();
  const soundChip = $(`.sound-chip[data-sound="${settings.ambientSound}"]`);
  if (soundChip) soundChip.click();
  
  const volSlider = $('#pomo-sound-volume');
  if (volSlider) volSlider.value = settings.ambientVolume;

  // React to new categories or lists items
  window.addEventListener('aetherstudy-state-changed', populateTaskSelector);
}

function setMode(mode) {
  currentMode = mode;
  $all('.timer-mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  const settings = storage.getSettings();
  let minutes = 25;
  if (mode === 'work') {
    minutes = settings.pomodoro.work;
    $('#pomo-status-label').textContent = 'Focus Session';
    $('#mini-timer-label').textContent = 'Focus Session';
    document.querySelector('.main-timer-card').style.borderBottom = "4px solid var(--accent-red)";
  } else if (mode === 'short') {
    minutes = settings.pomodoro.shortBreak;
    $('#pomo-status-label').textContent = 'Short Break';
    $('#mini-timer-label').textContent = 'Short Break';
    document.querySelector('.main-timer-card').style.borderBottom = "4px solid var(--accent-green)";
  } else if (mode === 'long') {
    minutes = settings.pomodoro.longBreak;
    $('#pomo-status-label').textContent = 'Long Break';
    $('#mini-timer-label').textContent = 'Long Break';
    document.querySelector('.main-timer-card').style.borderBottom = "4px solid var(--accent-purple)";
  }

  timerSecondsLeft = minutes * 60;
  totalSessionSeconds = minutes * 60;
  updateTimerDisplay();
}

function toggleTimer() {
  if (isRunning) {
    stopTimer();
  } else {
    startTimer();
  }
}

function startTimer() {
  sounds.init(); // Boot audio context
  isRunning = true;
  lastTickTime = Date.now();
  
  $('#pomo-play-btn').querySelector('span').textContent = 'Pause';
  $('#mini-pomo-start').textContent = 'Pause';
  $('.main-timer-card').classList.add('timer-running');

  // Trigger ambient background sound if configured
  const settings = storage.getSettings();
  if (settings.ambientSound !== 'none') {
    sounds.playAmbient(settings.ambientSound, settings.ambientVolume);
  }

  timerInterval = setInterval(() => {
    const currentTime = Date.now();
    const elapsedSeconds = Math.round((currentTime - lastTickTime) / 1000);
    
    if (elapsedSeconds >= 1) {
      timerSecondsLeft -= elapsedSeconds;
      lastTickTime = currentTime;

      if (timerSecondsLeft <= 0) {
        timerSecondsLeft = 0;
        clearInterval(timerInterval);
        handleSessionCompletion();
      }
      
      updateTimerDisplay();
    }
  }, 500);
}

function stopTimer() {
  isRunning = false;
  clearInterval(timerInterval);
  $('#pomo-play-btn').querySelector('span').textContent = 'Start';
  $('#mini-pomo-start').textContent = 'Start';
  $('.main-timer-card').classList.remove('timer-running');
  sounds.stopAmbient(); // Pause background sounds on pause timer
}

function resetTimer() {
  stopTimer();
  setMode(currentMode);
}

function skipSession() {
  if (confirm('Skip this session? No focus points will be logged.')) {
    resetTimer();
  }
}

function handleSessionCompletion() {
  stopTimer();

  const settings = storage.getSettings();
  
  // Play alarms sound
  sounds.playAlarm(settings.alarmSound || 'chime', settings.alarmVolume);

  if (currentMode === 'work') {
    // Post browser system popup alert
    notifications.send('Focus Session Complete!', 'Time for a well-deserved break.');

    // Log progress details to stats and increment task pomodoros count
    if (selectedTaskId) {
      const tasks = storage.getTasks();
      const task = tasks.find(t => t.id === selectedTaskId);
      if (task) {
        const currentPoms = (task.actPomodoros || 0) + 1;
        storage.saveTask({
          id: selectedTaskId,
          actPomodoros: currentPoms,
          // Auto complete task if actual reach estimates (optional suggestion)
          completed: currentPoms >= task.estPomodoros ? true : task.completed
        });
      }
    }

    // Increment completed pomodoro sidebar counts
    incrementSidebarPoms();
    
    // Switch to short break or long break depending on sidebar stats
    setMode('short');
  } else {
    notifications.send('Break Complete!', 'Ready to start focusing again?');
    setMode('work');
  }

  // Auto trigger start for next session mode (optional, let's keep paused for review)
}

function incrementSidebarPoms() {
  const currentSpan = $('#sidebar-completed-poms');
  const fill = $('#sidebar-progress-fill');
  const targetSpan = $('#sidebar-target-poms');
  
  let currentVal = parseInt(currentSpan.textContent) || 0;
  const targetVal = parseInt(targetSpan.textContent) || 4;

  currentVal += 1;
  currentSpan.textContent = currentVal;
  
  const percentage = Math.min(100, Math.round((currentVal / targetVal) * 100));
  fill.style.width = `${percentage}%`;
}

// --- UPDATE TIMER DRAWINGS ---
function updateTimerDisplay() {
  const digitsStr = formatTimeDigits(timerSecondsLeft);
  $('#pomo-digits').textContent = digitsStr;
  $('#mini-timer').textContent = digitsStr;
  document.title = `(${digitsStr}) AetherStudy`;

  // Draw Circle dash offsets
  const ring = $('#timer-ring');
  if (ring) {
    const total = totalSessionSeconds || 1;
    const progressPercent = (total - timerSecondsLeft) / total;
    const perimeter = 534; // 2 * PI * 85
    const offset = perimeter * (1 - progressPercent);
    ring.style.strokeDashoffset = offset;
  }
}

// --- LINKED TASKS SELECTOR CONTROLS ---
function populateTaskSelector() {
  const select = $('#pomo-task-select');
  if (!select) return;

  const tasks = storage.getTasks().filter(t => !t.completed && t.status === 'today');
  const prevVal = select.value;

  select.innerHTML = `
    <option value="">-- No Linked Task --</option>
    ${tasks.map(t => `
      <option value="${t.id}">${escapeHTML(t.title)} (${t.actPomodoros}/${t.estPomodoros} poms)</option>
    `).join('')}
  `;

  if (prevVal && tasks.some(t => t.id === prevVal)) {
    select.value = prevVal;
    selectedTaskId = prevVal;
  } else {
    selectedTaskId = "";
  }
  updateActiveTaskDisplay();
}

function updateActiveTaskDisplay() {
  const titleBox = $('#pomo-active-task-title');
  if (!selectedTaskId) {
    titleBox.textContent = 'No task selected';
    titleBox.classList.remove('glow-text-purple');
    return;
  }
  const task = storage.getTasks().find(t => t.id === selectedTaskId);
  if (task) {
    titleBox.textContent = task.title;
    titleBox.classList.add('glow-text-purple');
  } else {
    titleBox.textContent = 'No task selected';
    titleBox.classList.remove('glow-text-purple');
  }
}

// --- SETTINGS DIALOG ACTIONS ---
function openSettingsModal() {
  const modal = $('#pomo-settings-modal');
  const settings = storage.getSettings();

  $('#pomo-work-input').value = settings.pomodoro.work;
  $('#pomo-short-input').value = settings.pomodoro.shortBreak;
  $('#pomo-long-input').value = settings.pomodoro.longBreak;
  $('#pomo-alarm-select').value = settings.alarmSound || 'chime';

  modal.classList.add('active');
}

function handleSettingsSubmit(e) {
  e.preventDefault();

  const config = {
    pomodoro: {
      work: parseInt($('#pomo-work-input').value) || 25,
      shortBreak: parseInt($('#pomo-short-input').value) || 5,
      longBreak: parseInt($('#pomo-long-input').value) || 15
    },
    alarmSound: $('#pomo-alarm-select').value
  };

  storage.updateSettings(config);
  loadTimerDurations();

  $('#pomo-settings-modal').classList.remove('active');
}

function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, 
    tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag)
  );
}
