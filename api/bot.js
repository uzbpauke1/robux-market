export default async function handler(req, res) {
    // Telegram dan kelgan so'rovni tekshirish
    if (req.method !== 'POST') {
        return res.status(200).send('Bot ishlayapti!');
    }

    const TOKEN = process.env.BOT_TOKEN;
    const ADMIN_ID = "8332311151"; 
    const CARD_NUMBER = "6262 5701 0793 1422";
    const CARD_OWNER = "Qosimova T";
    const update = req.body;

    // Telegram API ga so'rov yuborish uchun yordamchi funksiya
    const sendMessage = async (chat_id, text, reply_markup = null) => {
        const body = { chat_id, text, parse_mode: 'HTML' };
        if (reply_markup) body.reply_markup = reply_markup;
        await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        });
    };

    const sendPhoto = async (chat_id, photo, reply_markup = null) => {
        const body = { chat_id, photo };
        if (reply_markup) body.reply_markup = reply_markup;
        await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        });
    };

    const answerCallback = async (callback_query_id, text) => {
        await fetch(`https://api.telegram.org/bot${TOKEN}/answerCallbackQuery`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ callback_query_id, text })
        });
    };

    // 1. Mini App dan kelgan ma'lumot
    if (update.message && update.message.web_app_data) {
        const chatId = update.message.chat.id;
        let payload = update.message.web_app_data.data;
        try { payload = JSON.parse(payload); } catch(e) {}
        
        // Ma'lumotlarni global xotiraga saqlaymiz (Vercel uchun in-memory, vaqtinchalik)
        // Haqiqiy loyihada ma'lumotlar bazasi ishlatiladi, lekin hozircha bu yetarli.
        global.db = global.db || {};
        global.db[chatId] = { order: payload, status: 'waiting_receipt' };

        await sendMessage(chatId, `✅ Buyurtma qabul qilindi!\n\n📦 Paket: ${payload.package}\n💰 Summa: ${payload.price} so'm\n👤 Username: ${payload.username}\n\n💳 Karta: ${CARD_NUMBER} (${CARD_OWNER})\n\n📸 Iltimos, chek rasmini shu chatga yuboring.`);
        return res.status(200).send('ok');
    }

    // 2. Foydalanuvchi rasm (chek) yuborganda
    if (update.message && update.message.photo) {
        const chatId = update.message.chat.id;
        const photo = update.message.photo[update.message.photo.length - 1].file_id;
        const userOrder = global.db && global.db[chatId];

        if (userOrder && userOrder.status === 'waiting_receipt') {
            const order = userOrder.order;

            // Adminga xabar
            await sendMessage(ADMIN_ID, `🆕 YANGI CHEK!\n\n📦 Paket: ${order.package}\n💰 Summa: ${order.price} so'm\n👤 Username: ${order.username}\n🆔 Mijoz ID: ${chatId}`);
            
            // Adminga rasm va tugmalar
            await sendPhoto(ADMIN_ID, photo, {
                inline_keyboard: [[
                    { text: "✅ Tasdiqlash", callback_data: `approve_${chatId}` },
                    { text: "❌ Rad etish", callback_data: `reject_${chatId}` }
                ]]
            });

            await sendMessage(chatId, "🧾 Chek qabul qilindi! Tekshirilmoqda...");
            userOrder.status = 'pending';
        } else {
            await sendMessage(chatId, "⚠️ Sizda faol buyurtma topilmadi.");
        }
        return res.status(200).send('ok');
    }

    // 3. Inline tugmalar bosilganda
    if (update.callback_query) {
        const cb = update.callback_query;
        const data = cb.data;
        const clientId = data.split('_')[1];

        if (data.startsWith('approve_')) {
            await sendMessage(clientId, "✅ To'lov tasdiqlandi! Buyurtmangiz tez orada tushadi.");
            await answerCallback(cb.id, "Tasdiqlandi!");
        } else if (data.startsWith('reject_')) {
            await sendMessage(clientId, "❌ To'lov rad etildi. Admin bilan bog'laning.");
            await answerCallback(cb.id, "Rad etildi!");
        }
        
        // Tugmalarni o'chirish
        await fetch(`https://api.telegram.org/bot${TOKEN}/editMessageReplyMarkup`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: cb.message.chat.id, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } })
        });
        return res.status(200).send('ok');
    }

    return res.status(200).send('ok');
}
