/* js/app.js */

import { $, $all, formatDate } from './utils.js';
import * as storage from './storage.js';
import { initPlanner, renderPlanner } from './modules/planner.js';
import { initPomodoro } from './modules/pomodoro.js';
import { initFlashcards } from './modules/flashcards.js';
import { initQuiz } from './modules/quiz.js';
import { initReminders } from './modules/reminders.js';

document.addEventListener('DOMContentLoaded', () => {
  initApp();
});

function initApp() {
  // Load settings (theme, etc.)
  const settings = storage.loadState().settings;
  setTheme(settings.theme || 'dark');

  // Initialize UI features & date
  $('#header-date').textContent = formatDate(Date.now());
  updateGreeting();

  // Setup tab switches router
  setupRouter();

  // Initialize all application controllers
  initPlanner();
  initPomodoro();
  initFlashcards();
  initQuiz();
  initReminders();

  // Initial dashboard statistics load
  renderDashboard();

  // Listen to state changes to update dashboard metrics in real-time
  window.addEventListener('aetherstudy-state-changed', renderDashboard);

  // Setup theme toggle switch click
  $('#theme-toggle').addEventListener('click', toggleTheme);

  // Notification indicator clear click
  $('#header-notif-btn').addEventListener('click', () => {
    $('#notif-pulse').classList.add('hide');
    switchTab('reminders');
  });

  // Action links
  $('#dash-go-planner').addEventListener('click', () => switchTab('planner'));
}

// --- APP ROUTING & VIEWS ---
function setupRouter() {
  $all('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.target;
      switchTab(target);
    });
  });
}

function switchTab(tabId) {
  // Update sidebar active buttons
  $all('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.target === tabId);
  });

  // Update visible container sections
  $all('.content-section').forEach(section => {
    section.classList.toggle('active', section.id === tabId);
  });

  // Perform module-specific refresh actions when switching to them
  if (tabId === 'dashboard') {
    renderDashboard();
  } else if (tabId === 'planner') {
    renderPlanner();
  }
}

// --- DASHBOARD ANALYTICS WRITER ---
function renderDashboard() {
  const tasks = storage.getTasks();
  const decks = storage.getDecks();
  const quizzes = storage.getQuizzes();
  const settings = storage.getSettings();

  // 1. Focus Time: calculate sum of task actual Pomodoros * work min
  const totalPoms = tasks.reduce((sum, t) => sum + (t.actPomodoros || 0), 0);
  const totalMinutes = totalPoms * settings.pomodoro.work;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  
  $('#dash-focus-time').textContent = `${hours}h ${mins}m`;
  $('#dash-sessions-count').textContent = `${totalPoms} focus sessions completed`;

  // 2. Tasks Progress
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.completed).length;
  
  $('#dash-tasks-progress').textContent = `${completedTasks}/${totalTasks}`;
  const completionPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  $('#dash-tasks-percentage').textContent = `${completionPercentage}% completion rate`;

  // 3. Flashcards Due reviews count
  let totalCards = 0;
  let dueCards = 0;
  decks.forEach(deck => {
    totalCards += deck.cards ? deck.cards.length : 0;
    dueCards += deck.cards ? deck.cards.filter(c => !c.nextReview || c.nextReview <= Date.now()).length : 0;
  });

  $('#dash-cards-due').textContent = dueCards;
  $('#dash-cards-total').textContent = `${totalCards} total cards in decks`;

  // 4. Quiz averages accuracy
  let totalQuizzesAttempted = 0;
  let scoreSum = 0;
  quizzes.forEach(q => {
    if (q.history && q.history.length > 0) {
      totalQuizzesAttempted += q.history.length;
      scoreSum += q.history.reduce((sum, attempt) => sum + attempt.score, 0);
    }
  });

  const avgScore = totalQuizzesAttempted > 0 ? Math.round(scoreSum / totalQuizzesAttempted) : 0;
  $('#dash-quiz-score').textContent = `${avgScore}%`;
  $('#dash-quiz-taken').textContent = `${totalQuizzesAttempted} quizzes taken`;

  // 5. Populate Daily Focus Agenda list (Active tasks for "Today")
  const agendaList = $('#dash-agenda-list');
  const todayTasks = tasks.filter(t => !t.completed && t.status === 'today');

  if (todayTasks.length === 0) {
    agendaList.innerHTML = `
      <div class="empty-state">
        <p>No tasks scheduled for today. Rest up or add some in the Planner!</p>
      </div>
    `;
  } else {
    agendaList.innerHTML = todayTasks.map(t => `
      <div class="agenda-item" data-id="${t.id}">
        <div class="agenda-item-left">
          <input type="checkbox" class="task-checkbox" aria-label="Complete task">
          <div class="agenda-item-details">
            <h4>${escapeHTML(t.title)}</h4>
            <div class="agenda-item-meta">
              <span class="subject-tag" style="padding: 0.1rem 0.4rem; font-size:0.65rem;">${escapeHTML(t.subject)}</span>
              <span>Est: ${t.actPomodoros}/${t.estPomodoros} poms</span>
            </div>
          </div>
        </div>
        <div class="agenda-item-right">
          <span class="priority-badge ${t.priority}">${t.priority}</span>
        </div>
      </div>
    `).join('');

    // Attach complete click events
    agendaList.querySelectorAll('.agenda-item').forEach(item => {
      const taskId = item.dataset.id;
      item.querySelector('.task-checkbox').addEventListener('change', (e) => {
        if (e.target.checked) {
          item.classList.add('hide');
          storage.saveTask({
            id: taskId,
            completed: true
          });
        }
      });
    });
  }
}

// --- THEME MANAGEMENT CONFIGS ---
function setTheme(theme) {
  if (theme === 'dark') {
    document.body.classList.add('dark-theme');
  } else {
    document.body.classList.remove('dark-theme');
  }
}

function toggleTheme() {
  const currentTheme = document.body.classList.contains('dark-theme') ? 'dark' : 'light';
  const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
  
  setTheme(nextTheme);
  storage.updateSettings({ theme: nextTheme });
}

function updateGreeting() {
  const hour = new Date().getHours();
  let greet = "Welcome back, Scholar!";
  if (hour < 12) greet = "Good morning, Scholar!";
  else if (hour < 18) greet = "Good afternoon, Scholar!";
  else greet = "Good evening, Scholar!";
  
  const greetingEl = $('#greeting-text');
  if (greetingEl) greetingEl.textContent = greet;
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
