import mongoose from "mongoose";
import "@/lib/models/Events";
import "@/lib/models/User";
import "@/lib/models/OtpSession";
import "@/lib/models/Registrations";
import "@/lib/models/Team";
import "@/lib/models/EventNotice";
import "@/lib/models/AdminUser";
import "@/lib/models/EventResult";
import "@/lib/models/AdminAction";
import "@/lib/models/LoginThrottle";
import "@/lib/models/CampusAmbassador";
import "@/lib/models/SiteSetting";
import "@/lib/models/MailTemplate";
import "@/lib/models/MailLog";
import "@/lib/models/CrewTeam";
import "@/lib/models/CrewMember";
import "@/lib/models/CrewPhoto";

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('Invalid/Missing environment variable: "MONGODB_URI"');
  }
  return uri;
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const globalForMongoose = globalThis as unknown as { mongoose: MongooseCache };

const cached: MongooseCache = globalForMongoose.mongoose ?? {
  conn: null,
  promise: null,
};

if (process.env.NODE_ENV !== "production") {
  globalForMongoose.mongoose = cached;
}

async function connect(): Promise<typeof mongoose> {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    // /events renders from this: fail to its error state fast, not after the 30s default.
    cached.promise = mongoose.connect(getMongoUri(), { serverSelectionTimeoutMS: 8000 }).catch((err) => {
      // Let the next request retry instead of caching a rejected promise forever.
      cached.promise = null;
      throw err;
    });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

export default connect;
