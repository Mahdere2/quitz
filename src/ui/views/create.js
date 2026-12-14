// Tab Create — Studio tạo đề: Live Parser Preview, dán/file JSON hoặc văn bản thuần (Word/PDF), AI Prompt Library.
import { parseQuizData, parseRawTextQuiz } from "../../core/quiz-parser.js";
import { addQuiz } from "../../core/store.js";
import { genId } from "../../core/storage/local.js";
import { SAMPLE_DECKS } from "../../core/sample-decks.js";
import { iconSvg } from "../icons.js";
import { showTab } from "../router.js";
import { toast, toastError, toastSuccess } from "../toast.js";

export const ICON_OPTIONS = [
  "BookOpen", "Brain", "FlaskConical", "Languages", "Calculator", "History",
  "Music", "Code", "HeartPulse", "Globe", "GraduationCap", "PenLine", "Layers"
];

// Trạng thái modal tạo bộ đề
let pendingParsed = null; // parsed quiz đang chờ lưu
let pickedIcon = "BookOpen";
let timerMode = "question";
let mins = 0;
let secs = 30;
let previewDebounce = null;

export function initCreateView() {
  const textarea = document.getElementById("jsonTextarea");

  document.getElementById("importPasteBtn")?.addEventListener("click", () => {
    const text = textarea ? textarea.value.trim() : "";
    if (!text) {
      toastError("Vui lòng dán nội dung JSON hoặc văn bản câu hỏi vào ô nhập liệu!");
      return;
    }
    tryParseTextAndOpen(text, nextName());
  });

  // Live Parser Preview khi gõ hoặc dán vào textarea
  if (textarea) {
    textarea.addEventListener("input", () => {
      clearTimeout(previewDebounce);
      previewDebounce = setTimeout(() => updateLiveParsePreview(textarea.value), 180);
    });
  }

  // Nút chèn JSON mẫu nhanh
  document.getElementById("loadSampleJsonBtn")?.addEventListener("click", () => {
    if (!textarea) return;
    const sample = SAMPLE_DECKS[0]?.payload || {
      type: "mixed",
      topic: "Bộ đề mẫu Quitz Studio",
      questions: [
        {
          type: "multiple_choice",
          topic: "Kiến thức nền tảng",
          question: "Thủ đô của Việt Nam là thành phố nào?",
          options: ["A. Hà Nội", "B. Đà Nẵng", "C. TP. Hồ Chí Minh", "D. Huế"],
          answer: "A. Hà Nội",
          explanation: "Hà Nội là thủ đô của nước Cộng hòa Xã hội chủ nghĩa Việt Nam."
        }
      ]
    };
    textarea.value = JSON.stringify(sample, null, 2);
    updateLiveParsePreview(textarea.value);
    toast("Đã chèn cấu trúc JSON mẫu. Nhấn 'Phân tích & Tạo bộ đề' để thử ngay!", { duration: 2200 });
  });

  // Nút xóa nhanh ô nhập
  document.getElementById("clearJsonBtn")?.addEventListener("click", () => {
    if (!textarea) return;
    textarea.value = "";
    updateLiveParsePreview("");
    textarea.focus();
  });

  setupFileInput();
  setupAiModal();
  setupCreateModal();
  setupGlobalPaste();
  updateLiveParsePreview("");
}

function getDefaultParseHint() {
  const isTouch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  return isTouch
    ? "Dán JSON hoặc văn bản câu hỏi vào ô trên, hoặc chọn file bên dưới để nhận diện tự động."
    : "Mẹo: Nhấn <kbd>Ctrl + V</kbd> ở bất kỳ đâu để dán &amp; nhận diện tự động.";
}

function updateLiveParsePreview(rawText) {
  const badge = document.getElementById("liveParseStatus");
  if (!badge) return;

  const text = (rawText || "").trim();
  if (!text) {
    badge.className = "live-parse-bar";
    badge.innerHTML = `<span class="lp-dot"></span><span class="lp-text">${getDefaultParseHint()}</span>`;
    return;
  }

  let parsed = null;
  let backupCount = 0;
  try {
    const data = JSON.parse(text);
    if (data && Array.isArray(data.quizzes)) {
      backupCount = data.quizzes.length;
    } else {
      parsed = parseQuizData(data, "Preview");
    }
  } catch {
    parsed = parseRawTextQuiz(text, "Preview");
  }

  if (!parsed && !backupCount && !text.startsWith("{") && !text.startsWith("[")) {
    parsed = parseRawTextQuiz(text, "Preview");
  }

  if (backupCount > 0) {
    badge.className = "live-parse-bar is-valid";
    badge.innerHTML = `<span class="lp-dot"></span><span class="lp-text">✓ Nhận diện file sao lưu Quitz Backup (<strong>${backupCount} bộ đề</strong>) — Sẵn sàng khôi phục!</span>`;
    return;
  }

  if (parsed && parsed.questions && parsed.questions.length > 0) {
    const topicCount = Array.isArray(parsed.topics) && parsed.topics.length > 0 ? parsed.topics.length : 1;
    badge.className = "live-parse-bar is-valid";
    badge.innerHTML = `<span class="lp-dot"></span><span class="lp-text">✓ Đã nhận diện <strong>${parsed.questions.length} câu hỏi</strong> (${topicCount} chủ đề) — Sẵn sàng tạo đề!</span>`;
  } else {
    badge.className = "live-parse-bar is-warn";
    badge.innerHTML = `<span class="lp-dot"></span><span class="lp-text">Chưa nhận diện được cấu trúc câu hỏi hợp lệ. Kiểm tra lại JSON hoặc văn bản.</span>`;
  }
}

/** Khôi phục danh sách bộ đề từ file sao lưu Quitz Backup hoặc JSON đơn */
export function importBackupData(rawData) {
  let imported = 0;
  const list = Array.isArray(rawData?.quizzes) ? rawData.quizzes : [rawData];
  const baseTs = Date.now();

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== "object") continue;
    const name = item.fileName || item.topic || item.mainTopic || `Bộ đề khôi phục ${i + 1}`;
    const parsed = parseQuizData(item, name);
    if (!parsed || !parsed.questions?.length) continue;
    addQuiz({
      ...parsed,
      fileName: name,
      id: item.id || genId(),
      createdAt: item.createdAt || baseTs + i,
      settings: item.settings || { icon: defaultIconFor(parsed), timer: { enabled: false } }
    });
    imported++;
  }
  return imported;
}

/** Import trực tiếp (không qua modal) — dùng cho link chia sẻ */
export function importJSON(data, fileName, extra = {}) {
  const parsed = parseQuizData(data, fileName);
  if (!parsed) {
    toastError(`Không tìm thấy câu hỏi trong "${fileName}". Kiểm tra lại định dạng JSON.`);
    return null;
  }
  return addQuiz({
    ...parsed,
    id: genId(),
    createdAt: Date.now(),
    settings: extra.settings || { icon: extra.icon || defaultIconFor(parsed), timer: { enabled: false } }
  });
}

// ---------- Paste / file → mở modal ----------
function nextName() {
  return "Bộ đề mới";
}

function tryParseTextAndOpen(rawText, suggestedName) {
  if (!rawText || !rawText.trim()) {
    toastError("Vui lòng dán nội dung vào ô nhập liệu!");
    return;
  }

  const text = rawText.trim();
  let parsed = null;

  // Thử parse JSON trước
  try {
    const data = JSON.parse(text);
    if (data && Array.isArray(data.quizzes)) {
      const restored = importBackupData(data);
      if (restored > 0) {
        const ta = document.getElementById("jsonTextarea");
        if (ta) {
          ta.value = "";
          updateLiveParsePreview("");
        }
        toastSuccess(`Đã khôi phục ${restored} bộ đề từ dữ liệu sao lưu!`);
        showTab("libraryScreen");
        return;
      }
    }
    parsed = parseQuizData(data, suggestedName);
  } catch {
    // Nếu không phải JSON hợp lệ -> kích hoạt Universal Smart Raw Text Parser
    parsed = parseRawTextQuiz(text, suggestedName);
  }

  if (!parsed && !text.startsWith("{") && !text.startsWith("[")) {
    parsed = parseRawTextQuiz(text, suggestedName);
  }

  if (!parsed) {
    toastError("Không tìm thấy câu hỏi. Hãy kiểm tra lại định dạng JSON hoặc văn bản trắc nghiệm.");
    return;
  }

  toastSuccess(`Đã nhận diện thành công ${parsed.questions.length} câu hỏi!`);
  openCreateModal(parsed);
}

function setupFileInput() {
  const uploadCard = document.getElementById("uploadCard");
  const fileInput = document.getElementById("fileInput");
  if (!uploadCard || !fileInput) return;

  uploadCard.addEventListener("click", () => fileInput.click());
  uploadCard.addEventListener("dragover", (e) => {
    e.preventDefault();
    uploadCard.classList.add("dragover");
  });
  uploadCard.addEventListener("dragleave", () => uploadCard.classList.remove("dragover"));
  uploadCard.addEventListener("drop", (e) => {
    e.preventDefault();
    uploadCard.classList.remove("dragover");
    handleFiles(e.dataTransfer.files);
  });
  fileInput.addEventListener("change", (e) => {
    handleFiles(e.target.files);
    e.target.value = "";
  });
}

async function handleFiles(files) {
  const fileList = Array.from(files || []);
  if (fileList.length === 0) return;

  // Nếu chỉ chọn 1 file và không phải file backup nhiều đề → mở modal tùy chỉnh tên/icon/timer
  if (fileList.length === 1) {
    const file = fileList[0];
    try {
      const text = await file.text();
      const baseName = file.name.replace(/\.(json|txt|md)$/i, "");
      let parsed = null;

      try {
        const data = JSON.parse(text);
        if (data && Array.isArray(data.quizzes)) {
          const restored = importBackupData(data);
          if (restored > 0) {
            toastSuccess(`Đã khôi phục ${restored} bộ đề từ "${file.name}"!`);
            showTab("libraryScreen");
          } else {
            toastError(`File sao lưu "${file.name}" không có bộ đề hợp lệ.`);
          }
          return;
        }
        parsed = parseQuizData(data, baseName);
      } catch {
        parsed = parseRawTextQuiz(text, baseName);
      }

      if (!parsed) {
        toastError(`Không tìm thấy câu hỏi trong ${file.name}.`);
        return;
      }
      toastSuccess(`Đã nhận diện ${parsed.questions.length} câu hỏi từ "${file.name}".`);
      openCreateModal(parsed);
    } catch (error) {
      toastError(`Lỗi đọc file ${file.name}: ${error.message}`);
    }
    return;
  }

  // Chọn nhiều file cùng lúc → nhập hàng loạt không ghi đè modal
  let importedCount = 0;
  let failedFiles = 0;
  const baseTs = Date.now();

  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    try {
      const text = await file.text();
      const baseName = file.name.replace(/\.(json|txt|md)$/i, "");
      let parsed = null;

      try {
        const data = JSON.parse(text);
        if (data && Array.isArray(data.quizzes)) {
          importedCount += importBackupData(data);
          continue;
        }
        parsed = parseQuizData(data, baseName);
      } catch {
        parsed = parseRawTextQuiz(text, baseName);
      }

      if (!parsed) {
        failedFiles++;
        continue;
      }

      const finalName =
        parsed.mainTopic && parsed.mainTopic !== parsed.fileName
          ? parsed.mainTopic
          : baseName;

      addQuiz({
        ...parsed,
        fileName: finalName.replace(/\.json$/i, ""),
        id: genId(),
        createdAt: baseTs + i,
        settings: { icon: defaultIconFor(parsed), timer: { enabled: false } }
      });
      importedCount++;
    } catch {
      failedFiles++;
    }
  }

  if (importedCount > 0) {
    toastSuccess(
      failedFiles > 0
        ? `Đã nhập ${importedCount} bộ đề (${failedFiles} file không hợp lệ).`
        : `Đã nhập thành công ${importedCount} bộ đề vào Thư viện!`
    );
    showTab("libraryScreen");
  } else {
    toastError("Không tìm thấy bộ đề hợp lệ trong các file đã chọn.");
  }
}

// Ctrl+V ở bất kỳ đâu → mở modal tạo bộ đề
function setupGlobalPaste() {
  document.addEventListener("paste", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "textarea" || tag === "input") return;
    if (document.getElementById("createScreen")?.hidden) return;

    const pastedText = e.clipboardData.getData("text");
    if (!pastedText || !pastedText.trim()) return;
    tryParseTextAndOpen(pastedText, nextName());
  });
}

// ---------- Modal "Bộ đề mới" ----------
function defaultIconFor(parsed) {
  if (parsed.quizType === "thpt2026") return "GraduationCap";
  if (parsed.quizType === "mixed") return "Layers";
  if (parsed.quizType === "short_answer") return "Brain";
  if (parsed.quizType === "flashcard") return "Brain";
  return parsed.quizType === "essay" ? "PenLine" : "ListChecks";
}

function openCreateModal(parsed) {
  pendingParsed = parsed;

  const nameInput = document.getElementById("quizNameInput");
  const suggested = parsed.mainTopic && parsed.mainTopic !== parsed.fileName
    ? parsed.mainTopic
    : parsed.fileName;
  if (nameInput) nameInput.value = suggested.replace(/\.json$/i, "");

  // Badge nhận diện đề thi THPT 2026 hoặc bộ đề hỗn hợp đa dạng
  const badge = document.getElementById("examBadge");
  if (badge) {
    if (parsed.exam) {
      const v = parsed.exam.validation;
      badge.hidden = false;
      badge.textContent =
        v.status === "complete"
          ? `${parsed.exam.subject || "Đề 2026"} · Đề chuẩn 2026 · Hoàn chỉnh`
          : `${parsed.exam.subject || "Đề 2026"} · Trích đoạn · Chưa đủ cấu trúc chuẩn`;
    } else if (parsed.quizType === "mixed") {
      badge.hidden = false;
      const typesPresent = [...new Set(parsed.questions.map((q) => q.type))].map((t) => {
        if (t === "multiple_choice") return "Trắc nghiệm";
        if (t === "true_false") return "Đúng/Sai";
        if (t === "short_answer") return "Trả lời ngắn";
        if (t === "essay") return "Tự luận";
        return t;
      }).join(" + ");
      badge.textContent = `Bộ đề tích hợp đa năng · ${parsed.questions.length} câu (${typesPresent})`;
    } else {
      badge.hidden = true;
    }
  }

  pickedIcon = defaultIconFor(parsed);
  renderIconGrid();

  // Reset timer về mặc định: tắt, 0:30 mỗi câu
  const timerToggle = document.getElementById("timerToggle");
  const timerBody = document.getElementById("timerBody");
  if (timerToggle) timerToggle.checked = false;
  if (timerBody) timerBody.hidden = true;
  timerMode = "question";
  mins = 0;
  secs = 30;
  syncTimerUi();

  document.getElementById("createModal")?.classList.add("open");
  setTimeout(() => {
    if (nameInput) {
      nameInput.focus();
      nameInput.select();
    }
  }, 80);
}

function closeCreateModal() {
  pendingParsed = null;
  document.getElementById("createModal")?.classList.remove("open");
}

function renderIconGrid() {
  const grid = document.getElementById("iconGrid");
  if (!grid) return;
  grid.innerHTML = "";
  for (const name of ICON_OPTIONS) {
    const btn = document.createElement("button");
    btn.className = "icon-opt" + (name === pickedIcon ? " active" : "");
    btn.innerHTML = iconSvg(name, 20);
    btn.setAttribute("aria-label", name);
    btn.addEventListener("click", () => {
      pickedIcon = name;
      grid.querySelectorAll(".icon-opt").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
    });
    grid.appendChild(btn);
  }
}

function setupCreateModal() {
  const modal = document.getElementById("createModal");
  document.getElementById("createClose")?.addEventListener("click", closeCreateModal);
  modal?.addEventListener("click", (e) => {
    if (e.target === modal) closeCreateModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal?.classList.contains("open")) {
      closeCreateModal();
    }
  });

  // Timer toggle
  document.getElementById("timerToggle")?.addEventListener("change", (e) => {
    const body = document.getElementById("timerBody");
    if (body) body.hidden = !e.target.checked;
  });

  // Segmented: mỗi câu / toàn bài
  document.querySelectorAll("#timerModeSeg .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      timerMode = btn.dataset.mode;
      document.querySelectorAll("#timerModeSeg .seg-btn").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
    });
  });

  // Picker phút / giây
  document.getElementById("minPlus")?.addEventListener("click", () => {
    mins = Math.min(mins + 1, 99);
    syncTimerUi();
  });
  document.getElementById("minMinus")?.addEventListener("click", () => {
    mins = Math.max(mins - 1, 0);
    syncTimerUi();
  });
  document.getElementById("secPlus")?.addEventListener("click", () => {
    secs = secs + 5 >= 60 ? 0 : secs + 5;
    syncTimerUi();
  });
  document.getElementById("secMinus")?.addEventListener("click", () => {
    secs = secs - 5 < 0 ? 55 : secs - 5;
    syncTimerUi();
  });

  document.getElementById("createSaveBtn")?.addEventListener("click", saveQuiz);
}

function syncTimerUi() {
  const minEl = document.getElementById("minValue");
  const secEl = document.getElementById("secValue");
  if (minEl) minEl.textContent = mins;
  if (secEl) secEl.textContent = String(secs).padStart(2, "0");
}

function saveQuiz() {
  if (!pendingParsed) return;

  const nameInput = document.getElementById("quizNameInput");
  const name = nameInput ? nameInput.value.trim() : "";
  if (!name) {
    toastError("Hãy đặt tên cho bộ đề của bạn.");
    nameInput?.focus();
    return;
  }

  const timerOn = document.getElementById("timerToggle")?.checked || false;
  const seconds = mins * 60 + secs;
  if (timerOn && seconds === 0) {
    toastError("Chọn thời gian cho timer (phút hoặc giây).");
    return;
  }

  const quiz = addQuiz({
    ...pendingParsed,
    fileName: name,
    id: genId(),
    createdAt: Date.now(),
    settings: {
      icon: pickedIcon,
      timer: { enabled: timerOn, mode: timerMode, seconds }
    }
  });

  const textarea = document.getElementById("jsonTextarea");
  if (textarea) {
    textarea.value = "";
    updateLiveParsePreview("");
  }
  closeCreateModal();
  toastSuccess(`Đã tạo "${quiz.fileName}" (${quiz.totalQuestions} câu).`);
  showTab("libraryScreen");
}

// ---------- Modal AI prompt ----------
function setupAiModal() {
  const modal = document.getElementById("aiModal");
  document.getElementById("openAiBtn")?.addEventListener("click", () => {
    modal?.classList.add("open");
  });
  document.getElementById("aiClose")?.addEventListener("click", () => {
    modal?.classList.remove("open");
  });
  modal?.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.remove("open");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal?.classList.contains("open")) {
      modal.classList.remove("open");
    }
  });

  const PROMPT_MAP = {
    master: { contentId: "promptMaster", boxId: "promptBoxMaster", btnTextId: "copyBtnTextMaster" },
    thpt2026: { contentId: "promptThpt2026", boxId: "promptBoxThpt", btnTextId: "copyBtnTextTHPT" },
    tn_ngan: { contentId: "promptTnNgan", boxId: "promptBoxTnNgan", btnTextId: "copyBtnTextTnNgan" },
    tn_ngan_tuluan: { contentId: "promptTnNganTuLuan", boxId: "promptBoxTnNganTuLuan", btnTextId: "copyBtnTextTnNganTuLuan" },
    tienganh: { contentId: "promptTiengAnh", boxId: "promptBoxTiengAnh", btnTextId: "copyBtnTextTiengAnh" },
    tracnghiem: { contentId: "promptTracNghiem", boxId: "promptBox", btnTextId: "copyBtnTextTN" },
    flashcard: { contentId: "promptFlashcard", boxId: "promptBoxFlashcard", btnTextId: "copyBtnTextFC" }
  };

  document.querySelectorAll("#promptSeg .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const type = btn.dataset.prompt;
      document.querySelectorAll("#promptSeg .seg-btn").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      Object.entries(PROMPT_MAP).forEach(([key, cfg]) => {
        const el = document.getElementById(cfg.contentId);
        if (el) el.classList.toggle("active", key === type);
      });
    });
  });

  document.getElementById("copyBtnMaster")?.addEventListener("click", () => copyPrompt("master", PROMPT_MAP));
  document.getElementById("copyBtnTHPT")?.addEventListener("click", () => copyPrompt("thpt2026", PROMPT_MAP));
  document.getElementById("copyBtnTnNgan")?.addEventListener("click", () => copyPrompt("tn_ngan", PROMPT_MAP));
  document.getElementById("copyBtnTnNganTuLuan")?.addEventListener("click", () => copyPrompt("tn_ngan_tuluan", PROMPT_MAP));
  document.getElementById("copyBtnTiengAnh")?.addEventListener("click", () => copyPrompt("tienganh", PROMPT_MAP));
  document.getElementById("copyBtnTN")?.addEventListener("click", () => copyPrompt("tracnghiem", PROMPT_MAP));
  document.getElementById("copyBtnFC")?.addEventListener("click", () => copyPrompt("flashcard", PROMPT_MAP));
}

function copyPrompt(type, map) {
  const cfg = map[type];
  if (!cfg) return;
  const box = document.getElementById(cfg.boxId);
  const btnText = document.getElementById(cfg.btnTextId);
  if (!box) return;

  const promptText = box.textContent;
  navigator.clipboard
    .writeText(promptText)
    .then(() => {
      if (btnText) {
        const original = btnText.textContent;
        btnText.textContent = "Đã copy!";
        setTimeout(() => (btnText.textContent = original), 2000);
      }
      toastSuccess("Đã sao chép prompt AI vào Clipboard.");
    })
    .catch(() => toastError("Không thể copy tự động. Hãy bôi đen và copy thủ công."));
}

