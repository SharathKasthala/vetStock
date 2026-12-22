ALTER TABLE "customers" ALTER COLUMN "phone" SET DATA TYPE varchar(10);--> statement-breakpoint
ALTER TABLE "customers" ALTER COLUMN "phone" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ALTER COLUMN "credit_limit" SET DEFAULT '100000.00';--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "phone" SET DATA TYPE varchar(10);--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "phone" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "code" varchar(20);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "credit_days" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_phone_unique" UNIQUE("phone");--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_code_unique" UNIQUE("code");--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_phone_unique" UNIQUE("phone");