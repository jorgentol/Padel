CREATE TYPE "public"."link_status" AS ENUM('pending', 'accepted', 'declined', 'cancelled');--> statement-breakpoint
CREATE TABLE "guest_link_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"guest_player_id" uuid NOT NULL,
	"target_player_id" uuid NOT NULL,
	"requested_by_player_id" uuid NOT NULL,
	"status" "link_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "player" ADD COLUMN "merged_into_player_id" uuid;--> statement-breakpoint
ALTER TABLE "guest_link_request" ADD CONSTRAINT "guest_link_request_guest_player_id_player_id_fk" FOREIGN KEY ("guest_player_id") REFERENCES "public"."player"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guest_link_request" ADD CONSTRAINT "guest_link_request_target_player_id_player_id_fk" FOREIGN KEY ("target_player_id") REFERENCES "public"."player"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guest_link_request" ADD CONSTRAINT "guest_link_request_requested_by_player_id_player_id_fk" FOREIGN KEY ("requested_by_player_id") REFERENCES "public"."player"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "guest_link_one_pending_uidx" ON "guest_link_request" USING btree ("guest_player_id") WHERE "guest_link_request"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "guest_link_target_idx" ON "guest_link_request" USING btree ("target_player_id");