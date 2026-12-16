CREATE TYPE "CosmeticChatRole" AS ENUM ('USER', 'ASSISTANT');

CREATE TABLE "cosmetic_chat_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cosmetic_chat_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cosmetic_chat_messages" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "role" "CosmeticChatRole" NOT NULL,
    "content" TEXT NOT NULL,
    "product_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cosmetic_chat_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cosmetic_chat_sessions_user_id_last_message_at_idx"
    ON "cosmetic_chat_sessions"("user_id", "last_message_at");

CREATE INDEX "cosmetic_chat_messages_session_id_created_at_idx"
    ON "cosmetic_chat_messages"("session_id", "created_at");

ALTER TABLE "cosmetic_chat_sessions"
    ADD CONSTRAINT "cosmetic_chat_sessions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cosmetic_chat_messages"
    ADD CONSTRAINT "cosmetic_chat_messages_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "cosmetic_chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
