CREATE INDEX expiring_visitors ON "user" ("createdAt") WHERE "isAnonymous" IS TRUE;
