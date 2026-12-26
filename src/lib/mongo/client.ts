import "server-only";
import { MongoClient } from "mongodb";

const shared = globalThis as typeof globalThis & {
  lunexaMongo?: { uri: string; promise: Promise<MongoClient> };
};
export async function mongoDatabase() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MONGODB_NOT_CONFIGURED");
  if (!shared.lunexaMongo || shared.lunexaMongo.uri !== uri) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 10,
    });
    const promise = client.connect().catch(async (error) => {
      if (shared.lunexaMongo?.promise === promise)
        shared.lunexaMongo = undefined;
      await client.close().catch(() => {});
      throw error;
    });
    shared.lunexaMongo = { uri, promise };
  }
  return (await shared.lunexaMongo.promise).db(
    process.env.MONGODB_DATABASE?.trim() || "lunexa",
  );
}
