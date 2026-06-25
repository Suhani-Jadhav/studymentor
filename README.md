# AetherStudy (StudyMentor) - Premium Study Planner & Focus Suite

AetherStudy is a state-of-the-art, high-fidelity single-page web application (SPA) designed to elevate the academic experience of students and scholars. Built with vanilla HTML5, CSS3 Custom Properties, and modular ES6 JavaScript, AetherStudy offers a beautiful, unified workspace featuring real-time dashboard analytics, a kanban-style study planner, a Pomodoro timer with custom-synthesized ambient soundscapes, an active-recall flashcard system with spaced repetition, an interactive quiz maker, and system-level reminders.

---

## 📸 Interface Preview & Design Language

AetherStudy is crafted with a **Glassmorphic Dark Mode** design language:
- **Harmonious Palettes**: Deep slate backgrounds combined with neon accent glows (`--accent-purple`, `--accent-red`, `--accent-green`).
- **Dynamic Micro-Animations**: Hover states, active borders, and pulsating notification indicators.
- **Premium Typography**: Outfit and Inter fonts loaded directly from Google Fonts for readability.
- **Zero Dependencies**: Entirely driven by standard Web APIs (DOM, Web Audio, Notifications, LocalStorage).

---

## 🚀 Key Features

### 1. Overview Dashboard
- **Focus Time Counter**: Automatically calculates total focus hours and minutes based on completed Pomodoros.
- **Real-Time Analytics**: Visual tracking of task completion percentage, flashcards due for review, and average quiz scores.
- **Daily Focus Agenda**: Dynamic checklist containing all tasks scheduled for "Today," allowing instant status updates.
- **Quick Timer Widget**: A compact focus tracker accessible on the home screen.

### 2. Study Planner & Kanban Board
- **Three-Column Workflow**: Sort tasks through `Backlog`, `Today's Focus`, and `Completed`.
- **Subject Filtering**: Organize and filter tasks by specific academic subjects (e.g., Mathematics, Computer Science, Chemistry).
- **Task Estimation**: Estimate task duration in focus units (Pomodoros) and track actual sessions completed.
- **Subject Manager**: Add or delete academic subjects on the fly.

### 3. Pomodoro Focus Timer
- **Triple Intervals**: Standardize study cycles with Work (25m), Short Break (5m), and Long Break (15m) presets.
- **Linked Tasks**: Log study progress by linking timer sessions to specific Planner tasks.
- **Tab-Sleep Protection**: Uses true timestamp delta calculation to prevent timer drift when the browser tab is minimized.
- **Radial Progress Ring**: Beautiful SVG circle animation updating in real time.

### 4. Synthesized Ambient Soundscapes (Web Audio API)
Generates high-quality soundscapes directly in the browser using pure mathematical waves and filters (no heavy audio file downloads):
- **White Noise**: Lowpass-filtered random noise for masking distractions.
- **Soft Rain**: Bandpassed noise modulated by a 0.2Hz sine-wave Low-Frequency Oscillator (LFO) to simulate gusts of wind and raindrops.
- **Ocean Waves**: Deep lowpassed noise swept by a slow 0.1Hz LFO to replicate surging and receding waves.
- **Lofi Focus**: Detuned triangle-wave synthesizer chords (C3, E3, G3, B3) layered with vinyl crackle simulated using sparse highpass-filtered impulses.

### 5. Spaced-Repetition Flashcards
- **Spaced-Repetition Algorithm**: Review cards and rate recall difficulty (`Hard`, `Good`, `Easy`). The system adjust intervals adaptively (`1 day`, `2 days`, `4 days`) and schedules review times.
- **3D Flip Transitions**: Fluid card-flip animations using CSS 3D transforms (`preserve-3d`, `rotateY`).
- **Deck Builder**: Organize cards into dedicated decks categorized by subject.

### 6. Interactive Quiz Maker & Evaluator
- **Question Editor**: Build custom exams supporting Multiple Choice Questions (MCQ), True/False, and Fill-in-the-Blank (FIB) formats.
- **Live Exam Runner**: Run quizzes with a real-time elapsed timer, step-by-step navigation, and progress trackers.
- **Interactive Results Breakdown**: Detailed score display accompanied by question-by-question response audits.

### 7. Alarms & Study Reminders
- **Weekly Scheduler**: Set recurring study alarms mapped to specific days of the week.
- **Synthesized Alarm Alerts**: Play chime arpeggios, digital sound beeps, or resonant bells upon completion.
- **Desktop System Notifications**: Prompts permissions and pushes notification banners to the operating system even when the browser is running in the background.

---

## 📐 System Workflows & Flow Diagrams

### 1. Application Routing & Architecture
When a user interacts with the sidebar navigation, AetherStudy updates the UI sections dynamically without reloading the page.

```mermaid
graph TD
    A[Sidebar Navigation Click] --> B{Check Tab ID}
    B -->|dashboard| C[Switch Active Class on Sections]
    B -->|planner| C
    B -->|pomodoro| C
    B -->|flashcards| C
    B -->|quiz| C
    B -->|reminders| C
    C --> D[Run Module-Specific Refresh]
    D -->|dashboard| E[Fetch stats & render Agenda list]
    D -->|planner| F[Render columns & load subject filters]
    D -->|Other Tabs| G[Update view state]
```

### 2. State Management & Real-Time Sync
AetherStudy uses a centralized state machine (`js/storage.js`) and dispatches a custom window event (`aetherstudy-state-changed`) whenever the state changes. This ensures all active panels update instantly without needing manually written cross-dependencies.

```mermaid
sequenceDiagram
    participant UI as User Interaction
    participant Mod as Module (Planner/Pomo/etc)
    participant Db as storage.js (State Store)
    participant Local as localStorage
    participant Event as CustomEvent EventBus
    
    UI->>Mod: User triggers action (e.g. Add Task)
    Mod->>Db: saveTask(taskData)
    Db->>Db: Update internal state copy
    Db->>Local: Write stringified state
    Db->>Event: Dispatch 'aetherstudy-state-changed'
    Event-->>Mod: Trigger reload & re-render on active components
    Event-->>UI: Real-time UI refresh (Dashboard stats update, etc)
```

### 3. Pomodoro Session Lifecycle
The Pomodoro timer manages intervals and hooks into the Web Audio synthesizer and System Notifications.

```mermaid
stateDiagram-v2
    [*] --> Ready : Select Timer Mode (Work/Break)
    Ready --> Running : Click Start
    Running --> Running : Tick (Tab-sleep protected delta calculation)
    Running --> Paused : Click Pause
    Paused --> Running : Click Resume
    Paused --> Ready : Click Reset
    Running --> Completed : Timer Reaches 0:00
    Completed --> PlayAlerts : Trigger Alarms & System Notification
    PlayAlerts --> UpdateMetrics : Log focus session / increment task Pomodoro count
    UpdateMetrics --> AutoTransition : Switch Mode (Work -> Short Break)
    AutoTransition --> Ready
```

### 4. Spaced-Repetition Memory Algorithm
Flashcards leverage spaced repetition to optimize long-term memory consolidation.

```mermaid
graph TD
    A[Start Deck Review] --> B[Display Card Front]
    B --> C[User Clicks Card]
    C --> D[Card Flips 3D -> Shows Back]
    D --> E[Reveal Grading Buttons]
    E -->|User Rates Hard| F[Interval: 1 Day <br> nextReview = Date.now]
    E -->|User Rates Good| G[Interval: +2 Days <br> nextReview = Date.now + 2 days]
    E -->|User Rates Easy| H[Interval: +4 Days <br> nextReview = Date.now + 4 days]
    F --> I[Save Card to State]
    G --> I
    H --> I
    I --> J{More Cards in Session?}
    J -->|Yes| K[Increment Progress Bar -> Next Card]
    K --> B
    J -->|No| L[Show Review Complete Screen]
```

---

## 📁 Repository Structure

```
capstone/
│
├── index.html                   # Main single-page application structure & modals
│
├── js/
│   ├── app.js                   # Application coordinator & routing controller
│   ├── storage.js               # Centralized local state manager and API layer
│   ├── utils.js                 # DOM selector wrappers, time formatters, Web Audio and Notification engines
│   └── modules/
│       ├── planner.js           # Todo board logic, column movements, and subject filter arrays
│       ├── pomodoro.js          # Timer countdown loop, linked task loggers, and audio triggers
│       ├── flashcards.js        # Spaced repetition scoring and deck viewer
│       ├── quiz.js              # MCQ/TF/FIB builders, taking-mode, and correct answer breakdowns
│       └── reminders.js         # Weekday recurring alarms controller
│
└── styles/
    ├── main.css                 # Base resets, design tokens (colors, variables), and layout shell
    ├── themes.css               # Light & Dark theme variable mappings
    ├── components.css           # Glassmorphic panels, buttons, forms, and modal system styles
    └── modules/
        ├── planner.css          # Kanban column designs and priority badge colors
        ├── pomodoro.css         # Timer layout, SVG rings, and soundscape selection chips
        ├── flashcards.css       # 3D card flips and card grid responsive cells
        ├── quiz.css             # Creator panels, taker progress bars, and score circles
        └── reminders.css        # Alarm item layouts and day-of-week selections
```

---

## 🛠️ Technical Details & APIs Used

### 1. Web Audio API Synthesis
AetherStudy uses the browser's `AudioContext` to construct real-time audio wave generation nodes:
- **`OscillatorNode`**: Generates custom sine, triangle, or square waves for chiming notes and synthesized frequencies.
- **`BiquadFilterNode`**: Applies lowpass/bandpass filtering to white noise to model wind, heavy rainfall, or mechanical record crackles.
- **`GainNode`**: Controls attenuation, volume levels, and handles exponential ramp-down curves to mimic realistic instrument sustain fades.

### 2. HTML5 Drag & Drop (Optional / Native Click Movement)
Tasks can be transferred across board columns in the Planner by clicking quick-action arrow icons. This updates their `status` attribute in state and triggers database re-compiles.

### 3. LocalStorage
All data (settings, tasks, categories, decks, quizzes, and history logs) are stored under a single key (`aetherstudy_state_db`). The storage script handles **deep merges** to prevent crashes if default schemas update.

---

## 🚀 Getting Started

No compilers, installers, or packages are required to run AetherStudy locally!

### Option A: Local Browser Run
1. Clone this repository to your local directory.
2. Locate `index.html` in your file explorer.
3. Double-click `index.html` to open it in Google Chrome, Microsoft Edge, Mozilla Firefox, or Safari.

### Option B: Local Server Run (Recommended for browser notifications compatibility)
Some browsers restrict push notification APIs or Web Audio playbacks when running pages from a `file://` URL. Run a simple local server to enjoy the full feature set:

Using Node.js (`http-server`):
```bash
# Install global server
npm install -g http-server

# Run server inside capstone directory
http-server .
```

Using Python:
```bash
# Python 3+
python -m http.server 8000
```
Open `http://localhost:8000` or `http://localhost:8080` in your browser.

---

## 🔒 License & Credits
Designed and engineered as a premium, lightweight study companion. Open-sourced under the MIT License.
