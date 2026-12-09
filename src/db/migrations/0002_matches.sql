CREATE TYPE "public"."match_format" AS ENUM('best_of_3', 'best_of_3_super_tb', 'one_set', 'best_of_5');--> statement-breakpoint
CREATE TYPE "public"."match_status" AS ENUM('pending', 'confirmed', 'disputed', 'void');--> statement-breakpoint
CREATE TABLE "match" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"played_on" date NOT NULL,
	"played_at" time,
	"location" text,
	"group_id" uuid,
	"format" "match_format" DEFAULT 'best_of_3' NOT NULL,
	"status" "match_status" DEFAULT 'pending' NOT NULL,
	"ended_early" boolean DEFAULT false NOT NULL,
	"current_revision_id" uuid,
	"created_by_player_id" uuid NOT NULL,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "match_player" (
	"match_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"team" smallint NOT NULL,
	"slot" smallint NOT NULL,
	CONSTRAINT "match_player_match_id_player_id_pk" PRIMARY KEY("match_id","player_id"),
	CONSTRAINT "match_player_team_slot_uq" UNIQUE("match_id","team","slot")
);
--> statement-breakpoint
CREATE TABLE "match_revision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_id" uuid NOT NULL,
	"revision_no" integer NOT NULL,
	"proposed_by_player_id" uuid NOT NULL,
	"deadline_at" timestamp with time zone NOT NULL,
	"note" text,
	"ended_early" boolean DEFAULT false NOT NULL,
	"players" jsonb NOT NULL,
	"superseded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_revision_no_uq" UNIQUE("match_id","revision_no")
);
--> statement-breakpoint
CREATE TABLE "match_set" (
	"revision_id" uuid NOT NULL,
	"set_no" smallint NOT NULL,
	"team1_games" smallint NOT NULL,
	"team2_games" smallint NOT NULL,
	"tiebreak_team1_points" smallint,
	"tiebreak_team2_points" smallint,
	"is_super_tiebreak" boolean DEFAULT false NOT NULL,
	CONSTRAINT "match_set_revision_id_set_no_pk" PRIMARY KEY("revision_id","set_no")
);
--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_created_by_player_id_player_id_fk" FOREIGN KEY ("created_by_player_id") REFERENCES "public"."player"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_player" ADD CONSTRAINT "match_player_match_id_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."match"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_player" ADD CONSTRAINT "match_player_player_id_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_revision" ADD CONSTRAINT "match_revision_match_id_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."match"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_revision" ADD CONSTRAINT "match_revision_proposed_by_player_id_player_id_fk" FOREIGN KEY ("proposed_by_player_id") REFERENCES "public"."player"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_set" ADD CONSTRAINT "match_set_revision_id_match_revision_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."match_revision"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "match_status_played_idx" ON "match" USING btree ("status","played_on");--> statement-breakpoint
CREATE INDEX "match_group_idx" ON "match" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "match_player_player_idx" ON "match_player" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "match_revision_match_idx" ON "match_revision" USING btree ("match_id");