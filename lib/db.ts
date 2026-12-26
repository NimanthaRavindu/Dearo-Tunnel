import mysql from "mysql2/promise";

const isProduction = process.env.NODE_ENV === "production";

export const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 4000),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "apextunnel",
  waitForConnections: true,
  connectionLimit: 1,
  queueLimit: 0,
  ssl: isProduction
    ? {
        minVersion: "TLSv1.2",
        rejectUnauthorized: true,
      }
    : undefined,
});