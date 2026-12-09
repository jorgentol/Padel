CREATE TYPE "public"."vote_kind" AS ENUM('approve', 'object');--> statement-breakpoint
CREATE TABLE "match_vote" (
	"revision_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"vote" "vote_kind" NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_vote_revision_id_player_id_pk" PRIMARY KEY("revision_id","player_id")
);
--> statement-breakpoint
ALTER TABLE "match_vote" ADD CONSTRAINT "match_vote_revision_id_match_revision_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."match_revision"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_vote" ADD CONSTRAINT "match_vote_player_id_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player"("id") ON DELETE no action ON UPDATE no action;