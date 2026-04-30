const $ = (selector) => document.querySelector(selector);
const notesInput = $("#notesInput");
const pdfInput = $("#pdfInput");
const audioInput = $("#audioInput");
const sourceLabel = $("#sourceLabel");
const statusText = $("#statusText");
const currentSentence = $("#currentSentence");
const sentenceList = $("#sentenceList");
const progressText = $("#progressText");
const queueHint = $("#queueHint");
const pauseText = $("#pauseText");
const pauseSlider = $("#pauseSlider");
const playButton = $("#playButton");
const pauseButton = $("#pauseButton");
const repeatButton = $("#repeatButton");
const restartButton = $("#restartButton");
const prevButton = $("#prevButton");
const nextButton = $("#nextButton");
const sampleButton = $("#sampleButton");
const clearButton = $("#clearButton");
const saveNoteButton = $("#saveNoteButton");
const shareButton = $("#shareButton");
const shortNotesButton = $("#shortNotesButton");
const speechTextButton = $("#speechTextButton");
const recordButton = $("#recordButton");
const exportAudioButton = $("#exportAudioButton");
const themeToggle = $("#themeToggle");
const voiceSelect = $("#voiceSelect");
const noteTitle = $("#noteTitle");
const noteCategory = $("#noteCategory");
const noteTags = $("#noteTags");
const searchInput = $("#searchInput");
const notesLibrary = $("#notesLibrary");
const shortNotes = $("#shortNotes");
const audioList = $("#audioList");
const recordingStatus = $("#recordingStatus");
const speedButtons = [...document.querySelectorAll(".speed-option")];
const authScreen = $("#authScreen");
const authForm = $("#authForm");
const authName = $("#authName");
const authEmail = $("#authEmail");
const authPassword = $("#authPassword");
const authMessage = $("#authMessage");
const loginTab = $("#loginTab");
const registerTab = $("#registerTab");
const logoutButton = $("#logoutButton");
const userPill = $("#userPill");
const appShell = $(".app-shell");
const sideToggle = $("#sideToggle");
const sideAvatar = $("#sideAvatar");
const sideUserName = $("#sideUserName");
const sideEmail = $("#sideEmail");
const sideBio = $("#sideBio");
const sideNoteCount = $("#sideNoteCount");
const sideSentenceCount = $("#sideSentenceCount");
const sideAttachmentCount = $("#sideAttachmentCount");
const sideActiveNote = $("#sideActiveNote");
const sideCategoryList = $("#sideCategoryList");
const sideTagList = $("#sideTagList");
const sideNewNote = $("#sideNewNote");
const sideSearchNotes = $("#sideSearchNotes");
const sideShortNotes = $("#sideShortNotes");
const sideStartDictation = $("#sideStartDictation");

const sampleText = `NoteSpeak is a study tool that makes notes feel like a teacher is speaking in class. It reads one sentence at a time so students can listen and write without feeling rushed. After every sentence, it waits quietly for a few seconds. Students can repeat the sentence when they need one more chance. This makes learning feel slower, clearer, and more personal.`;
const storeKey = "notespeak.teacher.v2";
const speedProfiles = {
  verySlow: { rate: 0.72, pitch: 1.03, pause: 2000, phrasePause: 260 },
  slow: { rate: 0.86, pitch: 1.02, pause: 1500, phrasePause: 190 },
  normal: { rate: 1, pitch: 1, pause: 1000, phrasePause: 120 },
};

let sentences = [];
let currentIndex = 0;
let selectedSpeed = "verySlow";
let isPlaying = false;
let pauseTimer = null;
let currentNoteId = crypto.randomUUID();
let savedNotes = [];
let users = [];
let currentUser = null;
let authMode = "login";
let isSidePanelHidden = false;
let voices = [];
let mediaRecorder = null;
let recordedChunks = [];
let attachments = [];

const synth = window.speechSynthesis;
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

function setStatus(message) {
  statusText.textContent = message;
}

function getPauseMs() {
  return Number(pauseSlider.value) * 1000;
}

function cleanText(text) {
  return text
    .replace(/\s+\n/g, "\n")
    .replace(/\n{2,}/g, ". ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .trim();
}

function splitIntoSentences(text) {
  const cleaned = cleanText(text);
  if (!cleaned) return [];
  const matches = cleaned.match(/[^.!?]+[.!?]+["')\]]?|[^.!?]+$/g) || [];
  return matches.map((sentence) => sentence.trim()).filter(Boolean);
}

function loadStore() {
  try {
    const data = JSON.parse(localStorage.getItem(storeKey)) || {};
    savedNotes = data.notes || [];
    users = data.users || [];
    currentUser = users.find((user) => user.email === data.sessionEmail) || null;
    isSidePanelHidden = Boolean(data.sidePanelHidden);
    if (data.theme === "dark") document.body.classList.add("dark");
    themeToggle.setAttribute("aria-pressed", String(document.body.classList.contains("dark")));
  } catch {
    savedNotes = [];
    users = [];
    currentUser = null;
    isSidePanelHidden = false;
  }
  renderSidePanelVisibility();
  renderAuth();
}

function persistStore() {
  localStorage.setItem(storeKey, JSON.stringify({
    notes: savedNotes,
    users,
    sessionEmail: currentUser?.email || "",
    sidePanelHidden: isSidePanelHidden,
    theme: document.body.classList.contains("dark") ? "dark" : "light",
  }));
}

function renderSidePanelVisibility() {
  appShell.classList.toggle("side-hidden", isSidePanelHidden);
  sideToggle.textContent = isSidePanelHidden ? "Show panel" : "Hide panel";
  sideToggle.setAttribute("aria-pressed", String(isSidePanelHidden));
}

function renderAuth() {
  authScreen.classList.toggle("hidden", Boolean(currentUser));
  userPill.textContent = currentUser ? currentUser.name || currentUser.email : "Guest";
  sideUserName.textContent = currentUser ? currentUser.name || currentUser.email : "Guest student";
  sideEmail.textContent = currentUser ? currentUser.email : "Sign in to save your study space";
  sideAvatar.textContent = (currentUser?.name || currentUser?.email || "N").slice(0, 1).toUpperCase();
  sideBio.value = currentUser?.bio || "";
  authName.style.display = authMode === "register" ? "block" : "none";
  authForm.querySelector(".auth-submit").textContent = authMode === "register" ? "Create account" : "Login";
  loginTab.classList.toggle("active", authMode === "login");
  registerTab.classList.toggle("active", authMode === "register");
  renderSidePanel();
}

async function hashPassword(password) {
  const data = new TextEncoder().encode(password);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function handleAuth(event) {
  event.preventDefault();
  const email = authEmail.value.trim().toLowerCase();
  const passwordHash = await hashPassword(authPassword.value);
  const existingUser = users.find((user) => user.email === email);

  if (authMode === "register") {
    if (existingUser) {
      authMessage.textContent = "This email is already registered. Try login.";
      return;
    }
    currentUser = {
      email,
      name: authName.value.trim() || email.split("@")[0],
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    users.push(currentUser);
  } else {
    if (!existingUser || existingUser.passwordHash !== passwordHash) {
      authMessage.textContent = "Login failed. Check your email and password.";
      return;
    }
    currentUser = existingUser;
  }

  authForm.reset();
  authMessage.textContent = "Your account is saved only in this browser.";
  persistStore();
  renderAuth();
  renderLibrary();
  setStatus("Signed in");
}

function getCurrentNote() {
  return {
    id: currentNoteId,
    title: noteTitle.value.trim() || "Untitled note",
    category: noteCategory.value.trim(),
    tags: noteTags.value.split(",").map((tag) => tag.trim()).filter(Boolean),
    text: notesInput.value,
    shortNotes: shortNotes.innerHTML,
    attachments,
    ownerEmail: currentUser?.email || "",
    updatedAt: new Date().toISOString(),
  };
}

function saveCurrentNote() {
  if (!currentUser) {
    setStatus("Login first");
    renderAuth();
    return;
  }
  const note = getCurrentNote();
  const index = savedNotes.findIndex((item) => item.id === note.id);
  if (index >= 0) savedNotes[index] = note;
  else savedNotes.unshift(note);
  persistStore();
  renderLibrary();
  setStatus("Note saved");
}

function loadNote(note) {
  stopSpeech();
  currentNoteId = note.id;
  noteTitle.value = note.title || "";
  noteCategory.value = note.category || "";
  noteTags.value = (note.tags || []).join(", ");
  notesInput.value = note.text || "";
  shortNotes.innerHTML = note.shortNotes || "Press Make short notes after adding your material.";
  attachments = note.attachments || [];
  sourceLabel.textContent = "Saved note";
  rebuildLesson();
  renderAudio();
  renderSidePanel();
  setStatus("Note loaded");
}

function renderLibrary() {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = savedNotes.filter((note) => note.ownerEmail === currentUser?.email).filter((note) => {
    const haystack = [note.title, note.category, ...(note.tags || []), note.text].join(" ").toLowerCase();
    return haystack.includes(query);
  });

  notesLibrary.innerHTML = "";
  if (!filtered.length) {
    notesLibrary.innerHTML = `<div class="short-notes">No saved notes found.</div>`;
    return;
  }

  filtered.forEach((note) => {
    const card = document.createElement("article");
    card.className = "note-card";
    const date = new Date(note.updatedAt).toLocaleString();
    card.innerHTML = `
      <strong>${escapeHtml(note.title || "Untitled note")}</strong>
      <small>${escapeHtml(note.category || "No category")} ${note.tags?.length ? "- " + escapeHtml(note.tags.join(", ")) : ""}</small>
      <small>Updated ${date}</small>
      <div class="note-card-actions">
        <button type="button" data-action="open">Open</button>
        <button type="button" data-action="delete">Delete</button>
      </div>
    `;
    card.querySelector('[data-action="open"]').addEventListener("click", () => loadNote(note));
    card.querySelector('[data-action="delete"]').addEventListener("click", () => {
      if (!confirm(`Delete "${note.title || "Untitled note"}" from this browser?`)) return;
      savedNotes = savedNotes.filter((item) => item.id !== note.id);
      persistStore();
      renderLibrary();
      setStatus("Note deleted");
    });
    notesLibrary.append(card);
  });
  renderSidePanel();
}

function renderSidePanel() {
  const userNotes = savedNotes.filter((note) => note.ownerEmail === currentUser?.email);
  const categories = [...new Set(userNotes.map((note) => note.category).filter(Boolean))];
  const tags = [...new Set(userNotes.flatMap((note) => note.tags || []).filter(Boolean))];

  sideNoteCount.textContent = String(userNotes.length);
  sideSentenceCount.textContent = String(sentences.length);
  sideAttachmentCount.textContent = String(attachments.length);
  sideActiveNote.textContent = noteTitle.value.trim() || (sentences.length ? "Untitled note" : "No note open");
  sideCategoryList.innerHTML = categories.length ? categories.map((category) => `<span class="chip">${escapeHtml(category)}</span>`).join("") : `<span class="chip">No categories</span>`;
  sideTagList.innerHTML = tags.length ? tags.slice(0, 12).map((tag) => `<span class="chip">${escapeHtml(tag)}</span>`).join("") : `<span class="chip">No tags yet</span>`;
}

function saveUserProfile() {
  if (!currentUser) return;
  currentUser.bio = sideBio.value.trim();
  users = users.map((user) => user.email === currentUser.email ? currentUser : user);
  persistStore();
}

function renderAudio() {
  audioList.innerHTML = "";
  recordingStatus.textContent = attachments.length ? `${attachments.length} attachment(s)` : "No recording";
  attachments.forEach((item) => {
    const row = document.createElement("div");
    row.className = "audio-item";
    row.innerHTML = `<small>${escapeHtml(item.name)}</small><audio controls src="${item.dataUrl}"></audio>`;
    audioList.append(row);
  });
  renderSidePanel();
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value || "";
  return div.innerHTML;
}

function rebuildLesson() {
  const nextSentences = splitIntoSentences(notesInput.value);
  const previousSentence = sentences[currentIndex];
  sentences = nextSentences;
  currentIndex = Math.max(0, sentences.indexOf(previousSentence));
  render();
}

function render() {
  const total = sentences.length;
  progressText.textContent = total ? `${currentIndex + 1} of ${total} sentences` : "0 of 0 sentences";
  pauseText.textContent = `Pause: ${pauseSlider.value}s`;
  queueHint.textContent = total ? "Current sentence is highlighted" : "Sentences appear here after you add notes";
  currentSentence.textContent = total ? sentences[currentIndex] : "Add notes, then press Start Dictation.";

  sentenceList.innerHTML = "";
  sentences.forEach((sentence, index) => {
    const item = document.createElement("li");
    item.dataset.number = index + 1;
    item.textContent = sentence;
    item.classList.toggle("active", index === currentIndex);
    item.addEventListener("click", () => {
      stopSpeech();
      currentIndex = index;
      render();
      setStatus("Ready");
    });
    sentenceList.append(item);
  });
  renderSidePanel();
}

function stopSpeech() {
  isPlaying = false;
  clearTimeout(pauseTimer);
  synth.cancel();
}

function getSelectedVoice() {
  if (voiceSelect.value && voiceSelect.value !== "auto") {
    return voices.find((voice) => voice.name === voiceSelect.value);
  }

  const preferredWords = ["natural", "neural", "online", "google", "microsoft", "zira", "susan", "samantha"];
  return voices.find((voice) => {
    const name = `${voice.name} ${voice.lang}`.toLowerCase();
    return voice.lang.toLowerCase().startsWith("en") && preferredWords.some((word) => name.includes(word));
  }) || voices.find((voice) => voice.lang.toLowerCase().startsWith("en")) || voices[0];
}

function splitIntoSpeechPhrases(sentence) {
  const phrases = sentence
    .replace(/([,;:])/g, "$1|")
    .replace(/(\s-\s)/g, "$1|")
    .split("|")
    .map((phrase) => phrase.trim())
    .filter(Boolean);

  return phrases.length ? phrases : [sentence];
}

function speakPhraseSequence(phrases, phraseIndex, continueAfter) {
  if (!phrases[phraseIndex]) {
    finishSentence(continueAfter);
    return;
  }

  const profile = speedProfiles[selectedSpeed];
  const utterance = new SpeechSynthesisUtterance(phrases[phraseIndex]);
  utterance.rate = profile.rate;
  utterance.pitch = profile.pitch + (phraseIndex % 2 === 0 ? 0.01 : -0.01);
  utterance.volume = 1;
  const selectedVoice = getSelectedVoice();
  if (selectedVoice) utterance.voice = selectedVoice;

  utterance.onend = () => {
    if (!isPlaying && continueAfter) return;
    if (phraseIndex < phrases.length - 1) {
      setStatus("Teacher pause");
      pauseTimer = setTimeout(() => {
        setStatus("Speaking");
        speakPhraseSequence(phrases, phraseIndex + 1, continueAfter);
      }, profile.phrasePause);
    } else {
      finishSentence(continueAfter);
    }
  };

  utterance.onerror = () => {
    isPlaying = false;
    setStatus("Speech unavailable");
  };

  synth.speak(utterance);
}

function finishSentence(continueAfter) {
  if (!continueAfter || !isPlaying) {
    setStatus("Ready");
    return;
  }

  setStatus("Writing pause");
  pauseTimer = setTimeout(() => {
    if (!isPlaying) return;
    if (currentIndex < sentences.length - 1) {
      currentIndex += 1;
      speakCurrent({ continueAfter: true });
    } else {
      isPlaying = false;
      setStatus("Lesson complete");
    }
    render();
  }, getPauseMs());
}

function speakCurrent({ continueAfter = false } = {}) {
  if (!sentences.length) rebuildLesson();
  if (!sentences.length) {
    setStatus("Add notes first");
    return;
  }

  clearTimeout(pauseTimer);
  synth.cancel();
  render();
  setStatus("Speaking");
  const phrases = splitIntoSpeechPhrases(sentences[currentIndex]);
  speakPhraseSequence(phrases, 0, continueAfter);
}

function loadVoices() {
  voices = synth.getVoices();
  const previousVoice = voiceSelect.value || "auto";
  voiceSelect.innerHTML = "";
  const autoOption = document.createElement("option");
  autoOption.value = "auto";
  autoOption.textContent = "Auto human voice";
  voiceSelect.append(autoOption);

  voices.forEach((voice) => {
    const option = document.createElement("option");
    option.value = voice.name;
    option.textContent = `${voice.name} (${voice.lang})`;
    voiceSelect.append(option);
  });

  voiceSelect.value = [...voiceSelect.options].some((option) => option.value === previousVoice) ? previousVoice : "auto";
}

async function readPdf(file) {
  setStatus("Reading PDF");
  sourceLabel.textContent = file.name;
  const pdfjsLib = window.pdfjsLib || (await import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/pdf.min.mjs"));
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/pdf.worker.min.mjs";
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages = [];
  const pageObjects = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    pageObjects.push(page);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => item.str).join(" "));
  }

  let text = pages.join("\n\n").trim();
  if (text.length < 30) text = await ocrPdfPages(pageObjects);
  notesInput.value = text;
  rebuildLesson();
  setStatus(text ? "PDF ready" : "No text found");
}

async function ocrPdfPages(pageObjects) {
  setStatus("OCR scanning");
  const { createWorker } = await import("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js");
  const worker = await createWorker("eng");
  const results = [];
  for (const page of pageObjects) {
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: context, viewport }).promise;
    const result = await worker.recognize(canvas);
    results.push(result.data.text);
  }
  await worker.terminate();
  return results.join("\n\n").trim();
}

function makeShortNotes() {
  rebuildLesson();
  if (!sentences.length) {
    shortNotes.textContent = "Add notes first.";
    return;
  }
  const keyWords = extractKeywords(notesInput.value).slice(0, 8);
  const selected = sentences
    .map((sentence) => ({ sentence, score: scoreSentence(sentence, keyWords) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(6, sentences.length))
    .map((item) => item.sentence);
  shortNotes.innerHTML = `
    <ul>
      ${selected.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}
      ${keyWords.length ? `<li>Remember: ${escapeHtml(keyWords.join(", "))}.</li>` : ""}
    </ul>
  `;
  setStatus("Short notes ready");
}

function extractKeywords(text) {
  const stop = new Set("about after again also and are because been but can could every for from have into just like more most not one only should that the their then there these they this through when where which while with without your".split(" "));
  const counts = {};
  text.toLowerCase().match(/[a-z]{4,}/g)?.forEach((word) => {
    if (!stop.has(word)) counts[word] = (counts[word] || 0) + 1;
  });
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([word]) => word);
}

function scoreSentence(sentence, words) {
  const lower = sentence.toLowerCase();
  return words.reduce((score, word) => score + (lower.includes(word) ? 1 : 0), 0) + Math.min(sentence.length / 180, 1);
}

function startSpeechToText() {
  if (!SpeechRecognition) {
    setStatus("Speech-to-text unavailable");
    return;
  }
  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.onresult = (event) => {
    const transcript = [...event.results].slice(event.resultIndex).map((result) => result[0].transcript).join(" ");
    notesInput.value = `${notesInput.value.trim()} ${transcript}`.trim();
    rebuildLesson();
  };
  recognition.onend = () => setStatus("Speech text stopped");
  recognition.start();
  setStatus("Listening");
}

async function toggleRecording() {
  if (mediaRecorder?.state === "recording") {
    mediaRecorder.stop();
    recordButton.textContent = "Record voice";
    setStatus("Saving recording");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recordedChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size) recordedChunks.push(event.data);
    };
    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      attachments.unshift({
        name: `Voice recording ${new Date().toLocaleString()}`,
        dataUrl: await blobToDataUrl(blob),
      });
      renderAudio();
      setStatus("Recording attached");
    };
    mediaRecorder.start();
    recordButton.textContent = "Stop recording";
    setStatus("Recording");
  } catch {
    setStatus("Mic blocked");
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

function downloadText(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

notesInput.addEventListener("input", () => {
  sourceLabel.textContent = "Pasted notes";
  stopSpeech();
  rebuildLesson();
  setStatus("Ready");
});
noteTitle.addEventListener("input", renderSidePanel);
noteCategory.addEventListener("input", renderSidePanel);
noteTags.addEventListener("input", renderSidePanel);
sideBio.addEventListener("change", saveUserProfile);
sideNewNote.addEventListener("click", () => {
  clearButton.click();
  noteTitle.focus();
});
sideSearchNotes.addEventListener("click", () => {
  searchInput.scrollIntoView({ behavior: "smooth", block: "center" });
  searchInput.focus();
});
sideShortNotes.addEventListener("click", () => {
  shortNotesButton.click();
  shortNotes.scrollIntoView({ behavior: "smooth", block: "center" });
});
sideStartDictation.addEventListener("click", () => {
  playButton.click();
  currentSentence.scrollIntoView({ behavior: "smooth", block: "center" });
});

pdfInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    stopSpeech();
    await readPdf(file);
  } catch (error) {
    console.error(error);
    setStatus("PDF failed");
    sourceLabel.textContent = "Try pasting the text instead";
  }
});

audioInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  attachments.unshift({ name: file.name, dataUrl: await blobToDataUrl(file) });
  renderAudio();
  setStatus("Audio attached");
});

speedButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedSpeed = button.dataset.speed;
    speedButtons.forEach((option) => {
      const isActive = option === button;
      option.classList.toggle("active", isActive);
      option.setAttribute("aria-checked", String(isActive));
    });
    stopSpeech();
    setStatus("Ready");
  });
});

pauseSlider.addEventListener("input", render);
voiceSelect.addEventListener("change", () => stopSpeech());
playButton.addEventListener("click", () => {
  rebuildLesson();
  isPlaying = true;
  speakCurrent({ continueAfter: true });
});
pauseButton.addEventListener("click", () => {
  stopSpeech();
  setStatus("Paused");
});
repeatButton.addEventListener("click", () => {
  isPlaying = false;
  speakCurrent({ continueAfter: false });
});
restartButton.addEventListener("click", () => {
  stopSpeech();
  currentIndex = 0;
  render();
  setStatus("Ready");
});
prevButton.addEventListener("click", () => {
  stopSpeech();
  currentIndex = Math.max(0, currentIndex - 1);
  render();
  setStatus("Ready");
});
nextButton.addEventListener("click", () => {
  stopSpeech();
  currentIndex = Math.min(Math.max(sentences.length - 1, 0), currentIndex + 1);
  render();
  setStatus("Ready");
});
sampleButton.addEventListener("click", () => {
  stopSpeech();
  notesInput.value = sampleText;
  noteTitle.value = "NoteSpeak sample";
  noteCategory.value = "Study app";
  noteTags.value = "dictation, teacher, learning";
  sourceLabel.textContent = "Sample lesson";
  rebuildLesson();
  setStatus("Ready");
});
clearButton.addEventListener("click", () => {
  stopSpeech();
  currentNoteId = crypto.randomUUID();
  notesInput.value = "";
  pdfInput.value = "";
  audioInput.value = "";
  noteTitle.value = "";
  noteCategory.value = "";
  noteTags.value = "";
  attachments = [];
  sentences = [];
  currentIndex = 0;
  shortNotes.textContent = "Press Make short notes after adding your material.";
  sourceLabel.textContent = "Paste text or upload a PDF";
  render();
  renderAudio();
  setStatus("Ready");
});
saveNoteButton.addEventListener("click", saveCurrentNote);
sideToggle.addEventListener("click", () => {
  isSidePanelHidden = !isSidePanelHidden;
  renderSidePanelVisibility();
  persistStore();
});
authForm.addEventListener("submit", handleAuth);
loginTab.addEventListener("click", () => {
  authMode = "login";
  authMessage.textContent = "Your account is saved only in this browser.";
  renderAuth();
});
registerTab.addEventListener("click", () => {
  authMode = "register";
  authMessage.textContent = "Create an account for this browser.";
  renderAuth();
});
logoutButton.addEventListener("click", () => {
  stopSpeech();
  currentUser = null;
  currentNoteId = crypto.randomUUID();
  persistStore();
  renderAuth();
  renderLibrary();
  setStatus("Logged out");
});
searchInput.addEventListener("input", renderLibrary);
shortNotesButton.addEventListener("click", makeShortNotes);
speechTextButton.addEventListener("click", startSpeechToText);
recordButton.addEventListener("click", toggleRecording);
themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("dark");
  themeToggle.setAttribute("aria-pressed", String(document.body.classList.contains("dark")));
  persistStore();
});
shareButton.addEventListener("click", async () => {
  const text = `${noteTitle.value || "NoteSpeak note"}\n\n${notesInput.value}`;
  if (navigator.share) await navigator.share({ title: noteTitle.value || "NoteSpeak note", text });
  else {
    await navigator.clipboard.writeText(text);
    setStatus("Copied note");
  }
});
exportAudioButton.addEventListener("click", () => {
  downloadText("notespeak-audio-export-note.txt", "Browser speech cannot be saved as MP3 from a static page. Use Record voice to attach your own audio, or add a backend text-to-speech service for MP3 export.\n\nLesson script:\n\n" + sentences.join("\n\n"));
  setStatus("Export note saved");
});

pauseSlider.value = "1.5";
if (synth.onvoiceschanged !== undefined) synth.onvoiceschanged = loadVoices;
loadStore();
loadVoices();
render();
renderLibrary();
renderAudio();
