/* js/modules/flashcards.js */

import { $, $all, generateUUID } from '../utils.js';
import * as storage from '../storage.js';

let activeDeckId = null;
let activeStudySession = {
  deck: null,
  cardsQueue: [],
  currentIndex: 0,
  isFlipped: false
};

export function initFlashcards() {
  setupEventListeners();
  renderDecks();
}

function setupEventListeners() {
  // Modal buttons
  $('#create-deck-btn').addEventListener('click', () => openDeckModal());
  $('#deck-form').addEventListener('submit', handleDeckFormSubmit);

  // Card editor form submit
  $('#card-editor-form').addEventListener('submit', handleCardFormSubmit);

  // Flashcard flipping click
  const cardElement = $('#flashcard-card-element');
  if (cardElement) {
    cardElement.addEventListener('click', flipCard);
  }

  // Back from study
  $('#study-back-btn').addEventListener('click', exitStudyMode);

  // SRS Rating actions
  const gradingActions = $('#grading-actions');
  if (gradingActions) {
    gradingActions.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        handleCardGrading(btn.dataset.rating);
      });
    });
  }

  window.addEventListener('aetherstudy-state-changed', () => {
    if ($('#flashcards').classList.contains('active') && $('#deck-study-view').classList.contains('hide')) {
      renderDecks();
    }
  });
}

// --- RENDER DECKS LISTING ---
export function renderDecks() {
  const decks = storage.getDecks();
  const container = $('#decks-container');
  if (!container) return;

  if (decks.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1/-1;">
        <p>No study decks created. Create a deck to start building active recall cards!</p>
      </div>
    `;
    return;
  }

  container.innerHTML = decks.map(deck => {
    const totalCards = deck.cards ? deck.cards.length : 0;
    const dueCount = deck.cards ? deck.cards.filter(c => !c.nextReview || c.nextReview <= Date.now()).length : 0;

    return `
      <div class="deck-card glass-panel" data-id="${deck.id}">
        <div class="deck-meta">
          <div class="deck-title">${escapeHTML(deck.title)}</div>
          <span class="subject-tag">${escapeHTML(deck.subject)}</span>
        </div>
        
        <div class="deck-stats-row">
          <div class="deck-stat">
            <strong>${totalCards}</strong> total cards
          </div>
          <div class="deck-stat">
            <strong class="${dueCount > 0 ? 'glow-text-amber' : ''}">${dueCount}</strong> due review
          </div>
        </div>

        <div class="deck-actions">
          <button class="btn btn-primary btn-sm flex-grow-1 study-deck-btn" ${totalCards === 0 ? 'disabled' : ''}>
            Study Now
          </button>
          <button class="btn btn-secondary btn-icon btn-sm edit-cards-btn" title="Add / Edit Cards">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
          </button>
          <button class="btn btn-secondary btn-icon btn-sm delete-deck-btn" title="Delete Deck">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Attach button triggers
  container.querySelectorAll('.deck-card').forEach(card => {
    const deckId = card.dataset.id;

    card.querySelector('.study-deck-btn').addEventListener('click', () => startStudyMode(deckId));
    card.querySelector('.edit-cards-btn').addEventListener('click', () => openCardEditorModal(deckId));
    card.querySelector('.delete-deck-btn').addEventListener('click', () => {
      if (confirm('Delete this flashcard deck permanently?')) {
        storage.deleteDeck(deckId);
        renderDecks();
      }
    });
  });
}

// --- DECK FORM ACTIONS ---
function openDeckModal(deck = null) {
  const modal = $('#deck-modal');
  const title = $('#deck-modal-title');
  const form = $('#deck-form');

  // Populate categories list
  const catSelect = $('#deck-subject-select');
  catSelect.innerHTML = storage.getCategories().map(cat => `
    <option value="${escapeHTML(cat)}">${escapeHTML(cat)}</option>
  `).join('');

  if (deck) {
    title.textContent = 'Edit Flashcard Deck';
    $('#deck-edit-id').value = deck.id;
    $('#deck-title-input').value = deck.title;
    catSelect.value = deck.subject;
  } else {
    title.textContent = 'Create Flashcard Deck';
    form.reset();
    $('#deck-edit-id').value = '';
  }

  modal.classList.add('active');
}

function handleDeckFormSubmit(e) {
  e.preventDefault();

  const id = $('#deck-edit-id').value;
  const isEdit = id.length > 0;

  const deckData = {
    id: isEdit ? id : generateUUID(),
    title: $('#deck-title-input').value,
    subject: $('#deck-subject-select').value,
    cards: isEdit ? storage.getDecks().find(d => d.id === id).cards : []
  };

  storage.saveDeck(deckData);
  $('#deck-modal').classList.remove('active');
  renderDecks();
}

// --- CARD EDITOR DIALOG (ADD/EDIT CARDS INSIDE DECK) ---
function openCardEditorModal(deckId) {
  activeDeckId = deckId;
  const deck = storage.getDecks().find(d => d.id === deckId);
  if (!deck) return;

  $('#card-modal-title').textContent = `Manage Cards: ${deck.title}`;
  $('#card-editor-form').reset();
  $('#card-edit-id').value = '';
  $('#card-save-btn').textContent = 'Add Card';

  renderCardsEditorList();
  $('#card-modal').classList.add('active');
}

function renderCardsEditorList() {
  const deck = storage.getDecks().find(d => d.id === activeDeckId);
  const list = $('#deck-cards-list');
  const countLabel = $('#deck-cards-count-label');

  if (!deck || !list) return;

  const cards = deck.cards || [];
  countLabel.textContent = `Cards in this Deck (${cards.length})`;

  if (cards.length === 0) {
    list.innerHTML = `<div class="text-center p-4" style="color:var(--text-secondary); font-size:0.85rem;">No cards in this deck. Add some above!</div>`;
    return;
  }

  list.innerHTML = cards.map(c => `
    <div class="card-item">
      <div class="card-item-text">
        <strong>Q:</strong> ${escapeHTML(c.front)}
      </div>
      <div class="card-item-actions">
        <button class="task-action-btn edit-card" data-id="${c.id}" title="Edit Card">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="task-action-btn delete-card" data-id="${c.id}" title="Delete Card">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
        </button>
      </div>
    </div>
  `).join('');

  // Actions click handlers
  list.querySelectorAll('.edit-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const card = cards.find(c => c.id === btn.dataset.id);
      if (card) {
        $('#card-edit-id').value = card.id;
        $('#card-front-input').value = card.front;
        $('#card-back-input').value = card.back;
        $('#card-save-btn').textContent = 'Save Changes';
      }
    });
  });

  list.querySelectorAll('.delete-card').forEach(btn => {
    btn.addEventListener('click', () => {
      if (confirm('Delete this card?')) {
        const deck = storage.getDecks().find(d => d.id === activeDeckId);
        deck.cards = deck.cards.filter(c => c.id !== btn.dataset.id);
        storage.saveDeck(deck);
        renderCardsEditorList();
        renderDecks();
      }
    });
  });
}

function handleCardFormSubmit(e) {
  e.preventDefault();

  const deck = storage.getDecks().find(d => d.id === activeDeckId);
  if (!deck) return;

  const cardId = $('#card-edit-id').value;
  const isEdit = cardId.length > 0;

  const cardData = {
    id: isEdit ? cardId : generateUUID(),
    front: $('#card-front-input').value.trim(),
    back: $('#card-back-input').value.trim(),
    difficulty: isEdit ? deck.cards.find(c => c.id === cardId).difficulty : 'medium',
    nextReview: isEdit ? deck.cards.find(c => c.id === cardId).nextReview : Date.now(),
    intervalDays: isEdit ? deck.cards.find(c => c.id === cardId).intervalDays : 1
  };

  deck.cards = deck.cards || [];

  if (isEdit) {
    const idx = deck.cards.findIndex(c => c.id === cardId);
    if (idx > -1) deck.cards[idx] = cardData;
  } else {
    deck.cards.push(cardData);
  }

  storage.saveDeck(deck);
  $('#card-editor-form').reset();
  $('#card-edit-id').value = '';
  $('#card-save-btn').textContent = 'Add Card';

  renderCardsEditorList();
  renderDecks();
}

// --- ACTIVE SRS STUDY CONTROLLER ---
function startStudyMode(deckId) {
  const deck = storage.getDecks().find(d => d.id === deckId);
  if (!deck || !deck.cards || deck.cards.length === 0) return;

  // Filter cards due today (or all cards if reviewing beforehand)
  // Let's filter for cards due today first, if none, load all cards with warning
  let dueCards = deck.cards.filter(c => !c.nextReview || c.nextReview <= Date.now());
  
  if (dueCards.length === 0) {
    if (confirm('No cards are currently due for review. Study all cards anyway?')) {
      dueCards = [...deck.cards];
    } else {
      return;
    }
  }

  // Shuffle queue
  dueCards.sort(() => Math.random() - 0.5);

  activeStudySession = {
    deck: deck,
    cardsQueue: dueCards,
    currentIndex: 0,
    isFlipped: false
  };

  $('#study-deck-title').textContent = deck.title;
  $('#deck-grid-view').classList.add('hide');
  $('#deck-study-view').classList.remove('hide');

  renderStudyCard();
}

function renderStudyCard() {
  const session = activeStudySession;
  const card = session.cardsQueue[session.currentIndex];

  if (!card) {
    finishStudyMode();
    return;
  }

  // Update indexes progress numbers
  $('#study-current-idx').textContent = session.currentIndex + 1;
  $('#study-total-cards').textContent = session.cardsQueue.length;
  
  const percentage = Math.round(((session.currentIndex) / session.cardsQueue.length) * 100);
  $('#study-progress-fill').style.width = `${percentage}%`;

  // Write content
  $('#card-front-text').textContent = card.front;
  $('#card-back-text').textContent = card.back;

  // Reset rotation states
  session.isFlipped = false;
  $('#flashcard-card-element').classList.remove('flipped');
  $('#grading-actions').classList.add('hide');
}

function flipCard() {
  const session = activeStudySession;
  session.isFlipped = !session.isFlipped;
  
  const element = $('#flashcard-card-element');
  element.classList.toggle('flipped', session.isFlipped);

  // Show rating button actions when looking at back of card
  if (session.isFlipped) {
    $('#grading-actions').classList.remove('hide');
  } else {
    $('#grading-actions').classList.add('hide');
  }
}

function handleCardGrading(rating) {
  const session = activeStudySession;
  const card = session.cardsQueue[session.currentIndex];
  
  let newInterval = card.intervalDays || 1;
  
  if (rating === 'hard') {
    newInterval = 1; // reset intervals
  } else if (rating === 'medium') {
    newInterval = newInterval === 1 ? 2 : Math.round(newInterval * 1.8);
  } else if (rating === 'easy') {
    newInterval = newInterval === 1 ? 4 : Math.round(newInterval * 3.5);
  }

  // Save calculated SRS statistics on matching card inside deck database
  const deck = storage.getDecks().find(d => d.id === session.deck.id);
  const cardInDeck = deck.cards.find(c => c.id === card.id);
  
  if (cardInDeck) {
    cardInDeck.difficulty = rating;
    cardInDeck.intervalDays = newInterval;
    cardInDeck.nextReview = Date.now() + newInterval * 86400000;
    storage.saveDeck(deck);
  }

  // Go to next card in session queue
  session.currentIndex += 1;
  
  // Soft spin animation exit transition
  const cardElement = $('#flashcard-card-element');
  cardElement.style.opacity = 0;
  cardElement.style.transform = 'scale(0.95)';
  
  setTimeout(() => {
    renderStudyCard();
    cardElement.style.opacity = 1;
    cardElement.style.transform = 'scale(1)';
  }, 250);
}

function finishStudyMode() {
  alert('Review session complete! Spaced repetition intervals have been recalculated.');
  exitStudyMode();
}

function exitStudyMode() {
  $('#deck-study-view').classList.add('hide');
  $('#deck-grid-view').classList.remove('hide');
  renderDecks();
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
