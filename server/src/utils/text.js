// Basic filter for abusive or unsafe posts. Reports and moderation handle the rest.
const BANNED = /\b(fuck\w*|bitch\w*|chutiya\w*|madarchod|bhenchod|behenchod|randi|drugs?|ganja|weed|cocaine|escort|porn\w*|gun|pistol)\b/i;
exports.isClean = (...parts) => !BANNED.test(parts.filter(Boolean).join(' '));
// Things that may not be sold or asked for in the Bazaar
const GOODS = /\b(cigarettes?|sutta|tobacco|gutka|vapes?|hookah|beer|alcohol|daaru|whisky|whiskey|vodka|rum|liquor|medicines?|exam paper|assignment)\b/i;
exports.isAllowedGoods = (...parts) => !GOODS.test(parts.filter(Boolean).join(' '));
exports.str = (v) => (typeof v === 'string' ? v.trim() : '');
