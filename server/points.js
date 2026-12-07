const db = require('./db');
const { httpError } = require('./errors');

const MAX_GIFT = 1000;
const levelOf = (experience) => Math.floor(Math.max(0, Number(experience) || 0) / 100) + 1;

function transfer(channelId, senderId, recipientName, amount) {
  const username = String(recipientName || '').trim().replace(/^@/, '');
  if (!/^[a-z0-9_]{1,30}$/i.test(username)) throw httpError(400, 'نام کاربری مقصد معتبر نیست');
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > MAX_GIFT) {
    throw httpError(400, `مقدار انتقال باید عدد صحیح بین ۱ تا ${MAX_GIFT} امتیاز باشد`);
  }

  const movePoints = db.transaction(() => {
    const sender = db.prepare('SELECT username, points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, senderId);
    if (!sender) throw httpError(409, 'ابتدا در چت کانال فعالیت کنید تا امتیاز ثبت شود');
    const recipient = db.prepare('SELECT kick_user_id, username, points FROM users WHERE channel_id = ? AND username = ? COLLATE NOCASE').get(channelId, username);
    if (!recipient) throw httpError(404, 'کاربر مقصد در این کانال پیدا نشد');
    if (Number(recipient.kick_user_id) === Number(senderId)) throw httpError(400, 'نمی‌توانید امتیاز را به خودتان منتقل کنید');
    const bot = db.prepare('SELECT kick_user_id FROM bot_account WHERE id = 1').get();
    if (bot && Number(recipient.kick_user_id) === Number(bot.kick_user_id)) throw httpError(400, 'انتقال امتیاز به ربات مجاز نیست');
    if (sender.points < amount) throw httpError(409, 'امتیاز کافی برای انتقال ندارید');
    if (recipient.points > Number.MAX_SAFE_INTEGER - amount) throw httpError(409, 'موجودی مقصد بیش از حد مجاز است');

    const debit = db.prepare('UPDATE users SET points = points - ? WHERE channel_id = ? AND kick_user_id = ? AND points >= ?')
      .run(amount, channelId, senderId, amount);
    if (!debit.changes) throw httpError(409, 'امتیاز کافی برای انتقال ندارید');
    db.prepare('UPDATE users SET points = points + ? WHERE channel_id = ? AND kick_user_id = ?').run(amount, channelId, recipient.kick_user_id);
    const addTransaction = db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)');
    const now = Date.now();
    addTransaction.run(channelId, senderId, -amount, 'transfer_out', recipient.username, now);
    addTransaction.run(channelId, recipient.kick_user_id, amount, 'transfer_in', sender.username, now);
    return { sender: sender.username, recipient: recipient.username, amount };
  });
  return movePoints();
}

module.exports = { MAX_GIFT, levelOf, transfer };
