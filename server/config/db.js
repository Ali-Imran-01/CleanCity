'use strict';

const mongoose = require('mongoose');
const { config } = require('./env');

mongoose.set('strictQuery', true);

async function connectDB() {
  mongoose.connection.on('error', (error) => console.error('MongoDB error:', error.message));
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected.'));
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  console.log(`MongoDB connected (${mongoose.connection.name}).`);
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.connection.close();
}

module.exports = { connectDB, disconnectDB };
