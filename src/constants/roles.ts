/** Friendly emoji per role (falls back to 🧑‍💼 for roles added later in Supabase). */
const ROLE_EMOJI: Record<string, string> = {
  'Operations Project Management': '🗂️',
  'Technical Development Management': '🧑‍💻',
  'Maximo Administration': '🗄️',
  'Physical Security Operations': '🔐',
  Compliance: '⚖️',
  'Cross Functional Engineering': '🧩',
  'Finance Expense Management': '💰',
  'Controls Engineering': '🎛️',
  'Ops Support': '🧭',
  'Telecom Engineering': '📡',
  'Electrical Engineering': '⚡',
  'Mechanical Engineering': '⚙️',
};

export const roleEmoji = (name: string | undefined) => (name && ROLE_EMOJI[name]) || '🧑‍💼';
