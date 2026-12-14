// Tiện ích render an toàn (chống XSS vì nội dung đến từ JSON người dùng upload).
// Hỗ trợ công thức toán học LaTeX ($...$, $$...$$) qua KaTeX, Markdown (đậm, nghiêng, code, bảng, danh sách, trích dẫn) & bài đọc đục lỗ.
import katex from "katex";

export function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Tách và render biểu thức KaTeX ($...$ và $$...$$) trước khi escapeHtml / regex Markdown,
 * tránh làm hỏng ký tự ^, _, \ bên trong công thức.
 */
function extractMathTokens(rawText, store) {
  let out = rawText;

  // 0. Bảo vệ inline code `...` trước cả KaTeX & Markdown (tránh $var hoặc snake_case bị biến dạng)
  out = out.replace(/`([^`\n]+?)`/g, (_, codeContent) => {
    const idx = store.length;
    store.push(`<code class="inline-code">${escapeHtml(codeContent)}</code>`);
    return `\uE000CODE${idx}\uE001`;
  });

  // 1. Display math: $$...$$
  out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
    const html = renderKatexSafe(expr.trim(), true);
    const idx = store.length;
    store.push(html);
    return `\uE000MATH${idx}\uE001`;
  });

  // 2. Inline math: $...$ (không ăn chuỗi tiền tệ trống hoặc xuống dòng đôi)
  out = out.replace(/(?<!\\)\$(?!\s)([^\n$]+?)(?<!\s)\$/g, (full, expr) => {
    // Bỏ qua các giá trị tiền tệ thuần túy như "$100" hoặc "$50 - $80"
    if (/^\d[\d.,\s]*$/.test(expr.trim())) return full;
    const html = renderKatexSafe(expr.trim(), false);
    const idx = store.length;
    store.push(html);
    return `\uE000MATH${idx}\uE001`;
  });

  return out;
}

function renderKatexSafe(expr, displayMode) {
  try {
    return katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false
    });
  } catch {
    return `<code class="inline-code">${escapeHtml(expr)}</code>`;
  }
}

function restoreTokens(html, store) {
  if (!store.length) return html;
  return html.replace(/\uE000(MATH|CODE)(\d+)\uE001/g, (_, _kind, num) => store[Number(num)] ?? "");
}

/**
 * Format markdown/rich text an toàn (sau khi escapeHtml)
 * Hỗ trợ: KaTeX ($...$, $$...$$), **in đậm**, *in nghiêng*, `code`, x^2, x_1, bảng Markdown, danh sách, trích dẫn.
 */
export function formatRichText(rawText = "") {
  if (!rawText) return "";
  const tokenStore = [];
  const normalized = String(rawText).replace(/\\n/g, "\n");
  const withMathTokens = extractMathTokens(normalized, tokenStore);
  const safe = escapeHtml(withMathTokens);

  // Chia theo đoạn văn đôi \n\n
  const paragraphs = safe.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  const formattedBlocks = paragraphs.map((para) => {
    const lines = para.split("\n").map((l) => l.trim()).filter(Boolean);

    // Xử lý bảng Markdown nếu các dòng đều chứa ký tự |
    const isTable = lines.length >= 2 && lines.every((l) => l.includes("|"));
    if (isTable) {
      const dataRows = lines.filter((l) => !/^\|?[\s\-:]+(\|[\s\-:]+)+\|?$/.test(l));
      const hasHeaderSep = lines.some((l) => /^\|?[\s\-:]+(\|[\s\-:]+)+\|?$/.test(l));
      const htmlRows = dataRows
        .map((r, rIdx) => {
          const cells = r.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
          const isHeader = rIdx === 0 && hasHeaderSep;
          const tag = isHeader ? "th" : "td";
          const rowCells = cells.map((c) => `<${tag}>${formatInline(c, tokenStore)}</${tag}>`).join("");
          return `<tr>${rowCells}</tr>`;
        })
        .join("");
      return `<div class="q-table-wrap"><table class="q-table"><tbody>${htmlRows}</tbody></table></div>`;
    }

    // Xử lý email header (To: ... / From: ... / Re: ...)
    const isEmailHeader = lines.length >= 2 && lines.some((l) => /^(?:To|From|Re|Subject|Date)\s*:/i.test(l));
    if (isEmailHeader) {
      const headerLines = lines
        .map((l) => {
          const colonIdx = l.indexOf(":");
          if (colonIdx > 0 && /^(?:To|From|Re|Subject|Date)$/i.test(l.slice(0, colonIdx).trim())) {
            const key = l.slice(0, colonIdx).trim();
            const val = l.slice(colonIdx + 1).trim();
            return `<div class="passage-email-field"><span class="email-key">${escapeHtml(key)}:</span> <span class="email-val">${formatInline(val, tokenStore)}</span></div>`;
          }
          return `<div>${formatInline(l, tokenStore)}</div>`;
        })
        .join("");
      return `<div class="passage-email-card">${headerLines}</div>`;
    }

    // Xử lý danh sách gạch đầu dòng
    const isList =
      lines.length > 1 && lines.every((l) => l.startsWith("- ") || l.startsWith("+ ") || l.startsWith("• "));
    if (isList) {
      const items = lines
        .map((l) => {
          const content = formatInline(l.replace(/^[-+•]\s*/, ""), tokenStore);
          return `<li>${content}</li>`;
        })
        .join("");
      return `<ul class="q-list">${items}</ul>`;
    }

    // Xử lý trích dẫn blockquote nếu bắt đầu bằng >
    if (para.startsWith("&gt; ") || para.startsWith("> ")) {
      const quoteText = formatInline(para.replace(/^(&gt;|>)\s*/, ""), tokenStore);
      return `<blockquote class="q-quote">${quoteText}</blockquote>`;
    }

    // Đoạn văn thông thường (giữ \n thành <br/>)
    const linesInPara = lines.map((l) => formatInline(l, tokenStore)).join("<br/>");
    return `<p class="q-p">${linesInPara}</p>`;
  });

  return restoreTokens(formattedBlocks.join(""), tokenStore);
}

/** Format inline: bảo vệ `code` trước khi áp dụng **bold**, *italic*, x^2, x_2 */
function formatInline(str = "", tokenStore = []) {
  // Bảo vệ inline code khỏi regex số mũ/chỉ số (tránh snake_case bị biến thành snake<sub>case</sub>)
  let out = str.replace(/`([^`]+?)`/g, (_, codeContent) => {
    const idx = tokenStore.length;
    tokenStore.push(`<code class="inline-code">${codeContent}</code>`);
    return `\uE000CODE${idx}\uE001`;
  });

  out = out
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(?<!\*)\*([^*]+?)\*(?!\*)/g, "<em>$1</em>")
    .replace(/([a-zA-Z0-9\)])\^\{([^}]+)\}/g, "$1<sup>$2</sup>")
    .replace(/([a-zA-Z0-9\)])\^([a-zA-Z0-9\-+]+)/g, "$1<sup>$2</sup>")
    .replace(/([a-zA-Z0-9\)])_\{([^}]+)\}/g, "$1<sub>$2</sub>")
    .replace(/([a-zA-Z0-9\)])_([a-zA-Z0-9\-+]+)/g, "$1<sub>$2</sub>");

  return out;
}

/**
 * Bóc tách tiền tố lựa chọn đáp án:
 * VD: "A. Hà Nội" -> { key: "A", text: "Hà Nội", raw: "A. Hà Nội" }
 */
export function cleanOptionPrefix(str = "") {
  const raw = String(str).trim();
  const match = raw.match(/^(\[?([A-Da-d0-9])[\.\)\:\-\]]|\(([A-Da-d0-9])\))\s*(.+)$/s);
  if (match) {
    const key = (match[2] || match[3] || "").toUpperCase();
    const text = (match[4] || "").trim();
    return { key, text, raw };
  }
  return { key: "", text: raw, raw };
}

/**
 * Phân tích câu hỏi dài: Tách Đoạn dẫn/Đoạn trích (Passage) và Câu hỏi trọng tâm (Stem).
 */
export function splitPassageAndPrompt(fullQuestion = "") {
  const text = String(fullQuestion || "").trim();
  if (!text) return { hasPassage: false, passage: "", prompt: "" };

  const englishIntroMatch = text.match(
    /^(?:(?:Read\s+(?:the\s+following\s+)?passage|Questions?\s+\d+[\s\-\–\to\d]*\s+refer\s+to|Đọc\s+(?:đoạn\s+văn|văn\s+bản)\s+sau)[^\n]*\:\s*)/i
  );
  let cleanText = text;
  let instruction = "";
  if (englishIntroMatch) {
    instruction = englishIntroMatch[0].trim();
    cleanText = text.slice(englishIntroMatch[0].length).trim();
  }

  const parts = cleanText.split(/\n{2,}/);
  if (parts.length > 1) {
    const prompt = parts[parts.length - 1].trim();
    const passageContent = parts.slice(0, -1).join("\n\n").trim();
    const isEmail = /^(?:To|From|Re|Subject)\s*:/im.test(passageContent);
    if (passageContent.length > 90 || instruction || isEmail) {
      const passage = instruction ? `${instruction}\n\n${passageContent}` : passageContent;
      return { hasPassage: true, passage, prompt: prompt || "Dựa vào đoạn trích trên, hãy trả lời câu hỏi sau:" };
    }
  }

  if (instruction && cleanText.length > 60) {
    return {
      hasPassage: true,
      passage: `${instruction}\n\n${cleanText}`,
      prompt: "Dựa vào đoạn trích trên, hãy trả lời câu hỏi sau:"
    };
  }

  return { hasPassage: false, passage: "", prompt: text };
}

/**
 * Định dạng đoạn văn bản đọc hiểu & đục lỗ tiếng Anh chuyên sâu:
 * - Đánh số đoạn văn P1, P2, P3...
 * - Nhận diện vị trí đục lỗ thực sự: ____(1)____, (22)__________, [1], {1}; tránh bắt nhầm năm (2026) hay chú thích thường.
 */
export function formatPassageWithClozeAndParagraphs(rawPassage = "", activeGap = null) {
  if (!rawPassage) return "";

  const normalizedPassage = String(rawPassage).replace(/\r\n/g, "\n");
  const hasExplicitUnderscoreBlanks = /_{2,}\s*\(\d{1,3}\)|\(\d{1,3}\)\s*_{2,}/.test(normalizedPassage);

  const paragraphs = normalizedPassage
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const formattedParagraphs = paragraphs.map((para, pIdx) => {
    const isIntro = /^(?:Read\s+the|Questions?\s+\d+|Đọc\s+đoạn|Attention\:|To\:)/i.test(para);
    const pMarker =
      !isIntro && paragraphs.length > 1
        ? `<span class="paragraph-marker" title="Đoạn văn ${pIdx + 1}">P${pIdx + 1}</span> `
        : "";

    let formatted = formatRichText(para);

    // Chuyển đổi vị trí đục lỗ thành cloze gap tương tác (bỏ qua năm 4 chữ số như (2026))
    const clozePattern = hasExplicitUnderscoreBlanks
      ? /(?:_{2,}\s*\((\d{1,3})\)\s*_{2,}|_{2,}\s*\((\d{1,3})\)|\((\d{1,3})\)\s*_{2,}|\[(\d{1,3})\]|\{(\d{1,3})\})/g
      : /(?:_{2,}\s*\((\d{1,3})\)\s*_{2,}|_{2,}\s*\((\d{1,3})\)|\((\d{1,3})\)\s*_{1,}|\[(\d{1,3})\]|\{(\d{1,3})\}|\((\d{1,2})\))/g;

    formatted = formatted.replace(clozePattern, (match, g1, g2, g3, g4, g5, g6) => {
      const gapNum = parseInt(g1 || g2 || g3 || g4 || g5 || g6, 10);
      if (!Number.isFinite(gapNum) || gapNum <= 0 || gapNum > 200) return match;
      // Nếu là (N) trần (không có gạch dưới/ngoặc vuông) mà không ở trong bài đục lỗ (activeGap === null), giữ nguyên văn bản
      if (g6 && activeGap === null) return match;
      const isActive = activeGap !== null && Number(activeGap) === gapNum;
      return `<span class="cloze-gap ${isActive ? "active-gap" : ""}" data-gap="${gapNum}" title="Vị trí đục lỗ số (${gapNum}) — Nhấp để làm câu này">(${gapNum})</span>`;
    });

    return `<div class="passage-p">${pMarker}${formatted}</div>`;
  });

  return formattedParagraphs.join("");
}

/**
 * Format đáp án tự luận ("- Ý 1..." / "+ ý phụ") thành nút DOM an toàn (có hỗ trợ Rich Text & KaTeX).
 */
export function buildEssayAnswerNodes(answer) {
  const frag = document.createDocumentFragment();
  if (!answer) return frag;

  const lines = String(answer)
    .replace(/\\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  let list = null;
  const flush = () => {
    list = null;
  };

  for (const line of lines) {
    if (line.startsWith("-") || line.startsWith("+")) {
      const isSub = line.startsWith("+");
      const text = line.slice(1).trim();
      if (!list) {
        list = document.createElement("ul");
        list.className = "essay-answer-list";
        frag.appendChild(list);
      }
      const li = document.createElement("li");
      li.innerHTML = formatRichText(text);
      if (isSub) li.classList.add("sub");
      list.appendChild(li);
    } else {
      flush();
      const p = document.createElement("div");
      p.innerHTML = formatRichText(line);
      frag.appendChild(p);
    }
  }
  return frag;
}
