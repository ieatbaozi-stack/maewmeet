-- Web Push (WEB_PUSH_CONTRACT · ADR 0018 §4): เพิ่มอย่างเดียว · คอลัมน์ใหม่ nullable/มี default → รุ่นเก่าที่ยังรันระหว่าง deploy เขียนแถวได้ตามปกติ
-- เขียนมือแทนบางส่วนของ SQL ที่ drizzle-kit 0.31.11 generate (snapshot/journal มาจาก drizzle-kit ไม่แก้มือ · ตามกติกาหัว drizzle.config.ts):
--  1. notification_outbox.push_subscription_id: drizzle-kit ตัด ON DELETE cascade ทิ้งใน ADD COLUMN (ปัญหาเดียวกับที่บันทึกใน schema.ts R14)
--     → ใส่ ON DELETE cascade เอง (DEFAULT เป็น NULL โดยปริยาย — SQLite บังคับเมื่อ foreign_keys เปิดและมี REFERENCES)
--  2. user.push_preview: drizzle-kit สร้าง rebuild ตาราง user (PRAGMA foreign_keys=OFF + INSERT … SELECT "push_preview" จากตารางเดิมที่ยังไม่มีคอลัมน์ → no such column)
--     → ADD COLUMN + CHECK ระดับคอลัมน์ (แบบ 0002) ผลเท่ากับ check('user_push_preview_ck') ใน schema.ts/snapshot · ไม่ rebuild ไม่ปิด foreign_keys
CREATE TABLE `push_subscription` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`session_id` text NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`vapid_key_fp` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`last_success_at` integer,
	`failure_count` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `session`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_subscription_endpoint_uq` ON `push_subscription` (`endpoint`);--> statement-breakpoint
CREATE INDEX `push_subscription_user_idx` ON `push_subscription` (`user_id`);--> statement-breakpoint
CREATE INDEX `push_subscription_session_idx` ON `push_subscription` (`session_id`);--> statement-breakpoint
ALTER TABLE `notification_outbox` ADD `push_subscription_id` text REFERENCES `push_subscription`(`id`) ON UPDATE no action ON DELETE cascade;--> statement-breakpoint
CREATE INDEX `outbox_push_sub_idx` ON `notification_outbox` (`push_subscription_id`);--> statement-breakpoint
ALTER TABLE `user` ADD `push_preview` text DEFAULT 'full' NOT NULL CONSTRAINT `user_push_preview_ck` CHECK(`push_preview` in ('full','hidden'));
