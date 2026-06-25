/* js/modules/reminders.js */

import { $, $all, generateUUID, notifications, sounds } from '../utils.js';
import * as storage from '../storage.js';

let checkInterval = null;
let activeReminderDays = []; // Days indices selected in reminder builder dialog

export function initReminders() {
  setupEventListeners();
  renderReminders();
  updatePermissionBadge();
  startAlarmLoop();
}

function setupEventListeners() {
  // Modal toggle
  $('#add-reminder-btn').addEventListener('click', openReminderModal);
  $('#reminder-form').addEventListener('submit', handleReminderSubmit);

  // Permission click
  $('#request-notif-perm-btn').addEventListener('click', requestSystemPermission);

  // Day chip selectors in form
  const dayChips = $all('.day-chip');
  dayChips.forEach(chip => {
    chip.addEventListener('click', () => {
      const dayIdx = parseInt(chip.dataset.day);
      chip.classList.toggle('active');
      
      if (activeReminderDays.includes(dayIdx)) {
        activeReminderDays = activeReminderDays.filter(d => d !== dayIdx);
      } else {
        activeReminderDays.push(dayIdx);
      }
    });
  });

  window.addEventListener('aetherstudy-state-changed', () => {
    if ($('#reminders').classList.contains('active')) {
      renderReminders();
    }
  });
}

// --- RENDER REMINDERS LISTING ---
export function renderReminders() {
  const reminders = storage.getReminders();
  const container = $('#reminders-list-container');
  if (!container) return;

  if (reminders.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>No alarms configured. Schedule a study alarm to keep yourself on track!</p>
      </div>
    `;
    return;
  }

  const daysLabel = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  container.innerHTML = reminders.map(rem => {
    return `
      <div class="reminder-item ${rem.active ? 'active' : ''}" data-id="${rem.id}">
        <div class="reminder-left">
          <div class="reminder-bell-wrap">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
          </div>
          <div class="reminder-details">
            <h4>${escapeHTML(rem.title)}</h4>
            <div class="reminder-time-row">
              <span class="reminder-time">${rem.time}</span>
              <span class="subject-tag" style="font-size:0.65rem;">Sound: ${rem.sound}</span>
            </div>
            <div class="reminder-days-row">
              ${daysLabel.map((day, idx) => {
                const isScheduled = rem.days.includes(idx);
                return `<span class="day-indicator ${isScheduled ? 'active' : ''}">${day[0]}</span>`;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="reminder-actions">
          <label class="switch-toggle" aria-label="Toggle active status">
            <input type="checkbox" class="toggle-status" ${rem.active ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
          <button class="btn btn-secondary btn-icon btn-sm delete-reminder" title="Delete Alarm">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Attach control triggers
  container.querySelectorAll('.reminder-item').forEach(item => {
    const remId = item.dataset.id;
    const rem = reminders.find(r => r.id === remId);

    item.querySelector('.toggle-status').addEventListener('change', (e) => {
      storage.saveReminder({
        id: remId,
        active: e.target.checked
      });
      renderReminders();
    });

    item.querySelector('.delete-reminder').addEventListener('click', () => {
      if (confirm('Delete this reminder?')) {
        storage.deleteReminder(remId);
        renderReminders();
      }
    });
  });
}

// --- CREATION MODAL TRIGGER ---
function openReminderModal() {
  const modal = $('#reminder-modal');
  $('#reminder-form').reset();
  
  // Reset day chips
  activeReminderDays = [];
  $all('.day-chip').forEach(chip => chip.classList.remove('active'));

  modal.classList.add('active');
}

function handleReminderSubmit(e) {
  e.preventDefault();

  const remData = {
    id: generateUUID(),
    title: $('#reminder-title-input').value.trim(),
    time: $('#reminder-time-input').value, // HH:MM
    sound: $('#reminder-sound-select').value,
    days: activeReminderDays.length > 0 ? [...activeReminderDays] : [0, 1, 2, 3, 4, 5, 6], // default to all days
    active: true,
    lastTriggeredMinute: ""
  };

  storage.saveReminder(remData);
  $('#reminder-modal').classList.remove('active');
  renderReminders();
}

// --- SYSTEM PERMISSION ACTIONS ---
async function requestSystemPermission() {
  const result = await notifications.requestPermission();
  updatePermissionBadge();
  if (result === 'granted') {
    notifications.send('Permissions Granted!', 'You will now receive alarms directly on your desktop.');
  }
}

function updatePermissionBadge() {
  const status = notifications.getPermissionStatus();
  const badge = $('#notif-status-badge');
  const text = $('#notif-status-text');

  if (!badge) return;

  badge.className = "status-indicator";

  if (status === 'granted') {
    badge.querySelector('.status-dot').className = "status-dot success";
    text.textContent = 'Permission: Granted';
    $('#request-notif-perm-btn').style.display = 'none';
  } else if (status === 'denied') {
    badge.querySelector('.status-dot').className = "status-dot danger";
    text.textContent = 'Permission: Blocked';
    $('#request-notif-perm-btn').textContent = 'Blocked in Settings';
    $('#request-notif-perm-btn').disabled = true;
  } else {
    badge.querySelector('.status-dot').className = "status-dot warning";
    text.textContent = 'Permission: Prompt Required';
    $('#request-notif-perm-btn').style.display = 'block';
  }
}

// --- BACKGROUND TICK ALARM LOOP ---
function startAlarmLoop() {
  if (checkInterval) clearInterval(checkInterval);

  // Poll time matches every 10 seconds (efficient and handles fast minute transitions)
  checkInterval = setInterval(() => {
    const now = new Date();
    const currentDay = now.getDay(); // 0 = Sun, 1 = Mon, etc.
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const timeStr = `${hours}:${minutes}`;
    
    // Minute key structure ensures alarm rings only once in that minute
    const currentMinuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${timeStr}`;

    const reminders = storage.getReminders();

    reminders.forEach(rem => {
      if (!rem.active) return;

      const isScheduledToday = rem.days.includes(currentDay);
      if (!isScheduledToday) return;

      if (rem.time === timeStr) {
        if (rem.lastTriggeredMinute !== currentMinuteKey) {
          triggerAlarmAlert(rem, currentMinuteKey);
        }
      }
    });
  }, 10000);
}

function triggerAlarmAlert(reminder, minuteKey) {
  // 1. Log trigger to storage database
  reminder.lastTriggeredMinute = minuteKey;
  storage.saveReminder(reminder);

  // 2. Play Alarm Sound synthetically
  const settings = storage.getSettings();
  sounds.playAlarm(reminder.sound || 'chime', settings.alarmVolume);

  // 3. Post Desktop Push Notification
  notifications.send(`Alarm: ${reminder.title}`, `It is ${reminder.time}. Time to jump into your study schedule!`);

  // 4. Highlight Visual Alarm details on Header icon indicator
  const dot = $('#notif-pulse');
  if (dot) {
    dot.classList.remove('hide');
    // Clear visual pulse highlight after 10 seconds automatically
    setTimeout(() => dot.classList.add('hide'), 10000);
  }

  // 5. In-app Alert Popup
  setTimeout(() => {
    alert(`Study Reminder Alarm!\n\n"${reminder.title}"\nIt is now ${reminder.time}.`);
  }, 50);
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
