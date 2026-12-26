// Project 02: TaskFlow — Interactive To-Do List with LocalStorage & Animated Buddy
// Single source of truth: tasks array persisted safely in localStorage

const STORAGE_KEY = "tasks";
const VALID_PRIORITIES = new Set(["low", "medium", "high"]);

let tasks = load();
let currentFilter = "all";
let editingId = null;
let lastCompletedId = null;
let moodResetTimer = null;

// DOM references
const form = document.getElementById("task-form");
const input = document.getElementById("task-input");
const prioritySelect = document.getElementById("task-priority");
const formError = document.getElementById("form-error");
const list = document.getElementById("task-list");
const countEl = document.getElementById("count");
const emptyState = document.getElementById("empty-state");
const clearBtn = document.getElementById("clear-completed");
const filterGroup = document.querySelector(".filters");
const progressLabel = document.getElementById("progress-label");
const progressPct = document.getElementById("progress-pct");
const progressFill = document.getElementById("progress-fill");
const progressTrack = document.getElementById("progress-bar-track");

// Companion mascot DOM references
const buddyCard = document.getElementById("buddy-card");
const buddyStage = document.getElementById("buddy-stage");
const buddyTitle = document.getElementById("buddy-title");
const buddyMsg = document.getElementById("buddy-msg");
const buddyStatusTag = document.getElementById("buddy-status-tag");
const confettiLayer = document.getElementById("confetti-layer");

const PRIORITY_MOODS = {
  low: {
    mood: "low",
    title: "Chill Mode",
    msg: "Low priority—take it easy and finish at your own pace.",
    tag: "Mood: Relaxed (Low)",
  },
  medium: {
    mood: "medium",
    title: "Steady Focus",
    msg: "Medium priority—balanced and right on track!",
    tag: "Mood: Focused (Medium)",
  },
  high: {
    mood: "high",
    title: "Power Mode!",
    msg: "High priority locked in—let's crush this first!",
    tag: "Mood: Fired Up (High)",
  },
};

const PEP_TALKS = [
  ["You've got this!", "Small wins stack up fast. Pick one task and start!"],
  ["Keep the streak!", "Check off a task to see my celebration dance!"],
  ["Pro tip!", "Switch the priority dropdown to see my different moods."],
];
let pepIndex = 0;

/**
 * Updates the tiny side character's expression, bubble, and aura.
 */
function setBuddyMood(mood, title, msg, tag, autoRevertMs = 0) {
  if (moodResetTimer) {
    clearTimeout(moodResetTimer);
    moodResetTimer = null;
  }

  buddyCard.className = `buddy-card mood-${mood}`;
  buddyTitle.textContent = title;
  buddyMsg.textContent = msg;
  buddyStatusTag.textContent = tag;

  if (autoRevertMs > 0) {
    moodResetTimer = setTimeout(() => {
      syncBuddyToPriority();
    }, autoRevertMs);
  }
}

function syncBuddyToPriority() {
  const p = PRIORITY_MOODS[prioritySelect.value] || PRIORITY_MOODS.medium;
  setBuddyMood(p.mood, p.title, p.msg, p.tag);
}

/**
 * Spawns a lightweight DOM confetti burst around the mascot when a task is completed.
 */
function launchConfetti() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const rect = buddyStage.getBoundingClientRect();
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;
  const colors = ["#10b981", "#34d399", "#f59e0b", "#38bdf8", "#f97316", "#0f172a"];

  for (let i = 0; i < 24; i++) {
    const piece = document.createElement("span");
    piece.className = "confetti-piece";
    const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.4;
    const distance = 55 + Math.random() * 85;
    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance - 25;
    const rot = (Math.random() * 540 - 270).toFixed(0) + "deg";

    piece.style.left = `${originX}px`;
    piece.style.top = `${originY}px`;
    piece.style.backgroundColor = colors[i % colors.length];
    piece.style.setProperty("--tx", `${tx.toFixed(1)}px`);
    piece.style.setProperty("--ty", `${ty.toFixed(1)}px`);
    piece.style.setProperty("--rot", rot);

    confettiLayer.append(piece);
    setTimeout(() => piece.remove(), 980);
  }
}

/**
 * Safely loads and validates tasks from localStorage.
 * Corrupted JSON or invalid data never crashes the app.
 */
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(
        (item) =>
          item &&
          typeof item === "object" &&
          typeof item.text === "string" &&
          item.text.trim().length > 0
      )
      .map((item, idx) => {
        const normalizedPrio = item.priority === "normal" ? "medium" : item.priority;
        return {
          id: Number(item.id) || Date.now() + idx,
          text: item.text.trim(),
          done: Boolean(item.done),
          priority: VALID_PRIORITIES.has(normalizedPrio) ? normalizedPrio : "medium",
        };
      });
  } catch (err) {
    return [];
  }
}

/**
 * Serializes tasks to localStorage safely.
 */
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (err) {
    formError.textContent = "Could not save to browser storage.";
  }
}

function getVisibleTasks() {
  if (currentFilter === "active") return tasks.filter((t) => !t.done);
  if (currentFilter === "done") return tasks.filter((t) => t.done);
  return tasks;
}

/**
 * Rebuilds the DOM list from the tasks array.
 * Uses textContent everywhere to prevent XSS / HTML injection.
 */
function render() {
  list.textContent = "";
  const visible = getVisibleTasks();
  const fragment = document.createDocumentFragment();

  visible.forEach((task) => {
    const li = document.createElement("li");
    li.className = `task-item prio-${task.priority}${task.done ? " done" : ""}${
      task.id === lastCompletedId ? " just-done" : ""
    }`;
    li.dataset.id = String(task.id);

    if (editingId === task.id) {
      const editInput = document.createElement("input");
      editInput.type = "text";
      editInput.className = "edit-input";
      editInput.value = task.text;
      editInput.maxLength = 140;
      editInput.setAttribute("aria-label", "Edit task text");

      const actions = document.createElement("div");
      actions.className = "task-actions";

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "icon-btn";
      saveBtn.dataset.action = "save-edit";
      saveBtn.textContent = "Save";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "icon-btn";
      cancelBtn.dataset.action = "cancel-edit";
      cancelBtn.textContent = "Cancel";

      actions.append(saveBtn, cancelBtn);
      li.append(editInput, actions);
    } else {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "task-check";
      checkbox.checked = task.done;
      checkbox.dataset.action = "toggle";
      checkbox.setAttribute(
        "aria-label",
        `Mark "${task.text}" as ${task.done ? "incomplete" : "complete"}`
      );

      const content = document.createElement("div");
      content.className = "task-content";

      const label = document.createElement("span");
      label.className = "task-text";
      label.textContent = task.text; // Safe against injected HTML
      content.append(label);

      const tag = document.createElement("span");
      tag.className = `priority-tag priority-${task.priority}`;
      tag.textContent = task.priority;
      content.append(tag);

      const actions = document.createElement("div");
      actions.className = "task-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "icon-btn";
      editBtn.dataset.action = "edit";
      editBtn.textContent = "Edit";

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn delete-btn";
      delBtn.dataset.action = "delete";
      delBtn.textContent = "Delete";

      actions.append(editBtn, delBtn);
      li.append(checkbox, content, actions);
    }

    fragment.append(li);
  });

  list.append(fragment);
  lastCompletedId = null;

  // Update counter & progress bar
  const total = tasks.length;
  const remaining = tasks.filter((t) => !t.done).length;
  const completed = total - remaining;
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);

  countEl.textContent = remaining === 1 ? "1 left" : `${remaining} left`;
  progressLabel.textContent = `${completed} of ${total} completed`;
  progressPct.textContent = `${pct}%`;
  progressFill.style.width = `${pct}%`;
  progressTrack.setAttribute("aria-valuenow", String(pct));

  clearBtn.disabled = completed === 0;

  if (visible.length === 0) {
    emptyState.hidden = false;
    if (total === 0) {
      emptyState.textContent = "No tasks yet. Type a task above and press Enter to begin!";
    } else if (currentFilter === "active") {
      emptyState.textContent = "Every single task is done! You crushed it.";
    } else {
      emptyState.textContent = "No completed tasks yet—tick a checkbox to celebrate!";
    }
  } else {
    emptyState.hidden = true;
  }

  if (editingId !== null) {
    const activeEdit = list.querySelector(".edit-input");
    if (activeEdit) {
      activeEdit.focus();
      activeEdit.setSelectionRange(activeEdit.value.length, activeEdit.value.length);
    }
  }
}

// React immediately when user changes priority dropdown
prioritySelect.addEventListener("change", () => {
  syncBuddyToPriority();
});

// Click the tiny mascot for a fun pep talk
buddyStage.addEventListener("click", () => {
  const [title, msg] = PEP_TALKS[pepIndex % PEP_TALKS.length];
  pepIndex += 1;
  setBuddyMood("medium", title, msg, "Mood: Cheering you on", 3500);
});

// Add new task (click Add or press Enter)
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();

  if (!text) {
    formError.textContent = "Please enter a task before adding.";
    setBuddyMood("oops", "Hold on!", "Type a task name first—empty tasks aren't allowed!", "Mood: Waiting...", 2800);
    input.focus();
    return;
  }

  const prio = prioritySelect.value;
  formError.textContent = "";
  tasks.unshift({
    id: Date.now(),
    text,
    done: false,
    priority: prio,
  });

  input.value = "";
  editingId = null;
  save();
  render();

  const p = PRIORITY_MOODS[prio] || PRIORITY_MOODS.medium;
  setBuddyMood(p.mood, `Added (${prio.toUpperCase()})!`, p.msg, p.tag);
  input.focus();
});

input.addEventListener("input", () => {
  if (formError.textContent) formError.textContent = "";
});

// Single event-delegation listener for all task actions
list.addEventListener("click", (e) => {
  const trigger = e.target.closest("[data-action]");
  if (!trigger) return;

  const li = trigger.closest("li");
  if (!li) return;
  const id = Number(li.dataset.id);
  const action = trigger.dataset.action;

  if (action === "toggle") {
    let becameDone = false;
    tasks = tasks.map((t) => {
      if (t.id === id) {
        becameDone = !t.done;
        return { ...t, done: !t.done };
      }
      return t;
    });

    if (becameDone) {
      lastCompletedId = id;
    }

    save();
    render();

    if (becameDone) {
      const remaining = tasks.filter((t) => !t.done).length;
      launchConfetti();
      if (remaining === 0 && tasks.length > 0) {
        setBuddyMood(
          "celebrate",
          "Congratulations!",
          "100% of your tasks are complete! Absolute legend!",
          "Mood: Victory Crown!",
          5000
        );
      } else {
        setBuddyMood(
          "celebrate",
          "Congratulations!",
          `Awesome job! Only ${remaining} ${remaining === 1 ? "task" : "tasks"} left to go!`,
          "Mood: Celebrating!",
          3500
        );
      }
    } else {
      setBuddyMood("medium", "Back in action!", "Task moved back to active.", "Mood: Focused", 2200);
    }
  } else if (action === "delete") {
    tasks = tasks.filter((t) => t.id !== id);
    if (editingId === id) editingId = null;
    save();
    render();
    setBuddyMood("low", "Cleared!", "Task removed cleanly from your list.", "Mood: Tidy", 2200);
  } else if (action === "edit") {
    editingId = id;
    render();
  } else if (action === "cancel-edit") {
    editingId = null;
    render();
  } else if (action === "save-edit") {
    commitEdit(li, id);
  }
});

// Enter to save, Escape to cancel inline edits
list.addEventListener("keydown", (e) => {
  if (!e.target.classList.contains("edit-input")) return;
  const li = e.target.closest("li");
  if (!li) return;
  const id = Number(li.dataset.id);

  if (e.key === "Enter") {
    e.preventDefault();
    commitEdit(li, id);
  } else if (e.key === "Escape") {
    editingId = null;
    render();
  }
});

function commitEdit(li, id) {
  const editInput = li.querySelector(".edit-input");
  const updatedText = editInput ? editInput.value.trim() : "";
  if (!updatedText) {
    formError.textContent = "Task text cannot be empty.";
    setBuddyMood("oops", "Oops!", "A task needs at least one word.", "Mood: Waiting...", 2500);
    if (editInput) editInput.focus();
    return;
  }
  formError.textContent = "";
  tasks = tasks.map((t) => (t.id === id ? { ...t, text: updatedText } : t));
  editingId = null;
  save();
  render();
  setBuddyMood("medium", "Updated!", "Changes saved to LocalStorage.", "Mood: Focused", 2200);
}

// Filter tabs (All / Active / Done)
filterGroup.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filter]");
  if (!btn) return;

  currentFilter = btn.dataset.filter;
  filterGroup.querySelectorAll(".filter-btn").forEach((el) => {
    const active = el === btn;
    el.classList.toggle("is-active", active);
    el.setAttribute("aria-pressed", String(active));
  });
  render();
});

// Clear completed tasks
clearBtn.addEventListener("click", () => {
  tasks = tasks.filter((t) => !t.done);
  save();
  render();
  setBuddyMood("low", "Fresh & Clean!", "All completed tasks cleared out.", "Mood: Relaxed", 2600);
});

// Initial render on page load
render();
if (tasks.length > 0 && tasks.every((t) => t.done)) {
  setBuddyMood("celebrate", "Welcome Back!", "All saved tasks are already completed!", "Mood: Victory Crown!");
} else {
  setBuddyMood("medium", "Welcome!", "Pick Low, Medium, or High priority & watch me react!", "Mood: Ready");
}
