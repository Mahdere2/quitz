// Digital Scratchpad Studio — giấy nháp điện tử đa màu sắc, lưới tọa độ, Undo & ghi chú tính toán.
import { iconSvg } from "./icons.js";

let modal = null;
let canvas = null;
let ctx = null;
let resizeObserver = null;
let isDrawing = false;
let mode = "draw"; // 'draw' | 'erase'
let currentStrokeColor = "#4F7CFF";
let currentLineWidth = 2.6;
let historyStack = [];

function getInkContrastColor() {
  return document.documentElement.dataset.theme === "light" ? "#0F172A" : "#F8FAFC";
}

const COLORS = [
  { color: "#4F7CFF", label: "Xanh Cobalt" },
  { color: "#06B6D4", label: "Xanh Cyan" },
  { color: "#10B981", label: "Xanh Ngọc" },
  { color: "#F59E0B", label: "Vàng Hổ phách" },
  { color: "#F43F5E", label: "Đỏ Hồng" },
  { color: "contrast", label: "Mực chữ chuẩn" }
];

export function initScratchpad() {
  if (!modal) createScratchpadModal();
}

export function openScratchpad() {
  if (!modal) initScratchpad();
  syncContrastSwatch();
  modal.classList.add("open");
  requestAnimationFrame(() => resizeCanvas());
}

export function closeScratchpad() {
  if (modal) modal.classList.remove("open");
}

function syncContrastSwatch() {
  if (!modal) return;
  const contrastBtn = modal.querySelector('.sp-color-dot[data-contrast="true"]');
  if (!contrastBtn) return;
  const col = getInkContrastColor();
  const prev = contrastBtn.dataset.color;
  contrastBtn.dataset.color = col;
  contrastBtn.style.setProperty("--dot-color", col);
  if (contrastBtn.classList.contains("active") || currentStrokeColor === prev) {
    currentStrokeColor = col;
  }
}

function createScratchpadModal() {
  modal = document.createElement("div");
  modal.id = "scratchpadModal";
  modal.className = "modal-overlay";

  const swatchesHtml = COLORS.map((c, idx) => {
    const isContrast = c.color === "contrast";
    const resolved = isContrast ? getInkContrastColor() : c.color;
    return `<button type="button" class="sp-color-dot ${idx === 0 ? "active" : ""}" data-color="${resolved}" ${isContrast ? 'data-contrast="true"' : ""} aria-label="${c.label}" title="${c.label}" style="--dot-color:${resolved}"></button>`;
  }).join("");

  modal.innerHTML = `
    <div class="modal sheet-modal wide scratchpad-sheet" role="dialog" aria-modal="true" aria-label="Giấy nháp điện tử">
      <div class="modal-head sp-header">
        <div class="sp-controls-wrap">
          <div class="scratch-tools">
            <button type="button" class="tool-btn active" id="spPenBtn" title="Bút vẽ">${iconSvg("PenTool", 15)} <span>Bút</span></button>
            <button type="button" class="tool-btn" id="spEraserBtn" title="Tẩy">${iconSvg("Trash2", 15)} <span>Tẩy</span></button>
            <button type="button" class="tool-btn" id="spUndoBtn" title="Hoàn tác nét vừa vẽ">${iconSvg("Undo2", 15)} <span>Hoàn tác</span></button>
            <button type="button" class="tool-btn active" id="spGridBtn" title="Bật/tắt giấy kẻ ô vuông">${iconSvg("LayoutGrid", 15)} <span>Lưới ô</span></button>
            <button type="button" class="tool-btn danger" id="spClearBtn" title="Xóa bảng vẽ">${iconSvg("RotateCw", 15)} <span>Xóa vẽ</span></button>
          </div>
          <div class="sp-color-bar" id="spColorBar" role="group" aria-label="Màu mực">
            ${swatchesHtml}
          </div>
        </div>
        <button type="button" class="icon-btn" id="spCloseBtn" aria-label="Đóng">${iconSvg("X", 20)}</button>
      </div>
      <div class="scratch-canvas-wrap grid-bg" id="spCanvasWrap">
        <canvas id="spCanvas"></canvas>
      </div>
      <textarea id="spNotes" class="input scratch-notes" aria-label="Ghi chú tính toán" placeholder="Gõ nhanh công thức, số liệu trung gian hoặc dàn ý tại đây..."></textarea>
    </div>
  `;

  document.body.appendChild(modal);

  canvas = document.getElementById("spCanvas");
  ctx = canvas.getContext("2d", { desynchronized: true });

  document.getElementById("spCloseBtn").addEventListener("click", closeScratchpad);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeScratchpad();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal?.classList.contains("open")) {
      e.preventDefault();
      closeScratchpad();
    }
  });

  const penBtn = document.getElementById("spPenBtn");
  const eraserBtn = document.getElementById("spEraserBtn");
  const undoBtn = document.getElementById("spUndoBtn");
  const gridBtn = document.getElementById("spGridBtn");
  const clearBtn = document.getElementById("spClearBtn");
  const wrap = document.getElementById("spCanvasWrap");

  penBtn.addEventListener("click", () => {
    mode = "draw";
    penBtn.classList.add("active");
    eraserBtn.classList.remove("active");
  });

  eraserBtn.addEventListener("click", () => {
    mode = "erase";
    eraserBtn.classList.add("active");
    penBtn.classList.remove("active");
  });

  undoBtn.addEventListener("click", () => {
    if (historyStack.length > 0) {
      const prev = historyStack.pop();
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.putImageData(prev, 0, 0);
      ctx.restore();
    } else {
      clearCanvasPixels();
    }
  });

  gridBtn.addEventListener("click", () => {
    const hasGrid = wrap.classList.toggle("grid-bg");
    gridBtn.classList.toggle("active", hasGrid);
  });

  clearBtn.addEventListener("click", () => {
    saveSnapshot();
    clearCanvasPixels();
  });

  document.getElementById("spColorBar").addEventListener("click", (e) => {
    const dot = e.target.closest(".sp-color-dot");
    if (!dot) return;
    currentStrokeColor = dot.dataset.color || "#4F7CFF";
    mode = "draw";
    penBtn.classList.add("active");
    eraserBtn.classList.remove("active");
    modal.querySelectorAll(".sp-color-dot").forEach((d) => d.classList.toggle("active", d === dot));
  });

  if (typeof ResizeObserver !== "undefined" && wrap) {
    resizeObserver = new ResizeObserver(() => {
      if (modal?.classList.contains("open")) resizeCanvas();
    });
    resizeObserver.observe(wrap);
  }

  setupDrawingEvents();
}

function clearCanvasPixels() {
  if (!canvas || !ctx) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}

function saveSnapshot() {
  if (!canvas || !canvas.width || !canvas.height) return;
  try {
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    historyStack.push(snap);
    if (historyStack.length > 20) historyStack.shift();
  } catch {}
}

function resizeCanvas() {
  if (!canvas) return;
  const wrap = canvas.parentElement;
  if (!wrap) return;

  const rect = wrap.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width === targetW && canvas.height === targetH) return;

  let backup = null;
  if (canvas.width > 0 && canvas.height > 0) {
    backup = document.createElement("canvas");
    backup.width = canvas.width;
    backup.height = canvas.height;
    backup.getContext("2d").drawImage(canvas, 0, 0);
  }

  canvas.width = targetW;
  canvas.height = targetH;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (backup) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backup, 0, 0);
    ctx.restore();
  }
}

function setupDrawingEvents() {
  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches ? e.touches[0] : null;
    const clientX = touch ? touch.clientX : e.clientX;
    const clientY = touch ? touch.clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  const applyStrokeStyle = () => {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (mode === "erase") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = 22;
      ctx.fillStyle = "#000";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = currentStrokeColor;
      ctx.fillStyle = currentStrokeColor;
      ctx.lineWidth = currentLineWidth;
    }
  };

  const start = (e) => {
    if (e.type === "touchstart") e.preventDefault();
    saveSnapshot();
    isDrawing = true;
    const pos = getPos(e);
    applyStrokeStyle();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, (mode === "erase" ? 11 : currentLineWidth / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    e.preventDefault();
    const pos = getPos(e);
    applyStrokeStyle();
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const stop = () => {
    isDrawing = false;
  };

  canvas.addEventListener("mousedown", start);
  canvas.addEventListener("mousemove", draw);
  window.addEventListener("mouseup", stop);

  canvas.addEventListener("touchstart", start, { passive: false });
  canvas.addEventListener("touchmove", draw, { passive: false });
  window.addEventListener("touchend", stop);
}
