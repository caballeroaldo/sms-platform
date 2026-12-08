-- AlterTable
ALTER TABLE "campaigns" ADD COLUMN     "armed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "recurrence_anchor" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "dispatch_started_at" TIMESTAMP(3),
ADD COLUMN     "provider" TEXT,
ADD COLUMN     "request_key" TEXT;

-- AlterTable
ALTER TABLE "inbound_messages" ADD COLUMN     "provider" TEXT;

-- AlterTable
ALTER TABLE "webhook_events" ADD COLUMN     "event_key" TEXT;

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "event_key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_receipts" (
    "notification_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),

    CONSTRAINT "notification_receipts_pkey" PRIMARY KEY ("notification_id","user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notifications_event_key_key" ON "notifications"("event_key");

-- CreateIndex
CREATE INDEX "notification_receipts_user_id_read_at_idx" ON "notification_receipts"("user_id", "read_at");

-- CreateIndex
CREATE UNIQUE INDEX "messages_request_key_key" ON "messages"("request_key");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_event_key_key" ON "webhook_events"("event_key");

-- AddForeignKey
ALTER TABLE "notification_receipts" ADD CONSTRAINT "notification_receipts_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_receipts" ADD CONSTRAINT "notification_receipts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

