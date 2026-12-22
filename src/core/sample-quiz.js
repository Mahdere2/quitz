// Đề dùng thử riêng cho trang chủ, không nạp cả thư viện đề mẫu.
import { parseQuizData } from "./quiz-parser.js";
import { genId } from "./storage/local.js";
import { addQuiz, getState } from "./store.js";

const SAMPLE_KEY = "general-knowledge-v1";
const TITLE = "Dùng thử Quitz — Kiến thức chung";
const SAMPLE = {
  format: "mixed",
  topic: "Kiến thức chung",
  questions: [
    {
      id: "capital-of-canada",
      type: "multiple_choice",
      question: "Thủ đô của Canada là thành phố nào?",
      options: ["A. Toronto", "B. Vancouver", "C. Ottawa", "D. Montréal"],
      answer: "C. Ottawa",
      explanation: "Ottawa là thủ đô của Canada."
    },
    {
      id: "equivalent-fractions",
      type: "essay",
      question: "Vì sao 2/4 và 1/2 có cùng giá trị?",
      answer: "Chia cả tử số và mẫu số của 2/4 cho 2, ta được 1/2.",
      explanation: "Trong chế độ Flashcard, chọn “Chưa thuộc” hoặc “Đã thuộc” để lên lịch ôn lại."
    }
  ]
};

export function loadSampleQuiz() {
  const { quizzes } = getState();
  // Dùng lại đúng bộ đề để giữ lịch ôn Leitner theo mã bộ đề và mã câu hỏi.
  const saved = quizzes.find((quiz) => quiz.sampleKey === SAMPLE_KEY);
  if (saved) return saved;

  // addQuiz ghi đè theo tên, nên luôn tránh tên đã có trong thư viện.
  const names = new Set(quizzes.map((quiz) => quiz.fileName));
  let fileName = TITLE;
  for (let n = 2; names.has(fileName); n++) fileName = `${TITLE} (${n})`;

  return addQuiz({
    ...parseQuizData(SAMPLE, fileName),
    sampleKey: SAMPLE_KEY,
    id: genId(),
    createdAt: Date.now(),
    settings: { icon: "Sparkles", timer: { enabled: false } }
  });
}
