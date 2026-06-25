/* js/storage.js */

const STORAGE_KEY = 'aetherstudy_state_db';

const DEFAULT_STATE = {
  settings: {
    theme: 'dark',
    pomodoro: { work: 25, shortBreak: 5, longBreak: 15 },
    ambientSound: 'none',
    ambientVolume: 0.5,
    alarmVolume: 0.8,
    alarmSound: 'chime'
  },
  tasks: [],
  categories: ['General', 'Mathematics', 'Computer Science', 'Physics', 'Chemistry'],
  decks: [
    {
      id: 'deck-demo-1',
      title: 'General Trivia',
      subject: 'General',
      cards: [
        {
          id: 'card-demo-1a',
          front: 'What is the speed of light in a vacuum?',
          back: 'Approximately 299,792 kilometers per second (or ~186,000 miles per second).',
          difficulty: 'medium',
          nextReview: Date.now(),
          intervalDays: 1
        },
        {
          id: 'card-demo-1b',
          front: 'Who proposed the Theory of General Relativity?',
          back: 'Albert Einstein (published in 1915).',
          difficulty: 'easy',
          nextReview: Date.now() + 86400000 * 3,
          intervalDays: 3
        }
      ]
    }
  ],
  quizzes: [
    {
      id: 'quiz-demo-1',
      title: 'Basic Science & Computing Quiz',
      subject: 'Computer Science',
      questions: [
        {
          id: 'q-demo-1',
          type: 'mcq',
          text: 'What does CSS stand for?',
          options: ['Creative Style Sheets', 'Cascading Style Sheets', 'Computer Style Sheets', 'Colorful Style Sheets'],
          correctAnswer: 'Cascading Style Sheets'
        },
        {
          id: 'q-demo-2',
          type: 'tf',
          text: 'The CPU stands for Central Processing Unit.',
          correctAnswer: 'True'
        },
        {
          id: 'q-demo-3',
          type: 'fib',
          text: 'Water is composed of hydrogen and which other element?',
          correctAnswer: 'oxygen'
        }
      ],
      history: []
    }
  ],
  reminders: []
};

// Publisher-subscriber helper: when state changes, broadcast it
function broadcastStateUpdate() {
  window.dispatchEvent(new CustomEvent('aetherstudy-state-changed'));
}

export function loadState() {
  const data = localStorage.getItem(STORAGE_KEY);
  if (!data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_STATE));
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }
  try {
    const parsed = JSON.parse(data);
    // Deep merge defaults to avoid issues when settings structural keys change
    const merged = { ...DEFAULT_STATE, ...parsed };
    merged.settings = { ...DEFAULT_STATE.settings, ...parsed.settings };
    return merged;
  } catch (e) {
    console.error('Error reading localStorage database, restoring defaults', e);
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    broadcastStateUpdate();
  } catch (e) {
    console.error('Failed to write database to localStorage', e);
  }
}

// Helper getter & setters
export function getTasks() {
  return loadState().tasks;
}

export function saveTask(task) {
  const state = loadState();
  const idx = state.tasks.findIndex(t => t.id === task.id);
  if (idx > -1) {
    state.tasks[idx] = { ...state.tasks[idx], ...task };
  } else {
    state.tasks.push(task);
  }
  saveState(state);
}

export function deleteTask(id) {
  const state = loadState();
  state.tasks = state.tasks.filter(t => t.id !== id);
  saveState(state);
}

export function getCategories() {
  return loadState().categories;
}

export function addCategory(category) {
  const state = loadState();
  const trimmed = category.trim();
  if (trimmed && !state.categories.includes(trimmed)) {
    state.categories.push(trimmed);
    saveState(state);
    return true;
  }
  return false;
}

export function deleteCategory(category) {
  const state = loadState();
  state.categories = state.categories.filter(c => c !== category);
  saveState(state);
}

export function getDecks() {
  return loadState().decks;
}

export function saveDeck(deck) {
  const state = loadState();
  const idx = state.decks.findIndex(d => d.id === deck.id);
  if (idx > -1) {
    state.decks[idx] = { ...state.decks[idx], ...deck };
  } else {
    deck.cards = deck.cards || [];
    state.decks.push(deck);
  }
  saveState(state);
}

export function deleteDeck(id) {
  const state = loadState();
  state.decks = state.decks.filter(d => d.id !== id);
  saveState(state);
}

export function getQuizzes() {
  return loadState().quizzes;
}

export function saveQuiz(quiz) {
  const state = loadState();
  const idx = state.quizzes.findIndex(q => q.id === quiz.id);
  if (idx > -1) {
    state.quizzes[idx] = { ...state.quizzes[idx], ...quiz };
  } else {
    quiz.history = quiz.history || [];
    state.quizzes.push(quiz);
  }
  saveState(state);
}

export function deleteQuiz(id) {
  const state = loadState();
  state.quizzes = state.quizzes.filter(q => q.id !== id);
  saveState(state);
}

export function addQuizHistory(quizId, run) {
  const state = loadState();
  const quiz = state.quizzes.find(q => q.id === quizId);
  if (quiz) {
    quiz.history = quiz.history || [];
    quiz.history.push(run);
    saveState(state);
  }
}

export function getReminders() {
  return loadState().reminders;
}

export function saveReminder(reminder) {
  const state = loadState();
  const idx = state.reminders.findIndex(r => r.id === reminder.id);
  if (idx > -1) {
    state.reminders[idx] = { ...state.reminders[idx], ...reminder };
  } else {
    state.reminders.push(reminder);
  }
  saveState(state);
}

export function deleteReminder(id) {
  const state = loadState();
  state.reminders = state.reminders.filter(r => r.id !== id);
  saveState(state);
}

export function getSettings() {
  return loadState().settings;
}

export function updateSettings(newSettings) {
  const state = loadState();
  state.settings = { ...state.settings, ...newSettings };
  saveState(state);
}
