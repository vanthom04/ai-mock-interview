CREATE TYPE "public"."ai_task" AS ENUM('CV_PROFILE', 'JD_SUMMARY', 'INTERVIEW_PLAN', 'NEXT_QUESTION', 'QUICK_EVAL', 'FINAL_REPORT', 'STT', 'TTS');--> statement-breakpoint
CREATE TYPE "public"."cv_file_type" AS ENUM('PDF', 'DOCX');--> statement-breakpoint
CREATE TYPE "public"."interview_language" AS ENUM('vi', 'en');--> statement-breakpoint
CREATE TYPE "public"."interview_level" AS ENUM('FRESHER', 'JUNIOR', 'MIDDLE', 'SENIOR');--> statement-breakpoint
CREATE TYPE "public"."interview_role" AS ENUM('BACKEND', 'FRONTEND', 'FULLSTACK');--> statement-breakpoint
CREATE TYPE "public"."interview_type" AS ENUM('TECHNICAL', 'BEHAVIORAL', 'MIXED');--> statement-breakpoint
CREATE TYPE "public"."parse_status" AS ENUM('PROCESSING', 'READY', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."session_end_reason" AS ENUM('TIME_LIMIT', 'QUESTION_LIMIT', 'USER_STOPPED', 'CONNECTION_LOST', 'SYSTEM_ERROR');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('DRAFT', 'READY', 'IN_PROGRESS', 'COMPLETING', 'COMPLETED', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."turn_kind" AS ENUM('MAIN', 'FOLLOW_UP');--> statement-breakpoint
CREATE TYPE "public"."turn_next_action" AS ENUM('FOLLOW_UP', 'NEXT_TOPIC', 'END');--> statement-breakpoint
CREATE TYPE "public"."turn_status" AS ENUM('AWAITING_ANSWER', 'ANSWERED', 'SILENT', 'INTERRUPTED');--> statement-breakpoint
CREATE TABLE "user_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"target_role" "interview_role" NOT NULL,
	"experience_years" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_profiles_full_name_len_chk" CHECK (char_length("user_profiles"."full_name") BETWEEN 1 AND 100),
	CONSTRAINT "user_profiles_experience_years_chk" CHECK ("user_profiles"."experience_years" BETWEEN 0 AND 50)
);
--> statement-breakpoint
CREATE TABLE "cv_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"original_file_name" text NOT NULL,
	"file_type" "cv_file_type" NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"storage_key" text NOT NULL,
	"parse_status" "parse_status" DEFAULT 'PROCESSING' NOT NULL,
	"parse_error_code" text,
	"raw_text" text,
	"profile" jsonb,
	"profile_schema_version" smallint,
	"profile_prompt_version" text,
	"profile_model_id" text,
	"parsed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cv_documents_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "cv_documents_file_name_len_chk" CHECK (char_length("cv_documents"."original_file_name") <= 255),
	CONSTRAINT "cv_documents_file_size_chk" CHECK ("cv_documents"."file_size_bytes" BETWEEN 1 AND 5242880),
	CONSTRAINT "cv_documents_ready_has_data_chk" CHECK ("cv_documents"."parse_status" <> 'READY' OR ("cv_documents"."raw_text" IS NOT NULL AND "cv_documents"."profile" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "job_descriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text,
	"raw_text" text NOT NULL,
	"summary" jsonb NOT NULL,
	"summary_schema_version" smallint NOT NULL,
	"summary_prompt_version" text NOT NULL,
	"summary_model_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_descriptions_title_len_chk" CHECK ("job_descriptions"."title" IS NULL OR char_length("job_descriptions"."title") <= 120),
	CONSTRAINT "job_descriptions_raw_text_len_chk" CHECK (char_length("job_descriptions"."raw_text") BETWEEN 1 AND 20000)
);
--> statement-breakpoint
CREATE TABLE "interview_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "session_status" DEFAULT 'DRAFT' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"role" "interview_role" NOT NULL,
	"level" "interview_level" NOT NULL,
	"interview_type" "interview_type" NOT NULL,
	"duration_minutes" smallint NOT NULL,
	"language" "interview_language" NOT NULL,
	"max_questions" smallint NOT NULL,
	"max_follow_ups_per_question" smallint NOT NULL,
	"max_follow_ups_total" smallint NOT NULL,
	"store_audio" boolean DEFAULT false NOT NULL,
	"cv_id" uuid,
	"jd_id" uuid,
	"context_snapshot" jsonb,
	"interview_plan" jsonb,
	"ws_token_hash" text,
	"ws_token_expires_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"end_reason" "session_end_reason",
	"failure_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "interview_sessions_duration_chk" CHECK ("interview_sessions"."duration_minutes" IN (15, 30, 45)),
	CONSTRAINT "interview_sessions_max_questions_chk" CHECK ("interview_sessions"."max_questions" > 0),
	CONSTRAINT "interview_sessions_max_follow_ups_chk" CHECK ("interview_sessions"."max_follow_ups_per_question" >= 0 AND "interview_sessions"."max_follow_ups_total" >= 0),
	CONSTRAINT "interview_sessions_ended_after_started_chk" CHECK ("interview_sessions"."ended_at" IS NULL OR "interview_sessions"."started_at" IS NULL OR "interview_sessions"."ended_at" >= "interview_sessions"."started_at"),
	CONSTRAINT "interview_sessions_snapshot_when_started_chk" CHECK ("interview_sessions"."status" NOT IN ('IN_PROGRESS', 'COMPLETING', 'COMPLETED', 'FAILED') OR "interview_sessions"."context_snapshot" IS NOT NULL),
	CONSTRAINT "interview_sessions_end_reason_chk" CHECK ("interview_sessions"."status" NOT IN ('COMPLETING', 'COMPLETED') OR "interview_sessions"."end_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "interview_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"sequence_no" integer NOT NULL,
	"main_question_no" smallint NOT NULL,
	"kind" "turn_kind" NOT NULL,
	"question_text" text NOT NULL,
	"question_meta" jsonb NOT NULL,
	"asked_at" timestamp with time zone NOT NULL,
	"status" "turn_status" DEFAULT 'AWAITING_ANSWER' NOT NULL,
	"answer_text" text,
	"answer_started_at" timestamp with time zone,
	"answered_at" timestamp with time zone,
	"stt_confidence" real,
	"audio_storage_key" text,
	"audio_duration_ms" integer,
	"quick_evaluation" jsonb,
	"next_action" "turn_next_action",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "interview_turns_session_sequence_uq" UNIQUE("session_id","sequence_no"),
	CONSTRAINT "interview_turns_sequence_no_chk" CHECK ("interview_turns"."sequence_no" > 0),
	CONSTRAINT "interview_turns_main_question_no_chk" CHECK ("interview_turns"."main_question_no" > 0),
	CONSTRAINT "interview_turns_stt_confidence_chk" CHECK ("interview_turns"."stt_confidence" IS NULL OR "interview_turns"."stt_confidence" BETWEEN 0 AND 1),
	CONSTRAINT "interview_turns_audio_duration_chk" CHECK ("interview_turns"."audio_duration_ms" IS NULL OR "interview_turns"."audio_duration_ms" >= 0),
	CONSTRAINT "interview_turns_answered_has_text_chk" CHECK ("interview_turns"."status" <> 'ANSWERED' OR "interview_turns"."answer_text" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "evaluation_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"overall_score" numeric(3, 1) NOT NULL,
	"confidence" numeric(3, 2) NOT NULL,
	"rubric_version" text NOT NULL,
	"report" jsonb NOT NULL,
	"report_schema_version" smallint NOT NULL,
	"prompt_version" text NOT NULL,
	"model_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evaluation_reports_overall_score_chk" CHECK ("evaluation_reports"."overall_score" BETWEEN 0 AND 10),
	CONSTRAINT "evaluation_reports_confidence_chk" CHECK ("evaluation_reports"."confidence" BETWEEN 0 AND 1)
);
--> statement-breakpoint
CREATE TABLE "ai_usage_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ai_usage_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" uuid NOT NULL,
	"session_id" uuid,
	"task" "ai_task" NOT NULL,
	"provider" text NOT NULL,
	"model_id" text NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"audio_seconds" numeric(8, 2),
	"characters" integer,
	"latency_ms" integer NOT NULL,
	"estimated_cost_usd" numeric(10, 6),
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cv_documents" ADD CONSTRAINT "cv_documents_user_id_user_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_descriptions" ADD CONSTRAINT "job_descriptions_user_id_user_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_sessions" ADD CONSTRAINT "interview_sessions_user_id_user_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_sessions" ADD CONSTRAINT "interview_sessions_cv_id_cv_documents_id_fk" FOREIGN KEY ("cv_id") REFERENCES "public"."cv_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_sessions" ADD CONSTRAINT "interview_sessions_jd_id_job_descriptions_id_fk" FOREIGN KEY ("jd_id") REFERENCES "public"."job_descriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_turns" ADD CONSTRAINT "interview_turns_session_id_interview_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."interview_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_reports" ADD CONSTRAINT "evaluation_reports_session_id_interview_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."interview_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage_events" ADD CONSTRAINT "ai_usage_events_user_id_user_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage_events" ADD CONSTRAINT "ai_usage_events_session_id_interview_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."interview_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cv_documents_user_created_idx" ON "cv_documents" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "job_descriptions_user_created_idx" ON "job_descriptions" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "interview_sessions_user_created_idx" ON "interview_sessions" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "interview_sessions_user_started_idx" ON "interview_sessions" USING btree ("user_id","started_at") WHERE "interview_sessions"."started_at" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "interview_sessions_one_active_per_user_uq" ON "interview_sessions" USING btree ("user_id") WHERE "interview_sessions"."status" = 'IN_PROGRESS';--> statement-breakpoint
CREATE INDEX "interview_sessions_active_status_idx" ON "interview_sessions" USING btree ("status","updated_at") WHERE "interview_sessions"."status" IN ('IN_PROGRESS', 'COMPLETING');--> statement-breakpoint
CREATE INDEX "interview_turns_session_main_question_idx" ON "interview_turns" USING btree ("session_id","main_question_no");--> statement-breakpoint
CREATE UNIQUE INDEX "evaluation_reports_one_current_per_session_uq" ON "evaluation_reports" USING btree ("session_id") WHERE "evaluation_reports"."is_current";--> statement-breakpoint
CREATE INDEX "ai_usage_events_session_idx" ON "ai_usage_events" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "ai_usage_events_created_idx" ON "ai_usage_events" USING btree ("created_at");