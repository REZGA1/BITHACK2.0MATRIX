ALTER TABLE "notification_preference" ALTER COLUMN "email_enabled" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "notification_preference" ADD COLUMN "contact_email" text;