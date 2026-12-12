-- Add optimistic concurrency version column to chuyen_xe for crew assignments
ALTER TABLE "chuyen_xe" ADD COLUMN "crew_version" INTEGER NOT NULL DEFAULT 0;
