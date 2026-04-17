import mongoose from 'mongoose';

let gfs;

export const initGridFS = () => {
  gfs = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'uploads'
  });
};

export const getGfs = () => gfs;
