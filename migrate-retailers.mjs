import mysql from "mysql2/promise";
import dotenv from "dotenv";
dotenv.config();

const conn = await mysql.createConnection(process.env.DATABASE_URL);

const migrations = [
  // Retailers table - add missing columns
  `ALTER TABLE retailers
    ADD COLUMN IF NOT EXISTS code VARCHAR(64),
    ADD COLUMN IF NOT EXISTS shelfInstallDate DATE,
    ADD COLUMN IF NOT EXISTS rackFrom VARCHAR(128),
    ADD COLUMN IF NOT EXISTS rack60 INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS rack120 INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS rack180 INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS lightBoxStatus ENUM('Yes','No') DEFAULT 'No',
    ADD COLUMN IF NOT EXISTS lightBoxRemark TEXT,
    ADD COLUMN IF NOT EXISTS canopy60 INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS canopy120 INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS canopy180 INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS canopyStatus ENUM('Installed','Pending','None') DEFAULT 'None'`,

  // Schedules table - add missing columns
  `ALTER TABLE schedules
    ADD COLUMN IF NOT EXISTS retailerName VARCHAR(255),
    ADD COLUMN IF NOT EXISTS retailerCode VARCHAR(64),
    ADD COLUMN IF NOT EXISTS contactPerson VARCHAR(128),
    ADD COLUMN IF NOT EXISTS contactNumber VARCHAR(32),
    ADD COLUMN IF NOT EXISTS mapLink TEXT,
    ADD COLUMN IF NOT EXISTS taskType VARCHAR(64),
    ADD COLUMN IF NOT EXISTS startTime VARCHAR(8),
    ADD COLUMN IF NOT EXISTS endTime VARCHAR(8),
    ADD COLUMN IF NOT EXISTS assignedStaff VARCHAR(255),
    ADD COLUMN IF NOT EXISTS priority ENUM('Low','Medium','High','Urgent') DEFAULT 'Medium',
    ADD COLUMN IF NOT EXISTS rackType VARCHAR(64),
    ADD COLUMN IF NOT EXISTS rackSize VARCHAR(64),
    ADD COLUMN IF NOT EXISTS quantity INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS lightBoxRequired TINYINT(1) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS canopyRequired TINYINT(1) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS remarks TEXT,
    ADD COLUMN IF NOT EXISTS beforePhoto TEXT,
    ADD COLUMN IF NOT EXISTS afterPhoto TEXT,
    ADD COLUMN IF NOT EXISTS completionRemarks TEXT,
    ADD COLUMN IF NOT EXISTS reminderAt DATETIME,
    ADD COLUMN IF NOT EXISTS reminderNote TEXT`,

  // Fix audit_logs action enum to include EXPORT and DEACTIVATE
  `ALTER TABLE audit_logs MODIFY COLUMN action ENUM('CREATE','UPDATE','DELETE','EXPORT','DEACTIVATE') NOT NULL`,
];

for (const sql of migrations) {
  try {
    await conn.execute(sql);
    console.log("✓ Migration applied:", sql.slice(0, 60) + "...");
  } catch (err) {
    console.error("✗ Migration failed:", err.message);
  }
}

await conn.end();
console.log("All migrations complete.");
