/* js/modules/quiz.js */

import { $, $all, generateUUID, formatTimeDigits } from '../utils.js';
import * as storage from '../storage.js';

let activeQuizId = null;
let activeQuizSession = {
  quiz: null,
  answers: {}, // questionId: selectedIndexOrString
  currentIndex: 0,
  secondsElapsed: 0,
  timerInterval: null
};

export function initQuiz() {
  setupEventListeners();
  renderQuizzes();
}

function setupEventListeners() {
  // Creator triggers
  $('#create-quiz-btn').addEventListener('click', openQuizBuilder);
  $('#builder-back-btn').addEventListener('click', closeQuizBuilder);
  $('#builder-cancel-btn').addEventListener('click', closeQuizBuilder);
  $('#builder-add-q-btn').addEventListener('click', addNewQuestionRow);
  $('#builder-save-btn').addEventListener('click', handleSaveQuiz);

  // Taker navigation
  $('#taker-prev-btn').addEventListener('click', goToPrevQuestion);
  $('#taker-next-btn').addEventListener('click', goToNextQuestion);
  $('#taker-submit-btn').addEventListener('click', submitQuiz);

  // Results close
  $('#results-close-btn').addEventListener('click', closeQuizResults);

  window.addEventListener('aetherstudy-state-changed', () => {
    // Only refresh if listings is active
    if ($('#quiz').classList.contains('active') && 
        $('#quiz-builder-view').classList.contains('hide') &&
        $('#quiz-taker-view').classList.contains('hide') &&
        $('#quiz-results-view').classList.contains('hide')) {
      renderQuizzes();
    }
  });
}

// --- RENDER QUIZ DASHBOARD ---
export function renderQuizzes() {
  const quizzes = storage.getQuizzes();
  const container = $('#quizzes-container');
  if (!container) return;

  if (quizzes.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1/-1;">
        <p>No quizzes found. Create a custom test to practice your recall limits!</p>
      </div>
    `;
    return;
  }

  container.innerHTML = quizzes.map(q => {
    const totalQ = q.questions ? q.questions.length : 0;
    const history = q.history || [];
    const bestScore = history.length > 0 ? Math.max(...history.map(h => h.score)) : null;

    return `
      <div class="quiz-card glass-panel" data-id="${q.id}">
        <div class="quiz-meta">
          <div class="quiz-title">${escapeHTML(q.title)}</div>
          <span class="subject-tag">${escapeHTML(q.subject)}</span>
        </div>

        <div class="quiz-stats">
          <div><strong>${totalQ}</strong> Questions</div>
          <div class="m-b-4">Completed: <strong>${history.length}</strong> times</div>
          ${bestScore !== null ? `
            <div class="status-indicator">
              <span class="status-dot success"></span>
              <span class="status-lbl">High Score: ${bestScore}%</span>
            </div>
          ` : `
            <span class="status-indicator">Unattempted</span>
          `}
        </div>

        <div class="quiz-actions">
          <button class="btn btn-primary btn-sm flex-grow-1 start-quiz-btn" ${totalQ === 0 ? 'disabled' : ''}>
            Start Quiz
          </button>
          <button class="btn btn-secondary btn-icon btn-sm delete-quiz-btn" title="Delete Quiz">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Button binders
  container.querySelectorAll('.quiz-card').forEach(card => {
    const quizId = card.dataset.id;
    card.querySelector('.start-quiz-btn').addEventListener('click', () => startQuizSession(quizId));
    card.querySelector('.delete-quiz-btn').addEventListener('click', () => {
      if (confirm('Delete this quiz permanently?')) {
        storage.deleteQuiz(quizId);
        renderQuizzes();
      }
    });
  });
}

// --- QUIZ BUILDER PANEL ---
function openQuizBuilder() {
  $('#quiz-list-view').classList.add('hide');
  $('#quiz-builder-view').classList.remove('hide');

  // Load subject select list
  const subSelect = $('#quiz-subject-select');
  subSelect.innerHTML = storage.getCategories().map(cat => `
    <option value="${escapeHTML(cat)}">${escapeHTML(cat)}</option>
  `).join('');

  // Reset fields
  $('#quiz-title-input').value = '';
  $('#builder-questions-list').innerHTML = '';
  
  // Add first question automatically
  addNewQuestionRow();
}

function closeQuizBuilder() {
  $('#quiz-builder-view').classList.add('hide');
  $('#quiz-list-view').classList.remove('hide');
  renderQuizzes();
}

function addNewQuestionRow() {
  const list = $('#builder-questions-list');
  const index = list.children.length;
  const qId = 'q-field-' + generateUUID();

  const qCard = document.createElement('div');
  qCard.className = 'builder-q-card glass-panel';
  qCard.dataset.id = qId;

  qCard.innerHTML = `
    <div class="builder-q-header">
      <span class="builder-q-num">Question ${index + 1}</span>
      <button class="builder-q-delete" title="Remove Question">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    </div>

    <div class="form-group">
      <label>Question Text</label>
      <input type="text" class="form-input q-text-input" placeholder="e.g., What is the powerhouse of the cell?" required>
    </div>

    <div class="form-group">
      <label>Question Type</label>
      <select class="form-input q-type-select">
        <option value="mcq">Multiple Choice (MCQ)</option>
        <option value="tf">True / False</option>
        <option value="fib">Fill in the Blank</option>
      </select>
    </div>

    <!-- Question Answers dynamic section -->
    <div class="q-options-container">
      <!-- Default MCQ configuration inputs -->
      <label style="font-size:0.8rem; font-weight:600; color:var(--text-secondary);">Answer Options (Check radio for correct answer)</label>
      <div class="mcq-options-grid">
        <div class="mcq-option-row">
          <input type="radio" name="correct-${qId}" class="option-correct-radio" checked value="0">
          <input type="text" class="form-input option-text-input" placeholder="Option A" required>
        </div>
        <div class="mcq-option-row">
          <input type="radio" name="correct-${qId}" class="option-correct-radio" value="1">
          <input type="text" class="form-input option-text-input" placeholder="Option B" required>
        </div>
        <div class="mcq-option-row">
          <input type="radio" name="correct-${qId}" class="option-correct-radio" value="2">
          <input type="text" class="form-input option-text-input" placeholder="Option C" required>
        </div>
        <div class="mcq-option-row">
          <input type="radio" name="correct-${qId}" class="option-correct-radio" value="3">
          <input type="text" class="form-input option-text-input" placeholder="Option D" required>
        </div>
      </div>
    </div>
  `;

  // Question Type change event: updates options templates
  qCard.querySelector('.q-type-select').addEventListener('change', (e) => {
    const type = e.target.value;
    const container = qCard.querySelector('.q-options-container');

    if (type === 'mcq') {
      container.innerHTML = `
        <label style="font-size:0.8rem; font-weight:600; color:var(--text-secondary);">Answer Options (Check radio for correct answer)</label>
        <div class="mcq-options-grid">
          <div class="mcq-option-row">
            <input type="radio" name="correct-${qId}" class="option-correct-radio" checked value="0">
            <input type="text" class="form-input option-text-input" placeholder="Option A" required>
          </div>
          <div class="mcq-option-row">
            <input type="radio" name="correct-${qId}" class="option-correct-radio" value="1">
            <input type="text" class="form-input option-text-input" placeholder="Option B" required>
          </div>
          <div class="mcq-option-row">
            <input type="radio" name="correct-${qId}" class="option-correct-radio" value="2">
            <input type="text" class="form-input option-text-input" placeholder="Option C" required>
          </div>
          <div class="mcq-option-row">
            <input type="radio" name="correct-${qId}" class="option-correct-radio" value="3">
            <input type="text" class="form-input option-text-input" placeholder="Option D" required>
          </div>
        </div>
      `;
    } 
    else if (type === 'tf') {
      container.innerHTML = `
        <label style="font-size:0.8rem; font-weight:600; color:var(--text-secondary);">Correct Answer</label>
        <select class="form-input tf-correct-select">
          <option value="True">True</option>
          <option value="False">False</option>
        </select>
      `;
    } 
    else if (type === 'fib') {
      container.innerHTML = `
        <label style="font-size:0.8rem; font-weight:600; color:var(--text-secondary);">Correct Answer Text (Case-insensitive)</label>
        <input type="text" class="form-input fib-correct-input" placeholder="e.g. oxygen" required>
      `;
    }
  });

  // Question Delete click
  qCard.querySelector('.builder-q-delete').addEventListener('click', () => {
    qCard.remove();
    updateQuestionNumbers();
  });

  list.appendChild(qCard);
  updateQuestionNumbers();
}

function updateQuestionNumbers() {
  const cards = $all('#builder-questions-list .builder-q-card');
  cards.forEach((card, idx) => {
    card.querySelector('.builder-q-num').textContent = `Question ${idx + 1}`;
  });
}

function handleSaveQuiz() {
  const title = $('#quiz-title-input').value.trim();
  const subject = $('#quiz-subject-select').value;
  const qCards = $all('#builder-questions-list .builder-q-card');

  if (!title) {
    alert('Please enter a quiz title.');
    return;
  }
  if (qCards.length === 0) {
    alert('Please add at least one question.');
    return;
  }

  const questions = [];

  try {
    qCards.forEach(card => {
      const qText = card.querySelector('.q-text-input').value.trim();
      const qType = card.querySelector('.q-type-select').value;
      const qId = card.dataset.id;

      if (!qText) throw new Error('Question description text cannot be blank.');

      const qObj = {
        id: generateUUID(),
        type: qType,
        text: qText
      };

      if (qType === 'mcq') {
        const optionInputs = card.querySelectorAll('.option-text-input');
        const checkedRadio = card.querySelector('.option-correct-radio:checked');
        
        qObj.options = Array.from(optionInputs).map(opt => opt.value.trim());
        
        if (qObj.options.some(o => !o)) throw new Error('All choice options must have text.');
        
        const correctIndex = checkedRadio ? parseInt(checkedRadio.value) : 0;
        qObj.correctAnswer = qObj.options[correctIndex];
      } 
      else if (qType === 'tf') {
        qObj.correctAnswer = card.querySelector('.tf-correct-select').value;
      } 
      else if (qType === 'fib') {
        qObj.correctAnswer = card.querySelector('.fib-correct-input').value.trim();
        if (!qObj.correctAnswer) throw new Error('Please fill in the correct answer.');
      }

      questions.push(qObj);
    });
  } catch (err) {
    alert(err.message);
    return;
  }

  const quizData = {
    id: generateUUID(),
    title: title,
    subject: subject,
    questions: questions,
    history: []
  };

  storage.saveQuiz(quizData);
  closeQuizBuilder();
}

// --- QUIZ TAKER SESSION ENGINE ---
function startQuizSession(quizId) {
  const quiz = storage.getQuizzes().find(q => q.id === quizId);
  if (!quiz || !quiz.questions || quiz.questions.length === 0) return;

  activeQuizSession = {
    quiz: quiz,
    answers: {},
    currentIndex: 0,
    secondsElapsed: 0,
    timerInterval: null
  };

  $('#taker-quiz-title').textContent = quiz.title;
  $('#taker-quiz-subject').textContent = quiz.subject;

  $('#quiz-list-view').classList.add('hide');
  $('#quiz-taker-view').classList.remove('hide');

  startTakerTimer();
  renderTakerQuestion();
}

function startTakerTimer() {
  const session = activeQuizSession;
  $('#taker-timer-digits').textContent = '00:00';

  session.timerInterval = setInterval(() => {
    session.secondsElapsed += 1;
    $('#taker-timer-digits').textContent = formatTimeDigits(session.secondsElapsed);
  }, 1000);
}

function renderTakerQuestion() {
  const session = activeQuizSession;
  const question = session.quiz.questions[session.currentIndex];
  const total = session.quiz.questions.length;

  // Header steps progress
  $('#taker-progress-text').textContent = `Question ${session.currentIndex + 1} of ${total}`;
  $('#taker-progress-fill').style.width = `${((session.currentIndex + 1) / total) * 100}%`;

  // Render question layout
  const card = $('#taker-question-card');
  card.innerHTML = `
    <div class="taker-question-text">${escapeHTML(question.text)}</div>
    <div class="taker-options-wrapper">
      <!-- Options injected below -->
    </div>
  `;

  const wrapper = card.querySelector('.taker-options-wrapper');

  if (question.type === 'mcq') {
    wrapper.className = "taker-options-list";
    question.options.forEach((opt, idx) => {
      const isSelected = session.answers[question.id] === opt;
      const letters = ['A', 'B', 'C', 'D'];
      const btn = document.createElement('button');
      btn.className = `taker-option-btn ${isSelected ? 'selected' : ''}`;
      btn.innerHTML = `
        <span class="option-letter">${letters[idx]}</span>
        <span>${escapeHTML(opt)}</span>
      `;
      btn.addEventListener('click', () => {
        session.answers[question.id] = opt;
        renderTakerQuestion();
      });
      wrapper.appendChild(btn);
    });
  } 
  else if (question.type === 'tf') {
    wrapper.className = "taker-options-list";
    const tfOptions = ['True', 'False'];
    tfOptions.forEach(opt => {
      const isSelected = session.answers[question.id] === opt;
      const btn = document.createElement('button');
      btn.className = `taker-option-btn ${isSelected ? 'selected' : ''}`;
      btn.innerHTML = `
        <span class="option-letter">${opt[0]}</span>
        <span>${opt}</span>
      `;
      btn.addEventListener('click', () => {
        session.answers[question.id] = opt;
        renderTakerQuestion();
      });
      wrapper.appendChild(btn);
    });
  } 
  else if (question.type === 'fib') {
    wrapper.className = "m-b-4";
    const prevVal = session.answers[question.id] || '';
    wrapper.innerHTML = `
      <input type="text" class="form-input" id="taker-fib-input" placeholder="Type your answer here..." value="${escapeHTML(prevVal)}">
    `;
    const fibInput = wrapper.querySelector('#taker-fib-input');
    fibInput.addEventListener('input', (e) => {
      session.answers[question.id] = e.target.value;
    });
  }

  // Update navigations buttons
  $('#taker-prev-btn').disabled = session.currentIndex === 0;
  if (session.currentIndex === total - 1) {
    $('#taker-next-btn').classList.add('hide');
    $('#taker-submit-btn').classList.remove('hide');
  } else {
    $('#taker-next-btn').classList.remove('hide');
    $('#taker-submit-btn').classList.add('hide');
  }
}

function goToPrevQuestion() {
  const session = activeQuizSession;
  if (session.currentIndex > 0) {
    session.currentIndex -= 1;
    renderTakerQuestion();
  }
}

function goToNextQuestion() {
  const session = activeQuizSession;
  const question = session.quiz.questions[session.currentIndex];
  
  // Optional warning if question not answered
  if (!session.answers[question.id]) {
    if (!confirm('You have not answered this question yet. Move on anyway?')) return;
  }

  if (session.currentIndex < session.quiz.questions.length - 1) {
    session.currentIndex += 1;
    renderTakerQuestion();
  }
}

function submitQuiz() {
  const session = activeQuizSession;
  clearInterval(session.timerInterval);

  let correctCount = 0;
  const breakdownItems = [];

  session.quiz.questions.forEach(q => {
    const userAns = (session.answers[q.id] || '').trim();
    const correctAns = q.correctAnswer.trim();
    const isCorrect = userAns.toLowerCase() === correctAns.toLowerCase();

    if (isCorrect) correctCount += 1;

    breakdownItems.push({
      questionText: q.text,
      userAnswer: userAns || '(No Answer Provided)',
      correctAnswer: correctAns,
      isCorrect: isCorrect
    });
  });

  const percentage = Math.round((correctCount / session.quiz.questions.length) * 100);

  // Save history attempt logs
  const scoreRun = {
    score: percentage,
    total: session.quiz.questions.length,
    durationSeconds: session.secondsElapsed,
    date: Date.now()
  };

  storage.addQuizHistory(session.quiz.id, scoreRun);

  // Render Results report screen
  showQuizResults(percentage, correctCount, session.quiz.questions.length, breakdownItems);
}

function showQuizResults(percentage, correct, total, breakdown) {
  $('#quiz-taker-view').classList.add('hide');
  $('#quiz-results-view').classList.remove('hide');

  $('#results-score-percent').textContent = `${percentage}%`;
  $('#results-score-ratio').textContent = `${correct}/${total} Correct`;

  // Dynamic verbal feedback
  const header = $('#results-heading');
  const desc = $('#results-desc');

  if (percentage === 100) {
    header.textContent = 'Perfect Score!';
    desc.textContent = `Magnificent! You completed the quiz in ${formatTimeDigits(activeQuizSession.secondsElapsed)} with 100% accuracy.`;
  } else if (percentage >= 80) {
    header.textContent = 'Excellent Job!';
    desc.textContent = `Great performance! You finished in ${formatTimeDigits(activeQuizSession.secondsElapsed)}.`;
  } else if (percentage >= 50) {
    header.textContent = 'Passed!';
    desc.textContent = `Good effort! Study up on wrong questions. Time: ${formatTimeDigits(activeQuizSession.secondsElapsed)}.`;
  } else {
    header.textContent = 'Keep Practicing!';
    desc.textContent = `Review flashcards before taking this quiz again. Time: ${formatTimeDigits(activeQuizSession.secondsElapsed)}.`;
  }

  // Populate corrections breakdown list
  const list = $('#results-breakdown-list');
  list.innerHTML = breakdown.map(item => `
    <div class="breakdown-item">
      <div class="breakdown-item-q">${escapeHTML(item.questionText)}</div>
      <div class="breakdown-answers">
        <span class="breakdown-your-ans ${item.isCorrect ? 'correct' : ''}">
          Your Answer: ${escapeHTML(item.userAnswer)} ${item.isCorrect ? '✓' : '✗'}
        </span>
        ${!item.isCorrect ? `
          <span class="breakdown-correct-ans">Correct Answer: <strong>${escapeHTML(item.correctAnswer)}</strong></span>
        ` : ''}
      </div>
    </div>
  `).join('');
}

function closeQuizResults() {
  $('#quiz-results-view').classList.add('hide');
  $('#quiz-list-view').classList.remove('hide');
  renderQuizzes();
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
