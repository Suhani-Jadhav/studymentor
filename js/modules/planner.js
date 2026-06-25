/* js/modules/planner.js */

import { $, $all, generateUUID, formatDate } from '../utils.js';
import * as storage from '../storage.js';

let activeSubjectFilter = 'All';

export function initPlanner() {
  setupEventListeners();
  renderPlanner();
}

function setupEventListeners() {
  // Modal openers
  $('#add-task-btn').addEventListener('click', () => openTaskModal());
  $('#manage-categories-btn').addEventListener('click', () => openSubjectModal());

  // Task form submit
  $('#task-form').addEventListener('submit', handleTaskFormSubmit);

  // Subject/Category add submit
  $('#add-subject-form').addEventListener('submit', handleAddSubjectSubmit);

  // Close modals clicking cancels/backdrops
  $all('.modal-close, .modal-cancel-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.target.closest('.modal').classList.remove('active');
    });
  });

  // Listen to external state changes (e.g. from Pomodoro incrementing work counts)
  window.addEventListener('aetherstudy-state-changed', renderPlanner);
}

// --- RENDER PLANNER BOARD ---
export function renderPlanner() {
  const tasks = storage.getTasks();
  const subjects = storage.getCategories();

  // 1. Render Subject Filters Sidebar
  const filterList = $('#subject-filter-list');
  if (filterList) {
    const counts = {};
    counts['All'] = tasks.length;
    subjects.forEach(sub => {
      counts[sub] = tasks.filter(t => t.subject === sub).length;
    });

    filterList.innerHTML = `
      <button class="filter-btn ${activeSubjectFilter === 'All' ? 'active' : ''}" data-subject="All">
        <span>All Subjects</span>
        <span class="filter-count">${counts['All']}</span>
      </button>
      ${subjects.map(sub => `
        <button class="filter-btn ${activeSubjectFilter === sub ? 'active' : ''}" data-subject="${sub}">
          <span>${sub}</span>
          <span class="filter-count">${counts[sub] || 0}</span>
        </button>
      `).join('')}
    `;

    // Filter clicks
    filterList.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSubjectFilter = btn.dataset.subject;
        renderPlanner();
      });
    });
  }

  // Populate Subject selects in modals
  populateSubjectSelects();

  // 2. Render Board Columns
  const filteredTasks = activeSubjectFilter === 'All' 
    ? tasks 
    : tasks.filter(t => t.subject === activeSubjectFilter);

  const lists = {
    backlog: $('#list-backlog'),
    today: $('#list-today'),
    completed: $('#list-completed')
  };

  const counts = {
    backlog: $('#count-backlog'),
    today: $('#count-today'),
    completed: $('#count-completed')
  };

  // Reset columns
  Object.keys(lists).forEach(col => {
    if (lists[col]) lists[col].innerHTML = '';
  });

  // Populate columns
  filteredTasks.forEach(task => {
    let columnKey = 'backlog';
    if (task.completed) {
      columnKey = 'completed';
    } else if (task.status === 'today') {
      columnKey = 'today';
    }

    const colEl = lists[columnKey];
    if (colEl) {
      const card = createTaskCard(task);
      colEl.appendChild(card);
    }
  });

  // Update counts
  const backlogTotal = filteredTasks.filter(t => !t.completed && t.status !== 'today').length;
  const todayTotal = filteredTasks.filter(t => !t.completed && t.status === 'today').length;
  const completedTotal = filteredTasks.filter(t => t.completed).length;

  if (counts.backlog) counts.backlog.textContent = backlogTotal;
  if (counts.today) counts.today.textContent = todayTotal;
  if (counts.completed) counts.completed.textContent = completedTotal;

  // Render empty placeholder messages if empty
  Object.keys(lists).forEach(col => {
    const listEl = lists[col];
    if (listEl && listEl.children.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <p>No ${col} tasks.</p>
        </div>
      `;
    }
  });
}

function createTaskCard(task) {
  const card = document.createElement('div');
  card.className = `task-card ${task.completed ? 'completed' : ''}`;
  card.dataset.id = task.id;

  const progressPercent = task.estPomodoros > 0 
    ? Math.min(100, Math.round((task.actPomodoros / task.estPomodoros) * 100)) 
    : 0;

  card.innerHTML = `
    <div class="task-card-header">
      <div class="task-checkbox-wrap">
        <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} aria-label="Toggle Complete">
      </div>
      <span class="task-title">${escapeHTML(task.title)}</span>
    </div>
    
    <div class="task-card-meta">
      <div class="task-card-tags">
        <span class="subject-tag">${escapeHTML(task.subject)}</span>
        <span class="priority-badge ${task.priority}">${task.priority}</span>
      </div>
      <div class="task-pomo-count">
        <svg class="pomo-icon-small" viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2" stroke="var(--bg-secondary)" stroke-width="2" fill="none"/></svg>
        <span>${task.actPomodoros || 0}/${task.estPomodoros || 1}</span>
      </div>
      
      <div class="task-card-actions">
        ${!task.completed ? `
          <button class="task-action-btn move-status" title="${task.status === 'today' ? 'Move to Backlog' : 'Move to Today'}">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 11 12 6 7 11"/><polyline points="17 18 12 13 7 18"/></svg>
          </button>
        ` : ''}
        <button class="task-action-btn edit" title="Edit Task">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="task-action-btn delete" title="Delete Task">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>
    </div>
  `;

  // Checkbox Event
  card.querySelector('.task-checkbox').addEventListener('change', (e) => {
    storage.saveTask({
      id: task.id,
      completed: e.target.checked
    });
  });

  // Action Buttons
  const moveBtn = card.querySelector('.move-status');
  if (moveBtn) {
    moveBtn.addEventListener('click', () => {
      const nextStatus = task.status === 'today' ? 'backlog' : 'today';
      storage.saveTask({
        id: task.id,
        status: nextStatus
      });
    });
  }

  card.querySelector('.edit').addEventListener('click', () => openTaskModal(task));
  card.querySelector('.delete').addEventListener('click', () => {
    if (confirm('Delete this task?')) {
      storage.deleteTask(task.id);
    }
  });

  return card;
}

// --- TASK CREATION / EDIT MODAL ---
function openTaskModal(task = null) {
  const modal = $('#task-modal');
  const title = $('#task-modal-title');
  const form = $('#task-form');

  populateSubjectSelects();

  if (task) {
    title.textContent = 'Edit Task';
    $('#task-edit-id').value = task.id;
    $('#task-title-input').value = task.title;
    $('#task-subject-select').value = task.subject;
    $('#task-priority-select').value = task.priority;
    $('#task-est-pomodoros').value = task.estPomodoros;
    $('#task-due-date').value = task.dueDate || '';
    $('#task-save-btn').textContent = 'Save Changes';
  } else {
    title.textContent = 'Create Task';
    form.reset();
    $('#task-edit-id').value = '';
    $('#task-save-btn').textContent = 'Create Task';
    
    // Set default due date to today
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    $('#task-due-date').value = tomorrow.toISOString().substring(0, 10);
  }

  modal.classList.add('active');
}

function handleTaskFormSubmit(e) {
  e.preventDefault();

  const id = $('#task-edit-id').value;
  const isEdit = id.length > 0;

  const taskData = {
    id: isEdit ? id : generateUUID(),
    title: $('#task-title-input').value,
    subject: $('#task-subject-select').value,
    priority: $('#task-priority-select').value,
    estPomodoros: parseInt($('#task-est-pomodoros').value) || 1,
    dueDate: $('#task-due-date').value,
    status: isEdit ? undefined : 'backlog', // new tasks are backlog
    completed: isEdit ? undefined : false,
    actPomodoros: isEdit ? undefined : 0,
    createdAt: isEdit ? undefined : Date.now()
  };

  storage.saveTask(taskData);
  $('#task-modal').classList.remove('active');
}

// --- SUBJECTS / CATEGORIES MODAL ---
function openSubjectModal() {
  const modal = $('#subject-modal');
  renderSubjectList();
  modal.classList.add('active');
}

function renderSubjectList() {
  const list = $('#subject-manage-list');
  const categories = storage.getCategories();

  list.innerHTML = categories.map(cat => `
    <div class="subject-manage-item">
      <span>${escapeHTML(cat)}</span>
      ${cat !== 'General' ? `
        <button class="delete-sub-btn" data-subject="${escapeHTML(cat)}" title="Delete Subject">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
        </button>
      ` : ''}
    </div>
  `).join('');

  list.querySelectorAll('.delete-sub-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const sub = btn.dataset.subject;
      if (confirm(`Remove "${sub}"? This will NOT delete associated tasks but reset their subject filter.`)) {
        storage.deleteCategory(sub);
        renderSubjectList();
        renderPlanner();
      }
    });
  });
}

function handleAddSubjectSubmit(e) {
  e.preventDefault();
  const input = $('#subject-name-input');
  const name = input.value.trim();

  if (storage.addCategory(name)) {
    input.value = '';
    renderSubjectList();
    renderPlanner();
  } else {
    alert('Subject already exists or is invalid.');
  }
}

// --- SELECT POPULATOR HELPERS ---
function populateSubjectSelects() {
  const subjects = storage.getCategories();
  const selectors = [
    $('#task-subject-select'),
    $('#deck-subject-select'),
    $('#quiz-subject-select')
  ];

  selectors.forEach(select => {
    if (select) {
      const prevVal = select.value;
      select.innerHTML = subjects.map(sub => `
        <option value="${escapeHTML(sub)}">${escapeHTML(sub)}</option>
      `).join('');
      if (prevVal && subjects.includes(prevVal)) {
        select.value = prevVal;
      }
    }
  });
}

// HTML Escaper to prevent XSS injection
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
