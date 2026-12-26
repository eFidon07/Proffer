// Makes someone an admin: npm run make-admin -- you@example.com
// Takes it away again:   npm run make-admin -- --remove you@example.com
// The first admin does not need this. See ADMIN_EMAIL in .env.example.
// They must have an account already. Uses MONGODB_URI from .env.local, or from the environment.
import { MongoClient } from "mongodb";

const remove = process.argv.includes("--remove");
const email = process.argv.slice(2).find((a) => a !== "--remove")?.trim().toLowerCase();
if (!email || !process.env.MONGODB_URI) {
  console.error(email ? "MONGODB_URI is not set." : "Usage: npm run make-admin -- you@example.com");
  process.exit(1);
}
const client = new MongoClient(process.env.MONGODB_URI);
try {
  const { matchedCount } = await client.db(client.options.dbName === "test" ? "proffer" : undefined).collection("user").updateOne({ email }, { $set: { role: remove ? "user" : "admin" } });
  if (!matchedCount) {
    console.error(`No account uses ${email}. Sign up on the site first, then run this again.`);
    process.exitCode = 1;
  } else console.log(remove ? `${email} is no longer an admin.` : `${email} is now an admin. Sign in at /admin-login.`);
} finally {
  await client.close();
}
