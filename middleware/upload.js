// middleware/upload.js
import multer from 'multer';

// Create the multer instance
const upload = multer({ storage: multer.memoryStorage() });

export default upload;