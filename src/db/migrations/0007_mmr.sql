CREATE TABLE "rating_event" (
	"match_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"mmr_before" integer NOT NULL,
	"mmr_after" integer NOT NULL,
	"delta" integer NOT NULL,
	"calibrating" boolean NOT NULL,
	CONSTRAINT "rating_event_match_id_player_id_pk" PRIMARY KEY("match_id","player_id")
);
--> statement-breakpoint
ALTER TABLE "player" ADD COLUMN "mmr" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "player" ADD COLUMN "rated_matches" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "rating_event" ADD CONSTRAINT "rating_event_match_id_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."match"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rating_event" ADD CONSTRAINT "rating_event_player_id_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rating_event_player_idx" ON "rating_event" USING btree ("player_id","seq");