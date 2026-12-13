"""Telegram bot (long polling, so no public URL is needed). Run: pnpm dev:bot"""

import logging
import os

from telegram import Update
from telegram.constants import ChatAction
from telegram.ext import Application, CommandHandler, ContextTypes, MessageHandler, filters

from .check import check
from .extract import provider
from .offline import detect_language
from .replies import say

log = logging.getLogger("jobsafe.bot")
IMAGE_TYPES = ("image/jpeg", "image/png", "image/webp")
MAX_IMAGE_BYTES = 5_000_000


async def on_start(update: Update, _ctx: ContextTypes.DEFAULT_TYPE) -> None:
    await update.effective_message.reply_text("\n\n———\n\n".join(say("start", lang) for lang in ("si", "ta", "en")))


async def on_message(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    msg = update.effective_message
    text = msg.text or msg.caption or ""
    await ctx.bot.send_chat_action(msg.chat_id, ChatAction.TYPING)

    image, media_type = None, "image/jpeg"
    source = msg.photo[-1] if msg.photo else msg.document
    if source:
        if msg.document:
            media_type = msg.document.mime_type or ""
        if media_type not in IMAGE_TYPES or (source.file_size or 0) > MAX_IMAGE_BYTES:
            await msg.reply_text(say("no_image", detect_language(text)))
            return
        image = bytes(await (await source.get_file()).download_as_bytearray())

    answer = await check(text, image, media_type)
    log.info("checked: %s lang=%s image=%s", answer.verdict, answer.language, bool(image))  # never the ad itself
    await msg.reply_text(answer.reply)


async def on_error(update: object, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    log.error("handler failed", exc_info=ctx.error)
    if isinstance(update, Update) and (msg := update.effective_message):
        await msg.reply_text(say("unavailable", detect_language(msg.text or msg.caption or "")))


def build(token: str) -> Application:
    # Read several people's ads at once; one slow AI call must not block the rest.
    app = Application.builder().token(token).concurrent_updates(8).build()
    new = filters.UpdateType.MESSAGE
    app.add_handler(CommandHandler(["start", "help"], on_start))
    app.add_handler(MessageHandler(new & ((filters.TEXT & ~filters.COMMAND) | filters.PHOTO | filters.Document.ALL), on_message))
    app.add_error_handler(on_error)
    return app


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)  # INFO would print the bot token in every URL
    token = os.getenv("TELEGRAM_BOT_TOKEN")
    if not token:
        raise SystemExit("TELEGRAM_BOT_TOKEN is empty. Create a bot with @BotFather and put the token in .env (see docs/phase0-setup-guide.md, step 3c).")
    log.info("starting, AI_PROVIDER=%s", provider())
    build(token).run_polling(allowed_updates=[Update.MESSAGE])


if __name__ == "__main__":
    main()
