// Makes someone an admin: npm run make-admin -- you@example.com
// They must have an account already. Uses MONGODB_URI from .env.local, or from the environment.
import { MongoClient } from "mongodb";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !process.env.MONGODB_URI) {
  console.error(email ? "MONGODB_URI is not set." : "Usage: npm run make-admin -- you@example.com");
  process.exit(1);
}
const client = new MongoClient(process.env.MONGODB_URI);
try {
  const { matchedCount } = await client.db().collection("user").updateOne({ email }, { $set: { role: "admin" } });
  if (!matchedCount) {
    console.error(`No account uses ${email}. Sign up on the site first, then run this again.`);
    process.exitCode = 1;
  } else console.log(`${email} is now an admin. Sign in at /admin-login.`);
} finally {
  await client.close();
}
