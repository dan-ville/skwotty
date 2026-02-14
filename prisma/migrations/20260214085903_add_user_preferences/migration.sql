-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "hashedPassword" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "unitSystem" TEXT NOT NULL DEFAULT 'imperial',
    "defaultRestSec" INTEGER NOT NULL DEFAULT 90,
    "showRpe" BOOLEAN NOT NULL DEFAULT true,
    "showRir" BOOLEAN NOT NULL DEFAULT false,
    "bodyweight" REAL,
    "defaultRepsMin" INTEGER NOT NULL DEFAULT 8,
    "defaultRepsMax" INTEGER NOT NULL DEFAULT 12,
    "defaultSets" INTEGER NOT NULL DEFAULT 3
);
INSERT INTO "new_User" ("createdAt", "defaultRestSec", "email", "hashedPassword", "id", "name", "unitSystem", "updatedAt") SELECT "createdAt", "defaultRestSec", "email", "hashedPassword", "id", "name", "unitSystem", "updatedAt" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
