import mongoose from 'mongoose';

let connectionPromise;

function waitForDisconnect() {
  if (mongoose.connection.readyState !== 3) return Promise.resolve();

  return new Promise((resolve) => {
    const onDisconnected = () => {
      mongoose.connection.off('disconnected', onDisconnected);
      resolve();
    };
    mongoose.connection.once('disconnected', onDisconnected);

    // Recheck after registering so a disconnect event cannot be missed.
    if (mongoose.connection.readyState !== 3) onDisconnected();
  });
}

export function connectDB() {
  if (!process.env.MONGO_URI) {
    return Promise.reject(new Error('MONGO_URI is required to connect to the ShopNest database.'));
  }

  const { connection } = mongoose;
  if (connection.readyState === 1) return Promise.resolve(connection);
  if (connectionPromise) return connectionPromise;

  const mongoUri = process.env.MONGO_URI;
  const attempt = (async () => {
    await waitForDisconnect();

    if (connection.readyState === 1) return connection;
    if (connection.readyState === 2) return connection.asPromise();

    return mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  })();

  connectionPromise = attempt.finally(() => {
    // Cache only an in-flight attempt. A later disconnected state can then
    // start a fresh connection instead of reusing a settled promise.
    connectionPromise = undefined;
  });

  return connectionPromise;
}

export default connectDB;
