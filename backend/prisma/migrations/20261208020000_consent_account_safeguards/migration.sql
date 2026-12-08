-- CreateEnum
CREATE TYPE "ConsentStatus" AS ENUM ('UNKNOWN', 'GRANTED', 'REVOKED');

-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "appointment_consent_status" "ConsentStatus" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN     "birthday_consent_status" "ConsentStatus" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN     "marketing_consent_status" "ConsentStatus" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN     "sms_consent_status" "ConsentStatus" NOT NULL DEFAULT 'UNKNOWN';

-- AlterTable
ALTER TABLE "consents" ADD COLUMN     "collected_at" TIMESTAMP(3),
ADD COLUMN     "evidence" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "recorded_by" TEXT,
ADD COLUMN     "status" "ConsentStatus" NOT NULL DEFAULT 'UNKNOWN';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "disabled_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_resets" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),

    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_throttles" (
    "key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auth_throttles_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "user_sessions_user_id_idx" ON "user_sessions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "password_resets_token_hash_key" ON "password_resets"("token_hash");

-- CreateIndex
CREATE INDEX "password_resets_user_id_idx" ON "password_resets"("user_id");

-- CreateIndex
CREATE INDEX "auth_throttles_expires_at_idx" ON "auth_throttles"("expires_at");

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Preserve legacy keyword evidence; absence of an opt-out is never a grant.
UPDATE "consents" SET "status" = CASE
  WHEN "source" = 'sms_start' THEN 'GRANTED'::"ConsentStatus"
  WHEN "source" = 'sms_stop' THEN 'REVOKED'::"ConsentStatus"
  ELSE 'UNKNOWN'::"ConsentStatus" END,
  "collected_at" = "timestamp";
-- Legacy evidence did not snapshot the phone number: keep current permissions
-- UNKNOWN until verified by an operator. Existing opted_out flags are preserved.

ALTER TABLE "messages" ADD COLUMN "required_consent_type" "ConsentType" NOT NULL DEFAULT 'SMS';
UPDATE "messages" m SET "required_consent_type" = 'MARKETING'
FROM "campaigns" c JOIN "templates" t ON t."id" = c."template_id"
WHERE m."campaign_id" = c."id" AND t."category" = 'MARKETING';
