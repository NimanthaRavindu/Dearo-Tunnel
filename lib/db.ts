import mysql from "mysql2/promise";

const isTiDB = (process.env.DB_HOST || "").includes("tidbcloud");

export const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "apextunnel",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  ssl: isTiDB
    ? {
        minVersion: "TLSv1.2",
        rejectUnauthorized: true,
      }
    : undefined,
});