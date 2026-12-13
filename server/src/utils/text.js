// Basic filter for abusive or unsafe posts. Reports and moderation handle the rest.
const BANNED = /\b(fuck\w*|bitch\w*|chutiya\w*|madarchod|bhenchod|behenchod|randi|drugs?|ganja|weed|cocaine|escort|porn\w*|gun|pistol)\b/i;
exports.isClean = (...parts) => !BANNED.test(parts.filter(Boolean).join(' '));
exports.str = (v) => (typeof v === 'string' ? v.trim() : '');
