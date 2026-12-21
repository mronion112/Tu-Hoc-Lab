const QUIZ_TAB = 'Bài test hoàn thành';
const EMAIL_TAB = 'Email nhận quà';

const GROUP_NAMES = [
  'Chưa dám nói',
  'Chưa quen dùng',
  'Chưa có chỗ dùng',
  'Chưa giữ được nhịp',
  'Chưa biết điều chỉnh',
];

const QUESTIONS = [
  'Có câu trong đầu nhưng không nói ra vì sợ sai.',
  'Muốn học thêm cho chắc rồi mới nói.',
  'Né hoặc nhường người khác khi có cơ hội nói tiếng Anh.',
  'Biết từ đó nhưng lúc cần lại không nhớ ra.',
  'Hiểu khi đọc hoặc nghe nhưng khi tự nói thì không biết dùng thế nào.',
  'Phải dịch từ tiếng Việt trong đầu rồi mới nói được.',
  'Tiếng Anh chỉ xuất hiện khi đến “giờ học”.',
  'Không biết nên dùng tiếng Anh vào lúc nào trong ngày.',
  'Hay nghĩ “khi nào rảnh sẽ học”, nhưng rồi lại không có thời gian.',
  'Học rất hăng vài ngày rồi bỏ khi bận.',
  'Học rồi bỏ, bỏ rồi lại bắt đầu lại từ đầu.',
  'Nghĩ phải học 1–2 tiếng mới “đáng”, nên ngày bận là bỏ luôn.',
  'Không biết mình nói hoặc viết đúng hay sai.',
  'Không thấy rõ mình đang tiến bộ ở đâu.',
  'Tự học nhưng không chắc mình đang đi đúng hướng.',
];

const QUIZ_HEADERS = [
  'Ngày hoàn thành',
  'Nút thắt ưu tiên',
  ...GROUP_NAMES.map((name) => `Điểm · ${name}`),
  ...QUESTIONS.map((question, index) => `Câu ${String(index + 1).padStart(2, '0')} · ${question}`),
];

const EMAIL_HEADERS = ['Ngày đăng ký', 'Email nhận quà', 'Tên'];

module.exports = {
  QUIZ_TAB,
  EMAIL_TAB,
  GROUP_NAMES,
  QUESTIONS,
  QUIZ_HEADERS,
  EMAIL_HEADERS,
};
